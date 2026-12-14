package com.mathvisionkids.api.studentprofile;

import com.mathvisionkids.api.common.ApiException;
import com.mathvisionkids.api.user.Student;
import com.mathvisionkids.api.user.StudentRepository;
import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.annotation.Isolation;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.net.URI;
import java.text.Normalizer;
import java.time.LocalDate;
import java.util.*;
import static com.mathvisionkids.api.studentprofile.ProfileDtos.*;

@Service
public class StudentProfileService {
    private static final List<String> INITIAL_AVATARS =
            List.of("star", "planet", "leaf", "rocket", "moon", "sun", "robot", "owl", "cat", "rabbit", "fox", "penguin");
    static final Set<String> AVATARS = Set.copyOf(INITIAL_AVATARS);
    private static final int STAR_HISTORY_PAGE_SIZE = 10;
    private static final int LEADERBOARD_PAGE_SIZE = 10;
    private record Preferences(String avatar, String alias, boolean visible, boolean reachedChallenger,
                               boolean nameHidden, String googleAvatarUrl, boolean photoVisible, UUID privacyRevision,
                               boolean useDefaultAvatar, boolean shareAllGrades) {}
    private record Day(LocalDate date, long lessons, long quizzes, long games, long stars) {
        long total() { return lessons + quizzes + games; }
    }

    private final StudentRepository students;
    private final JdbcTemplate db;
    private final StudentRewards rewards;
    private final EntityManager em;

    public StudentProfileService(StudentRepository students, JdbcTemplate db, StudentRewards rewards, EntityManager em) {
        this.students = students;
        this.db = db;
        this.rewards = rewards;
        this.em = em;
    }

    Student student(String principal) {
        return students.findByEmail(principal)
                .filter(StudentProfileService::isActiveStudent)
                .orElseThrow(StudentProfileService::studentRequired);
    }

    private static boolean isActiveStudent(Student student) {
        return Boolean.TRUE.equals(student.getActive()) && "STUDENT".equals(student.getRole());
    }

    private static ApiException studentRequired() {
        return new ApiException("STUDENT_REQUIRED", "Em hãy đăng nhập tài khoản học sinh.", HttpStatus.FORBIDDEN);
    }

    void lockActiveStudentForProfileWrite(Student student) {
        em.refresh(student, LockModeType.PESSIMISTIC_WRITE);
        if (!isActiveStudent(student)) throw studentRequired();
        rewards.lock();
    }

    @Transactional
    public Profile get(String principal) {
        Student student = student(principal);
        lockActiveStudentForProfileWrite(student);
        ensurePreferences(student.getId());
        return profile(student);
    }

    @Transactional
    public Profile update(String principal, Edit edit) {
        Student student = student(principal);
        UUID id = student.getId();
        lockActiveStudentForProfileWrite(student);
        ensurePreferences(id);
        var current = preferences(id);
        if (edit.privacyRevision() == null) {
            if (edit.useDefaultAvatar() != null || edit.leaderboardShareAllGrades() != null) throw privacyConflict();
            edit = legacyPrivacyEdit(edit, current);
        } else if (!edit.privacyRevision().equals(current.privacyRevision())) {
            throw privacyConflict();
        }
        String name = edit.displayName() == null ? null : Normalizer.normalize(edit.displayName().strip(), Normalizer.Form.NFC);
        if ((name != null && (!name.matches("[\\p{L}\\p{M}\\p{Nd}][\\p{L}\\p{M}\\p{Nd} .’'-]*")
                || name.split(" +", 51).length > 50)) || (edit.avatar() != null && !AVATARS.contains(edit.avatar()))) {
            throw invalid("Em kiểm tra tên hiển thị hoặc chọn một hình đại diện trong bộ sưu tập nhé.");
        }
        boolean leaderboardVisible = edit.leaderboardVisible() == null ? current.visible() : edit.leaderboardVisible();
        boolean nameHidden = !leaderboardVisible
                || (edit.leaderboardNameHidden() == null ? current.nameHidden() : edit.leaderboardNameHidden());
        boolean removePhoto = Boolean.TRUE.equals(edit.removePhoto());
        boolean sharePhoto = Boolean.TRUE.equals(edit.leaderboardPhotoVisible());
        boolean useDefaultAvatar = edit.useDefaultAvatar() == null ? current.useDefaultAvatar() : edit.useDefaultAvatar();
        boolean changesAvatarSource = useDefaultAvatar != current.useDefaultAvatar();
        if (changesAvatarSource && (removePhoto || sharePhoto || (!useDefaultAvatar && !hasSavedAvatarPhoto(id, current)))) {
            throw privacyConflict();
        }
        boolean photoVisible = leaderboardVisible && !removePhoto && !useDefaultAvatar && !changesAvatarSource
                && (edit.leaderboardPhotoVisible() == null ? current.photoVisible() : edit.leaderboardPhotoVisible());
        // Existing consent for a class or grade must not authorize a broader audience.
        boolean addsIdentity = (current.nameHidden() && !nameHidden) || (!current.photoVisible() && photoVisible);
        boolean shareAllGrades = leaderboardVisible && (!nameHidden || photoVisible)
                && (edit.leaderboardShareAllGrades() == null
                    ? current.shareAllGrades() && !addsIdentity : edit.leaderboardShareAllGrades());
        boolean changesName = name != null && !name.equals(student.getDisplayName());
        boolean changesPrivacy = changesName || leaderboardVisible != current.visible() || nameHidden != current.nameHidden()
                || photoVisible != current.photoVisible() || shareAllGrades != current.shareAllGrades()
                || removePhoto || changesAvatarSource;
        if (sharePhoto && !photoVisible) throw privacyConflict();
        if (Boolean.TRUE.equals(edit.leaderboardVisible()) && student.getEmail().toLowerCase(Locale.ROOT).endsWith("@mathvision.local"))
            throw new ApiException("DEMO_LEADERBOARD_UNAVAILABLE", "Tài khoản trải nghiệm không tham gia bảng xếp hạng.", HttpStatus.BAD_REQUEST);
        String newSharedPhoto = null;
        if (sharePhoto && !current.photoVisible()) {
            newSharedPhoto = leaderboardAvatar(id, current.googleAvatarUrl());
            if (newSharedPhoto == null) throw privacyConflict();
        }
        if (changesName) {
            student.setDisplayName(name);
            students.saveAndFlush(student);
        }
        db.update("""
                UPDATE student_profile_preferences SET avatar = COALESCE(?, avatar), leaderboard_visible = ?,
                    leaderboard_name_hidden = ?, use_default_avatar = ?,
                    leaderboard_avatar = CASE WHEN ? THEN NULL ELSE COALESCE(?, leaderboard_avatar) END,
                    leaderboard_share_all_grades = ?,
                    privacy_revision = ? WHERE student_id = ?
                """, edit.avatar(), leaderboardVisible, nameHidden, useDefaultAvatar, !photoVisible, newSharedPhoto, shareAllGrades,
                changesPrivacy ? UUID.randomUUID() : current.privacyRevision(), id);
        rewards.rememberChallengers();
        if (removePhoto) {
            db.update("DELETE FROM student_profile_photos WHERE student_id = ?", id);
            db.update("""
                    UPDATE student_profile_preferences SET google_avatar_url = NULL, google_avatar_enabled = FALSE
                    WHERE student_id = ?
                    """, id);
        }
        return profile(student);
    }

    private Edit legacyPrivacyEdit(Edit edit, Preferences current) {
        boolean leave = Boolean.FALSE.equals(edit.leaderboardVisible());
        boolean hideName = Boolean.TRUE.equals(edit.leaderboardNameHidden());
        boolean hidePhoto = Boolean.FALSE.equals(edit.leaderboardPhotoVisible());
        boolean removePhoto = Boolean.TRUE.equals(edit.removePhoto());
        boolean sharesPhoto = Boolean.TRUE.equals(edit.leaderboardPhotoVisible());
        boolean requestsExpansion = (Boolean.TRUE.equals(edit.leaderboardVisible()) && !current.visible())
                || (Boolean.FALSE.equals(edit.leaderboardNameHidden()) && current.nameHidden())
                || (sharesPhoto && (!current.photoVisible() || leave || removePhoto));
        if (!requestsExpansion) return edit;

        boolean reducesSharing = (leave && current.visible()) || (hideName && !current.nameHidden())
                || (hidePhoto && current.photoVisible()) || removePhoto;
        if (!reducesSharing) {
            throw new ApiException("PROFILE_PRIVACY_CONFLICT",
                    "Em cập nhật ứng dụng hoặc tải lại trang web để thay đổi quyền công khai nhé.", HttpStatus.CONFLICT);
        }
        // Older clients can send stale values for fields the student did not change. Keep only revocations.
        return new Edit(null, null, leave ? Boolean.FALSE : null, null, removePhoto,
                hideName ? Boolean.TRUE : null, hidePhoto ? Boolean.FALSE : null);
    }

    private ApiException privacyConflict() {
        return new ApiException("PROFILE_PRIVACY_CONFLICT", "Quyền riêng tư hoặc ảnh đã thay đổi. Em tải lại hồ sơ rồi chọn lại nhé.", HttpStatus.CONFLICT);
    }

    @Transactional(propagation = org.springframework.transaction.annotation.Propagation.MANDATORY)
    public void changeDisplayNameFromAdmin(Student student, String name) {
        em.refresh(student, LockModeType.PESSIMISTIC_WRITE);
        if (name.equals(student.getDisplayName())) return;

        rewards.lock();
        student.setDisplayName(name);
        db.update("UPDATE student_profile_preferences SET privacy_revision = ? WHERE student_id = ?",
                UUID.randomUUID(), student.getId());
    }

    void selectUploadedPhoto(UUID id) {
        ensurePreferences(id);
        db.update("""
                UPDATE student_profile_preferences SET use_default_avatar = FALSE, leaderboard_avatar = NULL,
                    privacy_revision = ? WHERE student_id = ?
                """, UUID.randomUUID(), id);
    }

    private boolean hasSavedAvatarPhoto(UUID id, Preferences prefs) {
        return isGoogleAvatarUrl(prefs.googleAvatarUrl())
                || Boolean.TRUE.equals(db.queryForObject("""
                    SELECT EXISTS (SELECT 1 FROM student_profile_photos WHERE student_id = ?)
                    """, Boolean.class, id));
    }

    private String leaderboardAvatar(UUID id, String googlePhoto) {
        var uploaded = db.query("SELECT image_bytes FROM student_profile_photos WHERE student_id = ?",
                (r, n) -> r.getBytes(1), id);
        if (uploaded.isEmpty()) return isGoogleAvatarUrl(googlePhoto) ? googlePhoto : null;
        try {
            var original = ImageIO.read(new ByteArrayInputStream(uploaded.getFirst()));
            if (original == null) return null;
            var thumbnail = new BufferedImage(64, 64, BufferedImage.TYPE_INT_RGB);
            var graphics = thumbnail.createGraphics();
            try {
                graphics.setRenderingHint(java.awt.RenderingHints.KEY_INTERPOLATION, java.awt.RenderingHints.VALUE_INTERPOLATION_BILINEAR);
                graphics.drawImage(original, 0, 0, 64, 64, null);
            } finally {
                graphics.dispose();
            }
            var output = new ByteArrayOutputStream();
            return ImageIO.write(thumbnail, "jpeg", output) ? jpegDataUrl(output.toByteArray()) : null;
        } catch (IOException exception) {
            return null;
        }
    }

    private static String jpegDataUrl(byte[] bytes) {
        return "data:image/jpeg;base64," + Base64.getEncoder().encodeToString(bytes);
    }

    @Transactional
    public void initialize(UUID id) {
        lockStudent(id);
        rewards.lock();
        ensurePreferences(id);
    }

    public static boolean isGoogleAvatarUrl(Object pictureClaim) {
        if (!(pictureClaim instanceof String url) || url.length() > 2048) return false;
        URI picture;
        try {
            picture = URI.create(url);
        } catch (IllegalArgumentException exception) {
            return false;
        }
        String host = picture.getHost();
        return "https".equals(picture.getScheme()) && host != null && host.endsWith(".googleusercontent.com")
                && picture.getUserInfo() == null && picture.getPort() == -1 && picture.getRawPath().startsWith("/");
    }

    @Transactional
    public void captureGoogleAvatar(UUID id, Object pictureClaim) {
        if (!isGoogleAvatarUrl(pictureClaim)) return;
        String url = (String) pictureClaim;
        lockStudent(id);
        rewards.lock();
        ensurePreferences(id);
        db.update("""
                UPDATE student_profile_preferences SET google_avatar_url = ?, leaderboard_avatar = NULL, privacy_revision = ?
                WHERE student_id = ? AND google_avatar_enabled AND NOT use_default_avatar
                    AND google_avatar_url IS DISTINCT FROM ?
                    AND NOT EXISTS (SELECT 1 FROM student_profile_photos WHERE student_id = ?)
                """, url, UUID.randomUUID(), id, url, id);
    }

    // Admin eligibility changes share the same student -> reward lock order as award/profile writes.
    // Capture both sides of the transition in the admin transaction, including pupils entering
    // the Top 200 without making another request or earning another star.
    @Transactional(propagation = org.springframework.transaction.annotation.Propagation.MANDATORY)
    public void changeRankingEligibility(UUID id, boolean active) {
        Student student = em.find(Student.class, id, LockModeType.PESSIMISTIC_WRITE);
        if (student == null) throw new ApiException("NOT_FOUND", "Student not found", HttpStatus.NOT_FOUND);
        em.refresh(student, LockModeType.PESSIMISTIC_WRITE);
        rewards.lock();
        rewards.rememberChallengers();
        student.setActive(active);
        students.saveAndFlush(student);
        rewards.rememberChallengers();
    }

    private void ensurePreferences(UUID id) {
        var aliases = db.queryForList("SELECT public_alias FROM student_profile_preferences WHERE student_id = ?", String.class, id);
        if (!aliases.isEmpty() && !aliases.getFirst().isBlank() && !aliases.getFirst().matches("Sao [a-f0-9]{12}")) return;
        rewards.lock();
        if (aliases.isEmpty()) {
            db.update("""
                    INSERT INTO student_profile_preferences(student_id, public_alias, leaderboard_visible)
                    SELECT id, ?, LOWER(email) NOT LIKE '%@mathvision.local' FROM users WHERE id = ?
                    """, StudentAnimalAliases.forNewProfile(id), id);
        } else {
            String alias = StudentAnimalAliases.next(new HashSet<>(db.queryForList("SELECT public_alias FROM student_profile_preferences", String.class)));
            db.update("UPDATE student_profile_preferences SET public_alias = ? WHERE student_id = ?", alias, id);
        }
    }

    private List<Day> days(UUID id) {
        return db.query("""
                SELECT activity_day,
                    SUM(CASE WHEN source = 'LESSON' THEN 1 ELSE 0 END) AS lessons,
                    SUM(CASE WHEN source = 'QUIZ' THEN 1 ELSE 0 END) AS quizzes,
                    SUM(CASE WHEN source = 'GAME' THEN 1 ELSE 0 END) AS games,
                    SUM(stars) AS stars
                FROM student_verified_activities WHERE student_id = ? GROUP BY activity_day ORDER BY activity_day DESC
                """, (r, n) -> new Day(r.getObject("activity_day", LocalDate.class), r.getLong("lessons"),
                r.getLong("quizzes"), r.getLong("games"), r.getLong("stars")), id);
    }

    private Stats stats(List<Day> days) {
        var today = LocalDate.now(StudentRewards.ZONE);
        var activeDays = new HashSet<LocalDate>();
        long lesson = 0, quiz = 0, game = 0, week = 0, month = 0, daily = 0;
        for (Day row : days) {
            activeDays.add(row.date());
            lesson += row.lessons();
            quiz += row.quizzes();
            game += row.games();
            if (!row.date().isBefore(today.minusDays(6))) week += row.total();
            if (!row.date().isBefore(today.minusDays(29))) month += row.total();
            if (row.date().equals(today)) daily += row.total();
        }
        int streak = 0;
        LocalDate cursor = activeDays.contains(today) ? today : today.minusDays(1);
        while (activeDays.contains(cursor)) {
            streak++;
            cursor = cursor.minusDays(1);
        }
        return new Stats(lesson, quiz, game, days.size(), week, month, daily, streak);
    }

    private Preferences preferences(UUID id) {
        return db.query("""
                SELECT avatar, public_alias, leaderboard_visible, reached_challenger, leaderboard_name_hidden, google_avatar_url,
                       leaderboard_visible AND leaderboard_avatar IS NOT NULL, privacy_revision, use_default_avatar,
                       leaderboard_share_all_grades AND leaderboard_visible
                FROM student_profile_preferences WHERE student_id = ?
                """, (r, n) -> new Preferences(r.getString(1), r.getString(2), r.getBoolean(3), r.getBoolean(4),
                r.getBoolean(5), r.getString(6), r.getBoolean(7), r.getObject(8, UUID.class), r.getBoolean(9),
                r.getBoolean(10)), id)
                .stream().findFirst().orElseThrow();
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public ActivityPage starHistory(String principal, long requestedPage) {
        if (requestedPage < 1) {
            throw new ApiException("INVALID_PAGE", "Số trang phải lớn hơn hoặc bằng 1.", HttpStatus.BAD_REQUEST);
        }
        UUID id = student(principal).getId();
        long total = db.queryForObject("""
                SELECT COUNT(*) FROM student_verified_activities WHERE student_id = ? AND stars > 0
                """, Long.class, id);
        long totalPages = Math.max(1, (total + STAR_HISTORY_PAGE_SIZE - 1) / STAR_HISTORY_PAGE_SIZE);
        long page = Math.min(requestedPage, totalPages);
        return new ActivityPage(starHistoryEntries(id, STAR_HISTORY_PAGE_SIZE, (page - 1) * STAR_HISTORY_PAGE_SIZE),
                page, totalPages);
    }

    private List<Activity> starHistoryEntries(UUID id, int size, long offset) {
        return db.query("""
                SELECT source, completed_at, stars FROM student_verified_activities
                WHERE student_id = ? AND stars > 0 ORDER BY completed_at DESC, source, event_id LIMIT ? OFFSET ?
                """, (r, n) -> new Activity(r.getString(1), r.getTimestamp(2).toInstant(), r.getInt(3)), id, size, offset);
    }

    Profile profile(Student student) {
        UUID id = student.getId();
        var prefs = preferences(id);
        var classes = db.query("""
                SELECT c.class_id, c.name FROM classrooms c JOIN classroom_students cs ON cs.class_id = c.class_id
                WHERE cs.student_id = ? ORDER BY c.name, c.class_id
                """, (r, n) -> new Classroom(r.getObject(1, UUID.class), r.getString(2)), id);
        var history = starHistoryEntries(id, 20, 0);
        var days = days(id);
        var stats = stats(days);
        long stars = days.stream().mapToLong(Day::stars).sum();
        Long globalPosition = position(id, StudentRewards.GLOBAL_RANKING);
        Long position = student.getGradeLevel() == null ? null : position(id, gradeRanking(), student.getGradeLevel());
        var rank = StudentRank.at(stars, globalPosition);
        String photo = prefs.useDefaultAvatar() ? null : db.query("SELECT image_bytes FROM student_profile_photos WHERE student_id = ?",
                (r, n) -> jpegDataUrl(r.getBytes(1)), id)
                .stream().findFirst().orElse(prefs.googleAvatarUrl());
        boolean hasSavedPhoto = prefs.useDefaultAvatar() ? hasSavedAvatarPhoto(id, prefs) : photo != null;
        return new Profile(student.getDisplayName(), student.getGradeLevel(), student.getCreatedAt(), classes, prefs.avatar(),
                prefs.visible(), StudentAnimalAliases.display(student.getId(), prefs.alias()), null, stars, rank,
                prefs.reachedChallenger() ? "Huyền Thoại" : rank.name(),
                position, stats, List.of(), history, photo, student.getGoogleSubject() == null && student.getFacebookSubject() == null,
                prefs.nameHidden(), student.getGoogleSubject() != null, prefs.photoVisible(), prefs.privacyRevision(),
                prefs.useDefaultAvatar(), hasSavedPhoto, prefs.shareAllGrades());
    }

    private Long position(UUID student, String ranking, Object... filters) {
        var arguments = new ArrayList<>(Arrays.asList(filters));
        arguments.add(student);
        return db.queryForList("SELECT position FROM (" + ranking + ") ranked WHERE student_id = ?",
                Long.class, arguments.toArray()).stream().findFirst().orElse(null);
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public Leaderboard leaderboard(String principal, UUID classroom) {
        return leaderboard(principal, classroom, false);
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public Leaderboard leaderboard(String principal, UUID classroom, boolean allGrades) {
        return leaderboard(principal, classroom, allGrades, null);
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public Leaderboard leaderboard(String principal, UUID classroom, boolean allGrades, Long requestedPage) {
        return leaderboard(principal, classroom, allGrades, requestedPage, false);
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public Leaderboard leaderboard(String principal, UUID classroom, boolean allGrades, Long requestedPage,
                                   boolean includeSharedIdentity) {
        return leaderboard(principal, classroom, allGrades, requestedPage, includeSharedIdentity, null, false);
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public Leaderboard leaderboard(String principal, UUID classroom, boolean allGrades, Long requestedPage,
                                   boolean includeSharedIdentity, Integer requestedSize, boolean gameStarsOnly) {
        if (allGrades && classroom != null) throw invalid("Em chỉ có thể xem một phạm vi xếp hạng mỗi lần.");
        if ((requestedPage != null && (requestedPage < 1 || (!allGrades && requestedSize == null)))
                || (requestedSize != null && (requestedPage == null || (requestedSize != 5 && requestedSize != 3)))) {
            throw invalid("Trang xếp hạng không hợp lệ.");
        }
        int pageSize = requestedSize == null ? LEADERBOARD_PAGE_SIZE : requestedSize;
        Student student = student(principal);
        UUID id = student.getId();
        Integer grade = allGrades ? null : student.getGradeLevel();
        if (!allGrades && grade == null) return new Leaderboard(List.of(), null, null);
        String globalRanking = gameStarsOnly ? StudentRewards.GAME_RANKING : StudentRewards.GLOBAL_RANKING;
        String ranking = allGrades
                ? "SELECT g.*, g.position AS global_position FROM (" + globalRanking + ") g"
                : gradeRanking(globalRanking);
        boolean pagedSchoolOrGrade = requestedSize != null && classroom == null;
        if (!pagedSchoolOrGrade && (allGrades || requestedSize != null || gameStarsOnly)) {
            ranking = "SELECT * FROM (" + ranking + ") eligible WHERE eligible.stars > 0";
        }
        Object[] filters = allGrades ? new Object[0] : new Object[] { grade };
        if (classroom != null) {
            if (db.queryForObject("SELECT COUNT(*) FROM classroom_students WHERE class_id = ? AND student_id = ?",
                    Long.class, classroom, id) == 0) {
                throw new ApiException("CLASS_NOT_FOUND", "Em chưa tham gia lớp này.", HttpStatus.NOT_FOUND);
            }
            ranking = """
                    SELECT g.*, ROW_NUMBER() OVER (ORDER BY g.position) AS class_position
                    FROM (%s) g JOIN classroom_students cs ON cs.student_id = g.student_id WHERE cs.class_id = ?
                    """.formatted(ranking);
            filters = new Object[] { grade, classroom };
        }
        String order = classroom == null ? "position" : "class_position";
        Long totalPages = null;
        Long page = null;
        var arguments = new ArrayList<>(Arrays.asList(filters));
        if (requestedPage != null) {
            long total = db.queryForObject("SELECT COUNT(*) FROM (" + ranking + ") ranked", Long.class, filters);
            totalPages = Math.max(1, (total + pageSize - 1) / pageSize);
            page = Math.min(requestedPage, totalPages);
        }
        arguments.add(page == null ? 200 : pageSize);
        arguments.add(page == null ? 0L : (page - 1) * pageSize);
        boolean includePublicIdentity = allGrades && page != null && includeSharedIdentity;
        boolean includePhotos = !allGrades || includePublicIdentity;
        String details = includePublicIdentity
                ? ", CASE WHEN p.leaderboard_share_all_grades THEN ranked.board_name ELSE ranked.public_alias END AS visible_name"
                    + ", CASE WHEN p.leaderboard_share_all_grades THEN p.leaderboard_avatar END AS leaderboard_avatar"
                : includePhotos ? ", p.leaderboard_avatar" : "";
        String preferenceJoin = includePhotos ? " LEFT JOIN student_profile_preferences p ON p.student_id = ranked.student_id" : "";
        String allEntries = "SELECT ranked.*" + details + " FROM (" + ranking + ") ranked" + preferenceJoin;
        RowMapper<Entry> mapEntry = (r, n) -> {
            UUID studentId = r.getObject("student_id", UUID.class);
            String storedAlias = r.getString("public_alias");
            String alias = r.getString(includePublicIdentity ? "visible_name" : allGrades ? "public_alias" : "board_name");
            long stars = r.getLong("stars");
            return new Entry(r.getLong(order), alias == null || alias.equals(storedAlias) ? StudentAnimalAliases.display(studentId, storedAlias) : alias,
                    r.getString("avatar"), stars, StudentRank.at(stars, r.getLong("global_position")),
                    id.equals(studentId), includePhotos ? r.getString("leaderboard_avatar") : null);
        };
        var entries = db.query(allEntries + " ORDER BY ranked." + order + " LIMIT ? OFFSET ?", mapEntry, arguments.toArray());
        if (requestedSize != null) {
            var selfArguments = new ArrayList<>(Arrays.asList(filters));
            selfArguments.add(id);
            Entry own = entries.stream().filter(Entry::self).findFirst().orElseGet(() -> {
                return db.query(allEntries + " WHERE ranked.student_id = ?", mapEntry, selfArguments.toArray())
                        .stream().findFirst().orElse(null);
            });
            return new Leaderboard(entries, own == null ? null : own.position(), grade, page, totalPages, own);
        }
        String ownRanking = classroom == null ? ranking : "SELECT student_id, class_position AS position FROM (" + ranking + ") by_class";
        return new Leaderboard(entries, position(id, ownRanking, filters), grade, page, totalPages, null);
    }

    private String gradeRanking() {
        return gradeRanking(StudentRewards.GLOBAL_RANKING);
    }

    private String gradeRanking(String globalRanking) {
        return """
                SELECT g.student_id, g.public_alias, g.board_name, g.avatar, g.stars, g.position AS global_position,
                    ROW_NUMBER() OVER (ORDER BY g.position) AS position
                FROM (%s) g JOIN students s ON s.student_id = g.student_id
                    WHERE s.grade_level = ?
                """.formatted(globalRanking);
    }

    void lockStudent(UUID id) {
        em.find(Student.class, id, LockModeType.PESSIMISTIC_WRITE);
    }

    static ApiException invalid(String message) {
        return new ApiException("PROFILE_INPUT_INVALID", message, HttpStatus.BAD_REQUEST);
    }
}
