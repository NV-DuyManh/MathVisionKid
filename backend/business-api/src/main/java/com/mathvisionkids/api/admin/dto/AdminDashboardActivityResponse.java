package com.mathvisionkids.api.admin.dto;

import java.time.LocalDate;
import java.util.List;

public record AdminDashboardActivityResponse(List<Day> days) {
    public record Day(LocalDate date, long students, long teachers, long classes) {}
}
