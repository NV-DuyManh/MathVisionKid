package com.mathvisionkids.api.lesson;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.mathvisionkids.api.auth.JwtUtil;
import com.mathvisionkids.api.classroom.Classroom;
import com.mathvisionkids.api.classroom.ClassroomRepository;
import com.mathvisionkids.api.user.Student;
import com.mathvisionkids.api.user.Teacher;
import com.mathvisionkids.api.user.User;
import com.mathvisionkids.api.user.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.transaction.annotation.Transactional;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class LessonCatalogIntegrationTest {
    @Autowired MockMvc mockMvc;
    @Autowired ObjectMapper objectMapper;
    @Autowired UserRepository userRepository;
    @Autowired PasswordEncoder passwordEncoder;
    @Autowired JwtUtil jwtUtil;
    @Autowired LessonChapterRepository chapterRepository;
    @Autowired ClassroomRepository classroomRepository;

    private String adminToken;
    private String studentToken;
    private String teacherToken;
    private Teacher teacher;

    @BeforeEach
    void setUp() {
        User admin = new User();
        admin.setEmail("lesson-admin-" + UUID.randomUUID() + "@test.local");
        admin.setPasswordHash(passwordEncoder.encode("Secret123!"));
        admin.setRole("ADMIN");
        admin.setDisplayName("Admin Test");
        admin.setActive(true);
        admin = userRepository.save(admin);
        adminToken = jwtUtil.generateToken(admin.getEmail(), "ADMIN");

        Student student = new Student();
        student.setEmail("lesson-student-" + UUID.randomUUID() + "@test.local");
        student.setPasswordHash(passwordEncoder.encode("Secret123!"));
        student.setRole("STUDENT");
        student.setDisplayName("Student Test");
        student.setGradeLevel(3);
        student.setActive(true);
        student = userRepository.save(student);
        studentToken = jwtUtil.generateToken(student.getEmail(), "STUDENT");

        teacher = new Teacher();
        teacher.setEmail("lesson-teacher-" + UUID.randomUUID() + "@test.local");
        teacher.setPasswordHash(passwordEncoder.encode("Secret123!"));
        teacher.setRole("TEACHER");
        teacher.setDisplayName("Teacher Test");
        teacher.setActive(true);
        teacher = userRepository.save(teacher);
        teacherToken = jwtUtil.generateToken(teacher.getEmail(), "TEACHER");

        if (!chapterRepository.existsById("grade-3-review")) {
            LessonChapter chapter = new LessonChapter();
            chapter.setChapterId("grade-3-review");
            chapter.setGradeLevel(3);
            chapter.setTitle("Ôn tập và bổ sung");
            chapter.setIcon("review");
            chapter.setSortOrder(1);
            chapterRepository.save(chapter);
        }
    }

    @Test
    void draftPublishHideLifecycleAndStudentIsolation() throws Exception {
        // 1. RBAC: Student and Teacher are forbidden from admin lessons endpoints
        mockMvc.perform(get("/api/v1/admin/lessons").header("Authorization", "Bearer " + studentToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/v1/admin/lessons").header("Authorization", "Bearer " + teacherToken))
                .andExpect(status().isForbidden());

        // 2. Create draft lesson
        Map<String, Object> createBody = Map.of(
                "gradeLevel", 3,
                "chapterId", "grade-3-review",
                "sortOrder", 99,
                "title", "Bài kiểm thử cộng nhẩm",
                "explanation", "Cộng các số tròn chục trước rồi cộng hàng đơn vị.",
                "examples", List.of(Map.of("id", "ex-1", "level", "easy", "prompt", "Tính 20 + 15", "answer", "35")),
                "practice", List.of(Map.of("id", "q-1", "prompt", "Tính 40 + 25", "answer", "65", "hint", "40 + 20 + 5"),
                        Map.of("id", "q-2", "prompt", "Tính 20 + 30", "answer", "50"))
        );

        MvcResult createResult = mockMvc.perform(post("/api/v1/admin/lessons")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(createBody)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("DRAFT"))
                .andExpect(jsonPath("$.publishedVersion").value(0))
                .andReturn();

        JsonNode created = objectMapper.readTree(createResult.getResponse().getContentAsString());
        String lessonId = created.get("lessonId").asText();
        long rev1 = created.get("revision").asLong();

        // 3. Draft MUST NOT leak to Student API by direct ID or catalog
        mockMvc.perform(get("/api/v1/student/lessons/" + lessonId)
                        .header("Authorization", "Bearer " + studentToken))
                .andExpect(status().isNotFound());

        // 4. Stale revision update returns 409 LESSON_CONFLICT
        Map<String, Object> staleUpdate = Map.of(
                "gradeLevel", 3,
                "chapterId", "grade-3-review",
                "sortOrder", 99,
                "revision", rev1 + 5,
                "title", "Stale update",
                "explanation", "Text",
                "examples", List.of(),
                "practice", List.of()
        );
        mockMvc.perform(put("/api/v1/admin/lessons/" + lessonId)
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(staleUpdate)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error.code").value("LESSON_CONFLICT"));

        // 5. Publish with operationId; retry with same operationId is idempotent (version stays 1)
        UUID opId = UUID.randomUUID();
        String publishPayload = objectMapper.writeValueAsString(Map.of("revision", rev1, "operationId", opId.toString()));

        MvcResult pub1 = mockMvc.perform(post("/api/v1/admin/lessons/" + lessonId + "/publish")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(publishPayload))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("PUBLISHED"))
                .andExpect(jsonPath("$.publishedVersion").value(1))
                .andReturn();

        MvcResult pubRetry = mockMvc.perform(post("/api/v1/admin/lessons/" + lessonId + "/publish")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(publishPayload))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.publishedVersion").value(1))
                .andReturn();

        long revAfterPub = objectMapper.readTree(pubRetry.getResponse().getContentAsString()).get("revision").asLong();
        assertThat(objectMapper.readTree(pub1.getResponse().getContentAsString()).get("publishedVersion").asInt()).isEqualTo(1);

        // 6. Student now sees the published lesson
        MvcResult originalLesson = mockMvc.perform(get("/api/v1/student/lessons/" + lessonId)
                        .header("Authorization", "Bearer " + studentToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.title").value("Bài kiểm thử cộng nhẩm"))
                .andExpect(jsonPath("$.publishedVersion").value(1))
                .andReturn();
        JsonNode originalPractice = objectMapper.readTree(originalLesson.getResponse().getContentAsString()).get("practice");
        String changedKey = originalPractice.get(0).get("completionKey").asText();
        String unchangedKey = originalPractice.get(1).get("completionKey").asText();
        assertThat(changedKey).matches("[0-9a-f]{64}").isNotEqualTo(unchangedKey);

        LessonChapter newChapter = chapterRepository.findByGradeLevelOrderBySortOrderAsc(5).getFirst();
        Map<String, Object> movedDraft = new HashMap<>(createBody);
        movedDraft.put("gradeLevel", 5);
        movedDraft.put("chapterId", newChapter.getChapterId());
        movedDraft.put("sortOrder", 17);
        movedDraft.put("title", "Bản nháp chuyển khối");
        movedDraft.put("revision", revAfterPub);
        movedDraft.put("practice", List.of(
                Map.of("id", "q-1", "prompt", "Tính 40 + 28", "answer", "68"),
                Map.of("id", "q-2", "prompt", "Tính 20 + 30", "answer", "50", "hint", "Cộng các số tròn chục")));
        MvcResult updated = mockMvc.perform(put("/api/v1/admin/lessons/" + lessonId)
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(movedDraft)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.gradeLevel").value(5))
                .andExpect(jsonPath("$.publishedVersion").value(1))
                .andReturn();

        mockMvc.perform(get("/api/v1/student/lessons/" + lessonId)
                        .header("Authorization", "Bearer " + studentToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.gradeLevel").value(3))
                .andExpect(jsonPath("$.chapterId").value("grade-3-review"))
                .andExpect(jsonPath("$.sortOrder").value(99))
                .andExpect(jsonPath("$.title").value("Bài kiểm thử cộng nhẩm"))
                .andExpect(jsonPath("$.practice[0].completionKey").value(changedKey));
        mockMvc.perform(get("/api/v1/student/lessons").param("gradeLevel", "3")
                        .header("Authorization", "Bearer " + studentToken))
                .andExpect(jsonPath("$.chapters[*].lessons[?(@.lessonId == '%s')]", lessonId).isNotEmpty());
        mockMvc.perform(get("/api/v1/student/lessons").param("gradeLevel", "5")
                        .header("Authorization", "Bearer " + studentToken))
                .andExpect(jsonPath("$.chapters[*].lessons[?(@.lessonId == '%s')]", lessonId).isEmpty());

        long draftRevision = objectMapper.readTree(updated.getResponse().getContentAsString()).get("revision").asLong();
        MvcResult republished = mockMvc.perform(post("/api/v1/admin/lessons/" + lessonId + "/publish")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "revision", draftRevision, "operationId", UUID.randomUUID()))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.publishedVersion").value(2))
                .andReturn();

        mockMvc.perform(get("/api/v1/student/lessons/" + lessonId)
                        .header("Authorization", "Bearer " + studentToken))
                .andExpect(jsonPath("$.gradeLevel").value(5))
                .andExpect(jsonPath("$.chapterId").value(newChapter.getChapterId()))
                .andExpect(jsonPath("$.sortOrder").value(17))
                .andExpect(jsonPath("$.title").value("Bản nháp chuyển khối"))
                .andExpect(jsonPath("$.practice[0].completionKey").value(org.hamcrest.Matchers.not(changedKey)))
                .andExpect(jsonPath("$.practice[1].completionKey").value(unchangedKey));

        long republishedRevision = objectMapper.readTree(republished.getResponse().getContentAsString()).get("revision").asLong();

        // 7. Hide lesson -> removed from student access
        mockMvc.perform(post("/api/v1/admin/lessons/" + lessonId + "/hide")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("revision", republishedRevision))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("HIDDEN"));

        mockMvc.perform(get("/api/v1/student/lessons/" + lessonId)
                        .header("Authorization", "Bearer " + studentToken))
                .andExpect(status().isNotFound());
    }

    @Test
    void adminClassesSupportsFullDatasetFiltering() throws Exception {
        Classroom c1 = new Classroom();
        c1.setName("Lớp 3A Kiểm Thử");
        c1.setGradeLevel(3);
        c1.setAcademicYear("2026-2027");
        c1.setTeacher(teacher);
        classroomRepository.save(c1);

        Classroom c2 = new Classroom();
        c2.setName("Lớp 4B Kiểm Thử");
        c2.setGradeLevel(4);
        c2.setAcademicYear("2025-2026");
        c2.setTeacher(teacher);
        classroomRepository.save(c2);

        mockMvc.perform(get("/api/v1/admin/classes")
                        .param("query", "3A Kiểm Thử")
                        .param("gradeLevel", "3")
                        .param("academicYear", "2026-2027")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.content[0].name").value("Lớp 3A Kiểm Thử"));
    }
}
