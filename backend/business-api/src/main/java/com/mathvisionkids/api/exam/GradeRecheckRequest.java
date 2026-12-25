package com.mathvisionkids.api.exam;

import com.mathvisionkids.api.user.Student;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "grade_recheck_requests")
@Getter
@Setter
@NoArgsConstructor
public class GradeRecheckRequest {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID recheckId;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "exam_submission_id", nullable = false)
    private ExamSubmission examSubmission;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "published_grade_version_id", nullable = false)
    private ExamGradeVersion publishedGradeVersion;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "question_id")
    private ExamQuestion question;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "student_id", nullable = false)
    private Student student;

    private UUID requestId;

    @Column(nullable = false, columnDefinition = "TEXT")
    private String reason;

    @Column(nullable = false, length = 24)
    private String status = "SUBMITTED"; // SUBMITTED | REVIEWING | RESOLVED

    @Column(columnDefinition = "TEXT")
    private String teacherResponse;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "resolved_grade_version_id")
    private ExamGradeVersion resolvedGradeVersion;

    @Column(precision = 8, scale = 2)
    private BigDecimal beforeScore;

    @Column(precision = 8, scale = 2)
    private BigDecimal afterScore;

    @Column(updatable = false)
    private Instant createdAt = Instant.now();

    private Instant updatedAt = Instant.now();

    private Instant resolvedAt;
}
