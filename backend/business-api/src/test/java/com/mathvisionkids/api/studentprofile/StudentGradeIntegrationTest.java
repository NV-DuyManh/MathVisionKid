package com.mathvisionkids.api.studentprofile;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.mathvisionkids.api.auth.RefreshTokenService;
import com.mathvisionkids.api.common.ApiException;
import com.mathvisionkids.api.user.Student;
import com.mathvisionkids.api.user.StudentRepository;
import com.mathvisionkids.api.user.User;
import com.mathvisionkids.api.user.UserRepository;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class StudentGradeIntegrationTest {
    private static final String PROMOTE = "/api/v1/student/parent-control/grade-promotion";
    @Autowired StudentGradeService grades;
    @Autowired StudentProfileService profiles;
    @Autowired ParentControlService controls;
    @Autowired StudentRepository students;
    @Autowired UserRepository users;
    @Autowired RefreshTokenService tokens;
    @Autowired PasswordEncoder passwords;
    @Autowired JdbcTemplate db;
    @Autowired EntityManager entities;
    @Autowired TransactionTemplate transactions;
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired StudentRewards rewards;
    @Autowired StudentGameService games;

    @Test void verifiesPinPreservesAttemptsAndRejectsMissingOrUnrelatedAuthority() throws Exception {
        var pupil = student(2);
        var peer = student(2);
        var before = grades.get(pupil.getEmail());
        var body = body(before, "000000", UUID.randomUUID());
        mvc.perform(post(PROMOTE).contentType("application/json").content(body)).andExpect(status().isUnauthorized());
        for (int attempt = 0; attempt < 4; attempt++) {
            mvc.perform(post(PROMOTE).header("Authorization", bearer(pupil)).contentType("application/json").content(body))
                    .andExpect(status().isForbidden()).andExpect(jsonPath("$.error.code").value("PARENT_PIN_INVALID"));
        }
        mvc.perform(post(PROMOTE).header("Authorization", bearer(pupil)).contentType("application/json").content(body))
                .andExpect(status().isTooManyRequests());
        mvc.perform(post(PROMOTE).header("Authorization", bearer(pupil)).contentType("application/json")
                .content(body(before, "123456", UUID.randomUUID()))).andExpect(status().isTooManyRequests());
        mvc.perform(post(PROMOTE).header("Authorization", bearer(peer)).contentType("application/json")
                .content(body(before, "123456", UUID.randomUUID())))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.error.code").value("GRADE_CONFLICT"));
        assertEquals(2, grades.get(pupil.getEmail()).gradeLevel());
        assertEquals(2, grades.get(peer.getEmail()).gradeLevel());
        assertEquals(0, count(pupil));
        mvc.perform(get("/api/v1/admin/users/" + pupil.getId() + "/grade").header("Authorization", bearer(peer)))
                .andExpect(status().isForbidden());
    }

    @Test void promotesOneGradeRetriesOnceAndKeepsRewardsProgressAndExistingRuns() throws Exception {
        var pupil = student(2);
        profiles.get(pupil.getEmail());
        rewards.record(pupil.getId(), StudentRewards.Source.LESSON, "retained-lesson", "retained-lesson");
        long savedStars = profiles.get(pupil.getEmail()).stars();
        assertTrue(savedStars > 0);
        var game = games.start(pupil.getEmail(), ProfileDtos.GameMode.RACE_TO_FINISH, false);
        var before = grades.get(pupil.getEmail());
        UUID operation = UUID.randomUUID();
        String auth = bearer(pupil);
        String request = body(before, "123456", operation);
        for (int replay = 0; replay < 2; replay++) {
            mvc.perform(post(PROMOTE).header("Authorization", auth).contentType("application/json").content(request))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.gradeLevel").value(3))
                    .andExpect(jsonPath("$.canPromote").value(false));
        }
        assertEquals(1, count(pupil));
        assertEquals(savedStars, profiles.get(pupil.getEmail()).stars());
        assertEquals(game.id(), games.resume(pupil.getEmail(), game.id()).id());
        assertEquals(2, db.queryForObject("SELECT level FROM student_game_runs WHERE id = ?", Integer.class, game.id()));
        var fresh = games.start(pupil.getEmail(), ProfileDtos.GameMode.RACE_TO_FINISH, true);
        assertEquals(3, db.queryForObject("SELECT level FROM student_game_runs WHERE id = ?", Integer.class, fresh.id()));
        mvc.perform(post(PROMOTE).header("Authorization", auth).contentType("application/json")
                .content(body(before, "123456", UUID.randomUUID())))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.error.code").value("GRADE_CONFLICT"));
        mvc.perform(post(PROMOTE).header("Authorization", auth).contentType("application/json")
                .content(body(grades.get(pupil.getEmail()), "123456", UUID.randomUUID())))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.error.code").value("GRADE_SCHOOL_YEAR_LIMIT"));
        mvc.perform(get("/api/v1/me").header("Authorization", auth)).andExpect(jsonPath("$.gradeLevel").value(3));
    }

    @Test void concurrentConfirmationsCannotPromoteTwice() throws Exception {
        var pupil = student(1);
        var before = grades.get(pupil.getEmail());
        try (var pool = Executors.newFixedThreadPool(2)) {
            var calls = java.util.stream.IntStream.range(0, 2).mapToObj(i -> pool.submit(() -> {
                try { grades.promote(pupil.getEmail(), "123456", before.revision(), 1, UUID.randomUUID()); return "OK"; }
                catch (ApiException rejected) { return "REJECTED"; }
            })).toList();
            var results = new java.util.ArrayList<String>();
            for (var call : calls) results.add(call.get(15, TimeUnit.SECONDS));
            assertEquals(1, results.stream().filter("OK"::equals).count());
        }
        assertEquals(2, grades.get(pupil.getEmail()).gradeLevel());
        assertEquals(1, count(pupil));
    }

    @Test void usesVietnamSchoolYearAndEnforcesExactlyNinetyDaysAcrossItsBoundary() {
        assertEquals(2025, StudentGradeService.schoolYear(Instant.parse("2026-08-31T16:59:59Z")));
        assertEquals(2026, StudentGradeService.schoolYear(Instant.parse("2026-08-31T17:00:00Z")));
        var pupil = student(1);
        var august = at("2026-08-20T00:00:00Z");
        var before = august.get(pupil.getEmail());
        transactions.execute(tx -> august.promote(pupil.getEmail(), "123456", before.revision(), 1, UUID.randomUUID()));
        assertEquals("GRADE_COOLDOWN", at("2026-09-01T00:00:00Z").get(pupil.getEmail()).blockedReason());
        assertFalse(at("2026-11-17T23:59:59Z").get(pupil.getEmail()).canPromote());
        var ninety = at("2026-11-18T00:00:00Z");
        assertTrue(ninety.get(pupil.getEmail()).canPromote());
        var current = ninety.get(pupil.getEmail());
        transactions.execute(tx -> ninety.promote(pupil.getEmail(), "123456", current.revision(), 2, UUID.randomUUID()));
        assertEquals("GRADE_SCHOOL_YEAR_LIMIT", at("2027-03-01T00:00:00Z").get(pupil.getEmail()).blockedReason());
    }

    @Test void cooldownExemptionIsPerAccountAndDoesNotRemoveTheSchoolYearLimit() {
        var demo = student(1);
        var regular = student(1);
        db.update("UPDATE student_parent_control SET grade_cooldown_exempt = TRUE WHERE student_id = ?", demo.getId());
        var august = at("2026-08-20T00:00:00Z");
        for (var pupil : java.util.List.of(demo, regular)) {
            var before = august.get(pupil.getEmail());
            transactions.execute(tx -> august.promote(pupil.getEmail(), "123456", before.revision(), 1, UUID.randomUUID()));
            assertFalse(august.get(pupil.getEmail()).canPromote());
        }
        var september = at("2026-09-01T00:00:00Z");
        assertTrue(september.get(demo.getEmail()).canPromote());
        assertEquals(0, september.get(demo.getEmail()).cooldownDays());
        assertFalse(september.get(regular.getEmail()).canPromote());
        assertEquals(90, september.get(regular.getEmail()).cooldownDays());
        assertEquals("GRADE_COOLDOWN", september.get(regular.getEmail()).blockedReason());
        var before = september.get(demo.getEmail());
        transactions.execute(tx -> september.promote(demo.getEmail(), "123456", before.revision(), 2, UUID.randomUUID()));
        assertEquals("GRADE_SCHOOL_YEAR_LIMIT", september.get(demo.getEmail()).blockedReason());
    }

    @Test void schoolYearExemptionAllowsFurtherPromotionsWithoutChangingOtherAccountsOrTheMaximum() throws Exception {
        var demo = student(1);
        var regular = student(1);
        db.update("UPDATE student_parent_control SET grade_cooldown_exempt = TRUE WHERE student_id = ?", demo.getId());
        for (var pupil : java.util.List.of(demo, regular)) {
            var before = grades.get(pupil.getEmail());
            grades.promote(pupil.getEmail(), "123456", before.revision(), 1, UUID.randomUUID());
            assertEquals("GRADE_SCHOOL_YEAR_LIMIT", grades.get(pupil.getEmail()).blockedReason());
        }
        db.update("UPDATE student_parent_control SET grade_school_year_exempt = TRUE WHERE student_id = ?", demo.getId());
        String auth = bearer(demo);
        var before = grades.get(demo.getEmail());
        assertTrue(before.schoolYearLimitExempt());
        mvc.perform(post(PROMOTE).header("Authorization", auth).contentType("application/json")
                .content(body(before, "000000", UUID.randomUUID())))
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.error.code").value("PARENT_PIN_INVALID"));
        for (int target = 3; target <= 5; target++) {
            before = grades.get(demo.getEmail());
            String request = body(before, "123456", UUID.randomUUID());
            for (int retry = 0; retry < 2; retry++) {
                mvc.perform(post(PROMOTE).header("Authorization", auth).contentType("application/json").content(request))
                        .andExpect(status().isOk()).andExpect(jsonPath("$.gradeLevel").value(target))
                        .andExpect(jsonPath("$.schoolYearLimitExempt").value(true))
                        .andExpect(jsonPath("$.canPromote").value(target < 5));
            }
        }
        assertEquals(4, count(demo));
        assertEquals(4, grades.get(demo.getEmail()).history().size());
        assertEquals("GRADE_MAXIMUM", grades.get(demo.getEmail()).blockedReason());
        mvc.perform(post(PROMOTE).header("Authorization", auth).contentType("application/json")
                .content(body(grades.get(demo.getEmail()), "123456", UUID.randomUUID())))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.error.code").value("GRADE_MAXIMUM"));
        assertFalse(grades.get(regular.getEmail()).schoolYearLimitExempt());
        assertEquals(90, grades.get(regular.getEmail()).cooldownDays());
        assertEquals("GRADE_SCHOOL_YEAR_LIMIT", grades.get(regular.getEmail()).blockedReason());
        assertEquals(1, count(regular));
    }

    @Test void schoolYearExemptionStillUsesNinetyDaysAndAdminUndoOfAnExemptPromotion() {
        var pupil = student(1);
        db.update("UPDATE student_parent_control SET grade_school_year_exempt = TRUE WHERE student_id = ?", pupil.getId());
        var january = at("2026-01-01T00:00:00Z");
        var first = january.get(pupil.getEmail());
        transactions.execute(tx -> january.promote(pupil.getEmail(), "123456", first.revision(), 1, UUID.randomUUID()));
        var tooEarly = at("2026-03-31T23:59:59Z").get(pupil.getEmail());
        assertEquals("GRADE_COOLDOWN", tooEarly.blockedReason());
        var april = at("2026-04-01T00:00:00Z");
        var second = april.get(pupil.getEmail());
        assertTrue(second.canPromote());
        transactions.execute(tx -> april.promote(pupil.getEmail(), "123456", second.revision(), 2, UUID.randomUUID()));
        var promoted = april.get(pupil.getEmail());
        assertEquals("GRADE_COOLDOWN", promoted.blockedReason());
        assertEquals(Instant.parse("2026-06-30T00:00:00Z"), promoted.nextEligibleAt());
        transactions.executeWithoutResult(tx -> april.correct(students.findById(pupil.getId()).orElseThrow(),
                admin().getId(), 2, promoted.revision(), "Phụ huynh xác nhận nhầm lớp", UUID.randomUUID()));
        var corrected = april.get(pupil.getEmail());
        assertTrue(corrected.canPromote());
        assertEquals(3, corrected.history().size());
        assertNotNull(corrected.history().get(1).reversedBy());
    }

    @Test void adminCorrectionRequiresReasonAndFreshRevisionAndExactUndoRestoresQuota() throws Exception {
        var pupil = student(3);
        var admin = admin();
        var before = grades.get(pupil.getEmail());
        UUID originalOperation = UUID.randomUUID();
        grades.promote(pupil.getEmail(), "123456", before.revision(), 3, originalOperation);
        var promoted = grades.get(pupil.getEmail());
        String path = "/api/v1/admin/users/" + pupil.getId();
        mvc.perform(patch(path).header("Authorization", bearer(admin)).contentType("application/json")
                .content("{\"gradeLevel\":3}")).andExpect(status().isBadRequest());
        String correction = json.writeValueAsString(Map.of("gradeLevel", 3, "gradeRevision", promoted.revision(),
                "gradeOperationId", UUID.randomUUID(), "gradeCorrectionReason", "Phụ huynh xác nhận nhầm lớp"));
        for (int retry = 0; retry < 2; retry++) {
            mvc.perform(patch(path).header("Authorization", bearer(admin)).contentType("application/json").content(correction))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.gradeLevel").value(3));
        }
        var corrected = grades.get(pupil.getEmail());
        assertTrue(corrected.canPromote());
        assertEquals(2, corrected.history().size());
        assertNotNull(corrected.history().get(1).reversedBy());
        mvc.perform(get("/api/v1/student/grade").header("Authorization", bearer(pupil)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.history[0].kind").value("ADMIN_CORRECTION"))
                .andExpect(jsonPath("$.history[0].reason").doesNotExist());
        mvc.perform(get(path + "/grade").header("Authorization", bearer(admin)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.history[0].reason").value("Phụ huynh xác nhận nhầm lớp"));
        assertNotEquals(before.revision(), corrected.revision());
        mvc.perform(post(PROMOTE).header("Authorization", bearer(pupil)).contentType("application/json")
                .content(body(before, "123456", originalOperation))).andExpect(status().isConflict());
        mvc.perform(post(PROMOTE).header("Authorization", bearer(pupil)).contentType("application/json")
                .content(body(before, "123456", UUID.randomUUID()))).andExpect(status().isConflict());
        grades.promote(pupil.getEmail(), "123456", corrected.revision(), 3, UUID.randomUUID());
        assertEquals(4, grades.get(pupil.getEmail()).gradeLevel());
    }

    @Test void gradeFiveAndInvalidPayloadCannotIncreaseOrDecreaseGrade() throws Exception {
        var pupil = student(5);
        var before = grades.get(pupil.getEmail());
        mvc.perform(post(PROMOTE).header("Authorization", bearer(pupil)).contentType("application/json")
                .content(body(before, "123456", UUID.randomUUID())))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.error.code").value("GRADE_MAXIMUM"));
        assertEquals(0, count(pupil));
        mvc.perform(post(PROMOTE).header("Authorization", bearer(pupil)).contentType("application/json")
                .content("{\"pin\":\"123456\",\"fromGrade\":0}"))
                .andExpect(status().isBadRequest());
    }

    private StudentGradeService at(String instant) {
        return new StudentGradeService(db, profiles, controls, entities, Clock.fixed(Instant.parse(instant), ZoneOffset.UTC));
    }
    private String body(StudentGradeService.Status before, String pin, UUID operation) throws Exception {
        return json.writeValueAsString(Map.of("pin", pin, "revision", before.revision(), "fromGrade", before.gradeLevel(), "operationId", operation));
    }
    private long count(Student pupil) {
        return db.queryForObject("SELECT COUNT(*) FROM student_grade_changes WHERE student_id = ?", Long.class, pupil.getId());
    }
    private String bearer(User user) { return "Bearer " + tokens.createSession(user.getId()).getAccessToken(); }
    private User admin() {
        var admin = new User(); admin.setRole("ADMIN"); admin.setDisplayName("Synthetic Admin");
        admin.setEmail(UUID.randomUUID() + "@grade.test"); admin.setPasswordHash("unused");
        return users.saveAndFlush(admin);
    }
    private Student student(int grade) {
        var pupil = new Student(); pupil.setRole("STUDENT"); pupil.setGradeLevel(grade);
        pupil.setDisplayName("Synthetic Pupil"); pupil.setEmail(UUID.randomUUID() + "@grade.test"); pupil.setPasswordHash("unused");
        students.saveAndFlush(pupil);
        db.update("INSERT INTO student_parent_control(student_id, pin_hash) VALUES (?, ?)", pupil.getId(), passwords.encode("123456"));
        return pupil;
    }
}
