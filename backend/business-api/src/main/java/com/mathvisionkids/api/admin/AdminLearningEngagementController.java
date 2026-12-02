package com.mathvisionkids.api.admin;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.DayOfWeek;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.TemporalAdjusters;
import java.util.ArrayList;
import java.util.List;

@RestController
public class AdminLearningEngagementController {
    private static final ZoneId VIETNAM = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final Duration FIRST_ANSWER_WINDOW = Duration.ofDays(7);
    private static final int WEEKS = 8;
    private final JdbcTemplate db;

    public AdminLearningEngagementController(JdbcTemplate db) {
        this.db = db;
    }

    @GetMapping("/api/v1/admin/dashboard/learning-engagement")
    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public LearningEngagement getLearningEngagement() {
        Instant now = Instant.now();
        LocalDate currentMonday = now.atZone(VIETNAM).toLocalDate()
                .with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
        List<Week> weeks = new ArrayList<>(WEEKS);

        for (LocalDate start = currentMonday.minusWeeks(WEEKS); start.isBefore(currentMonday); start = start.plusWeeks(1)) {
            LocalDate weekStart = start;
            LocalDate nextMonday = start.plusWeeks(1);
            LocalDate followupEnd = start.plusWeeks(2);
            var from = start.atStartOfDay(VIETNAM).toOffsetDateTime();
            var until = nextMonday.atStartOfDay(VIETNAM).toOffsetDateTime();
            var followupUntil = followupEnd.atStartOfDay(VIETNAM).toOffsetDateTime();
            boolean accountCohortMature = !until.toInstant().plus(FIRST_ANSWER_WINDOW).isAfter(now);
            boolean returnCohortMature = !followupEnd.isAfter(currentMonday);

            Week week = db.queryForObject("""
                    with submitted_this_week as (
                        select distinct q.student_id
                        from quiz_attempts a
                        join student_quizzes q on q.id = a.quiz_id
                        where a.submitted_at >= ? and a.submitted_at < ?
                    ), first_submitters as (
                        select w.student_id from submitted_this_week w
                        where not exists (
                            select 1 from student_quizzes q
                            join quiz_attempts a on a.quiz_id = q.id
                            where q.student_id = w.student_id and a.submitted_at < ?
                        )
                    ), new_accounts as (
                        select u.id, u.created_at from users u
                        join students s on s.student_id = u.id
                        where u.created_at >= ? and u.created_at < ?
                    )
                    select
                        (select count(*) from submitted_this_week) as quiz_submitters,
                        (select count(*) from new_accounts) as new_accounts,
                        (select count(*) from new_accounts n where exists (
                            select 1 from student_quizzes q
                            join quiz_attempts a on a.quiz_id = q.id
                            where q.student_id = n.id and a.submitted_at >= n.created_at
                              and a.submitted_at < n.created_at + (interval '24' hour * 7)
                        )) as answered_in_seven_days,
                        (select count(*) from first_submitters) as first_quiz_submitters,
                        (select count(*) from first_submitters f where exists (
                            select 1 from student_quizzes q
                            join quiz_attempts a on a.quiz_id = q.id
                            where q.student_id = f.student_id and a.submitted_at >= ? and a.submitted_at < ?
                        )) as returned_next_week
                    """, (rs, row) -> new Week(weekStart, rs.getLong("quiz_submitters"),
                    accountCohortMature ? rs.getLong("new_accounts") : null,
                    accountCohortMature ? rs.getLong("answered_in_seven_days") : null,
                    returnCohortMature ? rs.getLong("first_quiz_submitters") : null,
                    returnCohortMature ? rs.getLong("returned_next_week") : null),
                    from, until, from, from, until, until, followupUntil);
            weeks.add(week);
        }
        return new LearningEngagement(weeks);
    }

    public record LearningEngagement(List<Week> weeks) {}

    public record Week(LocalDate weekStart, long quizSubmitters, Long newAccounts, Long answeredWithinSevenDays,
                       Long firstQuizSubmitters, Long returnedNextWeek) {}
}
