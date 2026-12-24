package com.mathvisionkids.api.submission;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.security.Principal;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/teacher")
@Tag(name = "Teacher Review Workbench", description = "Hàng đợi duyệt toàn cục, chỉnh chữ số và tính lại quy tắc toán, chụp lại và hoàn tác")
public class TeacherReviewController {

    private final TeacherReviewService reviewService;

    public TeacherReviewController(TeacherReviewService reviewService) {
        this.reviewService = reviewService;
    }

    @GetMapping("/review-queue")
    @Operation(summary = "Danh sách bài chờ duyệt toàn cục theo lý do, lớp và thời gian chờ")
    public ResponseEntity<TeacherReviewService.GlobalReviewQueueResponse> getReviewQueue(
            Principal principal,
            @RequestParam(required = false) UUID classId,
            @RequestParam(required = false) String reason,
            @RequestParam(required = false) String status,
            @RequestParam(required = false, defaultValue = "wait_desc") String sort) {
        return ResponseEntity.ok(reviewService.getGlobalQueue(principal.getName(), classId, reason, status, sort));
    }

    @PostMapping("/review-queue/bulk")
    @Operation(summary = "Duyệt hoặc yêu cầu chụp lại hàng loạt bài làm")
    public ResponseEntity<TeacherReviewService.BulkReviewResponse> bulkReview(
            Principal principal,
            @Valid @RequestBody TeacherReviewService.BulkReviewRequest request) {
        return ResponseEntity.ok(reviewService.bulkAction(principal.getName(), request));
    }

    @PostMapping("/submissions/{submissionId}/recompute-tokens")
    @Operation(summary = "Chỉnh sửa token chữ số và chạy lại bộ kiểm chứng toán học")
    public ResponseEntity<TeacherReviewService.RecomputeTokensResponse> recomputeTokens(
            Principal principal,
            @PathVariable UUID submissionId,
            @Valid @RequestBody TeacherReviewService.RecomputeTokensRequest request) {
        return ResponseEntity.ok(reviewService.recomputeWithTokenCorrections(principal.getName(), submissionId, request));
    }

    @PostMapping("/submissions/{submissionId}/request-retake")
    @Operation(summary = "Yêu cầu học sinh chụp lại bài làm với lý do cụ thể")
    public ResponseEntity<Map<String, Object>> requestRetake(
            Principal principal,
            @PathVariable UUID submissionId,
            @RequestBody(required = false) TeacherReviewService.StatusActionRequest request) {
        return ResponseEntity.ok(reviewService.requestRetake(principal.getName(), submissionId, request));
    }

    @PostMapping("/submissions/{submissionId}/mark-out-of-scope")
    @Operation(summary = "Đánh dấu bài làm ngoài phạm vi chấm tự động")
    public ResponseEntity<Map<String, Object>> markOutOfScope(
            Principal principal,
            @PathVariable UUID submissionId,
            @RequestBody(required = false) TeacherReviewService.StatusActionRequest request) {
        return ResponseEntity.ok(reviewService.markOutOfScope(principal.getName(), submissionId, request));
    }

    @PostMapping("/submissions/{submissionId}/undo")
    @Operation(summary = "Hoàn tác quyết định duyệt/ghi đè/chụp lại trong cửa sổ cho phép")
    public ResponseEntity<Map<String, Object>> undoDecision(
            Principal principal,
            @PathVariable UUID submissionId) {
        return ResponseEntity.ok(reviewService.undoDecision(principal.getName(), submissionId));
    }
}
