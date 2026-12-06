package com.mathvisionkids.api.admin.dto;

import java.util.List;

public record AdminDashboardGradeResponse(List<GradeCount> grades) {
    public record GradeCount(int grade, long students, long classes) {}
}
