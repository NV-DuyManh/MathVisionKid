package com.mathvisionkids.api.assignment;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface AssignmentTargetRepository extends JpaRepository<AssignmentTarget, UUID> {
    List<AssignmentTarget> findByAssignment_AssignmentId(UUID assignmentId);
    void deleteByAssignment_AssignmentId(UUID assignmentId);
    boolean existsByAssignment_AssignmentIdAndStudent_Id(UUID assignmentId, UUID studentId);
}
