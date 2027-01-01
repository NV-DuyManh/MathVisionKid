package com.mathvisionkids.api.submission;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.mathvisionkids.api.analysis.AnalysisResult;
import com.mathvisionkids.api.analysis.AnalysisResultRepository;
import com.mathvisionkids.api.assignment.Assignment;
import com.mathvisionkids.api.assignment.AssignmentRepository;
import com.mathvisionkids.api.classroom.Classroom;
import com.mathvisionkids.api.classroom.ClassroomRepository;
import com.mathvisionkids.api.user.Teacher;
import com.mathvisionkids.api.user.TeacherRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class TeacherBulkReviewIntegrationTest {
    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private TeacherRepository teachers;
    @Autowired private ClassroomRepository classrooms;
    @Autowired private AssignmentRepository assignments;
    @Autowired private SubmissionRepository submissions;
    @Autowired private AnalysisResultRepository analysisResults;

    @Test
    void bulkApprovalCommitsValidDecisionsEvenWhenASelectionIsStale() throws Exception {
        var teacher = new Teacher();
        teacher.setRole("TEACHER");
        teacher.setActive(true);
        teacher.setDisplayName("Giáo viên kiểm thử");
        teacher.setEmail("bulk-review-" + UUID.randomUUID() + "@test.local");
        teacher.setPasswordHash("unused-in-mock-auth");
        teacher = teachers.saveAndFlush(teacher);

        var classroom = new Classroom();
        classroom.setName("Lớp kiểm thử");
        classroom.setGradeLevel(3);
        classroom.setTeacher(teacher);
        classroom = classrooms.saveAndFlush(classroom);

        var assignment = new Assignment();
        assignment.setClassroom(classroom);
        assignment.setTeacher(teacher);
        assignment.setTitle("Phép cộng có nhớ");
        assignment.setOperationType("ADDITION");
        assignment.setMaxScore(10);
        assignment = assignments.saveAndFlush(assignment);

        UUID first = createSubmission(assignment, "PROPOSED_GRADE");
        UUID stale = createSubmission(assignment, "PROCESSING");
        UUID last = createSubmission(assignment, "PROPOSED_GRADE");

        mockMvc.perform(post("/api/v1/teacher/review-queue/bulk")
                        .with(user(teacher.getEmail()).roles("TEACHER"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "action", "APPROVE", "submissionIds", List.of(first, stale, last)))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.succeededIds[0]").value(first.toString()))
                .andExpect(jsonPath("$.succeededIds[1]").value(last.toString()))
                .andExpect(jsonPath("$.failed['" + stale + "']").exists());

        assertEquals("TEACHER_APPROVED", submissions.findById(first).orElseThrow().getStatus());
        assertEquals("PROCESSING", submissions.findById(stale).orElseThrow().getStatus());
        assertEquals("TEACHER_APPROVED", submissions.findById(last).orElseThrow().getStatus());
    }

    private UUID createSubmission(Assignment assignment, String state) {
        var submission = new Submission();
        submission.setAssignment(assignment);
        submission.setStatus(state);
        submission = submissions.saveAndFlush(submission);

        if ("PROPOSED_GRADE".equals(state)) {
            var result = new AnalysisResult();
            result.setSubmission(submission);
            result.setStatus(state);
            result.setGradeProposal(Map.of("suggestedScore", 8, "maxScore", 10));
            analysisResults.saveAndFlush(result);
        }
        return submission.getSubmissionId();
    }
}
