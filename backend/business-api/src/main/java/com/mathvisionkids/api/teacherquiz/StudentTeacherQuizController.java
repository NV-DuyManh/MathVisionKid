package com.mathvisionkids.api.teacherquiz;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.security.Principal;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/student/teacher-quizzes")
@Tag(name = "Student Teacher Quizzes", description = "Học sinh xem và làm quiz do giáo viên mở trong lớp")
public class StudentTeacherQuizController {

    private final TeacherQuizService quizService;

    public StudentTeacherQuizController(TeacherQuizService quizService) {
        this.quizService = quizService;
    }

    @GetMapping
    @Operation(summary = "Danh sách quiz đang mở từ các lớp học sinh theo học")
    public ResponseEntity<List<TeacherQuizService.StudentTeacherQuizDto>> listOpenQuizzes(Principal principal) {
        return ResponseEntity.ok(quizService.listOpenQuizzesForStudent(principal.getName()));
    }

    @GetMapping("/{quizId}")
    @Operation(summary = "Chi tiết đề quiz cho học sinh (ẩn đáp án đúng)")
    public ResponseEntity<TeacherQuizService.StudentQuizPlayDto> getQuizToPlay(
            Principal principal,
            @PathVariable UUID quizId) {
        return ResponseEntity.ok(quizService.getStudentQuizPlay(principal.getName(), quizId));
    }

    @PostMapping("/{quizId}/submit")
    @Operation(summary = "Nộp bài quiz để máy chủ chấm điểm và giải thích")
    public ResponseEntity<TeacherQuizService.StudentQuizSubmitResultDto> submitQuiz(
            Principal principal,
            @PathVariable UUID quizId,
            @Valid @RequestBody TeacherQuizService.SubmitStudentQuizRequest request) {
        return ResponseEntity.ok(quizService.submitStudentQuiz(principal.getName(), quizId, request));
    }
}
