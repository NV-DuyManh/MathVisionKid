package com.mathvisionkids.api.lesson;

import com.mathvisionkids.api.lesson.dto.LessonDtos.StudentLessonCatalogResponse;
import com.mathvisionkids.api.lesson.dto.LessonDtos.StudentLessonDto;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/student/lessons")
public class StudentLessonController {
    private final LessonCatalogService service;

    public StudentLessonController(LessonCatalogService service) {
        this.service = service;
    }

    @GetMapping
    public ResponseEntity<StudentLessonCatalogResponse> getPublishedCatalog(
            @RequestParam Integer gradeLevel
    ) {
        return ResponseEntity.ok(service.getPublishedCatalogForStudent(gradeLevel));
    }

    @GetMapping("/{lessonId}")
    public ResponseEntity<StudentLessonDto> getPublishedLesson(@PathVariable String lessonId) {
        return ResponseEntity.ok(service.getPublishedLessonForStudent(lessonId));
    }
}
