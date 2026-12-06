package com.mathvisionkids.api.admin;

import com.mathvisionkids.api.admin.dto.AdminUsageAnalyticsResponse;
import com.mathvisionkids.api.common.ApiException;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.time.ZoneId;

@RestController
public class AdminUsageAnalyticsController {
    private static final ZoneId ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private final AdminUsageAnalyticsRepository repository;

    AdminUsageAnalyticsController(AdminUsageAnalyticsRepository repository) {
        this.repository = repository;
    }

    @GetMapping("/api/v1/admin/usage-analytics")
    public AdminUsageAnalyticsResponse getUsage(@RequestParam(defaultValue = "7") String days) {
        int period = switch (days) {
            case "7" -> 7;
            case "30" -> 30;
            case "90" -> 90;
            default -> throw new ApiException("VALIDATION_ERROR", "Khoảng thời gian phải là 7, 30 hoặc 90 ngày.", HttpStatus.BAD_REQUEST);
        };
        LocalDate today = LocalDate.now(ZONE);
        return repository.aggregate(today.minusDays(period), today);
    }
}
