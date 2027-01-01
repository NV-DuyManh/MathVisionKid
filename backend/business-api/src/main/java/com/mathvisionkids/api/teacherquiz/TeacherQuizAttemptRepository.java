package com.mathvisionkids.api.teacherquiz;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface TeacherQuizAttemptRepository extends JpaRepository<TeacherQuizAttempt, UUID> {
    List<TeacherQuizAttempt> findByQuiz_QuizIdOrderBySubmittedAtDesc(UUID quizId);
    List<TeacherQuizAttempt> findByStudent_IdOrderBySubmittedAtDesc(UUID studentId);
    long countByQuiz_QuizIdAndStudent_Id(UUID quizId, UUID studentId);
}
