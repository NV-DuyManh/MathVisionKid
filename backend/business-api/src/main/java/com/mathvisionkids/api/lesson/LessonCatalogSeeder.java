package com.mathvisionkids.api.lesson;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.mathvisionkids.api.lesson.dto.LessonDtos.LessonExampleItem;
import com.mathvisionkids.api.lesson.dto.LessonDtos.LessonPracticeItem;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.io.InputStream;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

@Component
public class LessonCatalogSeeder implements ApplicationRunner {
    private static final Logger log = LoggerFactory.getLogger(LessonCatalogSeeder.class);

    private final LessonChapterRepository chapterRepository;
    private final LessonRepository lessonRepository;
    private final ObjectMapper objectMapper;

    public LessonCatalogSeeder(
            LessonChapterRepository chapterRepository,
            LessonRepository lessonRepository,
            ObjectMapper objectMapper
    ) {
        this.chapterRepository = chapterRepository;
        this.lessonRepository = lessonRepository;
        this.objectMapper = objectMapper;
    }

    public record SeedChapter(String chapterId, Integer gradeLevel, String title, String icon, Integer sortOrder) {}
    public record SeedLesson(
            String lessonId,
            String chapterId,
            Integer gradeLevel,
            Integer sortOrder,
            String title,
            String explanation,
            List<LessonExampleItem> examples,
            List<LessonPracticeItem> practice
    ) {}
    public record SeedPayload(List<SeedChapter> chapters, List<SeedLesson> lessons) {}

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        try {
            ClassPathResource resource = new ClassPathResource("catalog/primary-lessons-seed.json");
            if (!resource.exists()) {
                log.warn("Primary lessons seed resource not found; skipping seed.");
                return;
            }
            if (chapterRepository.count() > 0 && lessonRepository.count() > 0) {
                return;
            }
            try (InputStream in = resource.getInputStream()) {
                SeedPayload payload = objectMapper.readValue(in, SeedPayload.class);
                Map<String, LessonChapter> existingChapters = chapterRepository.findAll().stream()
                        .collect(Collectors.toMap(LessonChapter::getChapterId, Function.identity()));

                for (SeedChapter sc : payload.chapters()) {
                    if (!existingChapters.containsKey(sc.chapterId())) {
                        LessonChapter chapter = new LessonChapter();
                        chapter.setChapterId(sc.chapterId());
                        chapter.setGradeLevel(sc.gradeLevel());
                        chapter.setTitle(sc.title());
                        chapter.setIcon(sc.icon() != null ? sc.icon() : "number");
                        chapter.setSortOrder(sc.sortOrder());
                        existingChapters.put(sc.chapterId(), chapterRepository.save(chapter));
                    }
                }

                Instant now = Instant.now();
                int inserted = 0;
                for (SeedLesson sl : payload.lessons()) {
                    if (lessonRepository.existsById(sl.lessonId())) continue;
                    LessonChapter chapter = existingChapters.get(sl.chapterId());
                    if (chapter == null) continue;

                    String examplesJson = objectMapper.writeValueAsString(sl.examples() != null ? sl.examples() : List.of());
                    String practiceJson = objectMapper.writeValueAsString(sl.practice() != null ? sl.practice() : List.of());

                    Lesson lesson = new Lesson();
                    lesson.setLessonId(sl.lessonId());
                    lesson.setChapter(chapter);
                    lesson.setGradeLevel(sl.gradeLevel());
                    lesson.setSortOrder(sl.sortOrder());
                    lesson.setStatus(Lesson.STATUS_PUBLISHED);
                    lesson.setHasDraftChanges(false);
                    lesson.setDraftRevision(1L);
                    lesson.setPublishedVersion(1);
                    lesson.setDraftTitle(sl.title());
                    lesson.setDraftExplanation(sl.explanation() != null ? sl.explanation() : "");
                    lesson.setDraftExamplesJson(examplesJson);
                    lesson.setDraftPracticeJson(practiceJson);
                    lesson.setPublishedChapter(chapter);
                    lesson.setPublishedGradeLevel(sl.gradeLevel());
                    lesson.setPublishedSortOrder(sl.sortOrder());
                    lesson.setPublishedTitle(sl.title());
                    lesson.setPublishedExplanation(sl.explanation() != null ? sl.explanation() : "");
                    lesson.setPublishedExamplesJson(examplesJson);
                    lesson.setPublishedPracticeJson(practiceJson);
                    lesson.setCreatedAt(now);
                    lesson.setUpdatedAt(now);
                    lesson.setPublishedAt(now);
                    lessonRepository.save(lesson);
                    inserted++;
                }
                if (inserted > 0) {
                    log.info("Seeded {} primary math lessons across {} chapters.", inserted, existingChapters.size());
                }
            }
        } catch (Exception e) {
            log.error("Failed to seed primary lessons catalog", e);
        }
    }
}
