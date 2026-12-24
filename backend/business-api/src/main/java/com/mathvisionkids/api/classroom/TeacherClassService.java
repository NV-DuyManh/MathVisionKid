package com.mathvisionkids.api.classroom;

import com.mathvisionkids.api.analysis.AnalysisResultRepository;
import com.mathvisionkids.api.analysis.TeacherDecisionRepository;
import com.mathvisionkids.api.assignment.AssignmentRepository;
import com.mathvisionkids.api.audit.AuditEvent;
import com.mathvisionkids.api.audit.AuditEventRepository;
import com.mathvisionkids.api.common.ApiException;
import com.mathvisionkids.api.notification.TeacherAnnouncementRepository;
import com.mathvisionkids.api.notification.TeacherNotification;
import com.mathvisionkids.api.notification.TeacherNotificationRepository;
import com.mathvisionkids.api.submission.Submission;
import com.mathvisionkids.api.submission.SubmissionRepository;
import com.mathvisionkids.api.teacherquiz.TeacherQuizAttemptRepository;
import com.mathvisionkids.api.teacherquiz.TeacherQuizRepository;
import com.mathvisionkids.api.user.*;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Data;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;
import java.time.Instant;
import java.util.*;

@Service
public class TeacherClassService {

    private static final String JOIN_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    private static final SecureRandom RANDOM = new SecureRandom();
    private static final Set<String> PENDING_REVIEW_STATUSES = Set.of(
            "REVIEW_REQUIRED", "NEEDS_CONFIRMATION", "NEEDS_RETAKE", "PROPOSED_GRADE", "FEEDBACK_READY"
    );
    private static final Set<String> FINALIZED_STATUSES = Set.of("TEACHER_APPROVED", "TEACHER_OVERRIDDEN");

    private final TeacherRepository teacherRepository;
    private final ClassroomRepository classroomRepository;
    private final ClassroomJoinRequestRepository joinRequestRepository;
    private final StudentRepository studentRepository;
    private final TeacherStudentNoteRepository studentNoteRepository;
    private final SubmissionRepository submissionRepository;
    private final AnalysisResultRepository analysisResultRepository;
    private final TeacherDecisionRepository teacherDecisionRepository;
    private final AssignmentRepository assignmentRepository;
    private final TeacherQuizRepository teacherQuizRepository;
    private final TeacherQuizAttemptRepository teacherQuizAttemptRepository;
    private final TeacherAnnouncementRepository announcementRepository;
    private final TeacherNotificationRepository notificationRepository;
    private final AuditEventRepository auditEventRepository;

    public TeacherClassService(TeacherRepository teacherRepository,
                               ClassroomRepository classroomRepository,
                               ClassroomJoinRequestRepository joinRequestRepository,
                               StudentRepository studentRepository,
                               TeacherStudentNoteRepository studentNoteRepository,
                               SubmissionRepository submissionRepository,
                               AnalysisResultRepository analysisResultRepository,
                               TeacherDecisionRepository teacherDecisionRepository,
                               AssignmentRepository assignmentRepository,
                               TeacherQuizRepository teacherQuizRepository,
                               TeacherQuizAttemptRepository teacherQuizAttemptRepository,
                               TeacherAnnouncementRepository announcementRepository,
                               TeacherNotificationRepository notificationRepository,
                               AuditEventRepository auditEventRepository) {
        this.teacherRepository = teacherRepository;
        this.classroomRepository = classroomRepository;
        this.joinRequestRepository = joinRequestRepository;
        this.studentRepository = studentRepository;
        this.studentNoteRepository = studentNoteRepository;
        this.submissionRepository = submissionRepository;
        this.analysisResultRepository = analysisResultRepository;
        this.teacherDecisionRepository = teacherDecisionRepository;
        this.assignmentRepository = assignmentRepository;
        this.teacherQuizRepository = teacherQuizRepository;
        this.teacherQuizAttemptRepository = teacherQuizAttemptRepository;
        this.announcementRepository = announcementRepository;
        this.notificationRepository = notificationRepository;
        this.auditEventRepository = auditEventRepository;
    }

    public Teacher requireTeacher(String email) {
        return teacherRepository.findByEmail(email)
                .orElseThrow(() -> new ApiException("NOT_FOUND", "Không tìm thấy tài khoản giáo viên.", HttpStatus.NOT_FOUND));
    }

    public Classroom requireOwnedClassroom(Teacher teacher, UUID classId) {
        Classroom classroom = classroomRepository.findById(classId)
                .orElseThrow(() -> new ApiException("NOT_FOUND", "Không tìm thấy lớp học.", HttpStatus.NOT_FOUND));
        if (!classroom.getTeacher().getId().equals(teacher.getId())) {
            throw new ApiException("FORBIDDEN", "Bạn không có quyền truy cập lớp học này.", HttpStatus.FORBIDDEN);
        }
        return classroom;
    }

    @Transactional(readOnly = true)
    public List<ClassroomResponse> listClasses(String email, String archivedFilter, Integer gradeLevel, String q) {
        Teacher teacher = requireTeacher(email);
        List<Classroom> list = switch (archivedFilter == null ? "active" : archivedFilter.trim().toLowerCase(Locale.ROOT)) {
            case "archived", "true" -> classroomRepository.findByTeacher_IdAndArchivedOrderByCreatedAtDesc(teacher.getId(), true);
            case "all" -> classroomRepository.findByTeacher_IdOrderByCreatedAtDesc(teacher.getId());
            default -> classroomRepository.findByTeacher_IdAndArchivedOrderByCreatedAtDesc(teacher.getId(), false);
        };
        String query = q == null ? "" : q.trim().toLowerCase(Locale.ROOT);
        return list.stream()
                .filter(c -> gradeLevel == null || Objects.equals(c.getGradeLevel(), gradeLevel))
                .filter(c -> query.isEmpty() || c.getName().toLowerCase(Locale.ROOT).contains(query)
                        || (c.getJoinCode() != null && c.getJoinCode().toLowerCase(Locale.ROOT).contains(query)))
                .map(this::toClassroomResponse)
                .toList();
    }

    @Transactional
    public ClassroomResponse getClassDetail(String email, UUID classId) {
        Teacher teacher = requireTeacher(email);
        Classroom classroom = requireOwnedClassroom(teacher, classId);
        if (classroom.getJoinCode() == null || classroom.getJoinCode().isBlank()) {
            classroom.setJoinCode(generateUniqueJoinCode());
            classroom = classroomRepository.save(classroom);
        }
        return toClassroomResponse(classroom);
    }

    @Transactional
    public ClassroomResponse createClass(String email, CreateTeacherClassRequest req) {
        Teacher teacher = requireTeacher(email);
        Classroom classroom = new Classroom();
        classroom.setName(req.getName().trim());
        classroom.setGradeLevel(req.getGradeLevel());
        classroom.setAcademicYear(req.getAcademicYear() != null && !req.getAcademicYear().isBlank()
                ? req.getAcademicYear().trim()
                : defaultAcademicYear());
        classroom.setDescription(req.getDescription() != null && !req.getDescription().isBlank()
                ? req.getDescription().trim()
                : null);
        classroom.setTeacher(teacher);
        classroom.setJoinCode(generateUniqueJoinCode());
        classroom.setJoinCodeEnabled(true);
        classroom.setArchived(false);
        Classroom saved = classroomRepository.save(classroom);

        recordAudit(teacher, "TEACHER_CLASS_CREATED", Map.of(
                "classId", saved.getClassId().toString(),
                "name", saved.getName(),
                "gradeLevel", saved.getGradeLevel()
        ));
        return toClassroomResponse(saved);
    }

    @Transactional
    public ClassroomResponse updateClass(String email, UUID classId, UpdateTeacherClassRequest req) {
        Teacher teacher = requireTeacher(email);
        Classroom classroom = requireOwnedClassroom(teacher, classId);
        if (req.getName() != null && !req.getName().isBlank()) {
            classroom.setName(req.getName().trim());
        }
        if (req.getGradeLevel() != null) {
            classroom.setGradeLevel(req.getGradeLevel());
        }
        if (req.getAcademicYear() != null) {
            classroom.setAcademicYear(req.getAcademicYear().isBlank() ? null : req.getAcademicYear().trim());
        }
        if (req.getDescription() != null) {
            classroom.setDescription(req.getDescription().isBlank() ? null : req.getDescription().trim());
        }
        if (req.getJoinCodeEnabled() != null) {
            classroom.setJoinCodeEnabled(req.getJoinCodeEnabled());
        }
        Classroom saved = classroomRepository.save(classroom);
        recordAudit(teacher, "TEACHER_CLASS_UPDATED", Map.of("classId", saved.getClassId().toString()));
        return toClassroomResponse(saved);
    }

    @Transactional
    public ClassroomResponse setArchived(String email, UUID classId, boolean archived) {
        Teacher teacher = requireTeacher(email);
        Classroom classroom = requireOwnedClassroom(teacher, classId);
        classroom.setArchived(archived);
        classroom.setArchivedAt(archived ? Instant.now() : null);
        Classroom saved = classroomRepository.save(classroom);
        recordAudit(teacher, archived ? "TEACHER_CLASS_ARCHIVED" : "TEACHER_CLASS_UNARCHIVED",
                Map.of("classId", saved.getClassId().toString()));
        return toClassroomResponse(saved);
    }

    @Transactional
    public ClassroomResponse regenerateJoinCode(String email, UUID classId) {
        Teacher teacher = requireTeacher(email);
        Classroom classroom = requireOwnedClassroom(teacher, classId);
        classroom.setJoinCode(generateUniqueJoinCode());
        classroom.setJoinCodeEnabled(true);
        Classroom saved = classroomRepository.save(classroom);
        recordAudit(teacher, "TEACHER_CLASS_JOIN_CODE_REGENERATED", Map.of("classId", saved.getClassId().toString()));
        return toClassroomResponse(saved);
    }

    @Transactional
    public ClassroomResponse toggleJoinCode(String email, UUID classId, Boolean enabled) {
        Teacher teacher = requireTeacher(email);
        Classroom classroom = requireOwnedClassroom(teacher, classId);
        boolean next = enabled != null ? enabled : !classroom.isJoinCodeEnabled();
        classroom.setJoinCodeEnabled(next);
        if (next && (classroom.getJoinCode() == null || classroom.getJoinCode().isBlank())) {
            classroom.setJoinCode(generateUniqueJoinCode());
        }
        Classroom saved = classroomRepository.save(classroom);
        return toClassroomResponse(saved);
    }

    @Transactional(readOnly = true)
    public List<JoinRequestDto> listJoinRequests(String email, UUID classId) {
        Teacher teacher = requireTeacher(email);
        requireOwnedClassroom(teacher, classId);
        return joinRequestRepository.findByClassroom_ClassIdOrderByCreatedAtDesc(classId).stream()
                .map(this::toJoinRequestDto)
                .toList();
    }

    @Transactional
    public JoinRequestDto approveJoinRequest(String email, UUID classId, UUID requestId) {
        Teacher teacher = requireTeacher(email);
        Classroom classroom = requireOwnedClassroom(teacher, classId);
        ClassroomJoinRequest request = joinRequestRepository.findById(requestId)
                .orElseThrow(() -> new ApiException("NOT_FOUND", "Không tìm thấy yêu cầu tham gia lớp.", HttpStatus.NOT_FOUND));
        if (!request.getClassroom().getClassId().equals(classroom.getClassId())) {
            throw new ApiException("FORBIDDEN", "Yêu cầu không thuộc lớp học này.", HttpStatus.FORBIDDEN);
        }
        if (!"PENDING".equals(request.getStatus())) {
            throw new ApiException("INVALID_STATE", "Yêu cầu này đã được xử lý trước đó.", HttpStatus.CONFLICT);
        }
        classroom.getStudents().add(request.getStudent());
        classroomRepository.save(classroom);
        request.setStatus("APPROVED");
        request.setReviewedBy(teacher.getId());
        request.setReviewedAt(Instant.now());
        ClassroomJoinRequest saved = joinRequestRepository.save(request);
        recordAudit(teacher, "TEACHER_JOIN_REQUEST_APPROVED", Map.of(
                "classId", classId.toString(),
                "studentId", request.getStudent().getId().toString()
        ));
        return toJoinRequestDto(saved);
    }

    @Transactional
    public JoinRequestDto rejectJoinRequest(String email, UUID classId, UUID requestId) {
        Teacher teacher = requireTeacher(email);
        Classroom classroom = requireOwnedClassroom(teacher, classId);
        ClassroomJoinRequest request = joinRequestRepository.findById(requestId)
                .orElseThrow(() -> new ApiException("NOT_FOUND", "Không tìm thấy yêu cầu tham gia lớp.", HttpStatus.NOT_FOUND));
        if (!request.getClassroom().getClassId().equals(classroom.getClassId())) {
            throw new ApiException("FORBIDDEN", "Yêu cầu không thuộc lớp học này.", HttpStatus.FORBIDDEN);
        }
        if (!"PENDING".equals(request.getStatus())) {
            throw new ApiException("INVALID_STATE", "Yêu cầu này đã được xử lý trước đó.", HttpStatus.CONFLICT);
        }
        request.setStatus("REJECTED");
        request.setReviewedBy(teacher.getId());
        request.setReviewedAt(Instant.now());
        ClassroomJoinRequest saved = joinRequestRepository.save(request);
        recordAudit(teacher, "TEACHER_JOIN_REQUEST_REJECTED", Map.of(
                "classId", classId.toString(),
                "studentId", request.getStudent().getId().toString()
        ));
        return toJoinRequestDto(saved);
    }

    @Transactional
    public ClassroomResponse addStudentToClass(String email, UUID classId, AddStudentToClassRequest req) {
        Teacher teacher = requireTeacher(email);
        Classroom classroom = requireOwnedClassroom(teacher, classId);
        Student student;
        if (req.getStudentId() != null) {
            student = studentRepository.findById(req.getStudentId())
                    .orElseThrow(() -> new ApiException("NOT_FOUND", "Không tìm thấy học sinh.", HttpStatus.NOT_FOUND));
        } else if (req.getEmail() != null && !req.getEmail().isBlank()) {
            student = studentRepository.findByEmail(req.getEmail().trim().toLowerCase(Locale.ROOT))
                    .orElseThrow(() -> new ApiException("NOT_FOUND", "Không tìm thấy tài khoản học sinh với email này.", HttpStatus.NOT_FOUND));
        } else {
            throw new ApiException("VALIDATION_ERROR", "Cần nhập email hoặc chọn học sinh.", HttpStatus.BAD_REQUEST);
        }
        if (!Boolean.TRUE.equals(student.getActive())) {
            throw new ApiException("STUDENT_INACTIVE", "Tài khoản học sinh này đang bị khóa.", HttpStatus.BAD_REQUEST);
        }
        if (classroom.getStudents().stream().anyMatch(s -> s.getId().equals(student.getId()))) {
            throw new ApiException("ALREADY_ENROLLED", "Học sinh đã có mặt trong lớp này.", HttpStatus.CONFLICT);
        }
        classroom.getStudents().add(student);
        Classroom saved = classroomRepository.save(classroom);
        approvePendingJoinRequests(classId, student, teacher.getId());
        recordAudit(teacher, "TEACHER_CLASS_STUDENT_ADDED", Map.of(
                "classId", classId.toString(),
                "studentId", student.getId().toString()
        ));
        return toClassroomResponse(saved);
    }

    @Transactional
    public ImportStudentsResult importStudents(String email, UUID classId, ImportStudentsRequest req) {
        Teacher teacher = requireTeacher(email);
        Classroom classroom = requireOwnedClassroom(teacher, classId);
        String raw = req.getCsvText() == null ? "" : req.getCsvText().replace("\uFEFF", "").trim();
        if (raw.isBlank()) {
            throw new ApiException("VALIDATION_ERROR", "Chưa có dữ liệu danh sách học sinh.", HttpStatus.BAD_REQUEST);
        }
        String[] lines = raw.split("\\r?\\n");
        Set<UUID> existingIds = new HashSet<>();
        for (Student s : classroom.getStudents()) {
            existingIds.add(s.getId());
        }
        Set<String> seenEmails = new HashSet<>();
        List<ImportRowDto> rows = new ArrayList<>();
        List<Student> toEnroll = new ArrayList<>();
        int rowNumber = 0;

        for (String line : lines) {
            if (line == null || line.isBlank()) continue;
            rowNumber++;
            String delimiter = line.contains(";") && !line.contains(",") ? ";" : ",";
            List<String> cells = parseCsvLine(line, delimiter.charAt(0));
            String firstCell = !cells.isEmpty() ? cells.get(0).trim() : "";
            String secondCell = cells.size() > 1 ? cells.get(1).trim() : "";

            // Auto-detect CSV header row on row 1
            if (rowNumber == 1 && (firstCell.equalsIgnoreCase("email")
                    || firstCell.equalsIgnoreCase("display_name")
                    || firstCell.equalsIgnoreCase("ho ten")
                    || firstCell.equalsIgnoreCase("họ tên"))) {
                continue;
            }

            String emailCell;
            String nameHint = "";
            if (firstCell.contains("@")) {
                emailCell = firstCell.toLowerCase(Locale.ROOT);
                nameHint = secondCell;
            } else if (secondCell.contains("@")) {
                nameHint = firstCell;
                emailCell = secondCell.toLowerCase(Locale.ROOT);
            } else {
                emailCell = firstCell.toLowerCase(Locale.ROOT);
                nameHint = secondCell;
            }

            var rowDto = new ImportRowDto();
            rowDto.setRowNumber(rowNumber);
            rowDto.setEmail(emailCell);
            rowDto.setDisplayName(nameHint);

            if (!emailCell.matches("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$")) {
                rowDto.setStatus("ERROR");
                rowDto.setMessage("Email không đúng định dạng.");
                rows.add(rowDto);
                continue;
            }
            if (!seenEmails.add(emailCell)) {
                rowDto.setStatus("SKIPPED");
                rowDto.setMessage("Email bị trùng trong danh sách nhập.");
                rows.add(rowDto);
                continue;
            }
            Optional<Student> found = studentRepository.findByEmail(emailCell);
            if (found.isEmpty()) {
                rowDto.setStatus("ERROR");
                rowDto.setMessage("Không tìm thấy tài khoản học sinh có email này.");
                rows.add(rowDto);
                continue;
            }
            Student student = found.get();
            rowDto.setStudentId(student.getId());
            rowDto.setDisplayName(student.getDisplayName());
            if (!Boolean.TRUE.equals(student.getActive())) {
                rowDto.setStatus("ERROR");
                rowDto.setMessage("Tài khoản học sinh đang bị vô hiệu hóa.");
                rows.add(rowDto);
                continue;
            }
            if (existingIds.contains(student.getId())) {
                rowDto.setStatus("SKIPPED");
                rowDto.setMessage("Học sinh đã ở trong lớp học này.");
                rows.add(rowDto);
                continue;
            }
            rowDto.setStatus("READY");
            rowDto.setMessage("Hợp lệ — sẵn sàng thêm vào lớp.");
            toEnroll.add(student);
            rows.add(rowDto);
        }

        if (!req.isDryRun() && !toEnroll.isEmpty()) {
            classroom.getStudents().addAll(toEnroll);
            classroomRepository.save(classroom);
            for (Student enrolledStudent : toEnroll) {
                approvePendingJoinRequests(classId, enrolledStudent, teacher.getId());
            }
            recordAudit(teacher, "TEACHER_CLASS_STUDENTS_IMPORTED", Map.of(
                    "classId", classId.toString(),
                    "importedCount", toEnroll.size()
            ));
        }

        var result = new ImportStudentsResult();
        result.setDryRun(req.isDryRun());
        result.setTotalRows(rows.size());
        result.setReadyCount((int) rows.stream().filter(r -> "READY".equals(r.getStatus())).count());
        result.setSkippedCount((int) rows.stream().filter(r -> "SKIPPED".equals(r.getStatus())).count());
        result.setErrorCount((int) rows.stream().filter(r -> "ERROR".equals(r.getStatus())).count());
        result.setCommittedCount(req.isDryRun() ? 0 : toEnroll.size());
        result.setRows(rows);
        return result;
    }

    @Transactional
    public ClassroomResponse removeStudentFromClass(String email, UUID classId, UUID studentId) {
        Teacher teacher = requireTeacher(email);
        Classroom classroom = requireOwnedClassroom(teacher, classId);
        boolean removed = classroom.getStudents().removeIf(s -> s.getId().equals(studentId));
        if (!removed) {
            throw new ApiException("NOT_FOUND", "Học sinh không nằm trong lớp này.", HttpStatus.NOT_FOUND);
        }
        Classroom saved = classroomRepository.save(classroom);
        recordAudit(teacher, "TEACHER_CLASS_STUDENT_REMOVED", Map.of(
                "classId", classId.toString(),
                "studentId", studentId.toString()
        ));
        return toClassroomResponse(saved);
    }

    @Transactional
    public ClassroomResponse transferStudent(String email, UUID sourceClassId, UUID studentId, UUID targetClassId) {
        Teacher teacher = requireTeacher(email);
        if (sourceClassId.equals(targetClassId)) {
            throw new ApiException("VALIDATION_ERROR", "Lớp đích phải khác lớp hiện tại.", HttpStatus.BAD_REQUEST);
        }
        Classroom source = requireOwnedClassroom(teacher, sourceClassId);
        Classroom target = requireOwnedClassroom(teacher, targetClassId);
        Student student = source.getStudents().stream()
                .filter(s -> s.getId().equals(studentId))
                .findFirst()
                .orElseThrow(() -> new ApiException("NOT_FOUND", "Học sinh không thuộc lớp nguồn.", HttpStatus.NOT_FOUND));
        source.getStudents().remove(student);
        target.getStudents().add(student);
        classroomRepository.save(source);
        classroomRepository.save(target);
        approvePendingJoinRequests(targetClassId, student, teacher.getId());
        recordAudit(teacher, "TEACHER_CLASS_STUDENT_TRANSFERRED", Map.of(
                "sourceClassId", sourceClassId.toString(),
                "targetClassId", targetClassId.toString(),
                "studentId", studentId.toString()
        ));
        return toClassroomResponse(source);
    }

    private void approvePendingJoinRequests(UUID classId, Student student, UUID reviewerId) {
        joinRequestRepository.findFirstByClassroom_ClassIdAndStudent_IdAndStatus(classId, student.getId(), "PENDING")
                .ifPresent(pending -> {
                    pending.setStatus("APPROVED");
                    pending.setReviewedBy(reviewerId);
                    pending.setReviewedAt(Instant.now());
                    joinRequestRepository.save(pending);
                });
    }

    @Transactional(readOnly = true)
    public List<TeacherStudentSummaryDto> listTeacherStudents(String email, UUID classId, Integer gradeLevel, String q) {
        Teacher teacher = requireTeacher(email);
        List<Classroom> classes = classroomRepository.findByTeacher_IdAndArchivedOrderByCreatedAtDesc(teacher.getId(), false);
        if (classId != null) {
            Classroom selected = requireOwnedClassroom(teacher, classId);
            classes = List.of(selected);
        }

        Map<UUID, StudentAccumulator> map = new LinkedHashMap<>();
        for (Classroom c : classes) {
            if (gradeLevel != null && !Objects.equals(c.getGradeLevel(), gradeLevel)) {
                continue;
            }
            for (Student s : c.getStudents()) {
                StudentAccumulator acc = map.computeIfAbsent(s.getId(), id -> new StudentAccumulator(s));
                var classRef = new StudentClassRef();
                classRef.setClassId(c.getClassId());
                classRef.setClassName(c.getName());
                classRef.setGradeLevel(c.getGradeLevel());
                acc.classes.add(classRef);
            }
        }

        List<Submission> teacherSubmissions = submissionRepository.findAllOwnedByTeacherOrderByCreatedAtAsc(teacher.getId());
        for (Submission sub : teacherSubmissions) {
            if (sub.getStudent() == null) continue;
            StudentAccumulator acc = map.get(sub.getStudent().getId());
            if (acc == null) continue;
            if (classId != null) {
                UUID subClassId = sub.getAssignment() != null && sub.getAssignment().getClassroom() != null
                        ? sub.getAssignment().getClassroom().getClassId()
                        : null;
                if (subClassId != null && !subClassId.equals(classId)) {
                    continue;
                }
            }
            acc.submissionCount++;
            if (acc.lastActiveAt == null || (sub.getCreatedAt() != null && sub.getCreatedAt().isAfter(acc.lastActiveAt))) {
                acc.lastActiveAt = sub.getCreatedAt();
            }
            if (PENDING_REVIEW_STATUSES.contains(sub.getStatus())) {
                acc.pendingReviewCount++;
            }
            if (FINALIZED_STATUSES.contains(sub.getStatus())) {
                acc.reviewedCount++;
                teacherDecisionRepository.findBySubmission_SubmissionId(sub.getSubmissionId()).ifPresent(dec -> {
                    int max = sub.getAssignment() != null && sub.getAssignment().getMaxScore() != null && sub.getAssignment().getMaxScore() > 0
                            ? sub.getAssignment().getMaxScore() : 10;
                    acc.totalScorePct += (dec.getFinalScore() * 100.0) / max;
                    acc.scoredCount++;
                });
            }
        }

        String query = q == null ? "" : q.trim().toLowerCase(Locale.ROOT);
        return map.values().stream()
                .map(StudentAccumulator::toDto)
                .filter(dto -> query.isEmpty()
                        || (dto.getDisplayName() != null && dto.getDisplayName().toLowerCase(Locale.ROOT).contains(query))
                        || (dto.getEmail() != null && dto.getEmail().toLowerCase(Locale.ROOT).contains(query)))
                .sorted(Comparator.comparing(TeacherStudentSummaryDto::getDisplayName, Comparator.nullsLast(String::compareToIgnoreCase)))
                .toList();
    }

    @Transactional(readOnly = true)
    public TeacherStudentProfileDto getTeacherStudentProfile(String email, UUID studentId) {
        Teacher teacher = requireTeacher(email);
        List<Classroom> teacherClasses = classroomRepository.findByTeacher_IdOrderByCreatedAtDesc(teacher.getId());
        List<Classroom> enrolledClasses = teacherClasses.stream()
                .filter(c -> c.getStudents().stream().anyMatch(s -> s.getId().equals(studentId)))
                .toList();
        if (enrolledClasses.isEmpty()) {
            throw new ApiException("FORBIDDEN", "Học sinh này không thuộc lớp học bạn phụ trách.", HttpStatus.FORBIDDEN);
        }
        Student student = studentRepository.findById(studentId)
                .orElseThrow(() -> new ApiException("NOT_FOUND", "Không tìm thấy học sinh.", HttpStatus.NOT_FOUND));

        Set<UUID> ownedClassIds = new HashSet<>();
        for (Classroom c : enrolledClasses) ownedClassIds.add(c.getClassId());

        List<Submission> allTeacherSubs = submissionRepository.findAllOwnedByTeacherOrderByCreatedAtAsc(teacher.getId()).stream()
                .filter(s -> s.getStudent() != null && s.getStudent().getId().equals(studentId))
                .sorted(Comparator.comparing(Submission::getCreatedAt).reversed())
                .toList();

        List<StudentSubmissionRowDto> subDtos = new ArrayList<>();
        Map<String, Integer> errorCounts = new LinkedHashMap<>();
        double sumPct = 0.0;
        int scored = 0;
        int finalized = 0;
        int pending = 0;
        Instant lastActive = null;

        for (Submission sub : allTeacherSubs) {
            if (lastActive == null || (sub.getCreatedAt() != null && sub.getCreatedAt().isAfter(lastActive))) {
                lastActive = sub.getCreatedAt();
            }
            if (PENDING_REVIEW_STATUSES.contains(sub.getStatus())) pending++;
            if (FINALIZED_STATUSES.contains(sub.getStatus())) finalized++;

            var row = new StudentSubmissionRowDto();
            row.setSubmissionId(sub.getSubmissionId());
            row.setBatchId(sub.getBatchId());
            row.setAssignmentId(sub.getAssignmentId());
            row.setAssignmentTitle(sub.getAssignment() != null ? sub.getAssignment().getTitle() : null);
            row.setClassId(sub.getAssignment() != null && sub.getAssignment().getClassroom() != null
                    ? sub.getAssignment().getClassroom().getClassId() : null);
            row.setClassName(sub.getAssignment() != null && sub.getAssignment().getClassroom() != null
                    ? sub.getAssignment().getClassroom().getName() : null);
            row.setStatus(sub.getStatus());
            int maxScore = sub.getAssignment() != null && sub.getAssignment().getMaxScore() != null && sub.getAssignment().getMaxScore() > 0
                    ? sub.getAssignment().getMaxScore() : 10;
            row.setMaxScore(maxScore);
            row.setCreatedAt(sub.getCreatedAt());

            var decOpt = teacherDecisionRepository.findBySubmission_SubmissionId(sub.getSubmissionId());
            if (decOpt.isPresent()) {
                row.setFinalScore(decOpt.get().getFinalScore());
                row.setTeacherReason(decOpt.get().getReason());
                sumPct += (decOpt.get().getFinalScore() * 100.0) / maxScore;
                scored++;
            }

            analysisResultRepository.findBySubmission_SubmissionId(sub.getSubmissionId()).ifPresent(ar -> {
                if (ar.getRecognizedExercise() != null && ar.getRecognizedExercise().get("expression") instanceof String expr) {
                    row.setRecognizedText(expr);
                }
                if (ar.getGradeProposal() != null && ar.getGradeProposal().get("suggestedScore") instanceof Number num) {
                    row.setSuggestedScore(num.intValue());
                }
                if (ar.getEvidence() != null && ar.getEvidence().get("items") instanceof List<?> items) {
                    for (Object obj : items) {
                        if (obj instanceof Map<?, ?> m && m.get("description") instanceof String desc && !desc.isBlank()) {
                            errorCounts.merge(desc.trim(), 1, Integer::sum);
                        }
                    }
                }
            });
            subDtos.add(row);
        }

        List<StudentQuizAttemptRowDto> quizAttempts = teacherQuizAttemptRepository.findByStudent_IdOrderBySubmittedAtDesc(studentId).stream()
                .filter(a -> a.getQuiz().getTeacher().getId().equals(teacher.getId()))
                .map(a -> {
                    var dto = new StudentQuizAttemptRowDto();
                    dto.setAttemptId(a.getAttemptId());
                    dto.setQuizId(a.getQuiz().getQuizId());
                    dto.setQuizTitle(a.getQuiz().getTitle());
                    dto.setScore(a.getScore());
                    dto.setMaxScore(a.getMaxScore());
                    dto.setCorrectCount(a.getCorrectCount());
                    dto.setTotalQuestions(a.getTotalQuestions());
                    dto.setSubmittedAt(a.getSubmittedAt());
                    return dto;
                })
                .toList();

        List<StudentErrorCountDto> commonErrors = errorCounts.entrySet().stream()
                .sorted(Map.Entry.<String, Integer>comparingByValue().reversed())
                .limit(8)
                .map(e -> {
                    var d = new StudentErrorCountDto();
                    d.setLabel(e.getKey());
                    d.setCount(e.getValue());
                    return d;
                })
                .toList();

        List<TeacherNoteDto> notes = studentNoteRepository.findByTeacher_IdAndStudent_IdOrderByCreatedAtDesc(teacher.getId(), studentId).stream()
                .map(n -> {
                    var d = new TeacherNoteDto();
                    d.setNoteId(n.getNoteId());
                    d.setClassId(n.getClassroom() != null ? n.getClassroom().getClassId() : null);
                    d.setContent(n.getContent());
                    d.setCreatedAt(n.getCreatedAt());
                    return d;
                })
                .toList();

        var profile = new TeacherStudentProfileDto();
        profile.setStudentId(student.getId());
        profile.setDisplayName(student.getDisplayName());
        profile.setEmail(student.getEmail());
        profile.setGradeLevel(student.getGradeLevel());
        profile.setActive(Boolean.TRUE.equals(student.getActive()));
        profile.setClasses(enrolledClasses.stream().map(c -> {
            var ref = new StudentClassRef();
            ref.setClassId(c.getClassId());
            ref.setClassName(c.getName());
            ref.setGradeLevel(c.getGradeLevel());
            return ref;
        }).toList());
        profile.setSubmissionCount(allTeacherSubs.size());
        profile.setReviewedCount(finalized);
        profile.setPendingReviewCount(pending);
        profile.setAverageScorePercent(scored > 0 ? Math.round((sumPct / scored) * 10.0) / 10.0 : null);
        profile.setQuizAttemptCount(quizAttempts.size());
        profile.setLastActiveAt(lastActive);
        profile.setSubmissions(subDtos);
        profile.setQuizAttempts(quizAttempts);
        profile.setCommonErrors(commonErrors);
        profile.setNotes(notes);
        return profile;
    }

    @Transactional
    public TeacherNoteDto addStudentNote(String email, UUID studentId, CreateStudentNoteRequest req) {
        Teacher teacher = requireTeacher(email);
        boolean teachesStudent = classroomRepository.findByTeacher_Id(teacher.getId()).stream()
                .anyMatch(c -> c.getStudents().stream().anyMatch(s -> s.getId().equals(studentId)));
        if (!teachesStudent) {
            throw new ApiException("FORBIDDEN", "Học sinh này không thuộc lớp học bạn phụ trách.", HttpStatus.FORBIDDEN);
        }
        Student student = studentRepository.findById(studentId)
                .orElseThrow(() -> new ApiException("NOT_FOUND", "Không tìm thấy học sinh.", HttpStatus.NOT_FOUND));
        Classroom classroom = null;
        if (req.getClassId() != null) {
            classroom = requireOwnedClassroom(teacher, req.getClassId());
        }
        TeacherStudentNote note = new TeacherStudentNote();
        note.setTeacher(teacher);
        note.setStudent(student);
        note.setClassroom(classroom);
        note.setContent(req.getContent().trim());
        TeacherStudentNote saved = studentNoteRepository.save(note);

        var dto = new TeacherNoteDto();
        dto.setNoteId(saved.getNoteId());
        dto.setClassId(classroom != null ? classroom.getClassId() : null);
        dto.setContent(saved.getContent());
        dto.setCreatedAt(saved.getCreatedAt());
        return dto;
    }

    @Transactional
    public void deleteStudentNote(String email, UUID studentId, UUID noteId) {
        Teacher teacher = requireTeacher(email);
        TeacherStudentNote note = studentNoteRepository.findById(noteId)
                .orElseThrow(() -> new ApiException("NOT_FOUND", "Không tìm thấy ghi chú.", HttpStatus.NOT_FOUND));
        if (!note.getTeacher().getId().equals(teacher.getId()) || !note.getStudent().getId().equals(studentId)) {
            throw new ApiException("FORBIDDEN", "Bạn không có quyền xóa ghi chú này.", HttpStatus.FORBIDDEN);
        }
        studentNoteRepository.delete(note);
    }

    @Transactional
    public StudentJoinResponse studentRequestJoin(String studentEmail, String joinCode, String note) {
        Student student = studentRepository.findByEmail(studentEmail)
                .orElseThrow(() -> new ApiException("NOT_FOUND", "Không tìm thấy học sinh.", HttpStatus.NOT_FOUND));
        if (joinCode == null || joinCode.isBlank()) {
            throw new ApiException("VALIDATION_ERROR", "Vui lòng nhập mã tham gia lớp.", HttpStatus.BAD_REQUEST);
        }
        Classroom classroom = classroomRepository.findByJoinCodeIgnoreCase(joinCode.trim())
                .orElseThrow(() -> new ApiException("NOT_FOUND", "Mã lớp học không tồn tại.", HttpStatus.NOT_FOUND));
        if (classroom.isArchived() || !classroom.isJoinCodeEnabled()) {
            throw new ApiException("JOIN_CODE_DISABLED", "Mã lớp học hiện không nhận yêu cầu tham gia.", HttpStatus.CONFLICT);
        }
        if (classroom.getStudents().stream().anyMatch(s -> s.getId().equals(student.getId()))) {
            throw new ApiException("ALREADY_JOINED", "Em đã tham gia lớp học này rồi.", HttpStatus.CONFLICT);
        }
        Optional<ClassroomJoinRequest> existing = joinRequestRepository
                .findFirstByClassroom_ClassIdAndStudent_IdAndStatus(classroom.getClassId(), student.getId(), "PENDING");
        ClassroomJoinRequest saved;
        if (existing.isPresent()) {
            saved = existing.get();
        } else {
            ClassroomJoinRequest req = new ClassroomJoinRequest();
            req.setClassroom(classroom);
            req.setStudent(student);
            req.setStatus("PENDING");
            req.setNote(note != null && !note.isBlank() ? note.trim() : null);
            saved = joinRequestRepository.save(req);

            TeacherNotification notif = new TeacherNotification();
            notif.setTeacherId(classroom.getTeacher().getId());
            notif.setType("JOIN_REQUEST");
            notif.setTitle("Yêu cầu tham gia lớp " + classroom.getName());
            notif.setBody((student.getDisplayName() != null ? student.getDisplayName() : student.getEmail())
                    + " vừa gửi yêu cầu vào lớp " + classroom.getName() + ".");
            notif.setLinkPath("/classes/" + classroom.getClassId());
            notif.setReferenceId(saved.getRequestId());
            notificationRepository.save(notif);
        }

        var res = new StudentJoinResponse();
        res.setRequestId(saved.getRequestId());
        res.setClassId(classroom.getClassId());
        res.setClassName(classroom.getName());
        res.setGradeLevel(classroom.getGradeLevel());
        res.setStatus(saved.getStatus());
        res.setCreatedAt(saved.getCreatedAt());
        return res;
    }

    @Transactional(readOnly = true)
    public StudentClassesSummaryDto getStudentClasses(String studentEmail) {
        Student student = studentRepository.findByEmail(studentEmail)
                .orElseThrow(() -> new ApiException("NOT_FOUND", "Không tìm thấy học sinh.", HttpStatus.NOT_FOUND));
        List<Classroom> joined = classroomRepository.findByStudents_Id(student.getId()).stream()
                .filter(c -> !c.isArchived())
                .toList();
        List<UUID> classIds = joined.stream().map(Classroom::getClassId).toList();

        var res = new StudentClassesSummaryDto();
        res.setClasses(joined.stream().map(c -> {
            var dto = new StudentJoinedClassDto();
            dto.setClassId(c.getClassId());
            dto.setName(c.getName());
            dto.setGradeLevel(c.getGradeLevel());
            dto.setAcademicYear(c.getAcademicYear());
            dto.setTeacherName(c.getTeacher().getDisplayName() != null ? c.getTeacher().getDisplayName() : c.getTeacher().getEmail());
            return dto;
        }).toList());
        res.setJoinRequests(joinRequestRepository.findByStudent_IdOrderByCreatedAtDesc(student.getId()).stream().map(r -> {
            var dto = new StudentJoinResponse();
            dto.setRequestId(r.getRequestId());
            dto.setClassId(r.getClassroom().getClassId());
            dto.setClassName(r.getClassroom().getName());
            dto.setGradeLevel(r.getClassroom().getGradeLevel());
            dto.setStatus(r.getStatus());
            dto.setCreatedAt(r.getCreatedAt());
            return dto;
        }).toList());
        res.setAnnouncements(classIds.isEmpty() ? List.of() : announcementRepository.findByClassroom_ClassIdInOrderByCreatedAtDesc(classIds).stream()
                .limit(20)
                .map(a -> {
                    var dto = new StudentAnnouncementDto();
                    dto.setAnnouncementId(a.getAnnouncementId());
                    dto.setClassId(a.getClassroom().getClassId());
                    dto.setClassName(a.getClassroom().getName());
                    dto.setTeacherName(a.getTeacher().getDisplayName() != null ? a.getTeacher().getDisplayName() : "Giáo viên");
                    dto.setTitle(a.getTitle());
                    dto.setContent(a.getContent());
                    dto.setCreatedAt(a.getCreatedAt());
                    return dto;
                }).toList());
        return res;
    }

    public ClassroomResponse toClassroomResponse(Classroom c) {
        ClassroomResponse res = new ClassroomResponse();
        res.setClassId(c.getClassId());
        res.setName(c.getName());
        res.setGradeLevel(c.getGradeLevel());
        res.setAcademicYear(c.getAcademicYear());
        res.setDescription(c.getDescription());
        res.setJoinCode(c.getJoinCode());
        res.setJoinCodeEnabled(c.isJoinCodeEnabled());
        res.setArchived(c.isArchived());
        res.setCreatedAt(c.getCreatedAt());
        res.setArchivedAt(c.getArchivedAt());
        res.setPendingJoinRequestsCount(joinRequestRepository
                .findByClassroom_ClassIdAndStatusOrderByCreatedAtDesc(c.getClassId(), "PENDING").size());
        List<UserResponse> students = c.getStudents().stream()
                .sorted(Comparator.comparing(Student::getDisplayName, Comparator.nullsLast(String::compareToIgnoreCase)))
                .map(s -> {
                    UserResponse ur = new UserResponse();
                    ur.setUserId(s.getId());
                    ur.setEmail(s.getEmail());
                    ur.setDisplayName(s.getDisplayName());
                    ur.setRole(s.getRole());
                    ur.setGradeLevel(s.getGradeLevel());
                    ur.setActive(s.getActive());
                    return ur;
                }).toList();
        res.setStudents(students);
        res.setStudentCount(students.size());
        return res;
    }

    private JoinRequestDto toJoinRequestDto(ClassroomJoinRequest r) {
        var dto = new JoinRequestDto();
        dto.setRequestId(r.getRequestId());
        dto.setClassId(r.getClassroom().getClassId());
        dto.setStudentId(r.getStudent().getId());
        dto.setStudentName(r.getStudent().getDisplayName());
        dto.setStudentEmail(r.getStudent().getEmail());
        dto.setGradeLevel(r.getStudent().getGradeLevel());
        dto.setStatus(r.getStatus());
        dto.setNote(r.getNote());
        dto.setCreatedAt(r.getCreatedAt());
        dto.setReviewedAt(r.getReviewedAt());
        return dto;
    }

    private String generateUniqueJoinCode() {
        for (int attempt = 0; attempt < 25; attempt++) {
            StringBuilder sb = new StringBuilder(6);
            for (int i = 0; i < 6; i++) {
                sb.append(JOIN_CODE_ALPHABET.charAt(RANDOM.nextInt(JOIN_CODE_ALPHABET.length())));
            }
            String candidate = sb.toString();
            if (!classroomRepository.existsByJoinCodeIgnoreCase(candidate)) {
                return candidate;
            }
        }
        return "MV" + UUID.randomUUID().toString().substring(0, 6).toUpperCase(Locale.ROOT);
    }

    private static String defaultAcademicYear() {
        int year = java.time.LocalDate.now().getYear();
        int month = java.time.LocalDate.now().getMonthValue();
        int start = month >= 8 ? year : year - 1;
        return start + "-" + (start + 1);
    }

    private static List<String> parseCsvLine(String line, char delimiter) {
        List<String> out = new ArrayList<>();
        StringBuilder current = new StringBuilder();
        boolean inQuotes = false;
        for (int i = 0; i < line.length(); i++) {
            char ch = line.charAt(i);
            if (ch == '"') {
                if (inQuotes && i + 1 < line.length() && line.charAt(i + 1) == '"') {
                    current.append('"');
                    i++;
                } else {
                    inQuotes = !inQuotes;
                }
            } else if (ch == delimiter && !inQuotes) {
                out.add(current.toString().trim());
                current.setLength(0);
            } else {
                current.append(ch);
            }
        }
        out.add(current.toString().trim());
        return out;
    }

    private void recordAudit(User actor, String eventType, Map<String, Object> metadata) {
        AuditEvent audit = new AuditEvent();
        audit.setUser(actor);
        audit.setEventType(eventType);
        audit.setMetadata(metadata);
        auditEventRepository.save(audit);
    }

    private static class StudentAccumulator {
        final Student student;
        final List<StudentClassRef> classes = new ArrayList<>();
        int submissionCount;
        int reviewedCount;
        int pendingReviewCount;
        double totalScorePct;
        int scoredCount;
        Instant lastActiveAt;

        StudentAccumulator(Student student) {
            this.student = student;
        }

        TeacherStudentSummaryDto toDto() {
            var dto = new TeacherStudentSummaryDto();
            dto.setStudentId(student.getId());
            dto.setDisplayName(student.getDisplayName());
            dto.setEmail(student.getEmail());
            dto.setGradeLevel(student.getGradeLevel());
            dto.setActive(Boolean.TRUE.equals(student.getActive()));
            dto.setClasses(classes);
            dto.setSubmissionCount(submissionCount);
            dto.setReviewedCount(reviewedCount);
            dto.setPendingReviewCount(pendingReviewCount);
            dto.setAverageScorePercent(scoredCount > 0 ? Math.round((totalScorePct / scoredCount) * 10.0) / 10.0 : null);
            dto.setLastActiveAt(lastActiveAt);
            return dto;
        }
    }

    @Data
    public static class CreateTeacherClassRequest {
        @NotBlank(message = "Tên lớp là bắt buộc.")
        @Size(max = 100, message = "Tên lớp tối đa 100 ký tự.")
        private String name;

        @NotNull(message = "Khối lớp là bắt buộc.")
        @Min(value = 1, message = "Khối lớp từ 1 đến 5.")
        @Max(value = 5, message = "Khối lớp từ 1 đến 5.")
        private Integer gradeLevel;

        @Size(max = 32)
        private String academicYear;

        @Size(max = 500)
        private String description;
    }

    @Data
    public static class UpdateTeacherClassRequest {
        @Size(max = 100)
        private String name;
        @Min(1)
        @Max(5)
        private Integer gradeLevel;
        @Size(max = 32)
        private String academicYear;
        @Size(max = 500)
        private String description;
        private Boolean joinCodeEnabled;
    }

    @Data
    public static class AddStudentToClassRequest {
        private UUID studentId;
        private String email;
    }

    @Data
    public static class ImportStudentsRequest {
        @NotBlank(message = "Nội dung danh sách không được để trống.")
        private String csvText;
        private boolean dryRun = true;
    }

    @Data
    public static class ImportRowDto {
        private int rowNumber;
        private UUID studentId;
        private String email;
        private String displayName;
        private String status;
        private String message;
    }

    @Data
    public static class ImportStudentsResult {
        private boolean dryRun;
        private int totalRows;
        private int readyCount;
        private int skippedCount;
        private int errorCount;
        private int committedCount;
        private List<ImportRowDto> rows;
    }

    @Data
    public static class JoinRequestDto {
        private UUID requestId;
        private UUID classId;
        private UUID studentId;
        private String studentName;
        private String studentEmail;
        private Integer gradeLevel;
        private String status;
        private String note;
        private Instant createdAt;
        private Instant reviewedAt;
    }

    @Data
    public static class TransferStudentRequest {
        @NotNull(message = "Vui lòng chọn lớp đích.")
        private UUID targetClassId;
    }

    @Data
    public static class StudentClassRef {
        private UUID classId;
        private String className;
        private Integer gradeLevel;
    }

    @Data
    public static class TeacherStudentSummaryDto {
        private UUID studentId;
        private String displayName;
        private String email;
        private Integer gradeLevel;
        private boolean active;
        private List<StudentClassRef> classes;
        private int submissionCount;
        private int reviewedCount;
        private int pendingReviewCount;
        private Double averageScorePercent;
        private Instant lastActiveAt;
    }

    @Data
    public static class StudentSubmissionRowDto {
        private UUID submissionId;
        private UUID batchId;
        private UUID assignmentId;
        private String assignmentTitle;
        private UUID classId;
        private String className;
        private String status;
        private String recognizedText;
        private Integer suggestedScore;
        private Integer finalScore;
        private Integer maxScore;
        private String teacherReason;
        private Instant createdAt;
    }

    @Data
    public static class StudentQuizAttemptRowDto {
        private UUID attemptId;
        private UUID quizId;
        private String quizTitle;
        private int score;
        private int maxScore;
        private int correctCount;
        private int totalQuestions;
        private Instant submittedAt;
    }

    @Data
    public static class StudentErrorCountDto {
        private String label;
        private int count;
    }

    @Data
    public static class TeacherNoteDto {
        private UUID noteId;
        private UUID classId;
        private String content;
        private Instant createdAt;
    }

    @Data
    public static class CreateStudentNoteRequest {
        private UUID classId;
        @NotBlank(message = "Nội dung ghi chú không được để trống.")
        @Size(max = 1000, message = "Ghi chú tối đa 1000 ký tự.")
        private String content;
    }

    @Data
    public static class TeacherStudentProfileDto {
        private UUID studentId;
        private String displayName;
        private String email;
        private Integer gradeLevel;
        private boolean active;
        private List<StudentClassRef> classes;
        private int submissionCount;
        private int reviewedCount;
        private int pendingReviewCount;
        private Double averageScorePercent;
        private int quizAttemptCount;
        private Instant lastActiveAt;
        private List<StudentSubmissionRowDto> submissions;
        private List<StudentQuizAttemptRowDto> quizAttempts;
        private List<StudentErrorCountDto> commonErrors;
        private List<TeacherNoteDto> notes;
    }

    @Data
    public static class StudentJoinRequestBody {
        @NotBlank(message = "Vui lòng nhập mã tham gia lớp.")
        private String joinCode;
        @Size(max = 300)
        private String note;
    }

    @Data
    public static class StudentJoinResponse {
        private UUID requestId;
        private UUID classId;
        private String className;
        private Integer gradeLevel;
        private String status;
        private Instant createdAt;
    }

    @Data
    public static class StudentJoinedClassDto {
        private UUID classId;
        private String name;
        private Integer gradeLevel;
        private String academicYear;
        private String teacherName;
    }

    @Data
    public static class StudentAnnouncementDto {
        private UUID announcementId;
        private UUID classId;
        private String className;
        private String teacherName;
        private String title;
        private String content;
        private Instant createdAt;
    }

    @Data
    public static class StudentClassesSummaryDto {
        private List<StudentJoinedClassDto> classes;
        private List<StudentJoinResponse> joinRequests;
        private List<StudentAnnouncementDto> announcements;
    }
}
