package com.mathvisionkids.api.lesson;

import com.mathvisionkids.api.lesson.dto.LessonDtos.*;
import org.springframework.data.domain.Page;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.security.Principal;
import java.util.List;

@RestController
@RequestMapping("/api/v1/admin/lessons")
public class AdminLessonController {
    private final LessonCatalogService service;

    public AdminLessonController(LessonCatalogService service) {
        this.service = service;
    }

    @GetMapping("/chapters")
    public ResponseEntity<List<LessonChapterSummary>> listChapters(
            @RequestParam(required = false) Integer gradeLevel
    ) {
        return ResponseEntity.ok(service.listChapters(gradeLevel));
    }

    @GetMapping
    public ResponseEntity<Page<AdminLessonSummary>> listLessons(
            @RequestParam(required = false) Integer gradeLevel,
            @RequestParam(required = false) String chapterId,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String query,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ) {
        return ResponseEntity.ok(service.listAdminLessons(gradeLevel, chapterId, status, query, page, size));
    }

    @GetMapping("/{lessonId}")
    public ResponseEntity<AdminLessonDetail> getLesson(@PathVariable String lessonId) {
        return ResponseEntity.ok(service.getAdminLesson(lessonId));
    }

    @PostMapping
    public ResponseEntity<AdminLessonDetail> createLesson(
            @RequestBody CreateLessonRequest request,
            Principal principal
    ) {
        AdminLessonDetail created = service.createDraft(request, principal.getName());
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    @PutMapping("/{lessonId}")
    public ResponseEntity<AdminLessonDetail> updateLesson(
            @PathVariable String lessonId,
            @RequestBody UpdateLessonRequest request,
            Principal principal
    ) {
        return ResponseEntity.ok(service.updateDraft(lessonId, request, principal.getName()));
    }

    @PostMapping("/{lessonId}/publish")
    public ResponseEntity<AdminLessonDetail> publishLesson(
            @PathVariable String lessonId,
            @RequestBody PublishLessonRequest request,
            Principal principal
    ) {
        return ResponseEntity.ok(service.publishLesson(lessonId, request, principal.getName()));
    }

    @PostMapping("/{lessonId}/hide")
    public ResponseEntity<AdminLessonDetail> hideLesson(
            @PathVariable String lessonId,
            @RequestBody(required = false) HideLessonRequest request,
            Principal principal
    ) {
        return ResponseEntity.ok(service.hideLesson(lessonId, request, principal.getName()));
    }
}
