package com.mathvisionkids.api.assignment;

import com.mathvisionkids.api.classroom.Classroom;
import com.mathvisionkids.api.user.Teacher;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import lombok.NoArgsConstructor;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@Table(name = "assignments")
@Getter
@Setter
@NoArgsConstructor
public class Assignment {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID assignmentId;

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

    @Column(nullable = false)
    private String operationType;

    @Column(nullable = false)
    private Integer maxScore;

    @Column(nullable = false)
    private String status = "ACTIVE";

    @Column(updatable = false)
    private Instant createdAt = Instant.now();

    @Column(columnDefinition = "TEXT")
    private String description;

    @Column(name = "due_at")
    private Instant dueAt;

    @Column(name = "scheduled_at")
    private Instant scheduledAt;

    @Column(name = "closed_at")
    private Instant closedAt;

    @Column(name = "max_attempts", nullable = false, columnDefinition = "integer default 3")
    private Integer maxAttempts = 3;

    @Column(name = "hints_enabled", nullable = false, columnDefinition = "boolean default true")
    private boolean hintsEnabled = true;

    @Column(length = 20)
    private String difficulty;

    @Column(name = "target_mode", nullable = false, length = 20, columnDefinition = "varchar(20) default 'ALL_CLASS'")
    private String targetMode = "ALL_CLASS";

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "lesson_ids_json", columnDefinition = "jsonb", nullable = false)
    private List<String> lessonIds = new ArrayList<>();

    public boolean isAssignedToTeacher(UUID teacherId) {
        return teacherId.equals(classroom.getTeacher().getId());
    }
}
