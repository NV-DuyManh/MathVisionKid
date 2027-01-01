package com.mathvisionkids.api.exam;

import com.mathvisionkids.api.user.Teacher;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "exam_grade_versions")
@Getter
@Setter
@NoArgsConstructor
public class ExamGradeVersion {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID gradeVersionId;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "exam_submission_id", nullable = false)
    private ExamSubmission examSubmission;

    @Column(nullable = false)
    private Integer versionNumber;

    @Column(nullable = false)
    private Integer lockVersion = 1;

    @Column(nullable = false, precision = 8, scale = 2)
    private BigDecimal totalScore;

    @Column(nullable = false, precision = 8, scale = 2)
    private BigDecimal maxScore;

    @Column(nullable = false, columnDefinition = "TEXT")
    private String questionScoresSnapshotJson;

    @Column(columnDefinition = "TEXT")
    private String generalComment;

    @Column(columnDefinition = "TEXT")
    private String reason;

    @Column(nullable = false, length = 32)
    private String editClassification;

    @Column(nullable = false)
    private boolean isPublished = false;

    private Instant publishedAt;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "created_by", nullable = false)
    private Teacher createdBy;

    @Column(updatable = false)
    private Instant createdAt = Instant.now();
}
