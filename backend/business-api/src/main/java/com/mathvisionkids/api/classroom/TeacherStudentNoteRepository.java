package com.mathvisionkids.api.classroom;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface TeacherStudentNoteRepository extends JpaRepository<TeacherStudentNote, UUID> {
    List<TeacherStudentNote> findByTeacher_IdAndStudent_IdOrderByCreatedAtDesc(UUID teacherId, UUID studentId);
}
