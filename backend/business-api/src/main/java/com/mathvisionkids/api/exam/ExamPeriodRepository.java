package com.mathvisionkids.api.exam;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ExamPeriodRepository extends JpaRepository<ExamPeriod, UUID> {
    List<ExamPeriod> findByTeacher_IdOrderByCreatedAtDesc(UUID teacherId);
    Optional<ExamPeriod> findByTeacher_IdAndCreationRequestId(UUID teacherId, UUID creationRequestId);

    @Query("SELECT e FROM ExamPeriod e JOIN e.classroom c JOIN c.students s WHERE s.id = :studentId AND e.sourceMode = 'TIMED_HOMEWORK' AND e.status IN ('CONFIRMED', 'ACTIVE', 'CLOSED') ORDER BY e.createdAt DESC")
    List<ExamPeriod> findTimedHomeworkForStudent(@Param("studentId") UUID studentId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT e FROM ExamPeriod e WHERE e.examPeriodId = :id")
    Optional<ExamPeriod> findForUpdate(@Param("id") UUID id);
}
