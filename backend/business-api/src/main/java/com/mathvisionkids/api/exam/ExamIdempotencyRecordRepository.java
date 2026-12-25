package com.mathvisionkids.api.exam;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;
import java.util.UUID;

public interface ExamIdempotencyRecordRepository extends JpaRepository<ExamIdempotencyRecord, UUID> {
    Optional<ExamIdempotencyRecord> findByActorIdAndActionTypeAndOperationKey(UUID actorId, String actionType, String operationKey);
}
