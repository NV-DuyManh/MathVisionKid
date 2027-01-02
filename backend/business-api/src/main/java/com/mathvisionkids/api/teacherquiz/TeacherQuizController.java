package com.mathvisionkids.api.teacherquiz;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.security.Principal;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/teacher/quizzes")
@Tag(name = "Teacher Quizzes", description = "Tạo, sinh câu hỏi toán tự động chính xác, mở/đóng và phân tích từng câu quiz")
public class TeacherQuizController {

    private final TeacherQuizService quizService;

    public TeacherQuizController(TeacherQuizService quizService) {
        this.quizService = quizService;
    }

    @GetMapping
    @Operation(summary = "Danh sách quiz của giáo viên")
    public ResponseEntity<List<TeacherQuizService.QuizSummaryDto>> listQuizzes(
            Principal principal,
            @RequestParam(required = false) UUID classId,
            @RequestParam(required = false) String status) {
        return ResponseEntity.ok(quizService.listQuizzes(principal.getName(), classId, status));
    }

    @PostMapping
    @Operation(summary = "Tạo mới quiz")
    public ResponseEntity<TeacherQuizService.QuizDetailDto> createQuiz(
            Principal principal,
            @Valid @RequestBody TeacherQuizService.SaveQuizRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(quizService.createQuiz(principal.getName(), request));
    }

    @GetMapping("/{quizId}")
    @Operation(summary = "Chi tiết quiz và danh sách câu hỏi")
    public ResponseEntity<TeacherQuizService.QuizDetailDto> getQuiz(
            Principal principal,
            @PathVariable UUID quizId) {
        return ResponseEntity.ok(quizService.getQuiz(principal.getName(), quizId));
    }

    @PutMapping("/{quizId}")
    @Operation(summary = "Cập nhật quiz và câu hỏi")
    public ResponseEntity<TeacherQuizService.QuizDetailDto> updateQuiz(
            Principal principal,
            @PathVariable UUID quizId,
            @Valid @RequestBody TeacherQuizService.SaveQuizRequest request) {
        return ResponseEntity.ok(quizService.updateQuiz(principal.getName(), quizId, request));
    }

    @PostMapping("/{quizId}/open")
    @Operation(summary = "Mở quiz cho học sinh làm")
    public ResponseEntity<TeacherQuizService.QuizSummaryDto> openQuiz(
            Principal principal,
            @PathVariable UUID quizId) {
        return ResponseEntity.ok(quizService.setQuizStatus(principal.getName(), quizId, "OPEN"));
    }

    @PostMapping("/{quizId}/close")
    @Operation(summary = "Đóng quiz")
    public ResponseEntity<TeacherQuizService.QuizSummaryDto> closeQuiz(
            Principal principal,
            @PathVariable UUID quizId) {
        return ResponseEntity.ok(quizService.setQuizStatus(principal.getName(), quizId, "CLOSED"));
    }

    @DeleteMapping("/{quizId}")
    @Operation(summary = "Xóa mềm quiz")
    public ResponseEntity<Void> deleteQuiz(
            Principal principal,
            @PathVariable UUID quizId) {
        quizService.softDeleteQuiz(principal.getName(), quizId);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/{quizId}/analytics")
    @Operation(summary = "Phân tích tỷ lệ đúng từng câu và đáp án sai phổ biến")
    public ResponseEntity<TeacherQuizService.QuizAnalyticsDto> getAnalytics(
            Principal principal,
            @PathVariable UUID quizId) {
        return ResponseEntity.ok(quizService.getQuizAnalytics(principal.getName(), quizId));
    }

    @PostMapping("/generate-questions")
    @Operation(summary = "Sinh tự động câu hỏi cộng trừ đặt tính cột dọc kèm đáp án chính xác từ máy chủ")
    public ResponseEntity<List<TeacherQuizService.QuestionInput>> generateQuestions(
            @Valid @RequestBody TeacherQuizService.GenerateQuestionsRequest request) {
        return ResponseEntity.ok(quizService.generateArithmeticQuestions(request));
    }
}
