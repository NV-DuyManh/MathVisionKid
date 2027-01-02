package com.mathvisionkids.api.exam;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "exam_question_grades")
@Getter
@Setter
@NoArgsConstructor
public class ExamQuestionGrade {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID questionGradeId;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "exam_submission_id", nullable = false)
    private ExamSubmission examSubmission;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "question_id", nullable = false)
    private ExamQuestion question;

    @Column(columnDefinition = "TEXT")
    private String ocrTranscript;

    @Column(precision = 8, scale = 2)
    private BigDecimal aiProposedScore;

    @Column(nullable = false, length = 32)
    private String aiStatus = "PENDING"; // PENDING | MATCHED | NEEDS_QUESTION_CHECK | UNREADABLE | OUT_OF_SCOPE | AI_ERROR

    private UUID aiJobId;

    @Column(columnDefinition = "TEXT")
    private String aiReason;

    @Column(precision = 8, scale = 2)
    private BigDecimal teacherScore;

    @Column(nullable = false, columnDefinition = "TEXT")
    private String teacherCriteriaScoresJson = "[]";

    @Column(columnDefinition = "TEXT")
    private String teacherComment;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "applied_rubric_rule_id")
    private RubricRule appliedRubricRule;

    private Integer appliedRubricVersion;

    @Column(nullable = false, length = 32)
    private String status = "PENDING"; // PENDING | NEEDS_QUESTION_CHECK | AI_PROPOSED | GRADED | MANUAL_REQUIRED

    private Instant updatedAt = Instant.now();
}
