package com.mathvisionkids.api.lesson;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "lessons")
@Getter
@Setter
@NoArgsConstructor
public class Lesson {
    public static final String STATUS_DRAFT = "DRAFT";
    public static final String STATUS_PUBLISHED = "PUBLISHED";
    public static final String STATUS_HIDDEN = "HIDDEN";

    @Id
    @Column(name = "lesson_id", length = 160)
    private String lessonId;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "chapter_id", nullable = false)
    private LessonChapter chapter;

    @JdbcTypeCode(SqlTypes.SMALLINT)
    @Column(name = "grade_level", nullable = false)
    private Integer gradeLevel;

    @Column(name = "sort_order", nullable = false)
    private Integer sortOrder;

    @Column(nullable = false, length = 20)
    private String status = STATUS_DRAFT;

    @Column(name = "has_draft_changes", nullable = false)
    private boolean hasDraftChanges = false;

    @Column(name = "draft_revision", nullable = false)
    private Long draftRevision = 1L;

    @Column(name = "published_version", nullable = false)
    private Integer publishedVersion = 0;

    @Column(name = "last_publish_operation_id")
    private UUID lastPublishOperationId;

    @Column(name = "draft_title", nullable = false, length = 255)
    private String draftTitle;

    @Column(name = "draft_explanation", nullable = false, columnDefinition = "TEXT")
    private String draftExplanation = "";

    @Column(name = "draft_examples_json", nullable = false, columnDefinition = "TEXT")
    private String draftExamplesJson = "[]";

    @Column(name = "draft_practice_json", nullable = false, columnDefinition = "TEXT")
    private String draftPracticeJson = "[]";

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "published_chapter_id")
    private LessonChapter publishedChapter;

    @JdbcTypeCode(SqlTypes.SMALLINT)
    @Column(name = "published_grade_level")
    private Integer publishedGradeLevel;

    @Column(name = "published_sort_order")
    private Integer publishedSortOrder;

    @Column(name = "published_title", length = 255)
    private String publishedTitle;

    @Column(name = "published_explanation", columnDefinition = "TEXT")
    private String publishedExplanation;

    @Column(name = "published_examples_json", columnDefinition = "TEXT")
    private String publishedExamplesJson;

    @Column(name = "published_practice_json", columnDefinition = "TEXT")
    private String publishedPracticeJson;

    @Column(name = "created_by")
    private UUID createdBy;

    @Column(name = "updated_by")
    private UUID updatedBy;

    @Column(name = "published_by")
    private UUID publishedBy;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt = Instant.now();

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt = Instant.now();

    @Column(name = "published_at")
    private Instant publishedAt;
}
