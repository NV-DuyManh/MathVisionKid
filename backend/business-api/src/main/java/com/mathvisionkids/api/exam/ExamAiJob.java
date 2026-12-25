package com.mathvisionkids.api.exam;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "exam_ai_jobs")
@Getter
@Setter
@NoArgsConstructor
public class ExamAiJob {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID jobId;

    @Column(nullable = false)
    private UUID examPeriodId;

    private UUID examSubmissionId;

    private UUID questionId;

    private UUID pageId;

    private Integer pageVersion;

    @Column(nullable = false)
    private UUID specVersionId;

    @Column(nullable = false, length = 32)
    private String jobType; // DOC_PARSE | PAGE_CLASSIFY | QUESTION_GRADE

    @Column(nullable = false, length = 24)
    private String status = "PENDING"; // PENDING | QUEUED | COMPLETED | FAILED | SUPERSEDED

    @Column(updatable = false)
    private Instant createdAt = Instant.now();

    private Instant completedAt;
}
