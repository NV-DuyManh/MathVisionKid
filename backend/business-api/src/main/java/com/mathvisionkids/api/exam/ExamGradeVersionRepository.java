package com.mathvisionkids.api.exam;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ExamGradeVersionRepository extends JpaRepository<ExamGradeVersion, UUID> {
    List<ExamGradeVersion> findByExamSubmission_ExamSubmissionIdOrderByVersionNumberDesc(UUID examSubmissionId);
    Optional<ExamGradeVersion> findFirstByExamSubmission_ExamSubmissionIdOrderByVersionNumberDesc(UUID examSubmissionId);
}
