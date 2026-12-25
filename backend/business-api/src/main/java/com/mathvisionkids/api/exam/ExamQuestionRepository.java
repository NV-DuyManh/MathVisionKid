package com.mathvisionkids.api.exam;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ExamQuestionRepository extends JpaRepository<ExamQuestion, UUID> {
    List<ExamQuestion> findBySpecVersion_SpecVersionIdOrderByVariantCodeAscDisplayOrderAsc(UUID specVersionId);
    List<ExamQuestion> findBySpecVersion_SpecVersionIdAndVariantCodeOrderByDisplayOrderAsc(UUID specVersionId, String variantCode);
    Optional<ExamQuestion> findBySpecVersion_SpecVersionIdAndVariantCodeAndQuestionCode(UUID specVersionId, String variantCode, String questionCode);
    void deleteBySpecVersion_SpecVersionId(UUID specVersionId);
}
