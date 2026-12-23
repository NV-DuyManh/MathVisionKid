package com.mathvisionkids.api.assignment;

import com.mathvisionkids.api.submission.SubmissionResponse;
import com.mathvisionkids.api.submission.SubmissionService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.security.Principal;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/student/assignments")
@Tag(name = "Student Assignments", description = "Học sinh xem danh sách bài giáo viên giao và nộp bài làm")
public class StudentAssignmentController {

    private final TeacherAssignmentService assignmentService;
    private final SubmissionService submissionService;

    public StudentAssignmentController(TeacherAssignmentService assignmentService,
                                       SubmissionService submissionService) {
        this.assignmentService = assignmentService;
        this.submissionService = submissionService;
    }

    @GetMapping
    @Operation(summary = "Danh sách bài giáo viên giao cho lớp học sinh đang theo học")
    public ResponseEntity<List<TeacherAssignmentService.StudentAssignmentDto>> listMyAssignments(Principal principal) {
        return ResponseEntity.ok(assignmentService.getStudentAssignments(principal.getName()));
    }

    @PostMapping("/{assignmentId}/submissions")
    @Operation(summary = "Học sinh nộp ảnh bài làm gắn trực tiếp với bài giao")
    public ResponseEntity<SubmissionResponse> submitForAssignment(
            Principal principal,
            @PathVariable UUID assignmentId,
            @RequestParam("file") MultipartFile file,
            @RequestParam(value = "source", defaultValue = "web") String source) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(submissionService.createStudentSubmissionForAssignment(principal.getName(), assignmentId, file, source));
    }
}
