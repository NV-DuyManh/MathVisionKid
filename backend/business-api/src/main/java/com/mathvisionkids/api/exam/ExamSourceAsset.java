package com.mathvisionkids.api.exam;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "exam_source_assets")
@Getter
@Setter
@NoArgsConstructor
public class ExamSourceAsset {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID assetId;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "spec_version_id", nullable = false)
    private ExamSpecVersion specVersion;

    @Column(nullable = false, length = 32)
    private String assetRole; // PROMPT_DOC | ANSWER_KEY_DOC | PAPER_PAGE

    @Column(nullable = false, length = 16)
    private String variantCode = "DEFAULT";

    @Column(nullable = false)
    private String originalFilename;

    @Column(nullable = false, length = 100)
    private String contentType;

    @Column(nullable = false)
    private Long fileSize;

    @Column(nullable = false, length = 512)
    private String storageKey;

    @Column(nullable = false, length = 64)
    private String sha256;

    @Column(nullable = false)
    private Integer pageCount = 1;

    @Column(nullable = false, length = 32)
    private String parseStatus = "PARSED";

    @Column(columnDefinition = "TEXT")
    private String extractedDraftJson;

    @Column(columnDefinition = "TEXT")
    private String discrepanciesJson;

    @Column(updatable = false)
    private Instant createdAt = Instant.now();
}
