package com.mathvisionkids.api.admin;

import com.mathvisionkids.api.admin.dto.AdminDashboardGradeResponse.GradeCount;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
class AdminGradeRepository {
    private final JdbcTemplate db;

    AdminGradeRepository(JdbcTemplate db) {
        this.db = db;
    }

    List<GradeCount> countByGrade() {
        return db.query("""
                SELECT grades.grade, COALESCE(students.total, 0) AS students,
                       COALESCE(classrooms.total, 0) AS classes
                FROM (VALUES (1), (2), (3), (4), (5)) AS grades(grade)
                LEFT JOIN (
                    SELECT grade_level, COUNT(*) AS total
                    FROM students
                    WHERE grade_level BETWEEN 1 AND 5
                    GROUP BY grade_level
                ) students ON students.grade_level = grades.grade
                LEFT JOIN (
                    SELECT grade_level, COUNT(*) AS total
                    FROM classrooms
                    WHERE grade_level BETWEEN 1 AND 5
                    GROUP BY grade_level
                ) classrooms ON classrooms.grade_level = grades.grade
                ORDER BY grades.grade
                """, (row, index) -> new GradeCount(
                row.getInt("grade"), row.getLong("students"), row.getLong("classes")));
    }
}
