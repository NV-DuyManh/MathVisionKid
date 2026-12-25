package com.mathvisionkids.api.exam;

import com.mathvisionkids.api.user.Student;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "exam_submissions")
@Getter
@Setter
@NoArgsConstructor
public class ExamSubmission {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID examSubmissionId;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "exam_period_id", nullable = false)
    private ExamPeriod examPeriod;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "spec_version_id", nullable = false)
    private ExamSpecVersion specVersion;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "student_id")
    private Student student;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "attempt_id")
    private TimedAttempt attempt;

    @Column(nullable = false, length = 32)
    private String sourceChannel; // TEACHER_PAPER_UPLOAD | STUDENT_TIMED_UPLOAD

    @Column(nullable = false, length = 16)
    private String variantCode = "DEFAULT";

    @Column(nullable = false, length = 32)
    private String status = "ABSENT_NO_PAPER"; // ABSENT_NO_PAPER | UNASSIGNED_EXCEPTION | UPLOADED | ANALYZING | NEEDS_REVIEW | FINALIZED | PUBLISHED

    private String exceptionReason;

    private UUID currentPublishedVersionId;

    @Column(updatable = false)
    private Instant createdAt = Instant.now();

    private Instant updatedAt = Instant.now();
}
