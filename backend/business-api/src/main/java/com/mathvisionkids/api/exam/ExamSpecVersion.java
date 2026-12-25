package com.mathvisionkids.api.exam;

import com.mathvisionkids.api.user.Teacher;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "exam_spec_versions")
@Getter
@Setter
@NoArgsConstructor
public class ExamSpecVersion {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID specVersionId;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "exam_period_id", nullable = false)
    private ExamPeriod examPeriod;

    @Column(nullable = false)
    private Integer versionNumber;

    @Column(nullable = false, length = 24)
    private String status = "DRAFT"; // DRAFT | CONFIRMED

    @Column(nullable = false)
    private boolean hasVariants = false;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "confirmed_by")
    private Teacher confirmedBy;

    private Instant confirmedAt;

    @Column(updatable = false)
    private Instant createdAt = Instant.now();
}
