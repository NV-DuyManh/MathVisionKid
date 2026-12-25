package com.mathvisionkids.api.exam;

import jakarta.validation.Valid;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.security.Principal;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static com.mathvisionkids.api.exam.ExamDtos.*;

@RestController
@RequestMapping("/api/v1/student/assessments")
public class StudentExamController {
    private final ExamPeriodService periodService;
    private final ExamGradingService gradingService;

    public StudentExamController(ExamPeriodService periodService, ExamGradingService gradingService) {
        this.periodService = periodService;
        this.gradingService = gradingService;
    }

    @GetMapping("/timed")
    public ResponseEntity<List<Map<String, Object>>> listTimedHomeworks(Principal principal) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(periodService.listStudentTimedHomeworks(principal.getName()));
    }

    @PostMapping("/timed/{examPeriodId}/start")
    public ResponseEntity<Map<String, Object>> startOrResume(
            @PathVariable UUID examPeriodId,
            Principal principal) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(periodService.startOrResumeTimedAttempt(principal.getName(), examPeriodId));
    }

    @GetMapping("/attempts/{attemptId}/prompt-pages/{sourcePageId}/file")
    public ResponseEntity<byte[]> getPromptPageFile(
            @PathVariable UUID attemptId,
            @PathVariable UUID sourcePageId,
            Principal principal) {
        byte[] bytes = periodService.loadStudentPromptPageBytes(principal.getName(), attemptId, sourcePageId);
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .contentType(MediaType.IMAGE_PNG)
                .body(bytes);
    }

    @PostMapping(value = "/attempts/{attemptId}/pages", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<Map<String, Object>> uploadAttemptPage(
            @PathVariable UUID attemptId,
            @RequestParam("file") MultipartFile file,
            @RequestParam(value = "pageOrder", required = false) Integer pageOrder,
            Principal principal) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(periodService.uploadAttemptPage(principal.getName(), attemptId, file, pageOrder));
    }

    @DeleteMapping("/attempts/{attemptId}/pages/{pageId}")
    public ResponseEntity<Void> deleteAttemptPage(
            @PathVariable UUID attemptId,
            @PathVariable UUID pageId,
            Principal principal) {
        periodService.deleteAttemptPage(principal.getName(), attemptId, pageId);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/attempts/{attemptId}/submit")
    public ResponseEntity<Map<String, Object>> submitAttempt(
            @PathVariable UUID attemptId,
            @RequestBody(required = false) StudentSubmitRequest req,
            Principal principal) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(periodService.submitTimedAttempt(principal.getName(), attemptId, req));
    }

    @GetMapping("/results")
    public ResponseEntity<List<Map<String, Object>>> listPublishedResults(Principal principal) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(gradingService.listStudentPublishedResults(principal.getName()));
    }

    @GetMapping("/results/{examSubmissionId}")
    public ResponseEntity<Map<String, Object>> getPublishedResult(
            @PathVariable UUID examSubmissionId,
            Principal principal) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(gradingService.getStudentPublishedDetail(principal.getName(), examSubmissionId));
    }

    @GetMapping("/results/{examSubmissionId}/pages/{pageId}/image")
    public ResponseEntity<byte[]> getPublishedPageImage(
            @PathVariable UUID examSubmissionId,
            @PathVariable UUID pageId,
            Principal principal) {
        byte[] bytes = periodService.loadSubmissionPageBytesForStudent(principal.getName(), examSubmissionId, pageId);
        MediaType mt = (bytes.length >= 3 && (bytes[0] & 0xFF) == 0xFF && (bytes[1] & 0xFF) == 0xD8)
                ? MediaType.IMAGE_JPEG : MediaType.IMAGE_PNG;
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .contentType(mt)
                .body(bytes);
    }

    @PostMapping("/results/{examSubmissionId}/rechecks")
    public ResponseEntity<Map<String, Object>> submitRecheck(
            @PathVariable UUID examSubmissionId,
            @Valid @RequestBody StudentRecheckRequest req,
            Principal principal) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(gradingService.submitRecheckRequest(principal.getName(), examSubmissionId, req));
    }
}
