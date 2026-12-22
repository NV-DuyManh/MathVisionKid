package com.mathvisionkids.api.dashboard;

import lombok.Data;
import java.util.List;
import java.util.UUID;

@Data
public class DashboardResponse {
    private int todayTotal;
    private int processedCount;
    private int reviewRequiredCount;
    private UUID nextReviewBatchId;
    private List<RecentBatchSummary> recentBatches;

    private String range;
    private UUID classId;
    private int totalClasses;
    private int totalStudents;
    private int activeStudents;
    private int pendingReview;
    private int openAssignments;
    private int needsAttentionCount;
    private boolean hasAnyData;

    private List<DailyActivityPoint> dailyActivity;
    private List<CommonErrorSummary> commonErrors;
    private List<AttentionStudentSummary> attentionStudents;
    private List<PendingReviewSummary> pendingReviewItems;
    private List<OpenAssignmentSummary> openAssignmentList;
    private List<OpenQuizSummary> openQuizList;
    private SupportedScopeInfo supportedScope;

    @Data
    public static class RecentBatchSummary {
        private UUID batchId;
        private String assignmentTitle;
        private String status;
        private int totalCount;
        private int processedCount;
        private int reviewRequiredCount;
        private int pendingReviewCount;
        private String createdAt;
    }

    @Data
    public static class DailyActivityPoint {
        private String date;
        private String label;
        private int submissions;
        private int reviewed;
    }

    @Data
    public static class CommonErrorSummary {
        private String code;
        private String label;
        private int count;
    }

    @Data
    public static class AttentionStudentSummary {
        private UUID studentId;
        private String studentName;
        private UUID classId;
        private String className;
        private String reason;
        private int flaggedCount;
        private UUID latestSubmissionId;
    }

    @Data
    public static class PendingReviewSummary {
        private UUID submissionId;
        private UUID batchId;
        private String studentName;
        private String className;
        private String assignmentTitle;
        private String status;
        private String reason;
        private String createdAt;
    }

    @Data
    public static class OpenAssignmentSummary {
        private UUID assignmentId;
        private UUID classId;
        private String className;
        private String title;
        private String operationType;
        private int submissionCount;
        private String createdAt;
    }

    @Data
    public static class OpenQuizSummary {
        private UUID quizId;
        private String title;
        private String className;
        private String status;
    }

    @Data
    public static class SupportedScopeInfo {
        private List<String> operations;
        private int minDigits;
        private int maxDigits;
        private List<Integer> gradeLevels;
        private String autoGradableSummary;
        private String outOfScopeSummary;
        private String feedbackNotice;
    }
}
