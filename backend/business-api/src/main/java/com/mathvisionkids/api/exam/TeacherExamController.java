package com.mathvisionkids.api.exam;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.mathvisionkids.api.common.ApiException;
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
@RequestMapping("/api/v1/teacher/assessments")
public class TeacherExamController {
    private final ExamPeriodService periodService;
    private final ExamGradingService gradingService;
    private final ObjectMapper objectMapper;

    public TeacherExamController(
            ExamPeriodService periodService,
            ExamGradingService gradingService,
            ObjectMapper objectMapper) {
        this.periodService = periodService;
        this.gradingService = gradingService;
        this.objectMapper = objectMapper;
    }

    @GetMapping
    public ResponseEntity<List<Map<String, Object>>> listPeriods(Principal principal) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(periodService.listTeacherPeriods(principal.getName()));
    }

    @PostMapping
    public ResponseEntity<Map<String, Object>> createPeriod(
            @Valid @RequestBody CreateExamPeriodRequest req,
            Principal principal) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(periodService.createPeriod(principal.getName(), req));
    }

    @GetMapping("/{examPeriodId}")
    public ResponseEntity<Map<String, Object>> getPeriod(
            @PathVariable UUID examPeriodId,
            Principal principal) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(periodService.getTeacherPeriodDetail(principal.getName(), examPeriodId));
    }

    @PostMapping(value = "/{examPeriodId}/spec/assets", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<Map<String, Object>> uploadSpecAssets(
            @PathVariable UUID examPeriodId,
            @RequestParam("assetRole") String assetRole,
            @RequestParam(value = "variantCode", defaultValue = "DEFAULT") String variantCode,
            @RequestParam("files") List<MultipartFile> files,
            Principal principal) {
        return ResponseEntity.ok(periodService.uploadSpecAssets(
                principal.getName(), examPeriodId, assetRole, variantCode, files));
    }

    @DeleteMapping("/{examPeriodId}/spec/assets/{assetId}")
    public ResponseEntity<Map<String, Object>> deleteSpecAsset(
            @PathVariable UUID examPeriodId,
            @PathVariable UUID assetId,
            Principal principal) {
        return ResponseEntity.ok(periodService.deleteSpecAsset(principal.getName(), examPeriodId, assetId));
    }

    @DeleteMapping("/{examPeriodId}")
    public ResponseEntity<Void> deleteDraftPeriod(
            @PathVariable UUID examPeriodId,
            Principal principal) {
        periodService.deleteDraftPeriod(principal.getName(), examPeriodId);
        return ResponseEntity.noContent().build();
    }

    @PutMapping("/{examPeriodId}/spec")
    public ResponseEntity<Map<String, Object>> saveSpec(
            @PathVariable UUID examPeriodId,
            @Valid @RequestBody SaveSpecRequest req,
            Principal principal) {
        return ResponseEntity.ok(periodService.saveAndConfirmSpec(principal.getName(), examPeriodId, req));
    }

    @PutMapping("/{examPeriodId}/schedule")
    public ResponseEntity<Map<String, Object>> updateSchedule(
            @PathVariable UUID examPeriodId,
            @Valid @RequestBody UpdateScheduleRequest req,
            Principal principal) {
        return ResponseEntity.ok(periodService.updateSchedule(principal.getName(), examPeriodId, req));
    }

    @PutMapping("/{examPeriodId}/overrides")
    public ResponseEntity<Map<String, Object>> upsertStudentOverride(
            @PathVariable UUID examPeriodId,
            @Valid @RequestBody StudentTimingOverrideRequest req,
            Principal principal) {
        return ResponseEntity.ok(periodService.upsertStudentOverride(principal.getName(), examPeriodId, req));
    }

    @GetMapping("/{examPeriodId}/source-pages/{sourcePageId}/file")
    public ResponseEntity<byte[]> getSourcePageFile(
            @PathVariable UUID examPeriodId,
            @PathVariable UUID sourcePageId,
            Principal principal) {
        byte[] bytes = periodService.loadTeacherSourcePageBytes(principal.getName(), examPeriodId, sourcePageId);
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .contentType(MediaType.IMAGE_PNG)
                .body(bytes);
    }

    @PostMapping(value = "/{examPeriodId}/paper-pages", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<Map<String, Object>> uploadPaperPages(
            @PathVariable UUID examPeriodId,
            @RequestParam("files") List<MultipartFile> files,
            @RequestParam(value = "mappings", required = false) String mappingsJson,
            Principal principal) {
        List<PaperUploadMappingItem> mappings = List.of();
        if (mappingsJson != null && !mappingsJson.isBlank()) {
            try {
                mappings = objectMapper.readValue(mappingsJson, new TypeReference<>() {});
            } catch (Exception ex) {
                throw new ApiException("VALIDATION_ERROR", "Định dạng mappings không hợp lệ.", HttpStatus.BAD_REQUEST);
            }
        }
        return ResponseEntity.ok(periodService.uploadPaperPages(principal.getName(), examPeriodId, files, mappings));
    }

    @PutMapping("/{examPeriodId}/paper-pages/{pageId}/assign")
    public ResponseEntity<Map<String, Object>> assignExceptionPage(
            @PathVariable UUID examPeriodId,
            @PathVariable UUID pageId,
            @Valid @RequestBody AssignPageRequest req,
            Principal principal) {
        return ResponseEntity.ok(periodService.assignExceptionPage(principal.getName(), examPeriodId, pageId, req));
    }

    @GetMapping("/submissions/{examSubmissionId}")
    public ResponseEntity<Map<String, Object>> getSubmissionDetail(
            @PathVariable UUID examSubmissionId,
            Principal principal) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(gradingService.getTeacherSubmissionDetail(principal.getName(), examSubmissionId));
    }

    @GetMapping("/pages/{pageId}/image")
    public ResponseEntity<byte[]> getSubmissionPageImage(
            @PathVariable UUID pageId,
            Principal principal) {
        byte[] bytes = periodService.loadSubmissionPageBytesForTeacher(principal.getName(), pageId);
        MediaType mt = (bytes.length >= 3 && (bytes[0] & 0xFF) == 0xFF && (bytes[1] & 0xFF) == 0xD8)
                ? MediaType.IMAGE_JPEG : MediaType.IMAGE_PNG;
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .contentType(mt)
                .body(bytes);
    }

    @PostMapping("/submissions/{examSubmissionId}/analyze")
    public ResponseEntity<Map<String, Object>> analyzeSubmission(
            @PathVariable UUID examSubmissionId,
            Principal principal) {
        return ResponseEntity.status(HttpStatus.ACCEPTED)
                .body(gradingService.dispatchSubmissionAnalysis(principal.getName(), examSubmissionId));
    }

    @PostMapping("/submissions/{examSubmissionId}/pages/{pageId}/rotate")
    public ResponseEntity<Map<String, Object>> rotatePage(
            @PathVariable UUID examSubmissionId,
            @PathVariable UUID pageId,
            @RequestParam(value = "deg", defaultValue = "90") int deg,
            Principal principal) {
        return ResponseEntity.ok(gradingService.rotateSubmissionPage(principal.getName(), examSubmissionId, pageId, deg));
    }

    @PostMapping(value = "/submissions/{examSubmissionId}/pages/{pageId}/replace", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<Map<String, Object>> replacePage(
            @PathVariable UUID examSubmissionId,
            @PathVariable UUID pageId,
            @RequestParam("file") MultipartFile file,
            Principal principal) {
        return ResponseEntity.ok(gradingService.replaceSubmissionPage(principal.getName(), examSubmissionId, pageId, file));
    }

    @PutMapping("/submissions/{examSubmissionId}/grading")
    public ResponseEntity<Map<String, Object>> saveGrading(
            @PathVariable UUID examSubmissionId,
            @Valid @RequestBody SaveGradingRequest req,
            Principal principal) {
        return ResponseEntity.ok(gradingService.saveGrading(principal.getName(), examSubmissionId, req));
    }

    @PostMapping("/{examPeriodId}/publish")
    public ResponseEntity<Map<String, Object>> publishSubmissions(
            @PathVariable UUID examPeriodId,
            @RequestBody PublishSubmissionsRequest req,
            Principal principal) {
        return ResponseEntity.ok(gradingService.publishSubmissions(principal.getName(), examPeriodId, req));
    }

    @PostMapping("/rechecks/{recheckId}/reply")
    public ResponseEntity<Map<String, Object>> replyRecheck(
            @PathVariable UUID recheckId,
            @Valid @RequestBody TeacherRecheckReplyRequest req,
            Principal principal) {
        return ResponseEntity.ok(gradingService.replyToRecheckRequest(principal.getName(), recheckId, req));
    }

    @GetMapping("/rubrics")
    public ResponseEntity<List<Map<String, Object>>> listRubrics(Principal principal) {
        return ResponseEntity.ok(gradingService.listTeacherRubricRules(principal.getName()));
    }

    @GetMapping("/{examPeriodId}/rubrics/preview")
    public ResponseEntity<Map<String, Object>> previewRubricImpact(
            @PathVariable UUID examPeriodId,
            @RequestParam(value = "questionCode", required = false) String questionCode,
            Principal principal) {
        return ResponseEntity.ok(gradingService.previewRubricImpact(principal.getName(), examPeriodId, questionCode));
    }

    @PostMapping("/rubrics")
    public ResponseEntity<Map<String, Object>> createRubricRule(
            @Valid @RequestBody CreateRubricRuleRequest req,
            Principal principal) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(gradingService.createAndApplyRubricRule(principal.getName(), req));
    }
}
