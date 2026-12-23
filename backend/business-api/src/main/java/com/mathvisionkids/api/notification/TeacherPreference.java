package com.mathvisionkids.api.notification;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "teacher_preferences")
@Getter
@Setter
@NoArgsConstructor
public class TeacherPreference {
    @Id
    @Column(name = "teacher_id")
    private UUID teacherId;

    @Column(name = "notify_pending_review", nullable = false)
    private boolean notifyPendingReview = true;

    @Column(name = "notify_retake_or_complaint", nullable = false)
    private boolean notifyRetakeOrComplaint = true;

    @Column(name = "notify_late_submission", nullable = false)
    private boolean notifyLateSubmission = true;

    @Column(name = "notify_quiz_ended", nullable = false)
    private boolean notifyQuizEnded = true;

    @Column(name = "notify_early_warning", nullable = false)
    private boolean notifyEarlyWarning = true;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt = Instant.now();
}
