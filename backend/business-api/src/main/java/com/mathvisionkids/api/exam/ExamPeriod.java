package com.mathvisionkids.api.exam;

import com.mathvisionkids.api.classroom.Classroom;
import com.mathvisionkids.api.user.Teacher;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "exam_periods")
@Getter
@Setter
@NoArgsConstructor
public class ExamPeriod {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID examPeriodId;

    @Column(name = "creation_request_id", updatable = false)
    private UUID creationRequestId;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "class_id", nullable = false)
    private Classroom classroom;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "teacher_id", nullable = false)
    private Teacher teacher;

    @Column(nullable = false)
    private String title;

    @Column(nullable = false, length = 32)
    private String sourceMode; // PAPER_EXAM | TIMED_HOMEWORK

    @Column(nullable = false, length = 32)
    private String status = "DRAFT"; // DRAFT | CONFIRMED | ACTIVE | CLOSED

    private Integer publishedSpecVersion;

    @Column(nullable = false)
    private boolean lockTutorDuringWork = false;

    private Instant workOpensAt;

    private Instant workClosesAt;

    private Integer durationMinutes;

    @Column(nullable = false)
    private Integer uploadGraceMinutes = 5;

    @Column(updatable = false)
    private Instant createdAt = Instant.now();

    private Instant updatedAt = Instant.now();

    public boolean isOwnedByTeacher(UUID actorTeacherId) {
        return actorTeacherId != null
                && teacher != null
                && actorTeacherId.equals(teacher.getId())
                && classroom != null
                && classroom.getTeacher() != null
                && actorTeacherId.equals(classroom.getTeacher().getId());
    }
}
