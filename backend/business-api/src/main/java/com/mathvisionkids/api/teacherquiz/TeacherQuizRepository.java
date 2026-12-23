package com.mathvisionkids.api.teacherquiz;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface TeacherQuizRepository extends JpaRepository<TeacherQuiz, UUID> {
    List<TeacherQuiz> findByTeacher_IdAndDeletedAtIsNullOrderByUpdatedAtDesc(UUID teacherId);
    List<TeacherQuiz> findByTeacher_IdAndStatusAndDeletedAtIsNullOrderByUpdatedAtDesc(UUID teacherId, String status);
    List<TeacherQuiz> findByClassroom_ClassIdAndDeletedAtIsNullOrderByUpdatedAtDesc(UUID classId);
    List<TeacherQuiz> findByClassroom_ClassIdInAndStatusAndDeletedAtIsNullOrderByOpenedAtDesc(List<UUID> classIds, String status);
}
