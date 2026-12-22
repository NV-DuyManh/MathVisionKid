package com.mathvisionkids.api.dashboard;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.mathvisionkids.api.admin.AdminService;
import com.mathvisionkids.api.admin.dto.CreateUserRequest;
import com.mathvisionkids.api.analysis.AnalysisResult;
import com.mathvisionkids.api.analysis.AnalysisResultRepository;
import com.mathvisionkids.api.assignment.Assignment;
import com.mathvisionkids.api.assignment.AssignmentRepository;
import com.mathvisionkids.api.batch.Batch;
import com.mathvisionkids.api.batch.BatchRepository;
import com.mathvisionkids.api.classroom.Classroom;
import com.mathvisionkids.api.classroom.ClassroomRepository;
import com.mathvisionkids.api.submission.Submission;
import com.mathvisionkids.api.submission.SubmissionRepository;
import com.mathvisionkids.api.user.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.hamcrest.Matchers.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
public class TeacherDay1AuthAndDashboardTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private AdminService adminService;
    @Autowired private UserRepository userRepository;
    @Autowired private TeacherRepository teacherRepository;
    @Autowired private StudentRepository studentRepository;
    @Autowired private ClassroomRepository classroomRepository;
    @Autowired private AssignmentRepository assignmentRepository;
    @Autowired private BatchRepository batchRepository;
    @Autowired private SubmissionRepository submissionRepository;
    @Autowired private AnalysisResultRepository analysisResultRepository;
    @Autowired private PasswordEncoder passwordEncoder;

    private User adminUser;
    private Teacher teacherA;
    private Teacher teacherB;
    private Student studentA;
    private Classroom classA;
    private Classroom classB;

    @BeforeEach
    void setup() {
        adminUser = new User();
        adminUser.setEmail("day1-admin-" + UUID.randomUUID() + "@test.local");
        adminUser.setPasswordHash(passwordEncoder.encode("AdminPass1!"));
        adminUser.setRole("ADMIN");
        adminUser.setDisplayName("Day1 Admin");
        adminUser.setActive(true);
        adminUser = userRepository.save(adminUser);

        teacherA = new Teacher();
        teacherA.setEmail("day1-teachera@test.local");
        teacherA.setPasswordHash(passwordEncoder.encode("TeachPass1!"));
        teacherA.setRole("TEACHER");
        teacherA.setDisplayName("Co Giao A");
        teacherA.setActive(true);
        teacherA = teacherRepository.save(teacherA);

        teacherB = new Teacher();
        teacherB.setEmail("day1-teacherb@test.local");
        teacherB.setPasswordHash(passwordEncoder.encode("TeachPass2!"));
        teacherB.setRole("TEACHER");
        teacherB.setDisplayName("Co Giao B");
        teacherB.setActive(true);
        teacherB = teacherRepository.save(teacherB);

        studentA = new Student();
        studentA.setEmail("day1-studenta-" + UUID.randomUUID() + "@test.local");
        studentA.setPasswordHash(passwordEncoder.encode("StudPass1!"));
        studentA.setRole("STUDENT");
        studentA.setGradeLevel(3);
        studentA.setDisplayName("Hoc Sinh A");
        studentA.setActive(true);
        studentA = studentRepository.save(studentA);

        classA = new Classroom();
        classA.setName("3A1");
        classA.setGradeLevel(3);
        classA.setAcademicYear("2026-2027");
        classA.setTeacher(teacherA);
        classA.getStudents().add(studentA);
        classA = classroomRepository.save(classA);

        classB = new Classroom();
        classB.setName("4B1");
        classB.setGradeLevel(4);
        classB.setAcademicYear("2026-2027");
        classB.setTeacher(teacherB);
        classB = classroomRepository.save(classB);
    }

    @Test
    void adminCreatedTeacherRequiresFirstLoginPasswordChangeAndCanChangeIt() throws Exception {
        CreateUserRequest req = new CreateUserRequest();
        req.setEmail("new.teacher." + UUID.randomUUID() + "@test.local");
        req.setDisplayName("Giao Vien Moi");
        req.setRole("TEACHER");
        req.setInitialPassword("TempPass123!");

        var created = adminService.createUser(req, adminUser.getEmail());
        Teacher saved = teacherRepository.findByEmail(created.getEmail()).orElseThrow();
        assertTrue(saved.isMustChangePassword());

        // Login with web teacher client
        var loginRes = mockMvc.perform(post("/api/v1/auth/login")
                        .secure(true)
                        .header("X-MathVision-Web", "teacher")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", created.getEmail(),
                                "password", "TempPass123!"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.sessionId").isString())
                .andReturn();

        var cookie = loginRes.getResponse().getCookie("__Host-mvk_teacher_session");
        String sessionId = objectMapper.readTree(loginRes.getResponse().getContentAsString()).get("sessionId").asText();
        assertNotNull(cookie);

        mockMvc.perform(get("/api/v1/teacher/me")
                        .secure(true)
                        .cookie(cookie)
                        .header("X-MathVision-Web", "teacher")
                        .header("X-MathVision-Session", sessionId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.email").value(created.getEmail()))
                .andExpect(jsonPath("$.mustChangePassword").value(true))
                .andExpect(jsonPath("$.assignedClassesCount").value(0));

        // Change password
        mockMvc.perform(post("/api/v1/teacher/me/change-password")
                        .secure(true)
                        .cookie(cookie)
                        .header("X-MathVision-Web", "teacher")
                        .header("X-MathVision-Session", sessionId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "currentPassword", "TempPass123!",
                                "newPassword", "NewSecurePass456!"
                        ))))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/v1/teacher/me")
                        .secure(true)
                        .cookie(cookie)
                        .header("X-MathVision-Web", "teacher")
                        .header("X-MathVision-Session", sessionId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.mustChangePassword").value(false));
    }

    @Test
    void studentLoginOnTeacherPortalIsRejectedWithRoleHint() throws Exception {
        mockMvc.perform(post("/api/v1/auth/login")
                        .header("X-MathVision-Web", "teacher")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", studentA.getEmail(),
                                "password", "StudPass1!"
                        ))))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error.code").value("FORBIDDEN"))
                .andExpect(jsonPath("$.error.details.actualRole").value("STUDENT"));
    }

    @Test
    void repeatedFailedLoginsLockAccountTemporarily() throws Exception {
        for (int i = 0; i < 4; i++) {
            mockMvc.perform(post("/api/v1/auth/login")
                            .header("X-MathVision-Web", "teacher")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(Map.of(
                                    "email", teacherA.getEmail(),
                                    "password", "WrongPass!"
                            ))))
                    .andExpect(status().isUnauthorized());
        }

        // 5th failure triggers temporary lockout (429)
        mockMvc.perform(post("/api/v1/auth/login")
                        .header("X-MathVision-Web", "teacher")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", teacherA.getEmail(),
                                "password", "WrongPass!"
                        ))))
                .andExpect(status().isTooManyRequests())
                .andExpect(jsonPath("$.error.code").value("ACCOUNT_LOCKED"));

        // Even right password is blocked while locked
        mockMvc.perform(post("/api/v1/auth/login")
                        .header("X-MathVision-Web", "teacher")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", teacherA.getEmail(),
                                "password", "TeachPass1!"
                        ))))
                .andExpect(status().isTooManyRequests())
                .andExpect(jsonPath("$.error.code").value("ACCOUNT_LOCKED"));
    }

    @Test
    @WithMockUser(username = "day1-teachera@test.local", roles = "TEACHER")
    void dashboardFiltersByClassAndRangeWithRealDataAndBlocksOtherTeacherClass() throws Exception {
        Assignment a1 = new Assignment();
        a1.setClassroom(classA);
        a1.setTeacher(teacherA);
        a1.setTitle("Cong co nho pham vi 100");
        a1.setOperationType("ADDITION");
        a1.setMaxScore(10);
        a1.setStatus("ACTIVE");
        a1 = assignmentRepository.save(a1);

        Batch b1 = new Batch();
        b1.setAssignment(a1);
        b1.setTeacher(teacherA);
        b1.setStatus("COMPLETED");
        b1.setTotalCount(1);
        b1 = batchRepository.save(b1);

        Submission s1 = new Submission();
        s1.setAssignment(a1);
        s1.setBatch(b1);
        s1.setStudent(studentA);
        s1.setStatus("REVIEW_REQUIRED");
        s1.setCreatedAt(Instant.now().minus(10, ChronoUnit.MINUTES));
        s1 = submissionRepository.save(s1);

        AnalysisResult ar = new AnalysisResult();
        ar.setSubmission(s1);
        ar.setStatus("DONE");
        ar.setValidation(Map.of("isValid", false, "diagnosisState", "INVALID"));
        ar.setEvidence(Map.of("items", List.of(Map.of("description", "Quen cong so nho hang chuc", "placeValue", "Hang chuc"))));
        analysisResultRepository.save(ar);

        mockMvc.perform(get("/api/v1/teacher/dashboard")
                        .param("classId", classA.getClassId().toString())
                        .param("range", "7d"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.hasAnyData").value(true))
                .andExpect(jsonPath("$.activeStudents").value(1))
                .andExpect(jsonPath("$.pendingReview").value(1))
                .andExpect(jsonPath("$.openAssignments").value(1))
                .andExpect(jsonPath("$.needsAttentionCount").value(1))
                .andExpect(jsonPath("$.commonErrors[0].label").value("Quen cong so nho hang chuc"))
                .andExpect(jsonPath("$.attentionStudents[0].studentName").value("Hoc Sinh A"))
                .andExpect(jsonPath("$.supportedScope.operations[0]").value("ADDITION"))
                .andExpect(jsonPath("$.supportedScope.maxDigits").value(6));

        // Teacher A cannot query Teacher B's classId
        mockMvc.perform(get("/api/v1/teacher/dashboard")
                        .param("classId", classB.getClassId().toString()))
                .andExpect(status().isForbidden());
    }
}
