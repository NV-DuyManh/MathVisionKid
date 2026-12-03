package com.mathvisionkids.api.admin;

import com.mathvisionkids.api.admin.dto.AdminQuizOutcomesResponse;
import com.mathvisionkids.api.admin.dto.AdminQuizOutcomesResponse.Grade;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.OffsetDateTime;

@RestController
@RequestMapping("/api/v1/admin/learning")
public class AdminQuizOutcomesController {
    private final JdbcTemplate db;

    public AdminQuizOutcomesController(JdbcTemplate db) {
        this.db = db;
    }

    @GetMapping("/quiz-outcomes")
    public AdminQuizOutcomesResponse getQuizOutcomes() {
        // The mutable quiz status and solution fields describe the latest run.
        // Match the first-completion timestamp to its original graded attempt.
        var limit = OffsetDateTime.now().minusDays(7);
        return new AdminQuizOutcomesResponse(db.query("""
                SELECT grades.grade,
                       COUNT(first_answer.id) AS first_graded,
                       COUNT(*) FILTER (WHERE first_answer.correct IS FALSE) AS first_incorrect,
                       COUNT(q.first_completed_at) AS completed,
                       COUNT(*) FILTER (WHERE first_completion.solution_viewed IS FALSE) AS without_solution,
                       COUNT(*) FILTER (WHERE first_completion.solution_viewed IS TRUE) AS with_solution,
                       COUNT(*) FILTER (
                           WHERE q.first_completed_at IS NOT NULL AND first_completion.solution_viewed IS NULL
                       ) AS unknown_solution,
                       COUNT(*) FILTER (WHERE first_answer.submitted_at <= ?) AS observed_for_seven_days,
                       COUNT(*) FILTER (
                           WHERE first_answer.submitted_at <= ?
                             AND q.first_completed_at >= first_answer.submitted_at
                             AND q.first_completed_at < first_answer.submitted_at + (interval '24' hour * 7)
                       ) AS completed_within_seven_days
                FROM (VALUES (1), (2), (3), (4), (5)) AS grades(grade)
                LEFT JOIN student_quizzes q ON q.grade_level = grades.grade
                LEFT JOIN quiz_attempts first_answer
                  ON first_answer.quiz_id = q.id AND first_answer.attempt_number = 1
                LEFT JOIN quiz_attempts first_completion ON first_completion.id = (
                    SELECT a.id
                    FROM quiz_attempts a
                    WHERE a.quiz_id = q.id AND a.correct AND a.replay_mode = 'NONE'
                      AND a.submitted_at = q.first_completed_at
                    ORDER BY a.attempt_number
                    LIMIT 1
                )
                GROUP BY grades.grade
                ORDER BY grades.grade
                """, (row, index) -> new Grade(row.getInt("grade"), row.getLong("first_graded"),
                row.getLong("first_incorrect"), row.getLong("completed"), row.getLong("without_solution"),
                row.getLong("with_solution"), row.getLong("unknown_solution"),
                row.getLong("observed_for_seven_days"), row.getLong("completed_within_seven_days")), limit, limit));
    }
}
