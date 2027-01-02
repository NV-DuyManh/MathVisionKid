package com.mathvisionkids.api.dashboard;

import com.mathvisionkids.api.common.ApiException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.security.Principal;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/teacher/dashboard")
public class TeacherDashboardController {

    private final DashboardService dashboardService;

    public TeacherDashboardController(DashboardService dashboardService) {
        this.dashboardService = dashboardService;
    }

    @GetMapping
    public ResponseEntity<DashboardResponse> getDashboard(
            @RequestParam(required = false) String classId,
            @RequestParam(required = false, defaultValue = "today") String range,
            Principal principal) {
        UUID parsedClassId = null;
        if (classId != null && !classId.isBlank()) {
            try {
                parsedClassId = UUID.fromString(classId.trim());
            } catch (IllegalArgumentException ex) {
                throw new ApiException("VALIDATION_ERROR", "Mã lớp học không hợp lệ.", HttpStatus.BAD_REQUEST);
            }
        }
        return ResponseEntity.ok(dashboardService.getDashboard(principal.getName(), parsedClassId, range));
    }
}
