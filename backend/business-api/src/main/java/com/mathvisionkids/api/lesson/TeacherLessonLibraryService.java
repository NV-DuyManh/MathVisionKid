package com.mathvisionkids.api.lesson;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.mathvisionkids.api.common.ApiException;
import com.mathvisionkids.api.lesson.dto.LessonDtos;
import com.mathvisionkids.api.user.Teacher;
import com.mathvisionkids.api.user.TeacherRepository;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Data;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.*;

@Service
public class TeacherLessonLibraryService {

    private final LessonRepository lessonRepository;
    private final LessonChapterRepository chapterRepository;
    private final TeacherLessonFavoriteRepository favoriteRepository;
    private final TeacherLessonCollectionRepository collectionRepository;
    private final TeacherLessonCollectionItemRepository collectionItemRepository;
    private final TeacherRepository teacherRepository;
    private final ObjectMapper objectMapper;

    public TeacherLessonLibraryService(LessonRepository lessonRepository,
                                       LessonChapterRepository chapterRepository,
                                       TeacherLessonFavoriteRepository favoriteRepository,
                                       TeacherLessonCollectionRepository collectionRepository,
                                       TeacherLessonCollectionItemRepository collectionItemRepository,
                                       TeacherRepository teacherRepository,
                                       ObjectMapper objectMapper) {
        this.lessonRepository = lessonRepository;
        this.chapterRepository = chapterRepository;
        this.favoriteRepository = favoriteRepository;
        this.collectionRepository = collectionRepository;
        this.collectionItemRepository = collectionItemRepository;
        this.teacherRepository = teacherRepository;
        this.objectMapper = objectMapper;
    }

    private Teacher requireTeacher(String email) {
        return teacherRepository.findByEmail(email)
                .orElseThrow(() -> new ApiException("NOT_FOUND", "Không tìm thấy giáo viên.", HttpStatus.NOT_FOUND));
    }

    @Transactional(readOnly = true)
    public LibraryCatalogDto getCatalog(String email, Integer gradeLevel, String chapterId, String q, boolean favoritesOnly) {
        Teacher teacher = requireTeacher(email);
        Set<String> favIds = new HashSet<>();
        for (TeacherLessonFavorite f : favoriteRepository.findByTeacherId(teacher.getId())) {
            favIds.add(f.getLessonId());
        }

        List<LessonChapter> chapters = gradeLevel != null
                ? chapterRepository.findByGradeLevelOrderBySortOrderAsc(gradeLevel)
                : chapterRepository.findAllByOrderByGradeLevelAscSortOrderAsc();

        String query = q == null ? "" : q.trim().toLowerCase(Locale.ROOT);
        List<TeacherLessonDto> lessons = lessonRepository.findAllPublished().stream()
                .filter(l -> gradeLevel == null || Objects.equals(l.getPublishedGradeLevel(), gradeLevel))
                .filter(l -> chapterId == null || chapterId.isBlank()
                        || (l.getPublishedChapter() != null && l.getPublishedChapter().getChapterId().equals(chapterId)))
                .filter(l -> !favoritesOnly || favIds.contains(l.getLessonId()))
                .filter(l -> query.isEmpty()
                        || (l.getPublishedTitle() != null && l.getPublishedTitle().toLowerCase(Locale.ROOT).contains(query))
                        || (l.getPublishedExplanation() != null && l.getPublishedExplanation().toLowerCase(Locale.ROOT).contains(query)))
                .map(l -> toDto(l, favIds.contains(l.getLessonId())))
                .toList();

        List<CollectionDto> collections = collectionRepository.findByTeacherIdOrderByCreatedAtDesc(teacher.getId()).stream()
                .map(c -> {
                    var dto = new CollectionDto();
                    dto.setCollectionId(c.getCollectionId());
                    dto.setName(c.getName());
                    dto.setDescription(c.getDescription());
                    dto.setLessonIds(collectionItemRepository
                            .findByCollection_CollectionIdOrderBySortOrderAscCreatedAtAsc(c.getCollectionId())
                            .stream().map(TeacherLessonCollectionItem::getLessonId).toList());
                    dto.setCreatedAt(c.getCreatedAt());
                    return dto;
                })
                .toList();

        var res = new LibraryCatalogDto();
        res.setChapters(chapters.stream().map(c -> new LessonDtos.LessonChapterSummary(
                c.getChapterId(), c.getGradeLevel(), c.getTitle(), c.getIcon(), c.getSortOrder())).toList());
        res.setLessons(lessons);
        res.setCollections(collections);
        return res;
    }

    @Transactional(readOnly = true)
    public TeacherLessonDto getLessonDetail(String email, String lessonId) {
        Teacher teacher = requireTeacher(email);
        Lesson l = lessonRepository.findPublishedByIdWithChapter(lessonId)
                .orElseThrow(() -> new ApiException("NOT_FOUND", "Không tìm thấy bài học.", HttpStatus.NOT_FOUND));
        boolean fav = favoriteRepository.findByTeacherIdAndLessonId(teacher.getId(), lessonId).isPresent();
        return toDto(l, fav);
    }

    @Transactional
    public Map<String, Object> setFavorite(String email, String lessonId, boolean favorite) {
        Teacher teacher = requireTeacher(email);
        lessonRepository.findPublishedByIdWithChapter(lessonId)
                .orElseThrow(() -> new ApiException("NOT_FOUND", "Không tìm thấy bài học.", HttpStatus.NOT_FOUND));
        if (favorite) {
            if (favoriteRepository.findByTeacherIdAndLessonId(teacher.getId(), lessonId).isEmpty()) {
                TeacherLessonFavorite fav = new TeacherLessonFavorite();
                fav.setTeacherId(teacher.getId());
                fav.setLessonId(lessonId);
                favoriteRepository.save(fav);
            }
        } else {
            favoriteRepository.deleteByTeacherIdAndLessonId(teacher.getId(), lessonId);
        }
        return Map.of("lessonId", lessonId, "favorite", favorite);
    }

    @Transactional
    public CollectionDto createCollection(String email, CreateCollectionRequest req) {
        Teacher teacher = requireTeacher(email);
        TeacherLessonCollection col = new TeacherLessonCollection();
        col.setTeacherId(teacher.getId());
        col.setName(req.getName().trim());
        col.setDescription(req.getDescription() != null && !req.getDescription().isBlank() ? req.getDescription().trim() : null);
        TeacherLessonCollection saved = collectionRepository.save(col);

        var dto = new CollectionDto();
        dto.setCollectionId(saved.getCollectionId());
        dto.setName(saved.getName());
        dto.setDescription(saved.getDescription());
        dto.setLessonIds(List.of());
        dto.setCreatedAt(saved.getCreatedAt());
        return dto;
    }

    @Transactional
    public CollectionDto addLessonToCollection(String email, UUID collectionId, String lessonId) {
        Teacher teacher = requireTeacher(email);
        TeacherLessonCollection col = collectionRepository.findById(collectionId)
                .orElseThrow(() -> new ApiException("NOT_FOUND", "Không tìm thấy bộ sưu tập.", HttpStatus.NOT_FOUND));
        if (!col.getTeacherId().equals(teacher.getId())) {
            throw new ApiException("FORBIDDEN", "Bạn không có quyền chỉnh sửa bộ sưu tập này.", HttpStatus.FORBIDDEN);
        }
        lessonRepository.findPublishedByIdWithChapter(lessonId)
                .orElseThrow(() -> new ApiException("NOT_FOUND", "Không tìm thấy bài học.", HttpStatus.NOT_FOUND));
        if (collectionItemRepository.findByCollection_CollectionIdAndLessonId(collectionId, lessonId).isEmpty()) {
            TeacherLessonCollectionItem item = new TeacherLessonCollectionItem();
            item.setCollection(col);
            item.setLessonId(lessonId);
            collectionItemRepository.save(item);
        }
        var dto = new CollectionDto();
        dto.setCollectionId(col.getCollectionId());
        dto.setName(col.getName());
        dto.setDescription(col.getDescription());
        dto.setLessonIds(collectionItemRepository
                .findByCollection_CollectionIdOrderBySortOrderAscCreatedAtAsc(col.getCollectionId())
                .stream().map(TeacherLessonCollectionItem::getLessonId).toList());
        dto.setCreatedAt(col.getCreatedAt());
        return dto;
    }

    @Transactional
    public void removeLessonFromCollection(String email, UUID collectionId, String lessonId) {
        Teacher teacher = requireTeacher(email);
        TeacherLessonCollection col = collectionRepository.findById(collectionId)
                .orElseThrow(() -> new ApiException("NOT_FOUND", "Không tìm thấy bộ sưu tập.", HttpStatus.NOT_FOUND));
        if (!col.getTeacherId().equals(teacher.getId())) {
            throw new ApiException("FORBIDDEN", "Bạn không có quyền chỉnh sửa bộ sưu tập này.", HttpStatus.FORBIDDEN);
        }
        collectionItemRepository.deleteByCollection_CollectionIdAndLessonId(collectionId, lessonId);
    }

    @Transactional
    public void deleteCollection(String email, UUID collectionId) {
        Teacher teacher = requireTeacher(email);
        TeacherLessonCollection col = collectionRepository.findById(collectionId)
                .orElseThrow(() -> new ApiException("NOT_FOUND", "Không tìm thấy bộ sưu tập.", HttpStatus.NOT_FOUND));
        if (!col.getTeacherId().equals(teacher.getId())) {
            throw new ApiException("FORBIDDEN", "Bạn không có quyền xóa bộ sưu tập này.", HttpStatus.FORBIDDEN);
        }
        collectionRepository.delete(col);
    }

    private TeacherLessonDto toDto(Lesson l, boolean favorite) {
        var dto = new TeacherLessonDto();
        dto.setLessonId(l.getLessonId());
        dto.setChapterId(l.getPublishedChapter() != null ? l.getPublishedChapter().getChapterId() : l.getChapter().getChapterId());
        dto.setChapterTitle(l.getPublishedChapter() != null ? l.getPublishedChapter().getTitle() : l.getChapter().getTitle());
        dto.setGradeLevel(l.getPublishedGradeLevel() != null ? l.getPublishedGradeLevel() : l.getGradeLevel());
        dto.setSortOrder(l.getPublishedSortOrder() != null ? l.getPublishedSortOrder() : l.getSortOrder());
        dto.setTitle(l.getPublishedTitle() != null ? l.getPublishedTitle() : l.getDraftTitle());
        dto.setExplanation(l.getPublishedExplanation() != null ? l.getPublishedExplanation() : l.getDraftExplanation());
        dto.setFavorite(favorite);
        dto.setExamples(parseJsonList(l.getPublishedExamplesJson(), new TypeReference<>() {}));
        dto.setPractice(parseJsonList(l.getPublishedPracticeJson(), new TypeReference<>() {}));
        return dto;
    }

    private <T> List<T> parseJsonList(String json, TypeReference<List<T>> type) {
        if (json == null || json.isBlank()) return List.of();
        try {
            return objectMapper.readValue(json, type);
        } catch (Exception ex) {
            return List.of();
        }
    }

    @Data
    public static class CreateCollectionRequest {
        @NotBlank(message = "Tên bộ sưu tập là bắt buộc.")
        @Size(max = 120)
        private String name;
        @Size(max = 500)
        private String description;
    }

    @Data
    public static class CollectionDto {
        private UUID collectionId;
        private String name;
        private String description;
        private List<String> lessonIds;
        private Instant createdAt;
    }

    @Data
    public static class TeacherLessonDto {
        private String lessonId;
        private String chapterId;
        private String chapterTitle;
        private Integer gradeLevel;
        private Integer sortOrder;
        private String title;
        private String explanation;
        private boolean favorite;
        private List<LessonDtos.LessonExampleItem> examples;
        private List<LessonDtos.LessonPracticeItem> practice;
    }

    @Data
    public static class LibraryCatalogDto {
        private List<LessonDtos.LessonChapterSummary> chapters;
        private List<TeacherLessonDto> lessons;
        private List<CollectionDto> collections;
    }
}
