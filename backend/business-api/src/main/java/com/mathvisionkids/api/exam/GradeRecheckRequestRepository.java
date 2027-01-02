package com.mathvisionkids.api.exam;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface GradeRecheckRequestRepository extends JpaRepository<GradeRecheckRequest, UUID> {
    List<GradeRecheckRequest> findByExamSubmission_ExamSubmissionIdOrderByCreatedAtDesc(UUID examSubmissionId);
    List<GradeRecheckRequest> findByExamSubmission_ExamPeriod_ExamPeriodIdOrderByCreatedAtDesc(UUID examPeriodId);
    @Query("select r.examSubmission.examSubmissionId from GradeRecheckRequest r where r.recheckId = :recheckId")
    Optional<UUID> findSubmissionId(@Param("recheckId") UUID recheckId);

    Optional<GradeRecheckRequest> findByStudent_IdAndRequestId(UUID studentId, UUID requestId);
    List<GradeRecheckRequest> findByExamSubmission_ExamSubmissionIdAndStatusIn(UUID examSubmissionId, List<String> statuses);
}
