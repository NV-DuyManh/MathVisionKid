package com.mathvisionkids.api.assignment;

import com.mathvisionkids.api.analysis.TeacherDecisionRepository;
import com.mathvisionkids.api.audit.AuditEvent;
import com.mathvisionkids.api.audit.AuditEventRepository;
import com.mathvisionkids.api.classroom.Classroom;
import com.mathvisionkids.api.classroom.ClassroomRepository;
import com.mathvisionkids.api.common.ApiException;
import com.mathvisionkids.api.notification.TeacherAnnouncement;
import com.mathvisionkids.api.notification.TeacherAnnouncementRepository;
import com.mathvisionkids.api.notification.TeacherNotification;
import com.mathvisionkids.api.notification.TeacherNotificationRepository;
import com.mathvisionkids.api.submission.Submission;
import com.mathvisionkids.api.submission.SubmissionRepository;
import com.mathvisionkids.api.user.Student;
import com.mathvisionkids.api.user.StudentRepository;
import com.mathvisionkids.api.user.Teacher;
import com.mathvisionkids.api.user.TeacherRepository;
import com.mathvisionkids.api.user.UserRepository;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Data;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.*;

@Service
public class TeacherAssignmentService {

    private static final Set<String> ALLOWED_OPS = Set.of(
            "ADDITION", "SUBTRACTION", "MIXED", "VERTICAL_ADDITION", "VERTICAL_SUBTRACTION"
    );
    private static final Set<String> FINALIZED_STATUSES = Set.of("TEACHER_APPROVED", "TEACHER_OVERRIDDEN");

    private final AssignmentRepository assignmentRepository;
    private final AssignmentTargetRepository targetRepository;
    private final ClassroomRepository classroomRepository;
    private final TeacherRepository teacherRepository;
    private final UserRepository userRepository;
    private final StudentRepository studentRepository;
    private final SubmissionRepository submissionRepository;
    private final TeacherDecisionRepository teacherDecisionRepository;
    private final TeacherAnnouncementRepository announcementRepository;
    private final TeacherNotificationRepository notificationRepository;
    private final AuditEventRepository auditEventRepository;

    public TeacherAssignmentService(AssignmentRepository assignmentRepository,
                                    AssignmentTargetRepository targetRepository,
                                    ClassroomRepository classroomRepository,
                                    TeacherRepository teacherRepository,
                                    UserRepository userRepository,
                                    StudentRepository studentRepository,
                                    SubmissionRepository submissionRepository,
                                    TeacherDecisionRepository teacherDecisionRepository,
                                    TeacherAnnouncementRepository announcementRepository,
                                    TeacherNotificationRepository notificationRepository,
                                    AuditEventRepository auditEventRepository) {
        this.assignmentRepository = assignmentRepository;
        this.targetRepository = targetRepository;
        this.classroomRepository = classroomRepository;
        this.teacherRepository = teacherRepository;
        this.userRepository = userRepository;
        this.studentRepository = studentRepository;
        this.submissionRepository = submissionRepository;
        this.teacherDecisionRepository = teacherDecisionRepository;
        this.announcementRepository = announcementRepository;
        this.notificationRepository = notificationRepository;
        this.auditEventRepository = auditEventRepository;
    }

    private Teacher requireTeacher(String email) {
        return teacherRepository.findByEmail(email)
                .orElseThrow(() -> new ApiException("NOT_FOUND", "Teacher not found", HttpStatus.NOT_FOUND));
    }

    private Assignment requireOwnedAssignment(Teacher teacher, UUID assignmentId) {
        Assignment a = assignmentRepository.findById(assignmentId)
                .orElseThrow(() -> new ApiException("NOT_FOUND", "Không tìm thấy bài giao.", HttpStatus.NOT_FOUND));
        if (!a.isAssignedToTeacher(teacher.getId())) {
            throw new ApiException("FORBIDDEN", "Bạn không có quyền truy cập bài giao này.", HttpStatus.FORBIDDEN);
        }
        return a;
    }

    @Transactional
    public AssignmentCreationOutcome createAssignment(String teacherEmail, AssignmentRequest request) {
        Teacher teacher = requireTeacher(teacherEmail);
        userRepository.lockSessions(teacher.getId());

        Classroom classroom = classroomRepository.findById(request.getClassId())
                .orElseThrow(() -> new ApiException("NOT_FOUND", "Classroom not found", HttpStatus.NOT_FOUND));
        if (!classroom.getTeacher().getId().equals(teacher.getId())) {
            throw new ApiException("FORBIDDEN", "Not assigned to this classroom", HttpStatus.FORBIDDEN);
        }

        Assignment assignment = new Assignment();
        assignment.setClassroom(classroom);
        assignment.setTeacher(teacher);
        assignment.setCreationRequestId(request.getCreationRequestId());
        assignment.setTitle(request.getTitle().trim());
        assignment.setDescription(request.getDescription() != null && !request.getDescription().isBlank()
                ? request.getDescription().trim() : null);
        assignment.setOperationType(normalizeOperationType(request.getOperationType()));
        assignment.setMaxScore(request.getMaxScore());
        assignment.setDueAt(persistedTimestamp(request.getDueAt()));
        assignment.setScheduledAt(persistedTimestamp(request.getScheduledAt()));
        assignment.setMaxAttempts(request.getMaxAttempts() != null ? request.getMaxAttempts() : 3);
        assignment.setHintsEnabled(request.getHintsEnabled() == null || request.getHintsEnabled());
        assignment.setDifficulty(request.getDifficulty() != null && !request.getDifficulty().isBlank()
                ? request.getDifficulty().trim().toUpperCase(Locale.ROOT) : "MEDIUM");
        String targetMode = "SELECTED_STUDENTS".equalsIgnoreCase(request.getTargetMode()) ? "SELECTED_STUDENTS" : "ALL_CLASS";
        assignment.setTargetMode(targetMode);
        assignment.setLessonIds(request.getLessonIds() != null ? new ArrayList<>(request.getLessonIds()) : new ArrayList<>());
        String initialStatus = "DRAFT".equalsIgnoreCase(request.getStatus()) ? "DRAFT" : "ACTIVE";
        assignment.setStatus(initialStatus);

        if (request.getCreationRequestId() != null) {
            Optional<Assignment> existingOpt = assignmentRepository.findByTeacher_IdAndCreationRequestId(
                    teacher.getId(), request.getCreationRequestId());
            if (existingOpt.isPresent()) {
                Assignment existing = existingOpt.get();
                if (!matchesCreationIntent(existing, assignment, request.getTargetStudentIds())) {
                    throw new ApiException("CONFLICT", "Creation request ID already used with different assignment fields", HttpStatus.CONFLICT);
                }
                return new AssignmentCreationOutcome(false, toResponse(existing));
            }
        }

        Assignment saved = assignmentRepository.save(assignment);
        saveTargetsIfSelected(saved, classroom, targetMode, request.getTargetStudentIds());

        return new AssignmentCreationOutcome(true, toResponse(saved));
    }

    private boolean matchesCreationIntent(Assignment existing, Assignment requested, List<UUID> targetStudentIds) {
        if (!existing.getClassroom().getClassId().equals(requested.getClassroom().getClassId())
                || !existing.getTitle().equals(requested.getTitle())
                || !existing.getOperationType().equals(requested.getOperationType())
                || !existing.getMaxScore().equals(requested.getMaxScore())
                || !Objects.equals(existing.getDescription(), requested.getDescription())
                || !Objects.equals(persistedTimestamp(existing.getDueAt()), requested.getDueAt())
                || !Objects.equals(persistedTimestamp(existing.getScheduledAt()), requested.getScheduledAt())
                || !Objects.equals(existing.getMaxAttempts(), requested.getMaxAttempts())
                || existing.isHintsEnabled() != requested.isHintsEnabled()
                || !Objects.equals(Objects.requireNonNullElse(existing.getDifficulty(), "MEDIUM"), requested.getDifficulty())
                || !Objects.equals(existing.getTargetMode(), requested.getTargetMode())
                || !Objects.equals(existing.getLessonIds(), requested.getLessonIds())
                || !Objects.equals(existing.getStatus(), requested.getStatus())) {
            return false;
        }
        if (!"SELECTED_STUDENTS".equals(requested.getTargetMode())) return true;

        Set<UUID> existingTargetIds = new HashSet<>();
        for (AssignmentTarget target : targetRepository.findByAssignment_AssignmentId(existing.getAssignmentId())) {
            existingTargetIds.add(target.getStudent().getId());
        }
        return targetStudentIds != null && existingTargetIds.equals(new HashSet<>(targetStudentIds));
    }

    private static Instant persistedTimestamp(Instant value) {
        return value == null ? null : value.truncatedTo(ChronoUnit.MICROS);
    }

    @Transactional(readOnly = true)
    public List<AssignmentResponse> listAssignments(String teacherEmail, UUID classId, String statusFilter) {
        Teacher teacher = requireTeacher(teacherEmail);
        List<Assignment> raw = assignmentRepository.findByAssignedTeacher(teacher.getId());
        return raw.stream()
                .filter(a -> classId == null || a.getClassroom().getClassId().equals(classId))
                .map(this::toResponse)
                .filter(r -> statusFilter == null || statusFilter.isBlank() || "ALL".equalsIgnoreCase(statusFilter)
                        || statusFilter.equalsIgnoreCase(r.getEffectiveStatus())
                        || statusFilter.equalsIgnoreCase(r.getStatus()))
                .sorted(Comparator.comparing(AssignmentResponse::getCreatedAt, Comparator.nullsLast(Comparator.reverseOrder())))
                .toList();
    }

    @Transactional(readOnly = true)
    public AssignmentDetailDto getAssignmentDetail(String teacherEmail, UUID assignmentId) {
        Teacher teacher = requireTeacher(teacherEmail);
        Assignment a = requireOwnedAssignment(teacher, assignmentId);
        AssignmentResponse summary = toResponse(a);

        Set<Student> targets = resolveTargetStudents(a);
        List<Submission> subs = submissionRepository.findByAssignment_AssignmentIdOrderByCreatedAtDesc(assignmentId);
        Map<UUID, List<Submission>> subsByStudent = new HashMap<>();
        for (Submission s : subs) {
            if (s.getStudent() != null) {
                subsByStudent.computeIfAbsent(s.getStudent().getId(), k -> new ArrayList<>()).add(s);
            }
        }

        List<StudentProgressRow> tracker = targets.stream()
                .sorted(Comparator.comparing(Student::getDisplayName, Comparator.nullsLast(String::compareToIgnoreCase)))
                .map(st -> {
                    List<Submission> stSubs = subsByStudent.getOrDefault(st.getId(), List.of());
                    var row = new StudentProgressRow();
                    row.setStudentId(st.getId());
                    row.setDisplayName(st.getDisplayName());
                    row.setEmail(st.getEmail());
                    row.setSubmissionCount(stSubs.size());
                    if (!stSubs.isEmpty()) {
                        Submission latest = stSubs.getFirst();
                        row.setLatestSubmissionId(latest.getSubmissionId());
                        row.setLatestStatus(latest.getStatus());
                        row.setSubmittedAt(latest.getCreatedAt());
                        teacherDecisionRepository.findBySubmission_SubmissionId(latest.getSubmissionId())
                                .ifPresent(d -> row.setLatestScore(d.getFinalScore()));
                    } else {
                        row.setLatestStatus("NOT_SUBMITTED");
                    }
                    return row;
                })
                .toList();

        var detail = new AssignmentDetailDto();
        detail.setAssignment(summary);
        detail.setStudentTracker(tracker);
        return detail;
    }

    @Transactional
    public AssignmentResponse updateAssignment(String teacherEmail, UUID assignmentId, UpdateAssignmentRequest req) {
        Teacher teacher = requireTeacher(teacherEmail);
        Assignment a = requireOwnedAssignment(teacher, assignmentId);
        if (req.getTitle() != null && !req.getTitle().isBlank()) a.setTitle(req.getTitle().trim());
        if (req.getDescription() != null) a.setDescription(req.getDescription().isBlank() ? null : req.getDescription().trim());
        if (req.getDueAt() != null) a.setDueAt(req.getDueAt());
        if (req.getScheduledAt() != null) a.setScheduledAt(req.getScheduledAt());
        if (req.getMaxAttempts() != null) a.setMaxAttempts(req.getMaxAttempts());
        if (req.getHintsEnabled() != null) a.setHintsEnabled(req.getHintsEnabled());
        if (req.getDifficulty() != null && !req.getDifficulty().isBlank()) {
            a.setDifficulty(req.getDifficulty().trim().toUpperCase(Locale.ROOT));
        }
        if (req.getOperationType() != null && !req.getOperationType().isBlank()) {
            a.setOperationType(normalizeOperationType(req.getOperationType()));
        }
        if (req.getMaxScore() != null) a.setMaxScore(req.getMaxScore());
        if (req.getStatus() != null && Set.of("DRAFT", "ACTIVE", "CLOSED").contains(req.getStatus().toUpperCase(Locale.ROOT))) {
            String next = req.getStatus().toUpperCase(Locale.ROOT);
            a.setStatus(next);
            if ("CLOSED".equals(next)) a.setClosedAt(Instant.now());
            else a.setClosedAt(null);
        }
        if (req.getLessonIds() != null) {
            a.setLessonIds(new ArrayList<>(req.getLessonIds()));
        }
        if (req.getTargetMode() != null || req.getTargetStudentIds() != null) {
            String targetMode = req.getTargetMode() != null && "SELECTED_STUDENTS".equalsIgnoreCase(req.getTargetMode())
                    ? "SELECTED_STUDENTS" : "ALL_CLASS";
            a.setTargetMode(targetMode);
            targetRepository.deleteByAssignment_AssignmentId(assignmentId);
            saveTargetsIfSelected(a, a.getClassroom(), targetMode, req.getTargetStudentIds());
        }
        Assignment saved = assignmentRepository.save(a);
        return toResponse(saved);
    }

    @Transactional
    public AssignmentResponse cloneAssignment(String teacherEmail, UUID assignmentId, UUID targetClassId) {
        Teacher teacher = requireTeacher(teacherEmail);
        Assignment source = requireOwnedAssignment(teacher, assignmentId);
        Classroom targetClass = targetClassId != null
                ? classroomRepository.findById(targetClassId)
                .orElseThrow(() -> new ApiException("NOT_FOUND", "Không tìm thấy lớp đích.", HttpStatus.NOT_FOUND))
                : source.getClassroom();
        if (!targetClass.getTeacher().getId().equals(teacher.getId())) {
            throw new ApiException("FORBIDDEN", "Bạn không có quyền giao bài vào lớp đích này.", HttpStatus.FORBIDDEN);
        }

        Assignment copy = new Assignment();
        copy.setClassroom(targetClass);
        copy.setTeacher(teacher);
        copy.setTitle(source.getTitle() + " (Bản sao)");
        copy.setDescription(source.getDescription());
        copy.setOperationType(source.getOperationType());
        copy.setMaxScore(source.getMaxScore());
        copy.setStatus("DRAFT");
        copy.setMaxAttempts(source.getMaxAttempts());
        copy.setHintsEnabled(source.isHintsEnabled());
        copy.setDifficulty(source.getDifficulty());
        copy.setTargetMode("ALL_CLASS");
        copy.setLessonIds(source.getLessonIds() != null ? new ArrayList<>(source.getLessonIds()) : new ArrayList<>());
        Assignment saved = assignmentRepository.save(copy);
        return toResponse(saved);
    }

    @Transactional
    public AssignmentResponse closeAssignment(String teacherEmail, UUID assignmentId) {
        Teacher teacher = requireTeacher(teacherEmail);
        Assignment a = requireOwnedAssignment(teacher, assignmentId);
        a.setStatus("CLOSED");
        a.setClosedAt(Instant.now());
        return toResponse(assignmentRepository.save(a));
    }

    @Transactional
    public AssignmentResponse extendAssignment(String teacherEmail, UUID assignmentId, Instant newDueAt) {
        Teacher teacher = requireTeacher(teacherEmail);
        Assignment a = requireOwnedAssignment(teacher, assignmentId);
        if (newDueAt == null) {
            throw new ApiException("VALIDATION_ERROR", "Vui lòng chọn hạn nộp mới.", HttpStatus.BAD_REQUEST);
        }
        a.setDueAt(newDueAt);
        if ("CLOSED".equals(a.getStatus())) {
            a.setStatus("ACTIVE");
            a.setClosedAt(null);
        }
        return toResponse(assignmentRepository.save(a));
    }

    @Transactional
    public Map<String, Object> remindUnsubmitted(String teacherEmail, UUID assignmentId) {
        Teacher teacher = requireTeacher(teacherEmail);
        Assignment a = requireOwnedAssignment(teacher, assignmentId);
        Set<Student> targets = resolveTargetStudents(a);
        Set<UUID> submittedIds = new HashSet<>();
        for (Submission s : submissionRepository.findByAssignment_AssignmentIdOrderByCreatedAtDesc(assignmentId)) {
            if (s.getStudent() != null) submittedIds.add(s.getStudent().getId());
        }
        List<String> unsubmittedNames = targets.stream()
                .filter(st -> !submittedIds.contains(st.getId()))
                .map(st -> st.getDisplayName() != null ? st.getDisplayName() : st.getEmail())
                .toList();

        if (!unsubmittedNames.isEmpty()) {
            TeacherAnnouncement ann = new TeacherAnnouncement();
            ann.setTeacher(teacher);
            ann.setClassroom(a.getClassroom());
            ann.setTitle("Nhắc nhở hoàn thành bài: " + a.getTitle());
            ann.setContent("Hiện còn " + unsubmittedNames.size() + " học sinh chưa nộp bài \"" + a.getTitle()
                    + "\". Các em nhớ chụp và nộp bài đúng hạn nhé.");
            announcementRepository.save(ann);

            TeacherNotification notif = new TeacherNotification();
            notif.setTeacherId(teacher.getId());
            notif.setType("ASSIGNMENT_REMINDER_SENT");
            notif.setTitle("Đã gửi nhắc nộp bài: " + a.getTitle());
            notif.setBody("Đã tạo thông báo nhắc " + unsubmittedNames.size() + " học sinh chưa nộp bài.");
            notif.setLinkPath("/assignments/" + a.getAssignmentId());
            notif.setReferenceId(a.getAssignmentId());
            notificationRepository.save(notif);
        }

        return Map.of(
                "assignmentId", assignmentId,
                "remindedCount", unsubmittedNames.size(),
                "unsubmittedStudents", unsubmittedNames
        );
    }

    @Transactional(readOnly = true)
    public List<StudentAssignmentDto> getStudentAssignments(String studentEmail) {
        Student student = studentRepository.findByEmail(studentEmail)
                .orElseThrow(() -> new ApiException("NOT_FOUND", "Student not found", HttpStatus.NOT_FOUND));
        List<Classroom> classes = classroomRepository.findByStudents_Id(student.getId()).stream()
                .filter(c -> !c.isArchived())
                .toList();
        Instant now = Instant.now();
        List<StudentAssignmentDto> list = new ArrayList<>();

        for (Classroom c : classes) {
            for (Assignment a : assignmentRepository.findByClassroom_ClassId(c.getClassId())) {
                if ("DRAFT".equals(a.getStatus())) continue;
                if (a.getScheduledAt() != null && a.getScheduledAt().isAfter(now)) continue;
                if ("SELECTED_STUDENTS".equals(a.getTargetMode())
                        && !targetRepository.existsByAssignment_AssignmentIdAndStudent_Id(a.getAssignmentId(), student.getId())) {
                    continue;
                }
                List<Submission> stSubs = submissionRepository.findByAssignment_AssignmentIdOrderByCreatedAtDesc(a.getAssignmentId())
                        .stream()
                        .filter(s -> s.getStudent() != null && s.getStudent().getId().equals(student.getId()))
                        .toList();

                var dto = new StudentAssignmentDto();
                dto.setAssignmentId(a.getAssignmentId());
                dto.setClassId(c.getClassId());
                dto.setClassName(c.getName());
                dto.setTitle(a.getTitle());
                dto.setDescription(a.getDescription());
                dto.setOperationType(a.getOperationType());
                dto.setMaxScore(a.getMaxScore());
                dto.setStatus(computeEffectiveStatus(a, now));
                dto.setDueAt(a.getDueAt());
                dto.setMaxAttempts(a.getMaxAttempts());
                dto.setAttemptsUsed(stSubs.size());
                dto.setHintsEnabled(a.isHintsEnabled());
                dto.setLessonIds(a.getLessonIds());
                dto.setCreatedAt(a.getCreatedAt());
                if (!stSubs.isEmpty()) {
                    Submission latest = stSubs.getFirst();
                    dto.setLatestSubmissionId(latest.getSubmissionId());
                    dto.setLatestSubmissionStatus(latest.getStatus());
                    teacherDecisionRepository.findBySubmission_SubmissionId(latest.getSubmissionId())
                            .ifPresent(d -> dto.setLatestScore(d.getFinalScore()));
                }
                list.add(dto);
            }
        }
        list.sort(Comparator.comparing(StudentAssignmentDto::getCreatedAt, Comparator.nullsLast(Comparator.reverseOrder())));
        return list;
    }

    private void saveTargetsIfSelected(Assignment assignment, Classroom classroom, String targetMode, List<UUID> studentIds) {
        if (!"SELECTED_STUDENTS".equals(targetMode)) return;
        if (studentIds == null || studentIds.isEmpty()) {
            throw new ApiException("VALIDATION_ERROR", "Vui lòng chọn ít nhất 1 học sinh khi giao cho nhóm riêng.", HttpStatus.BAD_REQUEST);
        }
        Map<UUID, Student> classStudents = new HashMap<>();
        for (Student s : classroom.getStudents()) {
            classStudents.put(s.getId(), s);
        }
        for (UUID sid : new LinkedHashSet<>(studentIds)) {
            Student s = classStudents.get(sid);
            if (s == null) {
                throw new ApiException("VALIDATION_ERROR", "Học sinh được chọn không thuộc lớp này.", HttpStatus.BAD_REQUEST);
            }
            AssignmentTarget target = new AssignmentTarget();
            target.setAssignment(assignment);
            target.setStudent(s);
            targetRepository.save(target);
        }
    }

    private Set<Student> resolveTargetStudents(Assignment a) {
        if ("SELECTED_STUDENTS".equals(a.getTargetMode())) {
            Set<Student> targets = new LinkedHashSet<>();
            for (AssignmentTarget t : targetRepository.findByAssignment_AssignmentId(a.getAssignmentId())) {
                targets.add(t.getStudent());
            }
            return targets;
        }
        return a.getClassroom().getStudents();
    }

    public AssignmentResponse toResponse(Assignment assignment) {
        AssignmentResponse response = new AssignmentResponse();
        response.setAssignmentId(assignment.getAssignmentId());
        response.setClassId(assignment.getClassroom().getClassId());
        response.setClassName(assignment.getClassroom().getName());
        response.setTitle(assignment.getTitle());
        response.setDescription(assignment.getDescription());
        response.setOperationType(assignment.getOperationType());
        response.setMaxScore(assignment.getMaxScore());
        response.setStatus(assignment.getStatus());
        response.setEffectiveStatus(computeEffectiveStatus(assignment, Instant.now()));
        response.setDueAt(assignment.getDueAt());
        response.setScheduledAt(assignment.getScheduledAt());
        response.setClosedAt(assignment.getClosedAt());
        response.setMaxAttempts(assignment.getMaxAttempts());
        response.setHintsEnabled(assignment.isHintsEnabled());
        response.setDifficulty(assignment.getDifficulty());
        response.setTargetMode(assignment.getTargetMode());
        response.setLessonIds(assignment.getLessonIds());
        List<UUID> targetIds = "SELECTED_STUDENTS".equals(assignment.getTargetMode())
                ? targetRepository.findByAssignment_AssignmentId(assignment.getAssignmentId()).stream()
                .map(t -> t.getStudent().getId()).toList()
                : List.of();
        response.setTargetStudentIds(targetIds);
        int totalTargets = "SELECTED_STUDENTS".equals(assignment.getTargetMode())
                ? targetIds.size()
                : assignment.getClassroom().getStudents().size();
        response.setTotalTargetCount(totalTargets);

        List<Submission> subs = submissionRepository.findByAssignment_AssignmentIdOrderByCreatedAtDesc(assignment.getAssignmentId());
        Set<UUID> uniqueSubmitters = new HashSet<>();
        int reviewed = 0;
        for (Submission s : subs) {
            if (s.getStudent() != null) uniqueSubmitters.add(s.getStudent().getId());
            if (FINALIZED_STATUSES.contains(s.getStatus())) reviewed++;
        }
        response.setSubmittedCount(uniqueSubmitters.size());
        response.setReviewedCount(reviewed);
        response.setCreatedAt(assignment.getCreatedAt());
        return response;
    }

    private static String computeEffectiveStatus(Assignment a, Instant now) {
        if ("CLOSED".equals(a.getStatus())) return "CLOSED";
        if ("DRAFT".equals(a.getStatus())) return "DRAFT";
        if (a.getDueAt() != null && a.getDueAt().isBefore(now)) return "OVERDUE";
        return a.getStatus();
    }

    private static String normalizeOperationType(String raw) {
        if (raw == null || raw.isBlank()) {
            throw new ApiException("VALIDATION_ERROR", "Vui lòng chọn dạng phép toán.", HttpStatus.BAD_REQUEST);
        }
        String op = raw.trim().toUpperCase(Locale.ROOT);
        if (!ALLOWED_OPS.contains(op)) {
            throw new ApiException("VALIDATION_ERROR", "Operation type must be ADDITION, SUBTRACTION or MIXED", HttpStatus.BAD_REQUEST);
        }
        return op;
    }

    public record AssignmentCreationOutcome(boolean created, AssignmentResponse response) {}

    @Data
    public static class UpdateAssignmentRequest {
        @Size(max = 255)
        private String title;
        @Size(max = 2000)
        private String description;
        private String operationType;
        @Min(1)
        @Max(100)
        private Integer maxScore;
        private Instant dueAt;
        private Instant scheduledAt;
        @Min(1)
        @Max(20)
        private Integer maxAttempts;
        private Boolean hintsEnabled;
        private String difficulty;
        private String status;
        private String targetMode;
        private List<UUID> targetStudentIds;
        private List<String> lessonIds;
    }

    @Data
    public static class StudentProgressRow {
        private UUID studentId;
        private String displayName;
        private String email;
        private int submissionCount;
        private UUID latestSubmissionId;
        private String latestStatus;
        private Integer latestScore;
        private Instant submittedAt;
    }

    @Data
    public static class AssignmentDetailDto {
        private AssignmentResponse assignment;
        private List<StudentProgressRow> studentTracker;
    }

    @Data
    public static class ExtendAssignmentRequest {
        @NotNull(message = "Vui lòng chọn hạn nộp mới.")
        private Instant dueAt;
    }

    @Data
    public static class StudentAssignmentDto {
        private UUID assignmentId;
        private UUID classId;
        private String className;
        private String title;
        private String description;
        private String operationType;
        private Integer maxScore;
        private String status;
        private Instant dueAt;
        private Integer maxAttempts;
        private int attemptsUsed;
        private boolean hintsEnabled;
        private List<String> lessonIds;
        private UUID latestSubmissionId;
        private String latestSubmissionStatus;
        private Integer latestScore;
        private Instant createdAt;
    }
}
