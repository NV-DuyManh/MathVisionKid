package com.mathvisionkids.api.exam;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ExamSpecVersionRepository extends JpaRepository<ExamSpecVersion, UUID> {
    List<ExamSpecVersion> findByExamPeriod_ExamPeriodIdOrderByVersionNumberDesc(UUID examPeriodId);
    Optional<ExamSpecVersion> findFirstByExamPeriod_ExamPeriodIdOrderByVersionNumberDesc(UUID examPeriodId);
    Optional<ExamSpecVersion> findByExamPeriod_ExamPeriodIdAndVersionNumber(UUID examPeriodId, Integer versionNumber);
}
