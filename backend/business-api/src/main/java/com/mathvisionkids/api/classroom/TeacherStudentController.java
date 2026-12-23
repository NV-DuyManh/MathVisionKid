package com.mathvisionkids.api.classroom;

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
@RequestMapping("/api/v1/teacher/students")
@Tag(name = "Teacher Students", description = "Danh sách học sinh, hồ sơ tiến độ và ghi chú riêng của giáo viên")
public class TeacherStudentController {

    private final TeacherClassService classService;

    public TeacherStudentController(TeacherClassService classService) {
        this.classService = classService;
    }

    @GetMapping
    @Operation(summary = "Danh sách học sinh thuộc các lớp của giáo viên")
    public ResponseEntity<List<TeacherClassService.TeacherStudentSummaryDto>> listStudents(
            Principal principal,
            @RequestParam(required = false) UUID classId,
            @RequestParam(required = false) Integer gradeLevel,
            @RequestParam(required = false) String q) {
        return ResponseEntity.ok(classService.listTeacherStudents(principal.getName(), classId, gradeLevel, q));
    }

    @GetMapping("/{studentId}")
    @Operation(summary = "Hồ sơ học sinh theo phạm vi lớp giáo viên phụ trách")
    public ResponseEntity<TeacherClassService.TeacherStudentProfileDto> getStudentProfile(
            Principal principal,
            @PathVariable UUID studentId) {
        return ResponseEntity.ok(classService.getTeacherStudentProfile(principal.getName(), studentId));
    }

    @PostMapping("/{studentId}/notes")
    @Operation(summary = "Thêm ghi chú riêng của giáo viên cho học sinh")
    public ResponseEntity<TeacherClassService.TeacherNoteDto> addNote(
            Principal principal,
            @PathVariable UUID studentId,
            @Valid @RequestBody TeacherClassService.CreateStudentNoteRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(classService.addStudentNote(principal.getName(), studentId, request));
    }

    @DeleteMapping("/{studentId}/notes/{noteId}")
    @Operation(summary = "Xóa ghi chú riêng của giáo viên")
    public ResponseEntity<Void> deleteNote(
            Principal principal,
            @PathVariable UUID studentId,
            @PathVariable UUID noteId) {
        classService.deleteStudentNote(principal.getName(), studentId, noteId);
        return ResponseEntity.noContent().build();
    }
}
