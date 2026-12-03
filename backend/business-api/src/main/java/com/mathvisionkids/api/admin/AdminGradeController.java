package com.mathvisionkids.api.admin;

import com.mathvisionkids.api.admin.dto.AdminDashboardGradeResponse;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/admin/dashboard")
public class AdminGradeController {
    private final AdminGradeRepository grades;

    public AdminGradeController(AdminGradeRepository grades) {
        this.grades = grades;
    }

    @GetMapping("/grades")
    public AdminDashboardGradeResponse getGrades() {
        return new AdminDashboardGradeResponse(grades.countByGrade());
    }
}
