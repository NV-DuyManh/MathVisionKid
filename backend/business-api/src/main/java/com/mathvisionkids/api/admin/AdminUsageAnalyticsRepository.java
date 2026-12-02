package com.mathvisionkids.api.admin;

import com.mathvisionkids.api.admin.dto.AdminUsageAnalyticsResponse;
import com.mathvisionkids.api.admin.dto.AdminUsageAnalyticsResponse.DurationDistribution;
import com.mathvisionkids.api.admin.dto.AdminUsageAnalyticsResponse.ParentControls;
import com.mathvisionkids.api.admin.dto.AdminUsageAnalyticsResponse.UsageDay;
import com.mathvisionkids.api.admin.dto.AdminUsageAnalyticsResponse.UsageTotal;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.HashMap;

@Repository
public class AdminUsageAnalyticsRepository {
    private final JdbcTemplate db;

    AdminUsageAnalyticsRepository(JdbcTemplate db) {
        this.db = db;
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public AdminUsageAnalyticsResponse aggregate(LocalDate start, LocalDate endExclusive) {
        var parentControls = db.queryForObject("""
                SELECT COUNT(*) AS students,
                       COUNT(pc.student_id) AS pin_configured,
                       COUNT(CASE WHEN pc.daily_minutes IS NOT NULL AND pc.game_minutes IS NULL THEN 1 END) AS app_only,
                       COUNT(CASE WHEN pc.daily_minutes IS NULL AND pc.game_minutes IS NOT NULL THEN 1 END) AS game_only,
                       COUNT(CASE WHEN pc.daily_minutes IS NOT NULL AND pc.game_minutes IS NOT NULL THEN 1 END) AS both_limits,
                       COUNT(CASE WHEN pc.student_id IS NOT NULL AND pc.daily_minutes IS NULL AND pc.game_minutes IS NULL THEN 1 END) AS neither_limit
                FROM students s
                LEFT JOIN student_parent_control pc ON pc.student_id = s.student_id
                """, (row, index) -> new ParentControls(row.getLong("students"), row.getLong("pin_configured"),
                row.getLong("app_only"), row.getLong("game_only"), row.getLong("both_limits"), row.getLong("neither_limit")));

        var app = new HashMap<LocalDate, UsageTotal>();
        var game = new HashMap<LocalDate, UsageTotal>();
        db.query("""
                SELECT usage_day, COUNT(*) AS student_days, SUM(elapsed_millis) AS elapsed_millis, 'app' AS scope
                FROM student_usage_day
                WHERE usage_day >= ? AND usage_day < ?
                GROUP BY usage_day
                UNION ALL
                SELECT usage_day, COUNT(*) AS student_days, SUM(elapsed_millis) AS elapsed_millis, 'game' AS scope
                FROM student_game_usage_day
                WHERE usage_day >= ? AND usage_day < ?
                GROUP BY usage_day
                """, row -> {
            var target = "app".equals(row.getString("scope")) ? app : game;
            target.put(row.getObject("usage_day", LocalDate.class),
                    new UsageTotal(row.getLong("student_days"), row.getLong("elapsed_millis")));
        }, start, endExclusive, start, endExclusive);

        var days = start.datesUntil(endExclusive)
                .map(date -> new UsageDay(date, app.get(date), game.get(date)))
                .toList();
        var appDuration = db.queryForObject("""
                SELECT COUNT(*) AS student_days,
                       COUNT(CASE WHEN elapsed_millis = 0 THEN 1 END) AS zero,
                       COUNT(CASE WHEN elapsed_millis > 0 AND elapsed_millis < 1800000 THEN 1 END) AS under_30,
                       COUNT(CASE WHEN elapsed_millis >= 1800000 AND elapsed_millis < 3600000 THEN 1 END) AS from_30_to_60,
                       COUNT(CASE WHEN elapsed_millis >= 3600000 AND elapsed_millis < 7200000 THEN 1 END) AS from_60_to_120,
                       COUNT(CASE WHEN elapsed_millis >= 7200000 THEN 1 END) AS at_least_120
                FROM student_usage_day
                WHERE usage_day >= ? AND usage_day < ?
                """, (row, index) -> new DurationDistribution(row.getLong("student_days"), row.getLong("zero"),
                row.getLong("under_30"), row.getLong("from_30_to_60"), row.getLong("from_60_to_120"),
                row.getLong("at_least_120")), start, endExclusive);
        return new AdminUsageAnalyticsResponse(parentControls, days, appDuration);
    }
}
