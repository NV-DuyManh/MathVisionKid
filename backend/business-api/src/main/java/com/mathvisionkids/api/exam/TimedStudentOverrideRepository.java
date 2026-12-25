package com.mathvisionkids.api.exam;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface TimedStudentOverrideRepository extends JpaRepository<TimedStudentOverride, UUID> {
    List<TimedStudentOverride> findByExamPeriod_ExamPeriodId(UUID examPeriodId);
    Optional<TimedStudentOverride> findByExamPeriod_ExamPeriodIdAndStudent_Id(UUID examPeriodId, UUID studentId);
}
