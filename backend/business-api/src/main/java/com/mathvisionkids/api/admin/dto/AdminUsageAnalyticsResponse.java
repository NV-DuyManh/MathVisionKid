package com.mathvisionkids.api.admin.dto;

import java.time.LocalDate;
import java.util.List;

public record AdminUsageAnalyticsResponse(ParentControls parentControls, List<UsageDay> days, DurationDistribution appDuration) {
    public record ParentControls(long students, long pinConfigured, long appOnly, long gameOnly, long both, long neither) {}

    public record UsageDay(LocalDate date, UsageTotal app, UsageTotal game) {}

    public record UsageTotal(long studentDays, long elapsedMillis) {}

    public record DurationDistribution(long studentDays, long zero, long under30, long from30To60, long from60To120, long atLeast120) {}
}
