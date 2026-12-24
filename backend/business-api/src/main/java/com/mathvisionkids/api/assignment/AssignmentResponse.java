package com.mathvisionkids.api.assignment;

import lombok.Data;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

@Data
public class AssignmentResponse {
    private UUID assignmentId;
    private UUID classId;
    private String className;
    private String title;
    private String description;
    private String operationType;
    private Integer maxScore;
    private String status;
    private String effectiveStatus;
    private Instant dueAt;
    private Instant scheduledAt;
    private Instant closedAt;
    private Integer maxAttempts;
    private boolean hintsEnabled;
    private String difficulty;
    private String targetMode;
    private List<String> lessonIds;
    private List<UUID> targetStudentIds;
    private int totalTargetCount;
    private int submittedCount;
    private int reviewedCount;
    private Instant createdAt;
}
