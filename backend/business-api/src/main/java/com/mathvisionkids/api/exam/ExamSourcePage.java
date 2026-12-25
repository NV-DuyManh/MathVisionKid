package com.mathvisionkids.api.exam;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "exam_source_pages")
@Getter
@Setter
@NoArgsConstructor
public class ExamSourcePage {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID sourcePageId;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "asset_id", nullable = false)
    private ExamSourceAsset asset;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "spec_version_id", nullable = false)
    private ExamSpecVersion specVersion;

    @Column(nullable = false, length = 32)
    private String assetRole; // PROMPT_DOC | ANSWER_KEY_DOC | PAPER_PAGE

    @Column(nullable = false, length = 16)
    private String variantCode = "DEFAULT";

    @Column(nullable = false)
    private Integer pageIndex;

    @Column(nullable = false, length = 512)
    private String storageKey;

    @Column(nullable = false, length = 100)
    private String contentType;

    @Column(nullable = false)
    private Long fileSize;

    @Column(nullable = false)
    private Integer widthPx;

    @Column(nullable = false)
    private Integer heightPx;

    @Column(columnDefinition = "TEXT")
    private String extractedText;

    @Column(updatable = false)
    private Instant createdAt = Instant.now();
}
