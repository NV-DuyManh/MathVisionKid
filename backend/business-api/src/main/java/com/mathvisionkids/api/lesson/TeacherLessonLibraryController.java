package com.mathvisionkids.api.lesson;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.security.Principal;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/teacher/library")
@Tag(name = "Teacher Lesson Library", description = "Thư viện bài giảng Toán tiểu học (lớp 1–5), yêu thích và bộ sưu tập giáo viên")
public class TeacherLessonLibraryController {

    private final TeacherLessonLibraryService libraryService;

    public TeacherLessonLibraryController(TeacherLessonLibraryService libraryService) {
        this.libraryService = libraryService;
    }

    @GetMapping
    @Operation(summary = "Danh sách bài học đã phát hành theo khối lớp, chương và từ khóa")
    public ResponseEntity<TeacherLessonLibraryService.LibraryCatalogDto> getCatalog(
            Principal principal,
            @RequestParam(required = false) Integer gradeLevel,
            @RequestParam(required = false) String chapterId,
            @RequestParam(required = false) String q,
            @RequestParam(required = false, defaultValue = "false") boolean favoritesOnly) {
        return ResponseEntity.ok(libraryService.getCatalog(principal.getName(), gradeLevel, chapterId, q, favoritesOnly));
    }

    @GetMapping("/{lessonId}")
    @Operation(summary = "Chi tiết bài học kèm ví dụ và bài luyện tập")
    public ResponseEntity<TeacherLessonLibraryService.TeacherLessonDto> getLessonDetail(
            Principal principal,
            @PathVariable String lessonId) {
        return ResponseEntity.ok(libraryService.getLessonDetail(principal.getName(), lessonId));
    }

    @PostMapping("/{lessonId}/favorite")
    @Operation(summary = "Đánh dấu bài học yêu thích")
    public ResponseEntity<Map<String, Object>> favoriteLesson(
            Principal principal,
            @PathVariable String lessonId) {
        return ResponseEntity.ok(libraryService.setFavorite(principal.getName(), lessonId, true));
    }

    @DeleteMapping("/{lessonId}/favorite")
    @Operation(summary = "Bỏ đánh dấu bài học yêu thích")
    public ResponseEntity<Map<String, Object>> unfavoriteLesson(
            Principal principal,
            @PathVariable String lessonId) {
        return ResponseEntity.ok(libraryService.setFavorite(principal.getName(), lessonId, false));
    }

    @PostMapping("/collections")
    @Operation(summary = "Tạo bộ sưu tập bài học riêng của giáo viên")
    public ResponseEntity<TeacherLessonLibraryService.CollectionDto> createCollection(
            Principal principal,
            @Valid @RequestBody TeacherLessonLibraryService.CreateCollectionRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(libraryService.createCollection(principal.getName(), request));
    }

    @PostMapping("/collections/{collectionId}/items/{lessonId}")
    @Operation(summary = "Thêm bài học vào bộ sưu tập")
    public ResponseEntity<TeacherLessonLibraryService.CollectionDto> addItem(
            Principal principal,
            @PathVariable UUID collectionId,
            @PathVariable String lessonId) {
        return ResponseEntity.ok(libraryService.addLessonToCollection(principal.getName(), collectionId, lessonId));
    }

    @DeleteMapping("/collections/{collectionId}/items/{lessonId}")
    @Operation(summary = "Gỡ bài học khỏi bộ sưu tập")
    public ResponseEntity<Void> removeItem(
            Principal principal,
            @PathVariable UUID collectionId,
            @PathVariable String lessonId) {
        libraryService.removeLessonFromCollection(principal.getName(), collectionId, lessonId);
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/collections/{collectionId}")
    @Operation(summary = "Xóa bộ sưu tập")
    public ResponseEntity<Void> deleteCollection(
            Principal principal,
            @PathVariable UUID collectionId) {
        libraryService.deleteCollection(principal.getName(), collectionId);
        return ResponseEntity.noContent().build();
    }
}
