package com.mathvisionkids.api.exam;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface ExamSourcePageRepository extends JpaRepository<ExamSourcePage, UUID> {
    List<ExamSourcePage> findBySpecVersion_SpecVersionIdOrderByAssetRoleAscVariantCodeAscPageIndexAsc(UUID specVersionId);
    List<ExamSourcePage> findBySpecVersion_SpecVersionIdAndAssetRoleOrderByVariantCodeAscPageIndexAsc(UUID specVersionId, String assetRole);
    List<ExamSourcePage> findByAsset_AssetId(UUID assetId);
}
