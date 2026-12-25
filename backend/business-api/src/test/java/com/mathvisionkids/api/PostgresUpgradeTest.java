package com.mathvisionkids.api;

import java.sql.*;
import java.util.UUID;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import static org.junit.jupiter.api.Assertions.*;

/** Opt-in, real Flyway upgrade with existing data. Never touches the public app schema. */
@EnabledIfEnvironmentVariable(named = "MATHVISION_POSTGRES_UPGRADE", matches = "true")
class PostgresUpgradeTest {
    private static final UUID V45_PRIVACY_REVISION = UUID.fromString("73f1b538-5208-4bb7-a227-f4e96f3c8c15");
    private static final int LATEST_VERSION = 56;

    @Test void upgradeFrom55AddsExamTimedGradingTablesAndPreservesExistingData() throws Exception {
        verifyUpgrade("55");
    }

    @Test void upgradeFrom54PreservesPublishedLessonPlacement() throws Exception {
        verifyUpgrade("54");
    }

    @Test void upgradeFrom52KeepsParentSettingsAndRequiresSchoolYearLimitByDefault() throws Exception {
        verifyUpgrade("52");
    }

    @Test void upgradeFrom51KeepsParentPinAndMakesCooldownRequiredByDefault() throws Exception {
        verifyUpgrade("51");
    }

    @Test void upgradeFrom50AddsGradeHistoryWithoutChangingExistingGrades() throws Exception {
        verifyUpgrade("50");
    }

    @Test void upgradeFrom48ReplacesLegacyAliasesWithoutChangingAccountPreferences() throws Exception {
        verifyUpgrade("48");
    }

    @Test void upgradeFrom47PreservesTheSavedGameAndAddsNullableResumeMetadata() throws Exception {
        verifyUpgrade("47");
    }

    @Test void upgradeFrom46RestoresHiddenAccountsWithAnAnonymousDefault() throws Exception {
        verifyUpgrade("46");
    }

    @Test void upgradeFrom45PreservesPhotoConsentAndEnforcesTheNewSourceInvariant() throws Exception {
        verifyUpgrade("45");
    }

    @Test void upgradeFrom44KeepsExistingPhotoConsent() throws Exception {
        verifyUpgrade("44");
    }

    @Test void upgradeFrom42PreservesUsersAndStoresLongDisplayNames() throws Exception {
        verifyUpgrade("42");
    }

    @Test void upgradeFrom40PreservesStarsAndRetiresSelectedTitle() throws Exception {
        verifyUpgrade("40");
    }

    @Test void upgradeFrom41PreservesAchievementPathAndEnablesGoogleAvatar() throws Exception {
        verifyUpgrade("41");
    }

    @Test void upgradeFrom39AddsRecoveryWithoutReplacingPinOrLimits() throws Exception {
        verifyUpgrade("39");
    }

    @Test void upgradeFrom38AddsGameTimeWithoutReplacingParentSettings() throws Exception {
        verifyUpgrade("38");
    }

    @Test void upgradeFrom34AddsNamePrivacyAndPreservesVisibleParticipation() throws Exception {
        verifyUpgrade("34");
    }

    @Test void upgradeFrom33PreservesExistingArithmeticRun() throws Exception {
        verifyUpgrade("33");
    }

    @Test void upgradeFrom32AddsPrivateAccountTablesAndPreservesExistingData() throws Exception {
        verifyUpgrade("32");
    }
    @Test void upgradeFrom28PreservesUsersQuizAndImageReferencesAndValidatesChecksums() throws Exception {
        verifyUpgrade("28");
    }

    @Test void upgradeFrom31PreservesDataWhenAssignmentAndBatchMigrationsArePresent() throws Exception {
        // The companion PR contributes V30 and V31. Exercise its already-applied schema when available.
        org.junit.jupiter.api.Assumptions.assumeTrue(getClass().getResource(
                "/db/migration/V31__batch_creation_idempotency.sql") != null);
        verifyUpgrade("31");
    }

    private void verifyUpgrade(String startingVersion) throws Exception {
        String database = System.getenv("PGDATABASE");
        assertNotNull(database); assertTrue(database.endsWith("_test"), "Disposable *_test database required");
        String host = System.getenv().getOrDefault("PGHOST", "127.0.0.1");
        String port = System.getenv().getOrDefault("PGPORT", "5432");
        String url = "jdbc:postgresql://" + host + ":" + port + "/" + database;
        String user = System.getenv("PGUSER"), password = System.getenv("PGPASSWORD");
        String schema = "upgrade_test_" + UUID.randomUUID().toString().replace("-", "");
        try (var connection = DriverManager.getConnection(url, user, password); var sql = connection.createStatement()) {
            sql.execute("CREATE EXTENSION IF NOT EXISTS \"uuid-ossp\" WITH SCHEMA public");
            try {
                Flyway.configure().dataSource(url, user, password).schemas(schema).defaultSchema(schema)
                        .target(startingVersion).load().migrate();
                sql.execute("SET search_path TO " + schema + ", public");
                String id = UUID.randomUUID().toString(), source = UUID.randomUUID().toString(), quiz = UUID.randomUUID().toString();
                String game = UUID.randomUUID().toString();
                sql.execute("INSERT INTO users(id,email,password_hash,role,display_name) VALUES ('"+id+"','synthetic@upgrade.test','unused','STUDENT','Synthetic pupil')");
                sql.execute("INSERT INTO students(student_id,grade_level) VALUES ('"+id+"',5)");
                if ("48".equals(startingVersion)) {
                    try (var insert = connection.prepareStatement(
                            "INSERT INTO users(id,email,password_hash,role,display_name) VALUES (?,?,'unused','STUDENT','Private fixture')");
                         var addStudent = connection.prepareStatement("INSERT INTO students(student_id,grade_level) VALUES (?,5)");
                         var prefs = connection.prepareStatement("""
                            INSERT INTO student_profile_preferences(student_id,public_alias,leaderboard_visible,leaderboard_name_hidden)
                            VALUES (?,?,?,?)
                            """)) {
                        String[] aliases = {"Sao 012345abcdef", "Sao f0000000abcd", "Sao Nhỏ 1"};
                        for (int index = 0; index < aliases.length; index++) {
                            UUID student = UUID.randomUUID();
                            insert.setObject(1, student);
                            insert.setString(2, "alias-" + index + "@upgrade.test");
                            assertEquals(1, insert.executeUpdate());
                            addStudent.setObject(1, student);
                            assertEquals(1, addStudent.executeUpdate());
                            prefs.setObject(1, student);
                            prefs.setString(2, aliases[index]);
                            prefs.setBoolean(3, index != 0);
                            prefs.setBoolean(4, index != 1);
                            assertEquals(1, prefs.executeUpdate());
                        }
                    }
                }
                if (Integer.parseInt(startingVersion) >= 32) {
                    sql.execute("INSERT INTO student_profile_preferences(student_id,avatar,public_alias,leaderboard_visible)"
                            + " VALUES ('"+id+"','rocket','SyntheticStar',true)");
                    sql.execute("UPDATE student_profile_preferences SET selected_title='luyen-khi', reached_challenger=true WHERE student_id='"+id+"'");
                    sql.execute("INSERT INTO student_verified_activities(student_id,source,event_id,content_id,completed_at,activity_day,stars)"
                            + " VALUES ('"+id+"','LESSON','synthetic-rank-event','synthetic-rank-content',now(),CURRENT_DATE,1)");
                    if (Integer.parseInt(startingVersion) >= 41) {
                        sql.execute("UPDATE student_profile_preferences SET achievement_path='RANK', achievement_path_changed_at=now() WHERE student_id='"+id+"'");
                    }
                    if (Integer.parseInt(startingVersion) >= 44) {
                        sql.execute("UPDATE student_profile_preferences SET leaderboard_avatar='https://lh3.googleusercontent.com/a/synthetic' WHERE student_id='"+id+"'");
                    }
                    if ("45".equals(startingVersion)) {
                        sql.execute("UPDATE student_profile_preferences SET privacy_revision='" + V45_PRIVACY_REVISION + "' WHERE student_id='" + id + "'");
                    }
                    if ("46".equals(startingVersion)) {
                        sql.execute("UPDATE student_profile_preferences SET leaderboard_visible=false, leaderboard_name_hidden=false, privacy_revision='"
                                + V45_PRIVACY_REVISION + "' WHERE student_id='" + id + "'");
                    }
                    sql.execute("INSERT INTO student_game_runs(id,student_id,level,started_at,activity_day,seed,answered,correct,last_answer)"
                            + " VALUES ('"+game+"','"+id+"',5,now(),CURRENT_DATE,12,2,1,10)");
                }
                if (Integer.parseInt(startingVersion) >= 38) {
                    sql.execute("INSERT INTO student_parent_control(student_id,pin_hash,daily_minutes,game_stars)"
                            + " VALUES ('"+id+"','synthetic-hash',45,2)");
                }
                sql.execute("INSERT INTO submissions(submission_id,student_id,status) VALUES ('"+source+"','"+id+"','REVIEW_REQUIRED')");
                sql.execute("INSERT INTO submission_images(submission_id,file_path,content_type,file_size) VALUES ('"+source+"','synthetic/retained.png','image/png',68)");
                sql.execute("INSERT INTO quiz_learning_sources(id,student_id,source_type,source_id,problem_text,fingerprint,completed,created_at) VALUES ('"+UUID.randomUUID()+"','"+id+"','LESSON','source','1 + 1 = ?',repeat('a',64),true,now())");
                sql.execute("INSERT INTO student_quizzes(id,student_id,source_type,source_id,source_fingerprint,topic_code,topic_name,skill_code,grade_level,question_text,unit,answer_spec,validated_solution,status,created_at,updated_at,generation_version) VALUES ('"+quiz+"','"+id+"','LESSON','source',repeat('a',64),'ADDITION','Addition','ADD',5,'2 + 2 = ?','','4','2 + 2 = 4','READY',now(),now(),'test')");
                if ("54".equals(startingVersion)) {
                    sql.execute("""
                            INSERT INTO lesson_chapters(chapter_id, grade_level, title, sort_order)
                            VALUES ('upgrade-chapter', 3, 'Upgrade chapter', 1)
                            """);
                    sql.execute("""
                            INSERT INTO lessons(lesson_id, chapter_id, grade_level, sort_order, status,
                                                draft_title, published_title, published_version)
                            VALUES ('upgrade-published', 'upgrade-chapter', 3, 7, 'PUBLISHED', 'Draft', 'Published', 1),
                                   ('upgrade-draft', 'upgrade-chapter', 3, 8, 'DRAFT', 'New draft', NULL, 0)
                            """);
                }
                var latest = Flyway.configure().dataSource(url, user, password).schemas(schema).defaultSchema(schema).load();
                var upgrade = latest.migrate();
                assertEquals(LATEST_VERSION - Integer.parseInt(startingVersion), upgrade.migrationsExecuted);
                assertEquals(Integer.toString(LATEST_VERSION), latest.info().current().getVersion().getVersion());
                if ("54".equals(startingVersion)) {
                    try (var rows = sql.executeQuery("""
                            SELECT published_chapter_id, published_grade_level, published_sort_order, published_title
                            FROM lessons WHERE lesson_id = 'upgrade-published'
                            """)) {
                        assertTrue(rows.next());
                        assertEquals("upgrade-chapter", rows.getString("published_chapter_id"));
                        assertEquals(3, rows.getInt("published_grade_level"));
                        assertEquals(7, rows.getInt("published_sort_order"));
                        assertEquals("Published", rows.getString("published_title"));
                    }
                    try (var rows = sql.executeQuery("""
                            SELECT published_chapter_id, published_grade_level, published_sort_order
                            FROM lessons WHERE lesson_id = 'upgrade-draft'
                            """)) {
                        assertTrue(rows.next());
                        assertNull(rows.getObject("published_chapter_id"));
                        assertNull(rows.getObject("published_grade_level"));
                        assertNull(rows.getObject("published_sort_order"));
                    }
                }
                if (Integer.parseInt(startingVersion) >= 38) {
                    try (var rows = sql.executeQuery("SELECT grade_cooldown_exempt, grade_school_year_exempt FROM student_parent_control WHERE student_id='" + id + "'")) {
                        assertTrue(rows.next()); assertFalse(rows.getBoolean(1)); assertFalse(rows.getBoolean(2));
                    }
                }
                try (var rows = sql.executeQuery("SELECT grade_level FROM students WHERE student_id='" + id + "'")) {
                    assertTrue(rows.next()); assertEquals(5, rows.getInt(1));
                }
                try (var rows = sql.executeQuery("SELECT COUNT(*) FROM student_grade_changes WHERE student_id='" + id + "'")) {
                    assertTrue(rows.next()); assertEquals(0, rows.getInt(1));
                }
                if ("48".equals(startingVersion)) {
                    try (var rows = sql.executeQuery("""
                            SELECT public_alias, leaderboard_visible, leaderboard_name_hidden, leaderboard_share_all_grades
                            FROM student_profile_preferences WHERE public_alias LIKE 'Sao Nhỏ %' ORDER BY public_alias
                            """)) {
                        assertTrue(rows.next());
                        assertEquals("Sao Nhỏ 1", rows.getString(1));
                        assertTrue(rows.getBoolean(2)); assertTrue(rows.getBoolean(3));
                        assertFalse(rows.getBoolean(4));
                        assertTrue(rows.next());
                        assertEquals("Sao Nhỏ 2", rows.getString(1));
                        assertFalse(rows.getBoolean(2)); assertTrue(rows.getBoolean(3));
                        assertFalse(rows.getBoolean(4));
                        assertTrue(rows.next());
                        assertEquals("Sao Nhỏ 3", rows.getString(1));
                        assertTrue(rows.getBoolean(2)); assertFalse(rows.getBoolean(3));
                        assertFalse(rows.getBoolean(4));
                        assertFalse(rows.next());
                    }
                }
                if (Integer.parseInt(startingVersion) >= 32) {
                    try (var row = sql.executeQuery("SELECT resumed_at,answered,correct FROM student_game_runs WHERE id='" + game + "'")) {
                        assertTrue(row.next()); assertNull(row.getTimestamp(1)); assertEquals(2, row.getInt(2)); assertEquals(1, row.getInt(3));
                    }
                }
                assertTrue(latest.validateWithResult().validationSuccessful);
                if ("55".equals(startingVersion)) {
                    try (var rows = sql.executeQuery("""
                            SELECT count(*) FROM information_schema.tables
                            WHERE table_schema = CURRENT_SCHEMA()
                              AND table_name IN ('exam_periods', 'exam_spec_versions', 'exam_questions',
                                  'timed_attempts', 'exam_submissions', 'exam_question_grades',
                                  'exam_error_annotations', 'exam_grade_versions', 'grade_recheck_requests',
                                  'rubric_rules')
                            """)) {
                        assertTrue(rows.next());
                        assertEquals(10, rows.getInt(1));
                    }
                }
                if ("42".equals(startingVersion)) {
                    try (var row = sql.executeQuery("SELECT display_name FROM users WHERE id='" + id + "'")) {
                        assertTrue(row.next());
                        assertEquals("Synthetic pupil", row.getString(1));
                    }
                    String displayName = ("Student5 ".repeat(50)).stripTrailing();
                    try (var update = connection.prepareStatement("UPDATE users SET display_name=? WHERE id=?")) {
                        update.setString(1, displayName);
                        update.setObject(2, UUID.fromString(id));
                        assertEquals(1, update.executeUpdate());
                    }
                    try (var row = sql.executeQuery("SELECT display_name FROM users WHERE id='" + id + "'")) {
                        assertTrue(row.next());
                        assertEquals(displayName, row.getString(1));
                    }
                }
                if (Integer.parseInt(startingVersion) >= 38) {
                    try (var result = sql.executeQuery("SELECT pin_hash, pin_revision FROM student_parent_control WHERE student_id = '" + id + "'")) {
                        assertTrue(result.next());
                        assertEquals("synthetic-hash", result.getString("pin_hash"));
                        assertEquals(0, result.getLong("pin_revision"));
                    }
                }
                try (var result = sql.executeQuery("SELECT COUNT(*) FROM student_parent_pin_challenge")) {
                    assertTrue(result.next());
                    assertEquals(0, result.getInt(1));
                }
                assertEquals(0, latest.migrate().migrationsExecuted);
                if (Integer.parseInt(startingVersion) >= 32) {
                    try (var rows = sql.executeQuery("SELECT google_avatar_url,google_avatar_enabled,leaderboard_avatar,privacy_revision,use_default_avatar FROM student_profile_preferences WHERE student_id='" + id + "'")) {
                        assertTrue(rows.next());
                        assertNull(rows.getString(1));
                        assertTrue(rows.getBoolean(2));
                        assertEquals(Integer.parseInt(startingVersion) >= 44 && !"46".equals(startingVersion)
                                ? "https://lh3.googleusercontent.com/a/synthetic" : null, rows.getString(3));
                        assertNotNull(rows.getObject(4, UUID.class));
                        assertFalse(rows.getBoolean(5));
                        if ("45".equals(startingVersion)) assertEquals(V45_PRIVACY_REVISION, rows.getObject(4, UUID.class));
                        if ("46".equals(startingVersion)) assertNotEquals(V45_PRIVACY_REVISION, rows.getObject(4, UUID.class));
                    }
                    try (var rows = sql.executeQuery("SELECT leaderboard_visible,leaderboard_name_hidden FROM student_profile_preferences WHERE student_id='"+id+"'")) {
                        assertTrue(rows.next()); assertTrue(rows.getBoolean(1)); assertTrue(rows.getBoolean(2));
                    }
                    try (var rows = sql.executeQuery("SELECT selected_title,avatar,public_alias,reached_challenger FROM student_profile_preferences WHERE student_id='"+id+"'")) {
                        assertTrue(rows.next()); assertEquals("luyen-khi", rows.getString(1)); assertEquals("rocket", rows.getString(2));
                        assertEquals("SyntheticStar", rows.getString(3)); assertTrue(rows.getBoolean(4));
                    }
                    try (var rows = sql.executeQuery("SELECT SUM(stars) FROM student_verified_activities WHERE student_id='"+id+"'")) {
                        assertTrue(rows.next()); assertEquals(1, rows.getLong(1));
                    }
                    try (var rows = sql.executeQuery("SELECT achievement_path,achievement_path_changed_at FROM student_profile_preferences WHERE student_id='"+id+"'")) {
                        assertTrue(rows.next());
                        if (Integer.parseInt(startingVersion) >= 41) {
                            assertEquals("RANK", rows.getString(1));
                            assertNotNull(rows.getObject(2));
                        } else {
                            assertNull(rows.getString(1));
                            assertNull(rows.getObject(2));
                        }
                    }
                    sql.execute("UPDATE student_profile_preferences SET leaderboard_name_hidden=false WHERE student_id='"+id+"'");
                }
                sql.execute("INSERT INTO student_profile_photos(student_id,image_bytes,updated_at) VALUES ('"+id+"',decode('ffd8ffe0','hex'),now())");
                if ("45".equals(startingVersion)) {
                    var failure = assertThrows(java.sql.SQLException.class,
                            () -> sql.execute("UPDATE student_profile_preferences SET use_default_avatar=true WHERE student_id='" + id + "'"));
                    assertEquals("23514", failure.getSQLState());
                    sql.execute("UPDATE student_profile_preferences SET use_default_avatar=true, leaderboard_avatar=NULL WHERE student_id='" + id + "'");
                }
                if (Integer.parseInt(startingVersion) >= 38) {
                    try (var rows = sql.executeQuery("SELECT pin_hash,daily_minutes,game_stars,game_minutes FROM student_parent_control WHERE student_id='"+id+"'")) {
                        assertTrue(rows.next()); assertEquals("synthetic-hash", rows.getString(1));
                        assertEquals(45, rows.getInt(2)); assertEquals(2, rows.getInt(3)); assertNull(rows.getObject(4));
                    }
                    sql.execute("UPDATE student_parent_control SET game_minutes=15 WHERE student_id='"+id+"'");
                    sql.execute("INSERT INTO student_game_usage_day(student_id,usage_day,elapsed_millis) VALUES ('"+id+"',CURRENT_DATE,62000)");
                    sql.execute("INSERT INTO student_game_usage_connection(student_id,connection_id,accounted_at,lease_until)"
                            + " VALUES ('"+id+"','"+UUID.randomUUID()+"',now(),now()+interval '10 seconds')");
                }
                var dump = java.nio.file.Files.createTempFile("mathvision-upgrade-test-", ".dump");
                var diagnostics = java.nio.file.Files.createTempFile("mathvision-upgrade-test-", ".log");
                try {
                    var backup = tool("pg_dump", database, user, "--format=custom", "--no-owner", "--no-privileges", "--schema="+schema)
                            .redirectOutput(dump.toFile()).redirectError(diagnostics.toFile()).start();
                    assertCompleted(backup, "backup");
                    sql.execute("DROP SCHEMA " + schema + " CASCADE");
                    var restore = tool("pg_restore", database, user, "--exit-on-error", "--no-owner", "--no-privileges")
                            .redirectInput(dump.toFile()).redirectOutput(diagnostics.toFile()).redirectErrorStream(true).start();
                    assertCompleted(restore, "restore");
                    sql.execute("SET search_path TO " + schema + ", public");
                    assertTrue(latest.validateWithResult().validationSuccessful);
                if ("55".equals(startingVersion)) {
                    try (var rows = sql.executeQuery("""
                            SELECT count(*) FROM information_schema.tables
                            WHERE table_schema = CURRENT_SCHEMA()
                              AND table_name IN ('exam_periods', 'exam_spec_versions', 'exam_questions',
                                  'timed_attempts', 'exam_submissions', 'exam_question_grades',
                                  'exam_error_annotations', 'exam_grade_versions', 'grade_recheck_requests',
                                  'rubric_rules')
                            """)) {
                        assertTrue(rows.next());
                        assertEquals(10, rows.getInt(1));
                    }
                }
                } finally {
                    java.nio.file.Files.deleteIfExists(dump); java.nio.file.Files.deleteIfExists(diagnostics);
                }
                try (var rows = sql.executeQuery("SELECT u.token_version,q.answer_spec,i.file_path FROM users u JOIN student_quizzes q ON q.student_id=u.id JOIN submissions s ON s.student_id=u.id JOIN submission_images i ON i.submission_id=s.submission_id WHERE u.id='"+id+"'")) {
                    assertTrue(rows.next()); assertEquals(0, rows.getLong(1)); assertEquals("4", rows.getString(2));
                    assertEquals("synthetic/retained.png", rows.getString(3)); assertFalse(rows.next());
                }
                try (var rows = sql.executeQuery("SELECT id FROM student_reward_lock")) {
                    assertTrue(rows.next()); assertEquals(1, rows.getInt(1)); assertFalse(rows.next());
                }
                if (Integer.parseInt(startingVersion) >= 32) {
                    try (var rows = sql.executeQuery("SELECT leaderboard_visible,leaderboard_name_hidden,use_default_avatar,leaderboard_avatar FROM student_profile_preferences WHERE student_id='"+id+"'")) {
                        assertTrue(rows.next()); assertTrue(rows.getBoolean(1)); assertFalse(rows.getBoolean(2));
                        assertEquals("45".equals(startingVersion), rows.getBoolean(3));
                        if ("45".equals(startingVersion)) assertNull(rows.getString(4));
                    }
                    try (var rows = sql.executeQuery("SELECT SUM(stars) FROM student_verified_activities WHERE student_id='"+id+"'")) {
                        assertTrue(rows.next()); assertEquals(1, rows.getLong(1));
                    }
                    try (var rows = sql.executeQuery("SELECT mode,answered,correct,last_answer,reward_status FROM student_game_runs WHERE id='"+game+"'")) {
                        assertTrue(rows.next()); assertEquals("ARITHMETIC_QUEST", rows.getString(1));
                        assertEquals(2, rows.getInt(2)); assertEquals(1, rows.getInt(3));
                        assertEquals(10, rows.getInt(4)); assertNull(rows.getString(5)); assertFalse(rows.next());
                    }
                }
                try (var rows = sql.executeQuery("SELECT encode(image_bytes,'hex') FROM student_profile_photos WHERE student_id='"+id+"'")) {
                    assertTrue(rows.next()); assertEquals("ffd8ffe0", rows.getString(1)); assertFalse(rows.next());
                }
                if (Integer.parseInt(startingVersion) >= 38) {
                    try (var rows = sql.executeQuery("SELECT c.daily_minutes,c.game_stars,c.game_minutes,d.elapsed_millis"
                            + " FROM student_parent_control c JOIN student_game_usage_day d USING(student_id)"
                            + " WHERE c.student_id='"+id+"'")) {
                        assertTrue(rows.next()); assertEquals(45, rows.getInt(1)); assertEquals(2, rows.getInt(2));
                        assertEquals(15, rows.getInt(3)); assertEquals(62_000, rows.getLong(4)); assertFalse(rows.next());
                    }
                }
            } finally {
                // Only the generated test schema is disposable; no application data is removed.
                sql.execute("DROP SCHEMA IF EXISTS " + schema + " CASCADE");
            }
        }
    }

    private static void assertCompleted(Process process, String operation) throws Exception {
        try {
            assertTrue(process.waitFor(30, java.util.concurrent.TimeUnit.SECONDS), operation + " timed out");
            assertEquals(0, process.exitValue(), "Disposable database " + operation + " failed");
        } finally {
            if (process.isAlive()) {
                process.descendants().forEach(ProcessHandle::destroyForcibly);
                process.destroyForcibly();
                process.waitFor(5, java.util.concurrent.TimeUnit.SECONDS);
            }
        }
    }

    private static ProcessBuilder tool(String command, String database, String user, String... options) {
        var args = new java.util.ArrayList<String>();
        String container = System.getenv("PG_TOOLS_CONTAINER");
        if (container != null) {
            boolean ciService = "true".equals(System.getenv("GITHUB_ACTIONS")) && container.matches("[a-f0-9]{64}");
            if (!container.matches("mathvision-audit-[a-z0-9-]+") && !ciService) throw new IllegalArgumentException("Disposable audit container required");
            // Use the disposable server's matching pg_dump/pg_restore, not the runner's newer client.
            args.addAll(java.util.List.of("docker", "exec", "-i", container));
        }
        args.add(command); args.addAll(java.util.List.of("-U", user, "-d", database));
        args.addAll(java.util.List.of(options));
        return new ProcessBuilder(args);
    }
}
