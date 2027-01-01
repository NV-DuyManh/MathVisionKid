package com.mathvisionkids.api.exam;

import com.mathvisionkids.api.user.Student;
import com.mathvisionkids.api.user.Teacher;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "timed_student_overrides")
@Getter
@Setter
@NoArgsConstructor
public class TimedStudentOverride {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID overrideId;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "exam_period_id", nullable = false)
    private ExamPeriod examPeriod;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "student_id", nullable = false)
    private Student student;

    @Column(nullable = false)
    private Integer extraDurationMinutes = 0;

    private Instant customWorkClosesAt;

    private Integer customUploadGraceMinutes;

    private Instant extraSubmitUntil;

    @Column(columnDefinition = "TEXT")
    private String reason;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "granted_by", nullable = false)
    private Teacher grantedBy;

    private Instant updatedAt = Instant.now();
}
