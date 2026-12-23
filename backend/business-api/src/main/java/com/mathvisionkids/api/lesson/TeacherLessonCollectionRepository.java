package com.mathvisionkids.api.lesson;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface TeacherLessonCollectionRepository extends JpaRepository<TeacherLessonCollection, UUID> {
    List<TeacherLessonCollection> findByTeacherIdOrderByCreatedAtDesc(UUID teacherId);
}
