package com.mathvisionkids.api.exam;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "exam_idempotency_records")
@Getter
@Setter
@NoArgsConstructor
public class ExamIdempotencyRecord {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID idempotencyId;

    @Column(nullable = false)
    private UUID actorId;

    @Column(nullable = false, length = 64)
    private String actionType;

    @Column(nullable = false, length = 128)
    private String operationKey;

    @Column(nullable = false, length = 64)
    private String payloadHash;

    @Column(nullable = false)
    private Integer statusCode;

    @Column(nullable = false, columnDefinition = "TEXT")
    private String responseJson;

    @Column(updatable = false)
    private Instant createdAt = Instant.now();
}
