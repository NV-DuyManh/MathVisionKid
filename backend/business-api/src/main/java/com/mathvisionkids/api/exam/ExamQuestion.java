package com.mathvisionkids.api.exam;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "exam_questions")
@Getter
@Setter
@NoArgsConstructor
public class ExamQuestion {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID questionId;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "spec_version_id", nullable = false)
    private ExamSpecVersion specVersion;

    @Column(nullable = false, length = 64)
    private String questionCode;

    @Column(nullable = false)
    private Integer displayOrder;

    @Column(nullable = false, length = 16)
    private String variantCode = "DEFAULT";

    @Column(nullable = false, columnDefinition = "TEXT")
    private String promptText;

    private String normalizedExpression;

    private String referenceAnswer;

    @Column(nullable = false, precision = 8, scale = 2)
    private BigDecimal maxScore;

    @Column(nullable = false, columnDefinition = "TEXT")
    private String criteriaJson = "[]";

    @Column(columnDefinition = "TEXT")
    private String templateRegionJson;

    @Column(columnDefinition = "TEXT")
    private String discrepancyNote;

    @Column(nullable = false)
    private boolean discrepancyResolved = true;

    @Column(updatable = false)
    private Instant createdAt = Instant.now();
}
