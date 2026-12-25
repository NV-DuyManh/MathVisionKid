package com.mathvisionkids.api.exam;

import com.mathvisionkids.api.user.Student;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "timed_attempts")
@Getter
@Setter
@NoArgsConstructor
public class TimedAttempt {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID attemptId;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "exam_period_id", nullable = false)
    private ExamPeriod examPeriod;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "spec_version_id", nullable = false)
    private ExamSpecVersion specVersion;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "student_id", nullable = false)
    private Student student;

    @Column(nullable = false, length = 16)
    private String variantCode = "DEFAULT";

    @Column(nullable = false)
    private Instant startedAt;

    @Column(nullable = false)
    private Instant workEndsAt;

    @Column(nullable = false)
    private Instant submitEndsAt;

    @Column(nullable = false)
    private boolean tutorLocked = false;

    private Instant submittedAt;

    @Column(length = 64)
    private String receiptCode;

    private UUID submitRequestId;

    @Column(nullable = false, length = 24)
    private String status = "IN_PROGRESS"; // IN_PROGRESS | UPLOAD_WINDOW | SUBMITTED | EXPIRED

    @Column(updatable = false)
    private Instant createdAt = Instant.now();
}
