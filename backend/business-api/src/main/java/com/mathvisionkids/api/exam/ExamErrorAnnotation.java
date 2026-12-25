package com.mathvisionkids.api.exam;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "exam_error_annotations")
@Getter
@Setter
@NoArgsConstructor
public class ExamErrorAnnotation {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID annotationId;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "exam_submission_id", nullable = false)
    private ExamSubmission examSubmission;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "question_id", nullable = false)
    private ExamQuestion question;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "page_id", nullable = false)
    private ExamSubmissionPage page;

    @Column(nullable = false)
    private Integer pageVersion;

    @Column(name = "bbox_x", nullable = false, precision = 7, scale = 5)
    private BigDecimal bboxX;

    @Column(name = "bbox_y", nullable = false, precision = 7, scale = 5)
    private BigDecimal bboxY;

    @Column(name = "bbox_w", nullable = false, precision = 7, scale = 5)
    private BigDecimal bboxW;

    @Column(name = "bbox_h", nullable = false, precision = 7, scale = 5)
    private BigDecimal bboxH;

    @Column(nullable = false, columnDefinition = "TEXT")
    private String commentText;

    @Column(nullable = false, length = 24)
    private String sourceType; // AI | TEACHER

    @Column(nullable = false)
    private boolean deleted = false;

    @Column(updatable = false)
    private Instant createdAt = Instant.now();

    private Instant updatedAt = Instant.now();
}
