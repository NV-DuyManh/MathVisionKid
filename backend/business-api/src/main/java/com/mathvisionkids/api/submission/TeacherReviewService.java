package com.mathvisionkids.api.submission;

import com.mathvisionkids.api.analysis.*;
import com.mathvisionkids.api.audit.AuditEvent;
import com.mathvisionkids.api.audit.AuditEventRepository;
import com.mathvisionkids.api.common.ApiException;
import com.mathvisionkids.api.user.Teacher;
import com.mathvisionkids.api.user.TeacherRepository;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;
import lombok.Data;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Duration;
import java.time.Instant;
import java.util.*;

@Service
public class TeacherReviewService {

    private static final Set<String> QUEUE_STATUSES = Set.of(
            "REVIEW_REQUIRED", "NEEDS_CONFIRMATION", "NEEDS_RETAKE", "PROPOSED_GRADE", "FEEDBACK_READY"
    );

    private final TeacherRepository teacherRepository;
    private final SubmissionRepository submissionRepository;
    private final AnalysisResultRepository analysisResultRepository;
    private final TeacherDecisionRepository teacherDecisionRepository;
    private final AuditEventRepository auditEventRepository;
    private final SubmissionService submissionService;
    private final TransactionTemplate reviewItemTransaction;

    public TeacherReviewService(TeacherRepository teacherRepository,
                                SubmissionRepository submissionRepository,
                                AnalysisResultRepository analysisResultRepository,
                                TeacherDecisionRepository teacherDecisionRepository,
                                AuditEventRepository auditEventRepository,
                                SubmissionService submissionService,
                                PlatformTransactionManager transactionManager) {
        this.teacherRepository = teacherRepository;
        this.submissionRepository = submissionRepository;
        this.analysisResultRepository = analysisResultRepository;
        this.teacherDecisionRepository = teacherDecisionRepository;
        this.auditEventRepository = auditEventRepository;
        this.submissionService = submissionService;
        this.reviewItemTransaction = new TransactionTemplate(transactionManager);
        this.reviewItemTransaction.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
    }

    private Teacher requireTeacher(String email) {
        return teacherRepository.findByEmail(email)
                .orElseThrow(() -> new ApiException("NOT_FOUND", "Không tìm thấy giáo viên.", HttpStatus.NOT_FOUND));
    }

    private Submission requireOwnedSubmissionForUpdate(Teacher teacher, UUID submissionId, Long expectedVersion) {
        Submission submission = submissionRepository.findForUpdate(submissionId)
                .orElseThrow(() -> new ApiException("NOT_FOUND", "Không tìm thấy bài nộp.", HttpStatus.NOT_FOUND));
        boolean authorizedByBatch = submission.getBatch() != null && submission.getBatch().isAssignedToTeacher(teacher.getId());
        boolean authorizedByAssignment = submission.getAssignment() != null && submission.getAssignment().isAssignedToTeacher(teacher.getId());
        if (!authorizedByBatch && !authorizedByAssignment) {
            throw new ApiException("FORBIDDEN", "Bạn không có quyền truy cập bài làm này.", HttpStatus.FORBIDDEN);
        }
        if (expectedVersion != null && !Objects.equals(submission.getVersion(), expectedVersion)) {
            throw new ApiException("CONFLICT", "Bài làm vừa được cập nhật ở phiên khác. Vui lòng tải lại.", HttpStatus.CONFLICT);
        }
        return submission;
    }

    @Transactional(readOnly = true)
    public GlobalReviewQueueResponse getGlobalQueue(String email, UUID classId, String reasonFilter, String statusFilter, String sort) {
        Teacher teacher = requireTeacher(email);
        Instant now = Instant.now();
        List<Submission> all = submissionRepository.findAllOwnedByTeacherOrderByCreatedAtAsc(teacher.getId());

        Map<String, Integer> countsByReason = new LinkedHashMap<>();
        countsByReason.put("ALL", 0);
        countsByReason.put("LOW_CONFIDENCE_DIGIT", 0);
        countsByReason.put("POOR_IMAGE", 0);
        countsByReason.put("OUT_OF_SCOPE", 0);
        countsByReason.put("AI_RULE_CONFLICT", 0);
        countsByReason.put("COMPLAINT", 0);

        List<ReviewQueueItemDto> items = new ArrayList<>();
        for (Submission sub : all) {
            UUID subClassId = resolveClassId(sub);
            if (classId != null && !Objects.equals(subClassId, classId)) {
                continue;
            }
            boolean isQueueItem = statusFilter != null && !statusFilter.isBlank() && !"ALL".equalsIgnoreCase(statusFilter)
                    ? statusFilter.equalsIgnoreCase(sub.getStatus())
                    : QUEUE_STATUSES.contains(sub.getStatus());
            if (!isQueueItem) continue;

            Optional<AnalysisResult> analysisOpt = analysisResultRepository.findBySubmission_SubmissionId(sub.getSubmissionId());
            String reasonCategory = classifyReason(sub, analysisOpt.orElse(null));
            countsByReason.merge("ALL", 1, Integer::sum);
            countsByReason.merge(reasonCategory, 1, Integer::sum);

            if (reasonFilter != null && !reasonFilter.isBlank() && !"ALL".equalsIgnoreCase(reasonFilter)
                    && !reasonCategory.equalsIgnoreCase(reasonFilter.trim())) {
                continue;
            }

            var item = new ReviewQueueItemDto();
            item.setSubmissionId(sub.getSubmissionId());
            item.setBatchId(sub.getBatchId());
            item.setAssignmentId(sub.getAssignmentId());
            item.setAssignmentTitle(resolveAssignmentTitle(sub));
            item.setClassId(subClassId);
            item.setClassName(resolveClassName(sub));
            item.setStudentId(sub.getStudentId());
            item.setStudentName(sub.getStudent() != null ? sub.getStudent().getDisplayName() : "Học sinh trong lớp");
            item.setStatus(sub.getStatus());
            item.setReasonCategory(reasonCategory);
            item.setReasonLabel(reasonLabel(reasonCategory, sub.getStatus()));
            item.setVersion(sub.getVersion());
            item.setCreatedAt(sub.getCreatedAt());
            item.setWaitSeconds(sub.getCreatedAt() != null ? Math.max(0, Duration.between(sub.getCreatedAt(), now).getSeconds()) : 0);
            item.setMaxScore(sub.getAssignment() != null && sub.getAssignment().getMaxScore() != null ? sub.getAssignment().getMaxScore() : 10);

            analysisOpt.ifPresent(ar -> {
                if (ar.getRecognizedExercise() != null && ar.getRecognizedExercise().get("expression") instanceof String expr) {
                    item.setRecognizedText(expr);
                }
                if (ar.getGradeProposal() != null && ar.getGradeProposal().get("suggestedScore") instanceof Number score) {
                    item.setSuggestedScore(score.intValue());
                }
                if (ar.getReviewReasons() != null && ar.getReviewReasons().get("recognition") instanceof Number rec) {
                    item.setConfidence(rec.doubleValue());
                }
            });
            items.add(item);
        }

        if ("created_desc".equalsIgnoreCase(sort)) {
            items.sort(Comparator.comparing(ReviewQueueItemDto::getCreatedAt, Comparator.nullsLast(Comparator.reverseOrder())));
        } else {
            items.sort(Comparator.comparing(ReviewQueueItemDto::getCreatedAt, Comparator.nullsLast(Comparator.naturalOrder())));
        }

        var response = new GlobalReviewQueueResponse();
        response.setTotalPending(countsByReason.get("ALL"));
        response.setCountsByReason(countsByReason);
        response.setItems(items);
        return response;
    }

    @Transactional
    public RecomputeTokensResponse recomputeWithTokenCorrections(String email, UUID submissionId, RecomputeTokensRequest req) {
        Teacher teacher = requireTeacher(email);
        Submission submission = requireOwnedSubmissionForUpdate(teacher, submissionId, req.getVersion());
        AnalysisResult result = analysisResultRepository.findBySubmission_SubmissionId(submissionId)
                .orElseThrow(() -> new ApiException("RESULT_NOT_AVAILABLE", "Bài làm chưa có dữ liệu token nhận dạng.", HttpStatus.CONFLICT));

        Map<String, Object> recognized = result.getRecognizedExercise();
        if (recognized == null || !(recognized.get("tokens") instanceof List<?> rawTokens)) {
            throw new ApiException("RESULT_NOT_AVAILABLE", "Không có token nhận dạng để chỉnh sửa.", HttpStatus.CONFLICT);
        }

        List<Map<String, Object>> mutableTokens = new ArrayList<>();
        for (Object obj : rawTokens) {
            if (obj instanceof Map<?, ?> m) {
                @SuppressWarnings("unchecked") Map<String, Object> copy = new LinkedHashMap<>((Map<String, Object>) m);
                mutableTokens.add(copy);
            }
        }

        List<Map<String, Object>> appliedDiffs = new ArrayList<>();
        if (req.getCorrections() != null) {
            for (TokenCorrectionInput c : req.getCorrections()) {
                Map<String, Object> target = mutableTokens.stream()
                        .filter(t -> c.getTokenId().equals(String.valueOf(t.get("tokenId"))))
                        .findFirst()
                        .orElseThrow(() -> new ApiException("VALIDATION_ERROR", "Không tìm thấy token: " + c.getTokenId(), HttpStatus.BAD_REQUEST));
                String newValue = c.getValue() == null ? "" : c.getValue().trim();
                String tokenClass = String.valueOf(target.get("tokenClass"));
                if ("digit".equals(tokenClass) && !newValue.matches("[0-9]")) {
                    throw new ApiException("VALIDATION_ERROR", "Token chữ số chỉ nhận giá trị 0-9.", HttpStatus.BAD_REQUEST);
                }
                if ("operator".equals(tokenClass) && !List.of("+", "-").contains(newValue)) {
                    throw new ApiException("VALIDATION_ERROR", "Token phép toán chỉ nhận + hoặc -.", HttpStatus.BAD_REQUEST);
                }
                String oldValue = target.get("value") != null ? String.valueOf(target.get("value")) : "";
                if (!oldValue.equals(newValue)) {
                    Map<String, Object> diff = new LinkedHashMap<>();
                    diff.put("tokenId", c.getTokenId());
                    diff.put("before", oldValue);
                    diff.put("after", newValue);
                    diff.put("correctedByTeacher", teacher.getId().toString());
                    diff.put("correctedAt", Instant.now().toString());
                    appliedDiffs.add(diff);
                    target.put("value", newValue);
                    target.put("ambiguity", false);
                    target.put("humanConfirmed", true);
                }
            }
        }

        List<String> allowedOperations = List.of("VERTICAL_ADDITION", "VERTICAL_SUBTRACTION");
        if (submission.getAssignment() != null && submission.getAssignment().getOperationType() != null) {
            String op = submission.getAssignment().getOperationType();
            if ("ADDITION".equals(op)) allowedOperations = List.of("VERTICAL_ADDITION");
            else if ("SUBTRACTION".equals(op)) allowedOperations = List.of("VERTICAL_SUBTRACTION");
        }

        String beforeExpression = recognized.get("expression") instanceof String s ? s : "";
        Map<String, Object> beforeValidation = result.getValidation() != null ? new LinkedHashMap<>(result.getValidation()) : Map.of();

        ArithmeticTokenValidator.Result checked = ArithmeticTokenValidator.validate(
                mutableTokens,
                HttpAiAnalysisGateway.MAX_DIGITS,
                allowedOperations
        );

        Map<String, Object> feedbackMap = new LinkedHashMap<>(checked.feedback() != null ? checked.feedback() : Map.of());
        if (req.getAiFeedbackTitle() != null && !req.getAiFeedbackTitle().isBlank()) {
            feedbackMap.put("title", req.getAiFeedbackTitle().trim());
        }
        if (req.getAiFeedbackHint() != null && !req.getAiFeedbackHint().isBlank()) {
            feedbackMap.put("hint", req.getAiFeedbackHint().trim());
        }

        if (req.isCommit()) {
            Map<String, Object> updatedRecognized = new LinkedHashMap<>(recognized);
            if (!updatedRecognized.containsKey("rawTokens")) updatedRecognized.put("rawTokens", rawTokens);
            if (!updatedRecognized.containsKey("rawExpression")) updatedRecognized.put("rawExpression", beforeExpression);
            updatedRecognized.put("tokens", mutableTokens);
            if (checked.expression() != null) updatedRecognized.put("expression", checked.expression());
            List<Object> history = new ArrayList<>();
            if (recognized.get("corrections") instanceof List<?> prev) history.addAll(prev);
            history.addAll(appliedDiffs);
            updatedRecognized.put("corrections", history);

            result.setRecognizedExercise(updatedRecognized);
            result.setValidation(checked.validation());
            result.setEvidence(Map.of("items", checked.evidence()));
            result.setStudentFeedback(feedbackMap);
            result.setStatus(checked.status());
            analysisResultRepository.save(result);

            if (req.getTeacherComment() != null) {
                submission.setTeacherComment(req.getTeacherComment().trim());
            }
            submission.setPreviousStatus(null);
            submission.setUndoExpiresAt(null);
            submission.setStatus(checked.status());
            submission = submissionRepository.saveAndFlush(submission);

            AuditEvent audit = new AuditEvent();
            audit.setSubmission(submission);
            audit.setUser(teacher);
            audit.setEventType("TEACHER_TOKENS_RECOMPUTED");
            Map<String, Object> meta = new LinkedHashMap<>();
            meta.put("beforeExpression", beforeExpression);
            meta.put("afterExpression", checked.expression());
            meta.put("diffCount", appliedDiffs.size());
            meta.put("diffs", appliedDiffs);
            audit.setMetadata(meta);
            auditEventRepository.save(audit);
        }

        var res = new RecomputeTokensResponse();
        res.setCommitted(req.isCommit());
        res.setSubmissionId(submissionId);
        res.setVersion(submission.getVersion());
        res.setStatus(req.isCommit() ? submission.getStatus() : checked.status());
        res.setBeforeExpression(beforeExpression);
        res.setAfterExpression(checked.expression());
        res.setBeforeValidation(beforeValidation);
        res.setAfterValidation(checked.validation());
        res.setEvidence(Map.of("items", checked.evidence()));
        res.setStudentFeedback(feedbackMap);
        res.setAppliedDiffs(appliedDiffs);
        return res;
    }

    @Transactional
    public Map<String, Object> requestRetake(String email, UUID submissionId, StatusActionRequest req) {
        Teacher teacher = requireTeacher(email);
        Submission submission = requireOwnedSubmissionForUpdate(teacher, submissionId, req != null ? req.getVersion() : null);
        String reason = req != null && req.getReason() != null && !req.getReason().isBlank()
                ? req.getReason().trim()
                : "Ảnh mờ hoặc thiếu nét chữ số, vui lòng chụp lại rõ hơn.";

        submission.setPreviousStatus(submission.getStatus());
        submission.setUndoExpiresAt(Instant.now().plusSeconds(180));
        submission.setRetakeReason(reason);
        submission.setStatus("NEEDS_RETAKE");
        submission = submissionRepository.saveAndFlush(submission);

        AuditEvent audit = new AuditEvent();
        audit.setSubmission(submission);
        audit.setUser(teacher);
        audit.setEventType("TEACHER_RETAKE_REQUESTED");
        audit.setMetadata(Map.of("reason", reason));
        auditEventRepository.save(audit);

        return Map.of(
                "submissionId", submissionId,
                "status", submission.getStatus(),
                "version", submission.getVersion(),
                "retakeReason", reason,
                "canUndo", true,
                "undoExpiresAt", submission.getUndoExpiresAt().toString()
        );
    }

    @Transactional
    public Map<String, Object> markOutOfScope(String email, UUID submissionId, StatusActionRequest req) {
        Teacher teacher = requireTeacher(email);
        Submission submission = requireOwnedSubmissionForUpdate(teacher, submissionId, req != null ? req.getVersion() : null);
        String reason = req != null && req.getReason() != null && !req.getReason().isBlank()
                ? req.getReason().trim()
                : "Bài làm ngoài phạm vi chấm tự động hiện tại (nhân/chia/phân số/toán lời văn).";

        submission.setPreviousStatus(submission.getStatus());
        submission.setUndoExpiresAt(Instant.now().plusSeconds(180));
        submission.setTeacherComment(reason);
        submission.setStatus("OUT_OF_SCOPE");
        submission = submissionRepository.saveAndFlush(submission);

        AuditEvent audit = new AuditEvent();
        audit.setSubmission(submission);
        audit.setUser(teacher);
        audit.setEventType("TEACHER_MARKED_OUT_OF_SCOPE");
        audit.setMetadata(Map.of("reason", reason));
        auditEventRepository.save(audit);

        return Map.of(
                "submissionId", submissionId,
                "status", submission.getStatus(),
                "version", submission.getVersion(),
                "teacherComment", reason,
                "canUndo", true,
                "undoExpiresAt", submission.getUndoExpiresAt().toString()
        );
    }

    @Transactional
    public Map<String, Object> undoDecision(String email, UUID submissionId) {
        Teacher teacher = requireTeacher(email);
        Submission submission = requireOwnedSubmissionForUpdate(teacher, submissionId, null);
        if (submission.getUndoExpiresAt() == null || submission.getUndoExpiresAt().isBefore(Instant.now())
                || submission.getPreviousStatus() == null) {
            throw new ApiException("UNDO_EXPIRED", "Đã hết thời gian hoàn tác quyết định này.", HttpStatus.CONFLICT);
        }

        String currentStatus = submission.getStatus();
        String restoredStatus = submission.getPreviousStatus();
        submission.setStatus(restoredStatus);
        submission.setPreviousStatus(null);
        submission.setUndoExpiresAt(null);
        if ("NEEDS_RETAKE".equals(currentStatus)) {
            submission.setRetakeReason(null);
        }
        submission = submissionRepository.saveAndFlush(submission);

        if ("TEACHER_APPROVED".equals(currentStatus) || "TEACHER_OVERRIDDEN".equals(currentStatus)) {
            teacherDecisionRepository.findBySubmission_SubmissionId(submissionId)
                    .ifPresent(teacherDecisionRepository::delete);
        }

        AuditEvent audit = new AuditEvent();
        audit.setSubmission(submission);
        audit.setUser(teacher);
        audit.setEventType("TEACHER_DECISION_UNDONE");
        audit.setMetadata(Map.of("fromStatus", currentStatus, "restoredStatus", restoredStatus));
        auditEventRepository.save(audit);

        return Map.of(
                "submissionId", submissionId,
                "status", submission.getStatus(),
                "version", submission.getVersion(),
                "canUndo", false
        );
    }

    public BulkReviewResponse bulkAction(String email, BulkReviewRequest req) {
        Teacher teacher = requireTeacher(email);
        List<UUID> succeeded = new ArrayList<>();
        Map<String, String> failed = new LinkedHashMap<>();

        for (UUID id : new LinkedHashSet<>(req.getSubmissionIds())) {
            try {
                reviewItemTransaction.executeWithoutResult(status -> {
                    if ("APPROVE".equalsIgnoreCase(req.getAction())) {
                        submissionService.approveSubmission(teacher.getEmail(), id);
                    } else if ("REQUEST_RETAKE".equalsIgnoreCase(req.getAction())) {
                        StatusActionRequest actionReq = new StatusActionRequest();
                        actionReq.setReason(req.getReason());
                        requestRetake(teacher.getEmail(), id, actionReq);
                    } else {
                        throw new ApiException("VALIDATION_ERROR", "Hành động hàng loạt không hợp lệ.", HttpStatus.BAD_REQUEST);
                    }
                });
                succeeded.add(id);
            } catch (ApiException ex) {
                failed.put(id.toString(), ex.getMessage());
            }
        }

        var response = new BulkReviewResponse();
        response.setSucceededIds(succeeded);
        response.setFailed(failed);
        return response;
    }

    private static UUID resolveClassId(Submission sub) {
        if (sub.getAssignment() != null && sub.getAssignment().getClassroom() != null) {
            return sub.getAssignment().getClassroom().getClassId();
        }
        if (sub.getBatch() != null && sub.getBatch().getAssignment() != null
                && sub.getBatch().getAssignment().getClassroom() != null) {
            return sub.getBatch().getAssignment().getClassroom().getClassId();
        }
        return null;
    }

    private static String resolveClassName(Submission sub) {
        if (sub.getAssignment() != null && sub.getAssignment().getClassroom() != null) {
            return sub.getAssignment().getClassroom().getName();
        }
        if (sub.getBatch() != null && sub.getBatch().getAssignment() != null
                && sub.getBatch().getAssignment().getClassroom() != null) {
            return sub.getBatch().getAssignment().getClassroom().getName();
        }
        return null;
    }

    private static String resolveAssignmentTitle(Submission sub) {
        if (sub.getAssignment() != null) return sub.getAssignment().getTitle();
        if (sub.getBatch() != null && sub.getBatch().getAssignment() != null) {
            return sub.getBatch().getAssignment().getTitle();
        }
        return null;
    }

    private static String classifyReason(Submission sub, AnalysisResult ar) {
        String status = sub.getStatus();
        if ("NEEDS_RETAKE".equals(status)) return "POOR_IMAGE";
        if ("OUT_OF_SCOPE".equals(status)) return "OUT_OF_SCOPE";
        if ("NEEDS_CONFIRMATION".equals(status)) return "LOW_CONFIDENCE_DIGIT";
        if (ar != null) {
            Map<String, Object> rr = ar.getReviewReasons();
            if (rr != null && rr.get("reasonCode") instanceof String code) {
                String upper = code.toUpperCase(Locale.ROOT);
                if (upper.contains("SCOPE")) return "OUT_OF_SCOPE";
                if (upper.contains("IMAGE") || upper.contains("BLUR") || upper.contains("CROP")) return "POOR_IMAGE";
                if (upper.contains("CONFLICT") || upper.contains("DISAGREE")) return "AI_RULE_CONFLICT";
                if (upper.contains("COMPLAINT")) return "COMPLAINT";
            }
            if (ar.getValidation() != null && Boolean.FALSE.equals(ar.getValidation().get("isValid"))) {
                return "AI_RULE_CONFLICT";
            }
        }
        return "LOW_CONFIDENCE_DIGIT";
    }

    private static String reasonLabel(String category, String status) {
        return switch (category) {
            case "POOR_IMAGE" -> "Ảnh kém / cần chụp lại";
            case "OUT_OF_SCOPE" -> "Ngoài phạm vi tự động";
            case "AI_RULE_CONFLICT" -> "Bất đồng AI – quy tắc toán";
            case "COMPLAINT" -> "Khiếu nại kết quả";
            default -> "PROPOSED_GRADE".equals(status) ? "Chờ xác nhận điểm đề xuất" : "Chữ số khó đọc";
        };
    }

    @Data
    public static class ReviewQueueItemDto {
        private UUID submissionId;
        private UUID batchId;
        private UUID assignmentId;
        private String assignmentTitle;
        private UUID classId;
        private String className;
        private UUID studentId;
        private String studentName;
        private String status;
        private String reasonCategory;
        private String reasonLabel;
        private Long version;
        private Instant createdAt;
        private long waitSeconds;
        private String recognizedText;
        private Integer suggestedScore;
        private Integer maxScore;
        private Double confidence;
    }

    @Data
    public static class GlobalReviewQueueResponse {
        private int totalPending;
        private Map<String, Integer> countsByReason;
        private List<ReviewQueueItemDto> items;
    }

    @Data
    public static class TokenCorrectionInput {
        @NotBlank
        private String tokenId;
        @NotBlank
        private String value;
    }

    @Data
    public static class RecomputeTokensRequest {
        private Long version;
        private List<TokenCorrectionInput> corrections;
        @Size(max = 1000)
        private String teacherComment;
        @Size(max = 255)
        private String aiFeedbackTitle;
        @Size(max = 1000)
        private String aiFeedbackHint;
        private boolean commit = false;
    }

    @Data
    public static class RecomputeTokensResponse {
        private boolean committed;
        private UUID submissionId;
        private Long version;
        private String status;
        private String beforeExpression;
        private String afterExpression;
        private Map<String, Object> beforeValidation;
        private Map<String, Object> afterValidation;
        private Map<String, Object> evidence;
        private Map<String, Object> studentFeedback;
        private List<Map<String, Object>> appliedDiffs;
    }

    @Data
    public static class StatusActionRequest {
        private Long version;
        @Size(max = 500)
        private String reason;
    }

    @Data
    public static class BulkReviewRequest {
        @NotBlank
        private String action;
        @NotEmpty
        private List<UUID> submissionIds;
        @Size(max = 500)
        private String reason;
    }

    @Data
    public static class BulkReviewResponse {
        private List<UUID> succeededIds;
        private Map<String, String> failed;
    }
}
