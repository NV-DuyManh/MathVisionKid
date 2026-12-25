package com.mathvisionkids.api.exam;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface ExamSourceAssetRepository extends JpaRepository<ExamSourceAsset, UUID> {
    List<ExamSourceAsset> findBySpecVersion_SpecVersionIdOrderByCreatedAtAsc(UUID specVersionId);
}
