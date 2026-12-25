package com.mathvisionkids.api.exam;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "exam_submission_pages")
@Getter
@Setter
@NoArgsConstructor
public class ExamSubmissionPage {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID pageId;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "exam_submission_id", nullable = false)
    private ExamSubmission examSubmission;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "exam_period_id", nullable = false)
    private ExamPeriod examPeriod;

    @Column(nullable = false)
    private Integer pageVersion = 1;

    @Column(nullable = false)
    private Integer pageOrder = 1;

    @Column(nullable = false)
    private boolean isActive = true;

    @Column(nullable = false, length = 512)
    private String storageKey;

    @Column(nullable = false, length = 100)
    private String contentType;

    @Column(nullable = false)
    private Long fileSize;

    @Column(nullable = false, length = 64)
    private String sha256;

    @Column(nullable = false)
    private Integer orientationDeg = 0;

    @Column(nullable = false)
    private Integer widthPx;

    @Column(nullable = false)
    private Integer heightPx;

    @Column(length = 64)
    private String detectedStudentCode;

    @Column(length = 16)
    private String detectedVariantCode;

    @Column(precision = 5, scale = 4)
    private BigDecimal matchConfidence;

    @Column(length = 64)
    private String exceptionFlag;

    @Column(nullable = false, length = 24)
    private String uploadedByRole;

    @Column(updatable = false)
    private Instant createdAt = Instant.now();
}
