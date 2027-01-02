package com.mathvisionkids.api.classroom;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.security.Principal;

@RestController
@RequestMapping("/api/v1/student/classes")
@Tag(name = "Student Classes", description = "Học sinh xem lớp đã tham gia, thông báo lớp và gửi yêu cầu vào lớp")
public class StudentClassController {

    private final TeacherClassService classService;

    public StudentClassController(TeacherClassService classService) {
        this.classService = classService;
    }

    @GetMapping
    @Operation(summary = "Lớp học đã tham gia, yêu cầu vào lớp và thông báo một chiều")
    public ResponseEntity<TeacherClassService.StudentClassesSummaryDto> getMyClasses(Principal principal) {
        return ResponseEntity.ok(classService.getStudentClasses(principal.getName()));
    }

    @PostMapping("/join")
    @Operation(summary = "Gửi yêu cầu tham gia lớp bằng mã lớp")
    public ResponseEntity<TeacherClassService.StudentJoinResponse> requestJoin(
            Principal principal,
            @Valid @RequestBody TeacherClassService.StudentJoinRequestBody request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(classService.studentRequestJoin(principal.getName(), request.getJoinCode(), request.getNote()));
    }
}
