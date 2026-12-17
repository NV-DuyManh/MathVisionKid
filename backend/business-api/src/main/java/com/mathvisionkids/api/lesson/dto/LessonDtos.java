package com.mathvisionkids.api.lesson.dto;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public final class LessonDtos {
    private LessonDtos() {}

    public record LessonExampleItem(
            String id,
            String level,
            String prompt,
            String answer,
            String hint
    ) {}

    public record LessonPracticeItem(
            String id,
            String prompt,
            String answer,
            String hint,
            String curriculumProblemId
    ) {}

    public record LessonChapterSummary(
            String chapterId,
            Integer gradeLevel,
            String title,
            String icon,
            Integer sortOrder
    ) {}

    public record AdminLessonSummary(
            String lessonId,
            String chapterId,
            String chapterTitle,
            Integer chapterOrder,
            Integer gradeLevel,
            Integer sortOrder,
            String title,
            String status,
            boolean hasDraftChanges,
            Long revision,
            Integer publishedVersion,
            Instant updatedAt,
            Instant publishedAt
    ) {}

    public record LessonContentSnapshot(
            String title,
            String explanation,
            List<LessonExampleItem> examples,
            List<LessonPracticeItem> practice
    ) {}

    public record AdminLessonDetail(
            String lessonId,
            String chapterId,
            String chapterTitle,
            Integer gradeLevel,
            Integer sortOrder,
            String status,
            boolean hasDraftChanges,
            Long revision,
            Integer publishedVersion,
            LessonContentSnapshot draft,
            LessonContentSnapshot published,
            Instant createdAt,
            Instant updatedAt,
            Instant publishedAt
    ) {}

    public record CreateLessonRequest(
            Integer gradeLevel,
            String chapterId,
            Integer sortOrder,
            String title,
            String explanation,
            List<LessonExampleItem> examples,
            List<LessonPracticeItem> practice
    ) {}

    public record UpdateLessonRequest(
            Integer gradeLevel,
            String chapterId,
            Integer sortOrder,
            Long revision,
            String title,
            String explanation,
            List<LessonExampleItem> examples,
            List<LessonPracticeItem> practice
    ) {}

    public record PublishLessonRequest(
            Long revision,
            UUID operationId
    ) {}

    public record HideLessonRequest(
            Long revision
    ) {}

    public record StudentLessonDto(
            String lessonId,
            String chapterId,
            Integer gradeLevel,
            Integer sortOrder,
            Integer publishedVersion,
            String title,
            String explanation,
            List<LessonExampleItem> examples,
            List<StudentPracticeItem> practice
    ) {}

    public record StudentPracticeItem(
            String id,
            String prompt,
            String answer,
            String hint,
            String curriculumProblemId,
            String completionKey
    ) {}

    public record StudentChapterDto(
            String chapterId,
            Integer gradeLevel,
            String title,
            String icon,
            Integer sortOrder,
            List<StudentLessonDto> lessons
    ) {}

    public record StudentLessonCatalogResponse(
            Integer gradeLevel,
            List<StudentChapterDto> chapters
    ) {}
}
