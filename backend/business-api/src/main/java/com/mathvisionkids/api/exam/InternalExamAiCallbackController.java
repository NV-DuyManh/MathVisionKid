package com.mathvisionkids.api.exam;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

import static com.mathvisionkids.api.exam.ExamDtos.ExamAiCallbackRequest;

@RestController
@RequestMapping("/internal/v1/ai/jobs/exam")
public class InternalExamAiCallbackController {
    private final ExamGradingService gradingService;

    public InternalExamAiCallbackController(ExamGradingService gradingService) {
        this.gradingService = gradingService;
    }

    @PostMapping("/{jobId}/callback")
    public ResponseEntity<Void> handleExamAiCallback(
            @PathVariable UUID jobId,
            @RequestHeader(value = "X-Internal-API-Key", required = false) String apiKey,
            @RequestBody ExamAiCallbackRequest request) {
        gradingService.handleAiQuestionCallback(jobId, apiKey, request);
        return ResponseEntity.ok().build();
    }
}
