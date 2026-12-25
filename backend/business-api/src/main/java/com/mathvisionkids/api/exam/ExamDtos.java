package com.mathvisionkids.api.exam;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.Data;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public final class ExamDtos {
    private ExamDtos() {}

    @Data
    public static class CreateExamPeriodRequest {
        private UUID creationRequestId;
        @NotNull private UUID classId;
        @NotBlank private String title;
        @NotBlank private String sourceMode; // PAPER_EXAM | TIMED_HOMEWORK
        private boolean lockTutorDuringWork = false;
        private Instant workOpensAt;
        private Instant workClosesAt;
        @Min(1) @Max(480) private Integer durationMinutes;
        @Min(0) @Max(120) private Integer uploadGraceMinutes = 5;
    }

    @Data
    public static class UpdateScheduleRequest {
        private boolean lockTutorDuringWork = false;
        @NotNull private Instant workOpensAt;
        @NotNull private Instant workClosesAt;
        @NotNull @Min(1) @Max(480) private Integer durationMinutes;
        @NotNull @Min(0) @Max(120) private Integer uploadGraceMinutes;
    }

    @Data
    public static class StudentTimingOverrideRequest {
        @NotNull private UUID studentId;
        @Min(0) @Max(240) private Integer extraDurationMinutes = 0;
        private Instant customWorkClosesAt;
        @Min(0) @Max(120) private Integer customUploadGraceMinutes;
        private Instant extraSubmitUntil;
        private String reason;
    }

    @Data
    public static class CriteriaItemDto {
        @NotBlank private String label;
        @NotNull @DecimalMin("0.00") private BigDecimal maxPoints;
        private String equivalentNote;
        private String requiredUnit;
    }

    @Data
    public static class TemplateRegionDto {
        private int pageIndex = 1;
        private double x;
        private double y;
        private double w = 0.8;
        private double h = 0.2;
    }

    @Data
    public static class QuestionSpecInput {
        @NotBlank private String questionCode;
        @Min(1) private int displayOrder;
        private String variantCode = "DEFAULT";
        @NotBlank private String promptText;
        private String normalizedExpression;
        private String referenceAnswer;
        @NotNull @DecimalMin("0.01") private BigDecimal maxScore;
        @Valid private List<CriteriaItemDto> criteria = List.of();
        private TemplateRegionDto templateRegion;
        private String discrepancyNote;
        private boolean discrepancyResolved = true;
    }

    @Data
    public static class SaveSpecRequest {
        private boolean hasVariants = false;
        @NotNull @Valid private List<QuestionSpecInput> questions;
        private boolean confirmAndLock = false;
    }

    @Data
    public static class PaperUploadMappingItem {
        private int fileIndex;
        private UUID studentId;
        private String variantCode = "DEFAULT";
        private int pageOrder = 1;
        private UUID targetSubmissionId;
        private boolean replaceActivePage = false;
    }

    @Data
    public static class AssignPageRequest {
        @NotNull private UUID studentId;
        private String variantCode = "DEFAULT";
        @Min(1) private int pageOrder = 1;
    }

    @Data
    public static class AnnotationInput {
        private UUID annotationId;
        @NotNull private UUID questionId;
        @NotNull private UUID pageId;
        @NotNull @Min(1) private Integer pageVersion;
        private double x;
        private double y;
        private double w;
        private double h;
        @NotBlank private String commentText;
    }

    @Data
    public static class QuestionGradeInput {
        @NotNull private UUID questionId;
        private String ocrTranscript;
        private BigDecimal teacherScore;
        private List<CriteriaScoreDto> criteriaScores = List.of();
        private String teacherComment;
        private UUID appliedRubricRuleId;
        private Integer appliedRubricVersion;
    }

    @Data
    public static class CriteriaScoreDto {
        private String label;
        private BigDecimal score;
        private BigDecimal maxPoints;
    }

    @Data
    public static class SaveGradingRequest {
        private Integer expectedLockVersion;
        private String editClassification = "INITIAL_FINALIZE"; // INITIAL_FINALIZE | OCR_FIX | SINGLE_ADJUSTMENT | RUBRIC_REGRADE | COMMENT_ONLY
        private String reason;
        private String generalComment;
        private UUID operationId;
        @Valid private List<QuestionGradeInput> questionGrades = List.of();
        @Valid private List<AnnotationInput> annotations = List.of();
        private boolean finalizeSubmission = false;
    }

    @Data
    public static class PublishSubmissionsRequest {
        private UUID operationId;
        private List<UUID> examSubmissionIds = List.of();
        private boolean publishAllFinalized = false;
    }

    @Data
    public static class CreateRubricRuleRequest {
        private UUID operationId;
        private UUID examPeriodId;
        private String questionCode;
        @NotBlank private String title;
        private String conditionSpecJson = "{}";
        private String stepCriteriaJson = "[]";
        private BigDecimal targetScore;
        @NotBlank private String scopeType; // SINGLE_QUESTION | SELECTED_SUBMISSIONS | FUTURE_MATCHING
        private List<UUID> selectedSubmissionIds = List.of();
        private boolean applyImmediately = false;
    }

    @Data
    public static class StudentSubmitRequest {
        private UUID submitRequestId;
    }

    @Data
    public static class StudentRecheckRequest {
        private UUID requestId;
        private UUID questionId;
        @NotBlank private String reason;
    }

    @Data
    public static class TeacherRecheckReplyRequest {
        private Integer expectedLockVersion;
        private UUID operationId;
        @NotBlank private String teacherResponse;
        private boolean reviseGrades = false;
        private boolean commentOnly = false;
        private String generalComment;
        private List<QuestionGradeInput> questionGrades = List.of();
        private List<AnnotationInput> annotations = List.of();
    }

    @Data
    public static class ExamAiCallbackRequest {
        private UUID examPeriodId;
        private UUID examSubmissionId;
        private UUID questionId;
        private UUID pageId;
        private Integer pageVersion;
        private UUID specVersionId;
        private String status; // MATCHED | NEEDS_QUESTION_CHECK | UNREADABLE | OUT_OF_SCOPE | AI_ERROR
        private String ocrTranscript;
        private BigDecimal aiProposedScore;
        private String aiReason;
        private List<AiBoxDto> boxes = List.of();
    }

    @Data
    public static class AiBoxDto {
        private double x;
        private double y;
        private double w;
        private double h;
        private String commentText;
    }
}
