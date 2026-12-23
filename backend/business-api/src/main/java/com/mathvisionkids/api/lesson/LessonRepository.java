package com.mathvisionkids.api.lesson;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface LessonRepository extends JpaRepository<Lesson, String>, JpaSpecificationExecutor<Lesson> {
    @Query("SELECT l FROM Lesson l JOIN FETCH l.publishedChapter c WHERE l.publishedGradeLevel = :grade AND l.status = 'PUBLISHED' ORDER BY c.sortOrder ASC, l.publishedSortOrder ASC, l.lessonId ASC")
    List<Lesson> findPublishedByGrade(@Param("grade") Integer grade);

    @Query("SELECT l FROM Lesson l JOIN FETCH l.publishedChapter c WHERE l.status = 'PUBLISHED' ORDER BY l.publishedGradeLevel ASC, c.sortOrder ASC, l.publishedSortOrder ASC, l.lessonId ASC")
    List<Lesson> findAllPublished();

    @Query("SELECT l FROM Lesson l JOIN FETCH l.chapter c WHERE l.lessonId = :lessonId")
    Optional<Lesson> findByIdWithChapter(@Param("lessonId") String lessonId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT l FROM Lesson l WHERE l.lessonId = :lessonId")
    Optional<Lesson> findByIdForUpdate(@Param("lessonId") String lessonId);

    @Query("SELECT l FROM Lesson l JOIN FETCH l.publishedChapter c WHERE l.lessonId = :lessonId AND l.status = 'PUBLISHED'")
    Optional<Lesson> findPublishedByIdWithChapter(@Param("lessonId") String lessonId);
}
