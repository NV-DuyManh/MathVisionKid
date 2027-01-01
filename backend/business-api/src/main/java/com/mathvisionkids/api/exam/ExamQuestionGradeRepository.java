package com.mathvisionkids.api.exam;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ExamQuestionGradeRepository extends JpaRepository<ExamQuestionGrade, UUID> {
    List<ExamQuestionGrade> findByExamSubmission_ExamSubmissionId(UUID examSubmissionId);
    Optional<ExamQuestionGrade> findByExamSubmission_ExamSubmissionIdAndQuestion_QuestionId(UUID examSubmissionId, UUID questionId);
}
