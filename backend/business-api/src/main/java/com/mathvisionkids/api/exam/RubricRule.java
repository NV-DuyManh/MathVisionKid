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
@Table(name = "rubric_rules")
@Getter
@Setter
@NoArgsConstructor
public class RubricRule {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID ruleId;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "teacher_id", nullable = false)
    private Teacher teacher;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "exam_period_id")
    private ExamPeriod examPeriod;

    @Column(length = 64)
    private String questionCode;

    @Column(nullable = false)
    private Integer ruleVersion = 1;

    @Column(nullable = false)
    private String title;

    @Column(nullable = false, columnDefinition = "TEXT")
    private String conditionSpecJson = "{}";

    @Column(nullable = false, columnDefinition = "TEXT")
    private String stepCriteriaJson = "[]";

    @Column(precision = 8, scale = 2)
    private BigDecimal targetScore;

    @Column(nullable = false, length = 32)
    private String sourceType; // OCR_FIX | SINGLE_ADJUSTMENT | TEACHER_RULE

    @Column(nullable = false, length = 32)
    private String scopeType; // SINGLE_QUESTION | SELECTED_SUBMISSIONS | FUTURE_MATCHING

    @Column(nullable = false)
    private boolean active = true;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "confirmed_by", nullable = false)
    private Teacher confirmedBy;

    @Column(nullable = false)
    private Instant confirmedAt = Instant.now();

    @Column(updatable = false)
    private Instant createdAt = Instant.now();
}
