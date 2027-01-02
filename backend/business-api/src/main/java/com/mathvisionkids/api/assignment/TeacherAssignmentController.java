package com.mathvisionkids.api.assignment;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.security.Principal;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/teacher/assignments")
@Tag(name = "Teacher Assignments", description = "Giao bài tập, theo dõi tiến độ từng học sinh, gia hạn, đóng và nhắc nộp bài")
public class TeacherAssignmentController {

    private final TeacherAssignmentService assignmentService;

    public TeacherAssignmentController(TeacherAssignmentService assignmentService) {
        this.assignmentService = assignmentService;
    }

    @PostMapping
    @Operation(summary = "Tạo bài giao mới (idempotent qua creationRequestId)")
    public ResponseEntity<AssignmentResponse> createAssignment(
            Principal principal,
            @Valid @RequestBody AssignmentRequest request) {
        var outcome = assignmentService.createAssignment(principal.getName(), request);
        return ResponseEntity.status(outcome.created() ? HttpStatus.CREATED : HttpStatus.OK)
                .body(outcome.response());
    }

    @GetMapping
    @Operation(summary = "Danh sách bài giao của giáo viên")
    public ResponseEntity<List<AssignmentResponse>> getAssignments(
            Principal principal,
            @RequestParam(required = false) UUID classId,
            @RequestParam(required = false) String status) {
        return ResponseEntity.ok(assignmentService.listAssignments(principal.getName(), classId, status));
    }

    @GetMapping("/{assignmentId}")
    @Operation(summary = "Chi tiết bài giao và bảng theo dõi từng học sinh")
    public ResponseEntity<TeacherAssignmentService.AssignmentDetailDto> getAssignmentDetail(
            Principal principal,
            @PathVariable UUID assignmentId) {
        return ResponseEntity.ok(assignmentService.getAssignmentDetail(principal.getName(), assignmentId));
    }

    @PatchMapping("/{assignmentId}")
    @Operation(summary = "Cập nhật nội dung, cấu hình hoặc trạng thái bài giao")
    public ResponseEntity<AssignmentResponse> updateAssignment(
            Principal principal,
            @PathVariable UUID assignmentId,
            @Valid @RequestBody TeacherAssignmentService.UpdateAssignmentRequest request) {
        return ResponseEntity.ok(assignmentService.updateAssignment(principal.getName(), assignmentId, request));
    }

    @PostMapping("/{assignmentId}/clone")
    @Operation(summary = "Nhân bản bài giao (có thể sang lớp khác)")
    public ResponseEntity<AssignmentResponse> cloneAssignment(
            Principal principal,
            @PathVariable UUID assignmentId,
            @RequestBody(required = false) Map<String, UUID> body) {
        UUID targetClassId = body != null ? body.get("targetClassId") : null;
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(assignmentService.cloneAssignment(principal.getName(), assignmentId, targetClassId));
    }

    @PostMapping("/{assignmentId}/close")
    @Operation(summary = "Đóng bài giao")
    public ResponseEntity<AssignmentResponse> closeAssignment(
            Principal principal,
            @PathVariable UUID assignmentId) {
        return ResponseEntity.ok(assignmentService.closeAssignment(principal.getName(), assignmentId));
    }

    @PostMapping("/{assignmentId}/extend")
    @Operation(summary = "Gia hạn hạn nộp bài giao")
    public ResponseEntity<AssignmentResponse> extendAssignment(
            Principal principal,
            @PathVariable UUID assignmentId,
            @Valid @RequestBody TeacherAssignmentService.ExtendAssignmentRequest request) {
        return ResponseEntity.ok(assignmentService.extendAssignment(principal.getName(), assignmentId, request.getDueAt()));
    }

    @PostMapping("/{assignmentId}/remind")
    @Operation(summary = "Gửi thông báo nhắc nhở học sinh chưa nộp bài")
    public ResponseEntity<Map<String, Object>> remindUnsubmitted(
            Principal principal,
            @PathVariable UUID assignmentId) {
        return ResponseEntity.ok(assignmentService.remindUnsubmitted(principal.getName(), assignmentId));
    }
}
