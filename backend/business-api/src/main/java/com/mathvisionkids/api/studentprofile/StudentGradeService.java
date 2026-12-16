package com.mathvisionkids.api.studentprofile;

import com.mathvisionkids.api.common.ApiException;
import com.mathvisionkids.api.user.Student;
import jakarta.persistence.EntityManager;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.UUID;

@Service
public class StudentGradeService {
    private final JdbcTemplate db;
    private final StudentProfileService profiles;
    private final ParentControlService controls;
    private final EntityManager entities;
    private final Clock clock;

    @Autowired
    public StudentGradeService(JdbcTemplate db, StudentProfileService profiles, ParentControlService controls,
                               EntityManager entities) {
        this(db, profiles, controls, entities, Clock.systemUTC());
    }

    StudentGradeService(JdbcTemplate db, StudentProfileService profiles, ParentControlService controls,
                        EntityManager entities, Clock clock) {
        this.db = db;
        this.profiles = profiles;
        this.controls = controls;
        this.entities = entities;
        this.clock = clock;
    }

    public record Change(UUID id, int fromGrade, int toGrade, String kind, String reason,
                         Instant changedAt, UUID reversedBy) {}
    public record Status(int gradeLevel, UUID revision, String academicYear, Integer nextGrade,
                         boolean canPromote, String blockedReason, Instant nextEligibleAt, List<Change> history,
                         int cooldownDays, boolean schoolYearLimitExempt) {}

    static int schoolYear(Instant now) {
        var day = LocalDate.ofInstant(now, StudentRewards.ZONE);
        return day.getMonthValue() >= 9 ? day.getYear() : day.getYear() - 1;
    }

    @Transactional(readOnly = true, isolation = org.springframework.transaction.annotation.Isolation.REPEATABLE_READ)
    public Status get(String principal) {
        return status(profiles.student(principal).getId(), clock.instant());
    }

    @Transactional(readOnly = true, isolation = org.springframework.transaction.annotation.Isolation.REPEATABLE_READ)
    public Status getForAdmin(UUID student) {
        return status(student, clock.instant(), true);
    }

    // Wrong PIN attempts must survive a rejected promotion, as they do for parent limit changes.
    @Transactional(noRollbackFor = ApiException.class)
    public Status promote(String principal, String pin, UUID revision, int fromGrade, UUID operation) {
        Student student = profiles.student(principal);
        profiles.lockStudent(student.getId());
        entities.refresh(student);
        controls.verifyGradeChangePin(student.getId(), pin);
        Instant now = clock.instant();
        if (replayed(student.getId(), operation, revision, fromGrade + 1, "PARENT_PROMOTION", null)) {
            return status(student.getId(), now);
        }
        var current = status(student.getId(), now);
        if (!current.revision().equals(revision) || current.gradeLevel() != fromGrade) throw stale();
        if (!current.canPromote()) {
            throw new ApiException(current.blockedReason(), current.gradeLevel() == 5
                    ? "Chương trình hiện hỗ trợ đến lớp 5."
                    : "Chưa đến thời gian xác nhận lên lớp tiếp theo.", HttpStatus.CONFLICT);
        }
        write(student, student.getId(), operation, revision, fromGrade + 1, "PARENT_PROMOTION", null, now,
                current.schoolYearLimitExempt());
        return status(student.getId(), now);
    }

    @Transactional
    public void correct(Student student, UUID actor, int target, UUID revision, String reason, UUID operation) {
        if (target < 1 || target > 5 || revision == null || operation == null || reason == null
                || reason.strip().length() < 5 || reason.strip().length() > 500) {
            throw new ApiException("GRADE_CORRECTION_REQUIRED",
                    "Tải lại lớp hiện tại và nhập lý do sửa lớp từ 5 đến 500 ký tự.", HttpStatus.BAD_REQUEST);
        }
        profiles.lockStudent(student.getId());
        entities.refresh(student);
        reason = reason.strip();
        if (replayed(student.getId(), operation, revision, target, "ADMIN_CORRECTION", reason)) return;
        var current = status(student.getId(), clock.instant());
        if (!current.revision().equals(revision)) throw stale();
        if (current.gradeLevel() == target) throw new ApiException("GRADE_UNCHANGED", "Lớp mới trùng lớp hiện tại.", HttpStatus.BAD_REQUEST);
        UUID correction = write(student, actor, operation, revision, target, "ADMIN_CORRECTION", reason, clock.instant(), false);
        // Only an exact undo of the latest parent promotion restores its quota. Keep both audit records.
        if (!current.history().isEmpty()) {
            var latest = current.history().getFirst();
            if (latest.kind().equals("PARENT_PROMOTION") && latest.fromGrade() == target && latest.reversedBy() == null) {
                db.update("UPDATE student_grade_changes SET active_promotion = NULL, reversed_by = ? WHERE id = ?",
                        correction, latest.id());
            }
        }
    }

    private boolean replayed(UUID student, UUID operation, UUID revision, int target, String kind, String reason) {
        var previous = db.query("""
                SELECT expected_revision, to_grade, kind, reason FROM student_grade_changes
                WHERE student_id = ? AND operation_id = ?
                """, (row, n) -> revision.equals(row.getObject(1, UUID.class)) && row.getInt(2) == target
                && kind.equals(row.getString(3)) && java.util.Objects.equals(reason, row.getString(4)), student, operation);
        if (previous.isEmpty()) return false;
        if (!previous.getFirst()) throw stale();
        UUID appliedRevision = db.queryForObject("SELECT id FROM student_grade_changes WHERE student_id = ? AND operation_id = ?",
                UUID.class, student, operation);
        if (!status(student, clock.instant()).revision().equals(appliedRevision)) throw stale();
        return true;
    }

    private UUID write(Student student, UUID actor, UUID operation, UUID revision, int target,
                       String kind, String reason, Instant now, boolean schoolYearLimitExempt) {
        UUID id = UUID.randomUUID();
        db.update("""
                INSERT INTO student_grade_changes(id, student_id, actor_id, operation_id, expected_revision,
                    from_grade, to_grade, school_year, kind, reason, changed_at, active_promotion)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """, id, student.getId(), actor, operation, revision, student.getGradeLevel(), target, schoolYear(now),
                kind, reason, Timestamp.from(now), kind.equals("PARENT_PROMOTION") && !schoolYearLimitExempt ? Boolean.TRUE : null);
        student.setGradeLevel(target);
        entities.flush();
        return id;
    }

    private Status status(UUID student, Instant now) {
        return status(student, now, false);
    }

    private Status status(UUID student, Instant now, boolean includeCorrectionReasons) {
        var snapshot = db.query("""
                SELECT s.grade_level, COALESCE((SELECT c.id FROM student_grade_changes c
                    WHERE c.student_id = s.student_id ORDER BY c.change_number DESC LIMIT 1), s.student_id),
                    COALESCE(p.grade_cooldown_exempt, FALSE), COALESCE(p.grade_school_year_exempt, FALSE)
                FROM students s LEFT JOIN student_parent_control p ON p.student_id = s.student_id
                WHERE s.student_id = ?
                """, (row, n) -> new Object[] { row.getInt(1), row.getObject(2, UUID.class), row.getBoolean(3), row.getBoolean(4) }, student);
        if (snapshot.isEmpty()) throw new ApiException("NOT_FOUND", "Không tìm thấy học sinh.", HttpStatus.NOT_FOUND);
        int grade = (int) snapshot.getFirst()[0];
        UUID revision = (UUID) snapshot.getFirst()[1];
        int cooldownDays = (boolean) snapshot.getFirst()[2] ? 0 : 90;
        boolean schoolYearLimitExempt = (boolean) snapshot.getFirst()[3];
        // Exempt promotions still count toward cooldown unless an Admin has undone them.
        var promotions = db.query("""
                SELECT school_year, changed_at FROM student_grade_changes
                WHERE student_id = ? AND kind = 'PARENT_PROMOTION' AND reversed_by IS NULL
                ORDER BY change_number DESC LIMIT 1
                """, (row, n) -> new Object[] { row.getInt(1), row.getTimestamp(2).toInstant() }, student);
        Instant eligible = null;
        String blocked = grade == 5 ? "GRADE_MAXIMUM" : null;
        if (!promotions.isEmpty() && (!schoolYearLimitExempt || cooldownDays > 0)) {
            Instant cooldown = ((Instant) promotions.getFirst()[1]).plus(cooldownDays, ChronoUnit.DAYS);
            int promotedYear = (int) promotions.getFirst()[0];
            Instant nextYear = LocalDate.of(promotedYear + 1, 9, 1).atStartOfDay(StudentRewards.ZONE).toInstant();
            eligible = schoolYearLimitExempt || cooldown.isAfter(nextYear) ? cooldown : nextYear;
            if (blocked == null && now.isBefore(eligible)) {
                blocked = !schoolYearLimitExempt && promotedYear >= schoolYear(now) ? "GRADE_SCHOOL_YEAR_LIMIT" : "GRADE_COOLDOWN";
            }
        }
        var history = db.query("""
                SELECT id, from_grade, to_grade, kind, reason, changed_at, reversed_by
                FROM student_grade_changes WHERE student_id = ? ORDER BY change_number DESC LIMIT 20
                """, (row, n) -> new Change(row.getObject(1, UUID.class), row.getInt(2), row.getInt(3), row.getString(4),
                includeCorrectionReasons ? row.getString(5) : null, row.getTimestamp(6).toInstant(),
                row.getObject(7, UUID.class)), student);
        int year = schoolYear(now);
        return new Status(grade, revision, year + "-" + (year + 1), grade < 5 ? grade + 1 : null,
                blocked == null, blocked, eligible, history, cooldownDays, schoolYearLimitExempt);
    }

    private ApiException stale() {
        return new ApiException("GRADE_CONFLICT", "Lớp đã thay đổi. Tải lại và kiểm tra trước khi xác nhận.", HttpStatus.CONFLICT);
    }
}
