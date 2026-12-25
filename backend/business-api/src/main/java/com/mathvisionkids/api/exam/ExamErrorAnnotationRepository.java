package com.mathvisionkids.api.exam;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface ExamErrorAnnotationRepository extends JpaRepository<ExamErrorAnnotation, UUID> {
    List<ExamErrorAnnotation> findByExamSubmission_ExamSubmissionIdAndDeletedFalseOrderByCreatedAtAsc(UUID examSubmissionId);
    List<ExamErrorAnnotation> findByExamSubmission_ExamSubmissionIdAndPage_PageIdAndPageVersionAndDeletedFalseOrderByCreatedAtAsc(
            UUID examSubmissionId, UUID pageId, Integer pageVersion);
}
