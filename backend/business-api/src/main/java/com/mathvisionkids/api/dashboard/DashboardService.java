package com.mathvisionkids.api.dashboard;

import com.mathvisionkids.api.assignment.AssignmentRepository;
import com.mathvisionkids.api.batch.BatchRepository;
import com.mathvisionkids.api.batch.BatchResponse;
import com.mathvisionkids.api.classroom.Classroom;
import com.mathvisionkids.api.classroom.ClassroomRepository;
import com.mathvisionkids.api.common.ApiException;
import com.mathvisionkids.api.submission.SubmissionRepository;
import com.mathvisionkids.api.teacherquiz.TeacherQuizRepository;
import com.mathvisionkids.api.user.Teacher;
import com.mathvisionkids.api.user.TeacherRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.*;

@Service
public class DashboardService {

    private static final ZoneId SCHOOL_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final DateTimeFormatter LABEL_FORMAT = DateTimeFormatter.ofPattern("dd/MM");
    private static final Set<String> PENDING_REVIEW_STATUSES = Set.of(
            "REVIEW_REQUIRED", "NEEDS_CONFIRMATION", "NEEDS_RETAKE", "PROPOSED_GRADE", "FEEDBACK_READY"
    );
    private static final Set<String> FINALIZED_STATUSES = Set.of("TEACHER_APPROVED", "TEACHER_OVERRIDDEN");

    private final TeacherRepository teacherRepository;
    private final BatchRepository batchRepository;
    private final ClassroomRepository classroomRepository;
    private final AssignmentRepository assignmentRepository;
    private final SubmissionRepository submissionRepository;
    private final TeacherQuizRepository teacherQuizRepository;

    public DashboardService(TeacherRepository teacherRepository,
                            BatchRepository batchRepository,
                            ClassroomRepository classroomRepository,
                            AssignmentRepository assignmentRepository,
                            SubmissionRepository submissionRepository,
                            TeacherQuizRepository teacherQuizRepository) {
        this.teacherRepository = teacherRepository;
        this.batchRepository = batchRepository;
        this.classroomRepository = classroomRepository;
        this.assignmentRepository = assignmentRepository;
        this.submissionRepository = submissionRepository;
        this.teacherQuizRepository = teacherQuizRepository;
    }

    @Transactional(readOnly = true)
    public DashboardResponse getDashboard(String teacherEmail) {
        return getDashboard(teacherEmail, Instant.now());
    }

    DashboardResponse getDashboard(String teacherEmail, Instant now) {
        Teacher teacher = teacherRepository.findByEmail(teacherEmail)
                .orElseThrow(() -> new ApiException("NOT_FOUND", "Teacher not found", HttpStatus.NOT_FOUND));

        LocalDate today = LocalDate.ofInstant(now, SCHOOL_ZONE);
        Instant todayStart = today.atStartOfDay(SCHOOL_ZONE).toInstant();
        Instant tomorrowStart = today.plusDays(1).atStartOfDay(SCHOOL_ZONE).toInstant();

        var response = new DashboardResponse();
        populateBatchAggregates(response, teacher.getId(), null, todayStart, tomorrowStart);
        return response;
    }

    @Transactional(readOnly = true)
    public DashboardResponse getDashboard(String teacherEmail, UUID classId, String rawRange) {
        return getDashboard(teacherEmail, classId, rawRange, Instant.now());
    }

    DashboardResponse getDashboard(String teacherEmail, UUID classId, String rawRange, Instant now) {
        Teacher teacher = teacherRepository.findByEmail(teacherEmail)
                .orElseThrow(() -> new ApiException("NOT_FOUND", "Teacher not found", HttpStatus.NOT_FOUND));

        String range = normalizeRange(rawRange);
        if (classId != null) {
            Classroom classroom = classroomRepository.findById(classId)
                    .orElseThrow(() -> new ApiException("NOT_FOUND", "Không tìm thấy lớp học.", HttpStatus.NOT_FOUND));
            if (!classroom.getTeacher().getId().equals(teacher.getId())) {
                throw new ApiException("FORBIDDEN", "Bạn không có quyền xem dữ liệu lớp học này.", HttpStatus.FORBIDDEN);
            }
        }

        LocalDate today = LocalDate.ofInstant(now, SCHOOL_ZONE);
        Instant todayStart = today.atStartOfDay(SCHOOL_ZONE).toInstant();
        Instant tomorrowStart = today.plusDays(1).atStartOfDay(SCHOOL_ZONE).toInstant();
        int days = switch (range) {
            case "7d" -> 7;
            case "30d" -> 30;
            default -> 1;
        };
        LocalDate rangeStartDay = today.minusDays(days - 1L);
        Instant rangeStart = rangeStartDay.atStartOfDay(SCHOOL_ZONE).toInstant();

        var response = new DashboardResponse();
        response.setRange(range);
        response.setClassId(classId);

        populateBatchAggregates(response, teacher.getId(), classId, todayStart, tomorrowStart);

        long totalClasses = classId != null ? 1L : classroomRepository.countByTeacher_IdAndArchivedFalse(teacher.getId());
        long totalStudents = classroomRepository.countAssignedStudents(teacher.getId(), classId);
        var openAssignments = assignmentRepository.findOpenAssignmentsForDashboard(teacher.getId(), classId);
        var activityRows = submissionRepository.findTeacherDashboardActivity(teacher.getId(), classId, rangeStart, tomorrowStart);

        Set<UUID> activeStudentIds = new HashSet<>();
        Map<LocalDate, int[]> dailyCounts = new LinkedHashMap<>();
        for (int i = 0; i < days; i++) {
            dailyCounts.put(rangeStartDay.plusDays(i), new int[]{0, 0});
        }

        Map<String, Integer> errorCounts = new LinkedHashMap<>();
        Map<UUID, AttentionAccumulator> attentionMap = new LinkedHashMap<>();
        List<DashboardResponse.PendingReviewSummary> pendingReviewItems = new ArrayList<>();

        for (var row : activityRows) {
            if (row.getStudentId() != null) {
                activeStudentIds.add(row.getStudentId());
            }
            if (row.getCreatedAt() != null) {
                LocalDate day = LocalDate.ofInstant(row.getCreatedAt(), SCHOOL_ZONE);
                int[] bucket = dailyCounts.get(day);
                if (bucket != null) {
                    bucket[0] += 1;
                    if (FINALIZED_STATUSES.contains(row.getStatus())) {
                        bucket[1] += 1;
                    }
                }
            }

            if (PENDING_REVIEW_STATUSES.contains(row.getStatus()) && pendingReviewItems.size() < 10) {
                var item = new DashboardResponse.PendingReviewSummary();
                item.setSubmissionId(row.getSubmissionId());
                item.setBatchId(row.getBatchId());
                item.setStudentName(row.getStudentName() != null ? row.getStudentName() : "Học sinh trong lớp");
                item.setClassName(row.getClassName());
                item.setAssignmentTitle(row.getAssignmentTitle());
                item.setStatus(row.getStatus());
                item.setReason(extractReason(row));
                item.setCreatedAt(row.getCreatedAt() != null ? row.getCreatedAt().toString() : "");
                pendingReviewItems.add(item);
            }

            boolean invalidMath = isInvalidValidation(row.getValidation());
            boolean needsSupport = invalidMath || "NEEDS_RETAKE".equals(row.getStatus()) || "REVIEW_REQUIRED".equals(row.getStatus());
            if (invalidMath || "NEEDS_RETAKE".equals(row.getStatus())) {
                String errorLabel = extractErrorLabel(row);
                if (errorLabel != null) {
                    errorCounts.merge(errorLabel, 1, Integer::sum);
                }
            }

            if (needsSupport && row.getStudentId() != null) {
                var acc = attentionMap.computeIfAbsent(row.getStudentId(), id -> new AttentionAccumulator(
                        id,
                        row.getStudentName() != null ? row.getStudentName() : "Học sinh",
                        row.getClassId(),
                        row.getClassName(),
                        extractErrorLabel(row) != null ? extractErrorLabel(row) : extractReason(row),
                        row.getSubmissionId()
                ));
                acc.flaggedCount++;
            }
        }

        List<DashboardResponse.DailyActivityPoint> dailyActivity = activityRows.isEmpty()
                ? List.of()
                : dailyCounts.entrySet().stream().map(entry -> {
                    var p = new DashboardResponse.DailyActivityPoint();
                    p.setDate(entry.getKey().toString());
                    p.setLabel(entry.getKey().format(LABEL_FORMAT));
                    p.setSubmissions(entry.getValue()[0]);
                    p.setReviewed(entry.getValue()[1]);
                    return p;
                }).toList();

        List<DashboardResponse.CommonErrorSummary> commonErrors = errorCounts.entrySet().stream()
                .sorted(Map.Entry.<String, Integer>comparingByValue().reversed())
                .limit(5)
                .map(entry -> {
                    var e = new DashboardResponse.CommonErrorSummary();
                    e.setCode(Integer.toHexString(entry.getKey().hashCode()));
                    e.setLabel(entry.getKey());
                    e.setCount(entry.getValue());
                    return e;
                })
                .toList();

        List<DashboardResponse.AttentionStudentSummary> attentionStudents = attentionMap.values().stream()
                .sorted(Comparator.comparingInt((AttentionAccumulator a) -> a.flaggedCount).reversed())
                .limit(8)
                .map(AttentionAccumulator::toDto)
                .toList();

        List<DashboardResponse.OpenAssignmentSummary> openAssignmentDtos = openAssignments.stream()
                .limit(6)
                .map(a -> {
                    var dto = new DashboardResponse.OpenAssignmentSummary();
                    dto.setAssignmentId(a.getAssignmentId());
                    dto.setClassId(a.getClassId());
                    dto.setClassName(a.getClassName());
                    dto.setTitle(a.getTitle());
                    dto.setOperationType(a.getOperationType());
                    dto.setSubmissionCount(Math.toIntExact(a.getSubmissionCount()));
                    dto.setCreatedAt(a.getCreatedAt() != null ? a.getCreatedAt().toString() : "");
                    return dto;
                })
                .toList();

        List<DashboardResponse.OpenQuizSummary> openQuizDtos = teacherQuizRepository
                .findByTeacher_IdAndStatusAndDeletedAtIsNullOrderByUpdatedAtDesc(teacher.getId(), "OPEN")
                .stream()
                .filter(q -> classId == null || (q.getClassroom() != null && q.getClassroom().getClassId().equals(classId)))
                .limit(6)
                .map(q -> {
                    var dto = new DashboardResponse.OpenQuizSummary();
                    dto.setQuizId(q.getQuizId());
                    dto.setTitle(q.getTitle());
                    dto.setClassName(q.getClassroom() != null ? q.getClassroom().getName() : null);
                    dto.setStatus(q.getStatus());
                    return dto;
                })
                .toList();

        int pendingReviewTotal = response.getReviewRequiredCount();
        boolean hasAnyData = totalClasses > 0 || totalStudents > 0 || !openAssignments.isEmpty()
                || !openQuizDtos.isEmpty() || !activityRows.isEmpty() || !response.getRecentBatches().isEmpty();

        response.setTotalClasses(Math.toIntExact(totalClasses));
        response.setTotalStudents(Math.toIntExact(totalStudents));
        response.setActiveStudents(activeStudentIds.size());
        response.setPendingReview(pendingReviewTotal);
        response.setOpenAssignments(openAssignments.size());
        response.setNeedsAttentionCount(attentionMap.size());
        response.setHasAnyData(hasAnyData);
        response.setDailyActivity(dailyActivity);
        response.setCommonErrors(commonErrors);
        response.setAttentionStudents(attentionStudents);
        response.setPendingReviewItems(pendingReviewItems);
        response.setOpenAssignmentList(openAssignmentDtos);
        response.setOpenQuizList(openQuizDtos);
        response.setSupportedScope(buildSupportedScope());
        return response;
    }

    private void populateBatchAggregates(DashboardResponse response, UUID teacherId, UUID classId,
                                         Instant todayStart, Instant tomorrowStart) {
        long todayTotal = 0;
        long processedCount = 0;
        long reviewRequiredCount = 0;
        var recentBatches = new ArrayList<DashboardResponse.RecentBatchSummary>(10);
        var rows = classId == null
                ? batchRepository.findDashboardProgress(teacherId, todayStart, tomorrowStart)
                : batchRepository.findDashboardProgressForClass(teacherId, classId, todayStart, tomorrowStart);

        for (var batch : rows) {
            todayTotal += batch.getTodayCount();
            processedCount += batch.getFinalizedCount();
            reviewRequiredCount += batch.getPendingReviewCount();
            if (response.getNextReviewBatchId() == null && batch.getPendingReviewCount() > 0) {
                response.setNextReviewBatchId(batch.getBatchId());
            }
            if (recentBatches.size() < 10) {
                var summary = new DashboardResponse.RecentBatchSummary();
                summary.setBatchId(batch.getBatchId());
                summary.setAssignmentTitle(batch.getAssignmentTitle());
                summary.setStatus(BatchResponse.progressStatus(batch.getStoredStatus(), batch.getTotalCount(),
                        batch.getProcessedCount(), batch.getFailedCount()));
                summary.setTotalCount(Math.toIntExact(batch.getTotalCount()));
                summary.setProcessedCount(Math.toIntExact(batch.getProcessedCount()));
                summary.setReviewRequiredCount(Math.toIntExact(batch.getReviewRequiredCount()));
                summary.setPendingReviewCount(Math.toIntExact(batch.getPendingReviewCount()));
                summary.setCreatedAt(batch.getCreatedAt() != null ? batch.getCreatedAt().toString() : "");
                recentBatches.add(summary);
            }
        }
        response.setTodayTotal(Math.toIntExact(todayTotal));
        response.setProcessedCount(Math.toIntExact(processedCount));
        response.setReviewRequiredCount(Math.toIntExact(reviewRequiredCount));
        response.setRecentBatches(recentBatches);
    }

    private static String normalizeRange(String rawRange) {
        if (rawRange == null || rawRange.isBlank()) return "today";
        String normalized = rawRange.trim().toLowerCase(Locale.ROOT);
        if (!Set.of("today", "7d", "30d").contains(normalized)) {
            throw new ApiException("VALIDATION_ERROR", "Tham số range phải là today, 7d hoặc 30d.", HttpStatus.BAD_REQUEST);
        }
        return normalized;
    }

    private static boolean isInvalidValidation(Map<String, Object> validation) {
        if (validation == null) return false;
        Object isValid = validation.get("isValid");
        Object diagnosisState = validation.get("diagnosisState");
        return Boolean.FALSE.equals(isValid) || "INVALID".equals(diagnosisState);
    }

    private static String extractReason(SubmissionRepository.TeacherActivityRow row) {
        if ("NEEDS_RETAKE".equals(row.getStatus())) return "Ảnh cần chụp lại";
        if ("NEEDS_CONFIRMATION".equals(row.getStatus())) return "Chữ số chưa rõ — cần xem lại";
        if ("REVIEW_REQUIRED".equals(row.getStatus())) return "Cần giáo viên xem lại";
        if ("PROPOSED_GRADE".equals(row.getStatus()) || "FEEDBACK_READY".equals(row.getStatus())) return "Chờ giáo viên duyệt";
        return "Chờ kiểm tra";
    }

    @SuppressWarnings("unchecked")
    private static String extractErrorLabel(SubmissionRepository.TeacherActivityRow row) {
        var evidence = row.getEvidence();
        if (evidence != null) {
            Object itemsObj = evidence.get("items");
            if (itemsObj instanceof List<?> items && !items.isEmpty() && items.getFirst() instanceof Map<?, ?> first) {
                Object desc = first.get("description");
                if (desc instanceof String text && !text.isBlank()) {
                    return text.trim();
                }
            }
            Object rule = evidence.get("rule");
            if (rule instanceof String text && !text.isBlank()) {
                return text.trim();
            }
        }
        if ("NEEDS_RETAKE".equals(row.getStatus())) return "Ảnh mờ hoặc thiếu nét";
        if ("REVIEW_REQUIRED".equals(row.getStatus())) return "Cần đối chiếu nhận dạng";
        return null;
    }

    private static DashboardResponse.SupportedScopeInfo buildSupportedScope() {
        var scope = new DashboardResponse.SupportedScopeInfo();
        scope.setOperations(List.of("ADDITION", "SUBTRACTION"));
        scope.setMinDigits(1);
        scope.setMaxDigits(6);
        scope.setGradeLevels(List.of(1, 2, 3, 4, 5));
        scope.setAutoGradableSummary("Phép cộng và phép trừ đặt tính cột dọc, hai số tự nhiên 1–6 chữ số (có nhớ/mượn).");
        scope.setOutOfScopeSummary("Nhân, chia, phân số, số thập phân, hình học và toán lời văn trả về ngoài phạm vi chấm tự động.");
        scope.setFeedbackNotice("Kết quả của hệ thống là phản hồi học tập, không phải điểm chính thức. Giáo viên quyết định cuối cùng.");
        return scope;
    }

    private static final class AttentionAccumulator {
        final UUID studentId;
        final String studentName;
        final UUID classId;
        final String className;
        final String reason;
        final UUID latestSubmissionId;
        int flaggedCount = 0;

        AttentionAccumulator(UUID studentId, String studentName, UUID classId, String className, String reason, UUID latestSubmissionId) {
            this.studentId = studentId;
            this.studentName = studentName;
            this.classId = classId;
            this.className = className;
            this.reason = reason;
            this.latestSubmissionId = latestSubmissionId;
        }

        DashboardResponse.AttentionStudentSummary toDto() {
            var dto = new DashboardResponse.AttentionStudentSummary();
            dto.setStudentId(studentId);
            dto.setStudentName(studentName);
            dto.setClassId(classId);
            dto.setClassName(className);
            dto.setReason(reason);
            dto.setFlaggedCount(flaggedCount);
            dto.setLatestSubmissionId(latestSubmissionId);
            return dto;
        }
    }
}
