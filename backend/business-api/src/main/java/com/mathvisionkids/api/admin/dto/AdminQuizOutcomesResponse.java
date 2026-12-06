package com.mathvisionkids.api.admin.dto;

import java.util.List;

public record AdminQuizOutcomesResponse(List<Grade> grades) {
    public record Grade(int grade, long firstGraded, long firstIncorrect, long completed,
                        long withoutSolution, long withSolution, long unknownSolution,
                        long observedForSevenDays, long completedWithinSevenDays) {}
}
