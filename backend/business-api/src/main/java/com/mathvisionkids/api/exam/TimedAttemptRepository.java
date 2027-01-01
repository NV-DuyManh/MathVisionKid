package com.mathvisionkids.api.exam;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface TimedAttemptRepository extends JpaRepository<TimedAttempt, UUID> {
    Optional<TimedAttempt> findByExamPeriod_ExamPeriodIdAndStudent_Id(UUID examPeriodId, UUID studentId);
    List<TimedAttempt> findByExamPeriod_ExamPeriodId(UUID examPeriodId);
    List<TimedAttempt> findByStudent_Id(UUID studentId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT a FROM TimedAttempt a WHERE a.attemptId = :id")
    Optional<TimedAttempt> findForUpdate(@Param("id") UUID id);

    @Query("SELECT COUNT(a) > 0 FROM TimedAttempt a WHERE a.student.id = :studentId AND a.tutorLocked = true AND a.status = 'IN_PROGRESS' AND a.workEndsAt > :now")
    boolean hasActiveTutorLock(@Param("studentId") UUID studentId, @Param("now") Instant now);
}
