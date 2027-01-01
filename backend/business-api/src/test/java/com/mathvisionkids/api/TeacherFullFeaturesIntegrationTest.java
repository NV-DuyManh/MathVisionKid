package com.mathvisionkids.api;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.mathvisionkids.api.analysis.AnalysisResult;
import com.mathvisionkids.api.analysis.AnalysisResultRepository;
import com.mathvisionkids.api.audit.AuditEventRepository;
import com.mathvisionkids.api.auth.RefreshToken;
import com.mathvisionkids.api.auth.RefreshTokenRepository;
import com.mathvisionkids.api.batch.Batch;
import com.mathvisionkids.api.batch.BatchRepository;
import com.mathvisionkids.api.classroom.Classroom;
import com.mathvisionkids.api.classroom.ClassroomRepository;
import com.mathvisionkids.api.assignment.Assignment;
import com.mathvisionkids.api.assignment.AssignmentRepository;
import com.mathvisionkids.api.lesson.LessonCatalogSeeder;
import com.mathvisionkids.api.storage.ObjectStorageService;
import com.mathvisionkids.api.analysis.AiAnalysisGateway;
import com.mathvisionkids.api.submission.Submission;
import com.mathvisionkids.api.submission.SubmissionRepository;
import com.mathvisionkids.api.user.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.*;

import static org.hamcrest.Matchers.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
public class TeacherFullFeaturesIntegrationTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private TeacherRepository teacherRepository;
    @Autowired private StudentRepository studentRepository;
    @Autowired private ClassroomRepository classroomRepository;
    @Autowired private AssignmentRepository assignmentRepository;
    @Autowired private BatchRepository batchRepository;
    @Autowired private SubmissionRepository submissionRepository;
    @Autowired private AnalysisResultRepository analysisResultRepository;
    @Autowired private AuditEventRepository auditEventRepository;
    @Autowired private RefreshTokenRepository refreshTokenRepository;
    @Autowired private LessonCatalogSeeder lessonCatalogSeeder;
    @Autowired private PasswordEncoder passwordEncoder;

    @MockBean private ObjectStorageService objectStorageService;
    @MockBean private AiAnalysisGateway aiAnalysisGateway;

    private Teacher teacherA;
    private Teacher teacherB;
    private Student studentA;
    private Student studentB;

    @BeforeEach
    void setup() throws Exception {
        lessonCatalogSeeder.run(null);

        teacherA = new Teacher();
        teacherA.setEmail("full-teachera@test.local");
        teacherA.setPasswordHash(passwordEncoder.encode("Pass123!"));
        teacherA.setRole("TEACHER");
        teacherA.setDisplayName("Cô Giáo An");
        teacherA.setActive(true);
        teacherA = teacherRepository.save(teacherA);

        teacherB = new Teacher();
        teacherB.setEmail("full-teacherb@test.local");
        teacherB.setPasswordHash(passwordEncoder.encode("Pass123!"));
        teacherB.setRole("TEACHER");
        teacherB.setDisplayName("Cô Giáo Bình");
        teacherB.setActive(true);
        teacherB = teacherRepository.save(teacherB);

        studentA = new Student();
        studentA.setEmail("full-stua@test.local");
        studentA.setPasswordHash(passwordEncoder.encode("Pass123!"));
        studentA.setRole("STUDENT");
        studentA.setDisplayName("Em Học Sinh A");
        studentA.setGradeLevel(3);
        studentA.setActive(true);
        studentA = studentRepository.save(studentA);

        studentB = new Student();
        studentB.setEmail("full-stub@test.local");
        studentB.setPasswordHash(passwordEncoder.encode("Pass123!"));
        studentB.setRole("STUDENT");
        studentB.setDisplayName("Em Học Sinh B");
        studentB.setGradeLevel(3);
        studentB.setActive(true);
        studentB = studentRepository.save(studentB);
    }

    @Test
    void creationRequestIdReplaysOnlyTheSameAssignmentIntent() throws Exception {
        Classroom classroom = new Classroom();
        classroom.setName("Lớp kiểm thử giao bài");
        classroom.setGradeLevel(3);
        classroom.setTeacher(teacherA);
        classroom.getStudents().add(studentA);
        classroom.getStudents().add(studentB);
        classroom = classroomRepository.saveAndFlush(classroom);

        Map<String, Object> request = new HashMap<>(Map.of(
                "creationRequestId", UUID.randomUUID(),
                "classId", classroom.getClassId(),
                "title", "Phép cộng có nhớ",
                "operationType", "ADDITION",
                "maxScore", 10,
                "dueAt", Instant.now().plusSeconds(3600).truncatedTo(java.time.temporal.ChronoUnit.SECONDS),
                "targetMode", "SELECTED_STUDENTS",
                "targetStudentIds", List.of(studentA.getId())
        ));
        var created = mockMvc.perform(post("/api/v1/teacher/assignments")
                        .with(user(teacherA.getEmail()).roles("TEACHER"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isCreated()).andReturn();
        String returnedId = objectMapper.readTree(created.getResponse().getContentAsString()).get("assignmentId").asText();

        mockMvc.perform(post("/api/v1/teacher/assignments")
                        .with(user(teacherA.getEmail()).roles("TEACHER"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.assignmentId").value(returnedId));

        Map<String, Object> changedDueAt = new HashMap<>(request);
        changedDueAt.put("dueAt", ((Instant)request.get("dueAt")).plusSeconds(120));
        Map<String, Object> changedRecipient = new HashMap<>(request);
        changedRecipient.put("targetStudentIds", List.of(studentB.getId()));
        for (Map<String, Object> changed : List.of(changedRecipient, changedDueAt)) {
            mockMvc.perform(post("/api/v1/teacher/assignments")
                            .with(user(teacherA.getEmail()).roles("TEACHER"))
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(changed)))
                    .andExpect(status().isConflict());
        }
    }

    @Test
    void day2ClassCrudJoinRequestCsvImportNotesAndIsolation() throws Exception {
        // Teacher A creates a class
        MvcResult createRes = mockMvc.perform(post("/api/v1/teacher/classes")
                        .with(user(teacherA.getEmail()).roles("TEACHER"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"Lớp 3A1","gradeLevel":3,"academicYear":"2025-2026","description":"Lớp thử nghiệm"}
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.name").value("Lớp 3A1"))
                .andExpect(jsonPath("$.joinCode", not(blankOrNullString())))
                .andReturn();

        JsonNode clsJson = objectMapper.readTree(createRes.getResponse().getContentAsString());
        String classId = clsJson.get("classId").asText();
        String joinCode = clsJson.get("joinCode").asText();

        // Student A requests to join using joinCode
        MvcResult joinRes = mockMvc.perform(post("/api/v1/student/classes/join")
                        .with(user(studentA.getEmail()).roles("STUDENT"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"joinCode\":\"" + joinCode + "\",\"note\":\"Em xin vào lớp ạ\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("PENDING"))
                .andReturn();
        String reqId = objectMapper.readTree(joinRes.getResponse().getContentAsString()).get("requestId").asText();

        // Teacher B cannot access Teacher A's class or approve its join request
        mockMvc.perform(get("/api/v1/teacher/classes/" + classId)
                        .with(user(teacherB.getEmail()).roles("TEACHER")))
                .andExpect(status().isForbidden());
        mockMvc.perform(post("/api/v1/teacher/classes/" + classId + "/join-requests/" + reqId + "/approve")
                        .with(user(teacherB.getEmail()).roles("TEACHER")))
                .andExpect(status().isForbidden());

        // Teacher A approves Student A
        mockMvc.perform(post("/api/v1/teacher/classes/" + classId + "/join-requests/" + reqId + "/approve")
                        .with(user(teacherA.getEmail()).roles("TEACHER")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("APPROVED"));

        // Teacher A previews CSV import (1 valid Student B, 1 bad email, 1 existing Student A)
        String csvPayload = "email\n" + studentB.getEmail() + "\nnot-an-email\n" + studentA.getEmail();
        mockMvc.perform(post("/api/v1/teacher/classes/" + classId + "/import-students")
                        .with(user(teacherA.getEmail()).roles("TEACHER"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("csvText", csvPayload, "dryRun", true))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.readyCount").value(1))
                .andExpect(jsonPath("$.skippedCount").value(1))
                .andExpect(jsonPath("$.errorCount").value(1));

        // Commit CSV import
        mockMvc.perform(post("/api/v1/teacher/classes/" + classId + "/import-students")
                        .with(user(teacherA.getEmail()).roles("TEACHER"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("csvText", csvPayload, "dryRun", false))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.committedCount").value(1));

        // Teacher A adds private note for Student A; Teacher B gets 403
        mockMvc.perform(post("/api/v1/teacher/students/" + studentA.getId() + "/notes")
                        .with(user(teacherA.getEmail()).roles("TEACHER"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"content\":\"Em làm bài cộng có nhớ rất tiến bộ\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.content").value("Em làm bài cộng có nhớ rất tiến bộ"));

        mockMvc.perform(get("/api/v1/teacher/students/" + studentA.getId())
                        .with(user(teacherB.getEmail()).roles("TEACHER")))
                .andExpect(status().isForbidden());
    }

    @Test
    void day3ReviewQueueRecomputeTokensUndoAndOptimisticLock409() throws Exception {
        Classroom c = new Classroom();
        c.setName("Lớp 3B");
        c.setGradeLevel(3);
        c.setTeacher(teacherA);
        c.getStudents().add(studentA);
        c = classroomRepository.save(c);

        Assignment assign = new Assignment();
        assign.setClassroom(c);
        assign.setTeacher(teacherA);
        assign.setTitle("Cộng có nhớ");
        assign.setOperationType("ADDITION");
        assign.setMaxScore(10);
        assign = assignmentRepository.save(assign);

        Batch batch = new Batch();
        batch.setAssignment(assign);
        batch.setTeacher(teacherA);
        batch.setStatus("COMPLETED");
        batch.setTotalCount(1);
        batch.setProcessedCount(1);
        batch.setReviewRequiredCount(1);
        batch = batchRepository.save(batch);

        Submission sub = new Submission();
        sub.setStudent(studentA);
        sub.setAssignment(assign);
        sub.setBatch(batch);
        sub.setStatus("REVIEW_REQUIRED");
        sub = submissionRepository.saveAndFlush(sub);

        AnalysisResult ar = new AnalysisResult();
        ar.setSubmission(sub);
        ar.setStatus("REVIEW_REQUIRED");
        ar.setRecognizedExercise(Map.of(
                "expression", "25 + 17 = 43",
                "tokens", List.of(
                        Map.of("tokenId", "t1", "tokenClass", "digit", "value", "2", "row", 0, "column", 1),
                        Map.of("tokenId", "t2", "tokenClass", "digit", "value", "5", "row", 0, "column", 0),
                        Map.of("tokenId", "op", "tokenClass", "operator", "value", "+", "row", 1, "column", 2),
                        Map.of("tokenId", "t3", "tokenClass", "digit", "value", "1", "row", 1, "column", 1),
                        Map.of("tokenId", "t4", "tokenClass", "digit", "value", "7", "row", 1, "column", 0),
                        Map.of("tokenId", "t5", "tokenClass", "digit", "value", "4", "row", 2, "column", 1),
                        Map.of("tokenId", "t6", "tokenClass", "digit", "value", "3", "row", 2, "column", 0)
                )
        ));
        ar.setValidation(Map.of("isValid", false, "diagnosisState", "INVALID"));
        ar.setGradeProposal(Map.of("suggestedScore", 5, "maxScore", 10));
        analysisResultRepository.save(ar);

        // Global review queue lists it
        mockMvc.perform(get("/api/v1/teacher/review-queue")
                        .with(user(teacherA.getEmail()).roles("TEACHER")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalPending", greaterThanOrEqualTo(1)))
                .andExpect(jsonPath("$.items[?(@.submissionId=='" + sub.getSubmissionId() + "')]").exists());

        // Preview digit correction t6: 3 -> 2 so 25 + 17 = 42 passes validator
        mockMvc.perform(post("/api/v1/teacher/submissions/" + sub.getSubmissionId() + "/recompute-tokens")
                        .with(user(teacherA.getEmail()).roles("TEACHER"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "version", sub.getVersion(),
                                "commit", true,
                                "corrections", List.of(Map.of("tokenId", "t6", "value", "2")),
                                "teacherComment", "OCR nhận nhầm số 2 thành 3"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.committed").value(true))
                .andExpect(jsonPath("$.afterValidation.isValid").value(true));

        // Stale version fails with 409 Conflict
        mockMvc.perform(post("/api/v1/teacher/submissions/" + sub.getSubmissionId() + "/request-retake")
                        .with(user(teacherA.getEmail()).roles("TEACHER"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"version\":0,\"reason\":\"Ảnh mờ\"}"))
                .andExpect(status().isConflict());

        // Current version request-retake succeeds, and undo restores
        Submission refreshed = submissionRepository.findById(sub.getSubmissionId()).orElseThrow();
        mockMvc.perform(post("/api/v1/teacher/submissions/" + sub.getSubmissionId() + "/request-retake")
                        .with(user(teacherA.getEmail()).roles("TEACHER"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"version\":" + refreshed.getVersion() + ",\"reason\":\"Chụp rõ hơn\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("NEEDS_RETAKE"))
                .andExpect(jsonPath("$.canUndo").value(true));

        mockMvc.perform(post("/api/v1/teacher/submissions/" + sub.getSubmissionId() + "/undo")
                        .with(user(teacherA.getEmail()).roles("TEACHER")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.canUndo").value(false));
    }

    @Test
    void day4QuizzesGeneratorStudentClosedLoopAndLibrary() throws Exception {
        Classroom c = new Classroom();
        c.setName("Lớp 3C");
        c.setGradeLevel(3);
        c.setTeacher(teacherA);
        c.getStudents().add(studentA);
        c = classroomRepository.save(c);

        // Server exact question generator
        MvcResult genRes = mockMvc.perform(post("/api/v1/teacher/quizzes/generate-questions")
                        .with(user(teacherA.getEmail()).roles("TEACHER"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"operationType":"MIXED","difficulty":"MEDIUM","gradeLevel":3,"count":4,"questionType":"MCQ"}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(4)))
                .andReturn();
        JsonNode genQuestions = objectMapper.readTree(genRes.getResponse().getContentAsString());
        for (JsonNode q : genQuestions) {
            int a = q.get("operandA").asInt();
            int b = q.get("operandB").asInt();
            String sym = q.get("operatorSymbol").asText();
            int expected = "+".equals(sym) ? (a + b) : (a - b);
            assertEquals(String.valueOf(expected), q.get("correctAnswer").asText());
        }

        // Create and open quiz
        MvcResult qzRes = mockMvc.perform(post("/api/v1/teacher/quizzes")
                        .with(user(teacherA.getEmail()).roles("TEACHER"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "classId", c.getClassId(),
                                "title", "Quiz giữa tuần",
                                "gradeLevel", 3,
                                "status", "OPEN",
                                "questions", objectMapper.convertValue(genQuestions, List.class)
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.quiz.status").value("OPEN"))
                .andReturn();
        String quizId = objectMapper.readTree(qzRes.getResponse().getContentAsString()).at("/quiz/quizId").asText();

        // Dashboard reflects open quiz
        mockMvc.perform(get("/api/v1/teacher/dashboard?range=today")
                        .with(user(teacherA.getEmail()).roles("TEACHER")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.openQuizList[?(@.quizId=='" + quizId + "')]").exists());

        // Student sees open quiz (answers hidden) and submits exact answers
        MvcResult playRes = mockMvc.perform(get("/api/v1/student/teacher-quizzes/" + quizId)
                        .with(user(studentA.getEmail()).roles("STUDENT")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.questions[0].correctAnswer").doesNotExist())
                .andReturn();
        JsonNode playJson = objectMapper.readTree(playRes.getResponse().getContentAsString());
        Map<String, String> answers = new LinkedHashMap<>();
        int idx = 0;
        for (JsonNode pq : playJson.get("questions")) {
            answers.put(pq.get("questionId").asText(), genQuestions.get(idx++).get("correctAnswer").asText());
        }

        mockMvc.perform(post("/api/v1/student/teacher-quizzes/" + quizId + "/submit")
                        .with(user(studentA.getEmail()).roles("STUDENT"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("answers", answers))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.correctCount").value(4))
                .andExpect(jsonPath("$.score").value(4));

        // Teacher analytics shows 1 attempt & 100% correctness
        mockMvc.perform(get("/api/v1/teacher/quizzes/" + quizId + "/analytics")
                        .with(user(teacherA.getEmail()).roles("TEACHER")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.attemptCount").value(1))
                .andExpect(jsonPath("$.questions[0].correctRatePercent").value(100.0));

        mockMvc.perform(put("/api/v1/teacher/quizzes/" + quizId)
                        .with(user(teacherA.getEmail()).roles("TEACHER"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "classId", c.getClassId(),
                                "title", "Quiz giữa tuần - cập nhật tiêu đề",
                                "gradeLevel", 3,
                                "status", "OPEN",
                                "questions", objectMapper.convertValue(genQuestions, List.class)
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.quiz.title").value("Quiz giữa tuần - cập nhật tiêu đề"))
                .andExpect(jsonPath("$.questions[0].questionId").value(playJson.at("/questions/0/questionId").asText()));
        mockMvc.perform(get("/api/v1/teacher/quizzes/" + quizId + "/analytics")
                        .with(user(teacherA.getEmail()).roles("TEACHER")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.attemptCount").value(1))
                .andExpect(jsonPath("$.questions[0].correctRatePercent").value(100.0));

        @SuppressWarnings("unchecked")
        List<Map<String, Object>> revisedQuestions = objectMapper.convertValue(genQuestions, List.class);
        revisedQuestions.getFirst().put("prompt", "Câu hỏi đã thay đổi");
        mockMvc.perform(put("/api/v1/teacher/quizzes/" + quizId)
                        .with(user(teacherA.getEmail()).roles("TEACHER"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "classId", c.getClassId(),
                                "title", "Quiz giữa tuần - cập nhật tiêu đề",
                                "gradeLevel", 3,
                                "status", "OPEN",
                                "questions", revisedQuestions
                        ))))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error.code").value("QUIZ_QUESTIONS_LOCKED"));

        // Student assignment upload closed loop
        MvcResult aRes = mockMvc.perform(post("/api/v1/teacher/assignments")
                        .with(user(teacherA.getEmail()).roles("TEACHER"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "classId", c.getClassId(),
                                "title", "Bài tập cuối tuần",
                                "operationType", "ADDITION",
                                "maxScore", 10
                        ))))
                .andExpect(status().isCreated())
                .andReturn();
        String assignId = objectMapper.readTree(aRes.getResponse().getContentAsString()).get("assignmentId").asText();

        org.mockito.Mockito.when(objectStorageService.store(org.mockito.ArgumentMatchers.any(), org.mockito.ArgumentMatchers.anyString()))
                .thenReturn("submissions/test.jpg");
        MockMultipartFile file = new MockMultipartFile("file", "hw.jpg", "image/jpeg", "fake-jpg-bytes".getBytes());
        mockMvc.perform(multipart("/api/v1/student/assignments/" + assignId + "/submissions")
                        .file(file)
                        .with(user(studentA.getEmail()).roles("STUDENT")))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.submissionId").exists());

        // Lesson library reads seeded DB lessons
        mockMvc.perform(get("/api/v1/teacher/library?gradeLevel=3")
                        .with(user(teacherA.getEmail()).roles("TEACHER")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.lessons", hasSize(greaterThan(0))));
    }

    @Test
    void day5ReportsExportAuditAnnouncementsAndSessions() throws Exception {
        Classroom c = new Classroom();
        c.setName("Lớp 3D");
        c.setGradeLevel(3);
        c.setTeacher(teacherA);
        c.getStudents().add(studentA);
        c = classroomRepository.save(c);

        // One-way announcement sent by Teacher A is visible to Student A
        mockMvc.perform(post("/api/v1/teacher/announcements")
                        .with(user(teacherA.getEmail()).roles("TEACHER"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "classId", c.getClassId(),
                                "title", "Dặn dò ôn tập",
                                "content", "Các em ôn lại bảng cộng có nhớ nhé."
                        ))))
                .andExpect(status().isCreated());

        mockMvc.perform(get("/api/v1/student/classes")
                        .with(user(studentA.getEmail()).roles("STUDENT")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.announcements[0].title").value("Dặn dò ôn tập"));

        // Reports CSV export succeeds & writes audit log
        mockMvc.perform(get("/api/v1/teacher/reports/export.csv")
                        .with(user(teacherA.getEmail()).roles("TEACHER")))
                .andExpect(status().isOk())
                .andExpect(header().string("Content-Type", containsString("text/csv")));

        assertTrue(auditEventRepository.findAll().stream()
                .anyMatch(e -> "TEACHER_REPORT_CSV_EXPORTED".equals(e.getEventType())));

        // Sessions list & revoke
        RefreshToken tok = new RefreshToken();
        tok.setUser(teacherA);
        tok.setTokenHash("web:test-hash-" + UUID.randomUUID());
        tok.setExpiryDate(Instant.now().plusSeconds(3600));
        tok = refreshTokenRepository.save(tok);

        mockMvc.perform(get("/api/v1/teacher/me/sessions")
                        .with(user(teacherA.getEmail()).roles("TEACHER")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(greaterThanOrEqualTo(1))));

        mockMvc.perform(post("/api/v1/teacher/me/sessions/" + tok.getTokenId() + "/revoke")
                        .with(user(teacherA.getEmail()).roles("TEACHER")))
                .andExpect(status().isNoContent());

        assertTrue(refreshTokenRepository.findById(tok.getTokenId()).orElseThrow().isRevoked());
    }

    @Test
    void securityAndEdgeCaseGuardsBlockDraftQuizExpiredQuizScheduledAssignmentAndCrossTeacherAnnouncements() throws Exception {
        Classroom cls = new Classroom();
        cls.setName("=CMD() Lớp 3E");
        cls.setGradeLevel(3);
        cls.setTeacher(teacherA);
        cls.getStudents().add(studentA);
        cls = classroomRepository.save(cls);

        // Teacher B gets 403 when listing announcements scoped to Teacher A's classroom
        mockMvc.perform(get("/api/v1/teacher/announcements?classId=" + cls.getClassId())
                        .with(user(teacherB.getEmail()).roles("TEACHER")))
                .andExpect(status().isForbidden());

        // CSV export neutralizes leading '=' formula injection characters
        MvcResult csvRes = mockMvc.perform(get("/api/v1/teacher/reports/export.csv?classId=" + cls.getClassId())
                        .with(user(teacherA.getEmail()).roles("TEACHER")))
                .andExpect(status().isOk())
                .andReturn();
        assertTrue(csvRes.getResponse().getContentAsString().contains("\"'=CMD() Lớp 3E\""));

        // Draft quiz cannot be read or submitted by student
        MvcResult draftQuizRes = mockMvc.perform(post("/api/v1/teacher/quizzes")
                        .with(user(teacherA.getEmail()).roles("TEACHER"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "classId", cls.getClassId(),
                                "title", "Quiz Nháp",
                                "gradeLevel", 3,
                                "status", "DRAFT",
                                "questions", List.of(Map.of(
                                        "questionType", "NUMERIC",
                                        "prompt", "2 + 3 = ?",
                                        "correctAnswer", "5",
                                        "points", 1
                                ))
                        ))))
                .andExpect(status().isCreated())
                .andReturn();
        String draftQuizId = objectMapper.readTree(draftQuizRes.getResponse().getContentAsString())
                .get("quiz").get("quizId").asText();

        mockMvc.perform(get("/api/v1/student/teacher-quizzes/" + draftQuizId)
                        .with(user(studentA.getEmail()).roles("STUDENT")))
                .andExpect(status().isConflict());

        // Open quiz with explicit null answer value does not NPE
        mockMvc.perform(post("/api/v1/teacher/quizzes/" + draftQuizId + "/open")
                        .with(user(teacherA.getEmail()).roles("TEACHER")))
                .andExpect(status().isOk());

        String questionId = objectMapper.readTree(draftQuizRes.getResponse().getContentAsString())
                .get("questions").get(0).get("questionId").asText();
        Map<String, Object> nullAnswerPayload = new LinkedHashMap<>();
        Map<String, String> answers = new LinkedHashMap<>();
        answers.put(questionId, null);
        nullAnswerPayload.put("answers", answers);
        mockMvc.perform(post("/api/v1/student/teacher-quizzes/" + draftQuizId + "/submit")
                        .with(user(studentA.getEmail()).roles("STUDENT"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(nullAnswerPayload)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.score").value(0));

        // Future scheduled assignment blocks early student submission
        MvcResult schedAssignRes = mockMvc.perform(post("/api/v1/teacher/assignments")
                        .with(user(teacherA.getEmail()).roles("TEACHER"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "classId", cls.getClassId(),
                                "title", "Bài hẹn giờ",
                                "operationType", "ADDITION",
                                "maxScore", 10,
                                "scheduledAt", Instant.now().plusSeconds(3600).toString()
                        ))))
                .andExpect(status().isCreated())
                .andReturn();
        String schedAssignId = objectMapper.readTree(schedAssignRes.getResponse().getContentAsString())
                .get("assignmentId").asText();
        MockMultipartFile file = new MockMultipartFile("file", "hw.jpg", "image/jpeg", "fake-jpg-bytes".getBytes());
        mockMvc.perform(multipart("/api/v1/student/assignments/" + schedAssignId + "/submissions")
                        .file(file)
                        .with(user(studentA.getEmail()).roles("STUDENT")))
                .andExpect(status().isConflict());
    }
}
