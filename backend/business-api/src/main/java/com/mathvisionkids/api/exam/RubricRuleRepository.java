package com.mathvisionkids.api.exam;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface RubricRuleRepository extends JpaRepository<RubricRule, UUID> {
    List<RubricRule> findByTeacher_IdAndActiveTrueOrderByConfirmedAtDesc(UUID teacherId);
    List<RubricRule> findByExamPeriod_ExamPeriodIdAndActiveTrueOrderByConfirmedAtDesc(UUID examPeriodId);
}
