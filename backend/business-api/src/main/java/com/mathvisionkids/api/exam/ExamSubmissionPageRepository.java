package com.mathvisionkids.api.exam;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface ExamSubmissionPageRepository extends JpaRepository<ExamSubmissionPage, UUID> {
    List<ExamSubmissionPage> findByExamSubmission_ExamSubmissionIdAndIsActiveTrueOrderByPageOrderAscCreatedAtAsc(UUID examSubmissionId);
    List<ExamSubmissionPage> findByExamSubmission_ExamSubmissionIdOrderByPageVersionDescPageOrderAsc(UUID examSubmissionId);
    List<ExamSubmissionPage> findByExamPeriod_ExamPeriodIdAndIsActiveTrueOrderByCreatedAtAsc(UUID examPeriodId);
}
