package com.mathvisionkids.api.lesson;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface TeacherLessonFavoriteRepository extends JpaRepository<TeacherLessonFavorite, UUID> {
    List<TeacherLessonFavorite> findByTeacherId(UUID teacherId);
    Optional<TeacherLessonFavorite> findByTeacherIdAndLessonId(UUID teacherId, String lessonId);
    void deleteByTeacherIdAndLessonId(UUID teacherId, String lessonId);
}
