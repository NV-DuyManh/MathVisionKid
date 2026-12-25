package com.mathvisionkids.api.exam;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ExamSubmissionRepository extends JpaRepository<ExamSubmission, UUID> {
    List<ExamSubmission> findByExamPeriod_ExamPeriodIdOrderByCreatedAtAsc(UUID examPeriodId);
    Optional<ExamSubmission> findByExamPeriod_ExamPeriodIdAndStudent_Id(UUID examPeriodId, UUID studentId);
    List<ExamSubmission> findByStudent_IdAndCurrentPublishedVersionIdIsNotNullOrderByUpdatedAtDesc(UUID studentId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT s FROM ExamSubmission s WHERE s.examSubmissionId = :id")
    Optional<ExamSubmission> findForUpdate(@Param("id") UUID id);
}
