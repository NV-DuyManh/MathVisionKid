package com.mathvisionkids.api.classroom;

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
@RequestMapping("/api/v1/teacher/classes")
@Tag(name = "Teacher Classes", description = "Quản lý lớp học, mã tham gia, yêu cầu vào lớp và danh sách học sinh")
public class TeacherClassController {

    private final TeacherClassService classService;

    public TeacherClassController(TeacherClassService classService) {
        this.classService = classService;
    }

    @GetMapping
    @Operation(summary = "Danh sách lớp học của giáo viên")
    public ResponseEntity<List<ClassroomResponse>> getClasses(
            Principal principal,
            @RequestParam(required = false, defaultValue = "active") String archived,
            @RequestParam(required = false) Integer gradeLevel,
            @RequestParam(required = false) String q) {
        return ResponseEntity.ok(classService.listClasses(principal.getName(), archived, gradeLevel, q));
    }

    @PostMapping
    @Operation(summary = "Tạo lớp học mới")
    public ResponseEntity<ClassroomResponse> createClass(
            Principal principal,
            @Valid @RequestBody TeacherClassService.CreateTeacherClassRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(classService.createClass(principal.getName(), request));
    }

    @GetMapping("/{classId}")
    @Operation(summary = "Chi tiết lớp học")
    public ResponseEntity<ClassroomResponse> getClassroom(Principal principal, @PathVariable UUID classId) {
        return ResponseEntity.ok(classService.getClassDetail(principal.getName(), classId));
    }

    @PatchMapping("/{classId}")
    @Operation(summary = "Cập nhật thông tin lớp học")
    public ResponseEntity<ClassroomResponse> updateClass(
            Principal principal,
            @PathVariable UUID classId,
            @Valid @RequestBody TeacherClassService.UpdateTeacherClassRequest request) {
        return ResponseEntity.ok(classService.updateClass(principal.getName(), classId, request));
    }

    @PostMapping("/{classId}/archive")
    @Operation(summary = "Lưu trữ lớp học")
    public ResponseEntity<ClassroomResponse> archiveClass(Principal principal, @PathVariable UUID classId) {
        return ResponseEntity.ok(classService.setArchived(principal.getName(), classId, true));
    }

    @PostMapping("/{classId}/unarchive")
    @Operation(summary = "Khôi phục lớp học đã lưu trữ")
    public ResponseEntity<ClassroomResponse> unarchiveClass(Principal principal, @PathVariable UUID classId) {
        return ResponseEntity.ok(classService.setArchived(principal.getName(), classId, false));
    }

    @PostMapping("/{classId}/join-code/regenerate")
    @Operation(summary = "Tạo lại mã tham gia lớp học")
    public ResponseEntity<ClassroomResponse> regenerateJoinCode(Principal principal, @PathVariable UUID classId) {
        return ResponseEntity.ok(classService.regenerateJoinCode(principal.getName(), classId));
    }

    @PostMapping("/{classId}/join-code/toggle")
    @Operation(summary = "Bật hoặc tắt mã tham gia lớp học")
    public ResponseEntity<ClassroomResponse> toggleJoinCode(
            Principal principal,
            @PathVariable UUID classId,
            @RequestBody(required = false) Map<String, Boolean> body) {
        Boolean enabled = body != null ? body.get("enabled") : null;
        return ResponseEntity.ok(classService.toggleJoinCode(principal.getName(), classId, enabled));
    }

    @GetMapping("/{classId}/join-requests")
    @Operation(summary = "Danh sách yêu cầu tham gia lớp học")
    public ResponseEntity<List<TeacherClassService.JoinRequestDto>> getJoinRequests(
            Principal principal,
            @PathVariable UUID classId) {
        return ResponseEntity.ok(classService.listJoinRequests(principal.getName(), classId));
    }

    @PostMapping("/{classId}/join-requests/{requestId}/approve")
    @Operation(summary = "Duyệt yêu cầu tham gia lớp học")
    public ResponseEntity<TeacherClassService.JoinRequestDto> approveJoinRequest(
            Principal principal,
            @PathVariable UUID classId,
            @PathVariable UUID requestId) {
        return ResponseEntity.ok(classService.approveJoinRequest(principal.getName(), classId, requestId));
    }

    @PostMapping("/{classId}/join-requests/{requestId}/reject")
    @Operation(summary = "Từ chối yêu cầu tham gia lớp học")
    public ResponseEntity<TeacherClassService.JoinRequestDto> rejectJoinRequest(
            Principal principal,
            @PathVariable UUID classId,
            @PathVariable UUID requestId) {
        return ResponseEntity.ok(classService.rejectJoinRequest(principal.getName(), classId, requestId));
    }

    @PostMapping("/{classId}/students")
    @Operation(summary = "Thêm học sinh vào lớp theo email hoặc ID")
    public ResponseEntity<ClassroomResponse> addStudent(
            Principal principal,
            @PathVariable UUID classId,
            @Valid @RequestBody TeacherClassService.AddStudentToClassRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(classService.addStudentToClass(principal.getName(), classId, request));
    }

    @PostMapping("/{classId}/import-students")
    @Operation(summary = "Xem trước hoặc nhập danh sách học sinh từ CSV")
    public ResponseEntity<TeacherClassService.ImportStudentsResult> importStudents(
            Principal principal,
            @PathVariable UUID classId,
            @Valid @RequestBody TeacherClassService.ImportStudentsRequest request) {
        return ResponseEntity.ok(classService.importStudents(principal.getName(), classId, request));
    }

    @DeleteMapping("/{classId}/students/{studentId}")
    @Operation(summary = "Xóa học sinh khỏi lớp học")
    public ResponseEntity<ClassroomResponse> removeStudent(
            Principal principal,
            @PathVariable UUID classId,
            @PathVariable UUID studentId) {
        return ResponseEntity.ok(classService.removeStudentFromClass(principal.getName(), classId, studentId));
    }

    @PostMapping("/{classId}/students/{studentId}/transfer")
    @Operation(summary = "Chuyển học sinh sang lớp khác cùng giáo viên")
    public ResponseEntity<ClassroomResponse> transferStudent(
            Principal principal,
            @PathVariable UUID classId,
            @PathVariable UUID studentId,
            @Valid @RequestBody TeacherClassService.TransferStudentRequest request) {
        return ResponseEntity.ok(classService.transferStudent(principal.getName(), classId, studentId, request.getTargetClassId()));
    }
}
