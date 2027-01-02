package com.mathvisionkids.api.exam;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface ExamAiJobRepository extends JpaRepository<ExamAiJob, UUID> {
    List<ExamAiJob> findByExamSubmissionIdAndQuestionIdOrderByCreatedAtDesc(UUID examSubmissionId, UUID questionId);
    List<ExamAiJob> findByExamSubmissionIdOrderByCreatedAtDesc(UUID examSubmissionId);
}
