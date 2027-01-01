package com.mathvisionkids.api.submission;

import com.mathvisionkids.api.analysis.AiAnalysisGateway;
import com.mathvisionkids.api.assignment.Assignment;
import com.mathvisionkids.api.assignment.AssignmentRepository;
import com.mathvisionkids.api.classroom.Classroom;
import com.mathvisionkids.api.classroom.ClassroomRepository;
import com.mathvisionkids.api.common.ApiException;
import com.mathvisionkids.api.storage.ObjectStorageService;
import com.mathvisionkids.api.user.Student;
import com.mathvisionkids.api.user.StudentRepository;
import com.mathvisionkids.api.user.Teacher;
import com.mathvisionkids.api.user.TeacherRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;

@SpringBootTest
@ActiveProfiles("test")
class StudentAssignmentSubmissionConcurrencyTest {
    @Autowired private SubmissionService submissionService;
    @Autowired private SubmissionRepository submissions;
    @Autowired private StudentRepository students;
    @Autowired private TeacherRepository teachers;
    @Autowired private ClassroomRepository classrooms;
    @Autowired private AssignmentRepository assignments;
    @Autowired private TransactionTemplate transactions;
    @MockitoBean private ObjectStorageService storage;
    @MockitoBean private AiAnalysisGateway analysis;

    @Test
    void concurrentUploadsShareOneAttemptBudget() throws Exception {
        String email = UUID.randomUUID() + "@student.test";
        UUID assignmentId = transactions.execute(status -> createAssignment(email));
        CountDownLatch firstWrite = new CountDownLatch(1);
        CountDownLatch secondStarted = new CountDownLatch(1);
        CountDownLatch allowStorage = new CountDownLatch(1);
        CountDownLatch storageCalls = new CountDownLatch(2);
        when(storage.store(any(), eq("submissions"))).thenAnswer(invocation -> {
            storageCalls.countDown();
            firstWrite.countDown();
            assertTrue(allowStorage.await(10, TimeUnit.SECONDS));
            return "submissions/" + UUID.randomUUID() + ".jpg";
        });

        try (var pool = Executors.newFixedThreadPool(2)) {
            var first = pool.submit(() -> submit(email, assignmentId));
            try {
                assertTrue(firstWrite.await(10, TimeUnit.SECONDS));
                var second = pool.submit(() -> {
                    secondStarted.countDown();
                    return submit(email, assignmentId);
                });
                assertTrue(secondStarted.await(10, TimeUnit.SECONDS));
                // Before the fix both calls reach storage before either transaction commits.
                // Release the fixture before H2's normal two-second lock timeout.
                storageCalls.await(750, TimeUnit.MILLISECONDS);
                allowStorage.countDown();
                assertEquals("CREATED", first.get(10, TimeUnit.SECONDS));
                assertEquals("MAX_ATTEMPTS_REACHED", second.get(10, TimeUnit.SECONDS));
            } finally {
                allowStorage.countDown();
            }
        }
        assertEquals(1, storageCalls.getCount());
        assertEquals(1, submissions.findByAssignment_AssignmentIdOrderByCreatedAtDesc(assignmentId).size());
    }

    private String submit(String email, UUID assignmentId) {
        var image = new MockMultipartFile("file", "page.jpg", "image/jpeg", new byte[]{1});
        try {
            submissionService.createStudentSubmissionForAssignment(email, assignmentId, image, "GALLERY");
            return "CREATED";
        } catch (ApiException error) {
            return error.getCode();
        }
    }

    private UUID createAssignment(String email) {
        var teacher = new Teacher();
        teacher.setEmail(UUID.randomUUID() + "@teacher.test");
        teacher.setDisplayName("Test Teacher");
        teacher.setRole("TEACHER");
        teacher.setPasswordHash("qa-fixture");
        var student = new Student();
        student.setEmail(email);
        student.setDisplayName("Test Student");
        student.setRole("STUDENT");
        student.setPasswordHash("qa-fixture");
        student.setGradeLevel(3);
        var classroom = new Classroom();
        classroom.setName("Test classroom");
        classroom.setGradeLevel(3);
        classroom.setTeacher(teachers.save(teacher));
        classroom.getStudents().add(students.save(student));
        var assignment = new Assignment();
        assignment.setTitle("Addition homework");
        assignment.setOperationType("ADDITION");
        assignment.setMaxScore(10);
        assignment.setMaxAttempts(1);
        assignment.setTeacher(teacher);
        assignment.setClassroom(classrooms.save(classroom));
        return assignments.save(assignment).getAssignmentId();
    }
}
