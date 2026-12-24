package com.mathvisionkids.api.teacherquiz;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface TeacherQuizQuestionRepository extends JpaRepository<TeacherQuizQuestion, UUID> {
    List<TeacherQuizQuestion> findByQuiz_QuizIdOrderBySortOrderAsc(UUID quizId);
    void deleteByQuiz_QuizId(UUID quizId);
}
