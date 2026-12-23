package com.mathvisionkids.api.report;

import com.mathvisionkids.api.analysis.AnalysisResultRepository;
import com.mathvisionkids.api.analysis.TeacherDecisionRepository;
import com.mathvisionkids.api.audit.AuditEvent;
import com.mathvisionkids.api.audit.AuditEventRepository;
import com.mathvisionkids.api.classroom.Classroom;
import com.mathvisionkids.api.classroom.ClassroomRepository;
import com.mathvisionkids.api.common.ApiException;
import com.mathvisionkids.api.submission.Submission;
import com.mathvisionkids.api.submission.SubmissionRepository;
import com.mathvisionkids.api.teacherquiz.TeacherQuizAttempt;
import com.mathvisionkids.api.teacherquiz.TeacherQuizAttemptRepository;
import com.mathvisionkids.api.teacherquiz.TeacherQuizRepository;
import com.mathvisionkids.api.user.Student;
import com.mathvisionkids.api.user.Teacher;
import com.mathvisionkids.api.user.TeacherRepository;
import lombok.Data;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.*;

@Service
public class TeacherReportService {

    private static final ZoneId SCHOOL_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final DateTimeFormatter LABEL_FMT = DateTimeFormatter.ofPattern("dd/MM");
    private static final Set<String> FINALIZED_STATUSES = Set.of("TEACHER_APPROVED", "TEACHER_OVERRIDDEN");

    private final TeacherRepository teacherRepository;
    private final ClassroomRepository classroomRepository;
    private final SubmissionRepository submissionRepository;
    private final AnalysisResultRepository analysisResultRepository;
    private final TeacherDecisionRepository teacherDecisionRepository;
    private final TeacherQuizRepository quizRepository;
    private final TeacherQuizAttemptRepository quizAttemptRepository;
    private final AuditEventRepository auditEventRepository;

    public TeacherReportService(TeacherRepository teacherRepository,
                                ClassroomRepository classroomRepository,
                                SubmissionRepository submissionRepository,
                                AnalysisResultRepository analysisResultRepository,
                                TeacherDecisionRepository teacherDecisionRepository,
                                TeacherQuizRepository quizRepository,
                                TeacherQuizAttemptRepository quizAttemptRepository,
                                AuditEventRepository auditEventRepository) {
        this.teacherRepository = teacherRepository;
        this.classroomRepository = classroomRepository;
        this.submissionRepository = submissionRepository;
        this.analysisResultRepository = analysisResultRepository;
        this.teacherDecisionRepository = teacherDecisionRepository;
        this.quizRepository = quizRepository;
        this.quizAttemptRepository = quizAttemptRepository;
        this.auditEventRepository = auditEventRepository;
    }

    private Teacher requireTeacher(String email) {
        return teacherRepository.findByEmail(email)
                .orElseThrow(() -> new ApiException("NOT_FOUND", "Không tìm thấy giáo viên.", HttpStatus.NOT_FOUND));
    }

    @Transactional(readOnly = true)
    public ReportsResponseDto getReports(String email, UUID classId, String rawRange) {
        Teacher teacher = requireTeacher(email);
        List<Classroom> allClasses = classroomRepository.findByTeacher_IdAndArchivedOrderByCreatedAtDesc(teacher.getId(), false);
        if (classId != null) {
            boolean owns = allClasses.stream().anyMatch(c -> c.getClassId().equals(classId))
                    || classroomRepository.findById(classId).map(c -> c.getTeacher().getId().equals(teacher.getId())).orElse(false);
            if (!owns) {
                throw new ApiException("FORBIDDEN", "Bạn không có quyền xem báo cáo lớp này.", HttpStatus.FORBIDDEN);
            }
        }

        int days = switch (rawRange == null ? "30d" : rawRange.trim().toLowerCase(Locale.ROOT)) {
            case "7d" -> 7;
            case "90d" -> 90;
            default -> 30;
        };
        Instant now = Instant.now();
        LocalDate today = LocalDate.ofInstant(now, SCHOOL_ZONE);
        LocalDate startDay = today.minusDays(days - 1L);
        Instant startInstant = startDay.atStartOfDay(SCHOOL_ZONE).toInstant();
        Instant endInstant = today.plusDays(1).atStartOfDay(SCHOOL_ZONE).toInstant();

        List<Submission> allSubs = submissionRepository.findOwnedByTeacherInRange(teacher.getId(), startInstant, endInstant).stream()
                .filter(s -> classId == null || Objects.equals(resolveClassId(s), classId))
                .toList();

        // 1. Progress over time
        Map<LocalDate, DailyBucket> dailyMap = new LinkedHashMap<>();
        for (int i = 0; i < days; i++) {
            dailyMap.put(startDay.plusDays(i), new DailyBucket());
        }

        // 2. Error breakdown
        Map<String, Integer> errorCounts = new LinkedHashMap<>();
        Map<UUID, StudentReportAcc> studentAccs = new LinkedHashMap<>();

        List<Classroom> scopedClasses = classId == null ? allClasses
                : allClasses.stream().filter(c -> c.getClassId().equals(classId)).toList();
        for (Classroom c : scopedClasses) {
            for (Student st : c.getStudents()) {
                studentAccs.computeIfAbsent(st.getId(), id -> new StudentReportAcc(st, c.getName()));
            }
        }

        double totalPctSum = 0.0;
        int totalScored = 0;
        int finalizedTotal = 0;

        for (Submission s : allSubs) {
            LocalDate day = LocalDate.ofInstant(s.getCreatedAt(), SCHOOL_ZONE);
            DailyBucket bucket = dailyMap.get(day);
            if (bucket != null) bucket.submissions++;

            if (FINALIZED_STATUSES.contains(s.getStatus())) {
                finalizedTotal++;
                if (bucket != null) bucket.reviewed++;
            }

            StudentReportAcc sAcc = s.getStudent() != null ? studentAccs.get(s.getStudent().getId()) : null;
            if (sAcc != null) {
                sAcc.submissions++;
                if (sAcc.lastSubmissionAt == null || s.getCreatedAt().isAfter(sAcc.lastSubmissionAt)) {
                    sAcc.lastSubmissionAt = s.getCreatedAt();
                }
            }

            String topicKey = resolveTopicKey(s);
            var decOpt = teacherDecisionRepository.findBySubmission_SubmissionId(s.getSubmissionId());
            int maxScore = s.getAssignment() != null && s.getAssignment().getMaxScore() != null && s.getAssignment().getMaxScore() > 0
                    ? s.getAssignment().getMaxScore() : 10;
            if (decOpt.isPresent()) {
                double pct = (decOpt.get().getFinalScore() * 100.0) / maxScore;
                totalPctSum += pct;
                totalScored++;
                if (bucket != null) {
                    bucket.scorePctSum += pct;
                    bucket.scoredCount++;
                }
                if (sAcc != null) {
                    sAcc.scorePcts.add(pct);
                    sAcc.topicScores.computeIfAbsent(topicKey, k -> new ArrayList<>()).add(pct);
                }
            }

            analysisResultRepository.findBySubmission_SubmissionId(s.getSubmissionId()).ifPresent(ar -> {
                if (ar.getEvidence() != null && ar.getEvidence().get("items") instanceof List<?> items) {
                    for (Object obj : items) {
                        if (obj instanceof Map<?, ?> m && m.get("description") instanceof String desc && !desc.isBlank()) {
                            String label = desc.trim();
                            errorCounts.merge(label, 1, Integer::sum);
                            if (sAcc != null) sAcc.errorCounts.merge(label, 1, Integer::sum);
                        }
                    }
                }
            });
        }

        List<ProgressPointDto> progress = allSubs.isEmpty() ? List.of()
                : dailyMap.entrySet().stream().map(e -> {
                    var p = new ProgressPointDto();
                    p.setDate(e.getKey().toString());
                    p.setLabel(e.getKey().format(LABEL_FMT));
                    p.setSubmissions(e.getValue().submissions);
                    p.setReviewed(e.getValue().reviewed);
                    p.setAverageScorePercent(e.getValue().scoredCount > 0
                            ? Math.round((e.getValue().scorePctSum / e.getValue().scoredCount) * 10.0) / 10.0 : null);
                    return p;
                }).toList();

        int totalErrors = errorCounts.values().stream().mapToInt(Integer::intValue).sum();
        List<ErrorCategoryDto> errors = errorCounts.entrySet().stream()
                .sorted(Map.Entry.<String, Integer>comparingByValue().reversed())
                .limit(8)
                .map(e -> {
                    var d = new ErrorCategoryDto();
                    d.setLabel(e.getKey());
                    d.setCount(e.getValue());
                    d.setPercent(totalErrors > 0 ? Math.round((e.getValue() * 1000.0) / totalErrors) / 10.0 : 0.0);
                    return d;
                }).toList();

        List<String> topics = List.of("ADDITION", "SUBTRACTION", "MIXED");
        List<HeatmapRowDto> heatmap = studentAccs.values().stream()
                .sorted(Comparator.comparing(a -> a.student.getDisplayName(), Comparator.nullsLast(String::compareToIgnoreCase)))
                .limit(40)
                .map(acc -> {
                    var row = new HeatmapRowDto();
                    row.setStudentId(acc.student.getId());
                    row.setStudentName(acc.student.getDisplayName() != null ? acc.student.getDisplayName() : acc.student.getEmail());
                    row.setClassName(acc.className);
                    Map<String, Double> cells = new LinkedHashMap<>();
                    for (String t : topics) {
                        List<Double> vals = acc.topicScores.get(t);
                        cells.put(t, (vals != null && !vals.isEmpty())
                                ? Math.round(vals.stream().mapToDouble(Double::doubleValue).average().orElse(0) * 10.0) / 10.0
                                : null);
                    }
                    row.setTopicAverages(cells);
                    row.setOverallPercent(acc.scorePcts.isEmpty() ? null
                            : Math.round(acc.scorePcts.stream().mapToDouble(Double::doubleValue).average().orElse(0) * 10.0) / 10.0);
                    return row;
                }).toList();

        // 3. Class Comparison
        List<ClassComparisonDto> comparison = allClasses.stream().map(c -> {
            Set<UUID> memberIds = new HashSet<>();
            c.getStudents().forEach(st -> memberIds.add(st.getId()));
            List<Submission> classSubs = submissionRepository.findOwnedByTeacherInRange(teacher.getId(), startInstant, endInstant).stream()
                    .filter(s -> Objects.equals(resolveClassId(s), c.getClassId()))
                    .toList();
            double sum = 0;
            int sc = 0;
            int fin = 0;
            for (Submission s : classSubs) {
                if (FINALIZED_STATUSES.contains(s.getStatus())) fin++;
                var dOpt = teacherDecisionRepository.findBySubmission_SubmissionId(s.getSubmissionId());
                if (dOpt.isPresent()) {
                    int max = s.getAssignment() != null && s.getAssignment().getMaxScore() != null && s.getAssignment().getMaxScore() > 0
                            ? s.getAssignment().getMaxScore() : 10;
                    sum += (dOpt.get().getFinalScore() * 100.0) / max;
                    sc++;
                }
            }
            var dto = new ClassComparisonDto();
            dto.setClassId(c.getClassId());
            dto.setClassName(c.getName());
            dto.setGradeLevel(c.getGradeLevel());
            dto.setStudentCount(memberIds.size());
            dto.setSubmissionCount(classSubs.size());
            dto.setReviewedCount(fin);
            dto.setAverageScorePercent(sc > 0 ? Math.round((sum / sc) * 10.0) / 10.0 : null);
            return dto;
        }).toList();

        // 4. Early warnings (strictly real signals)
        List<EarlyWarningDto> warnings = new ArrayList<>();
        for (StudentReportAcc acc : studentAccs.values()) {
            List<String> signals = new ArrayList<>();
            if (acc.lastSubmissionAt != null) {
                long inactiveDays = ChronoUnit.DAYS.between(acc.lastSubmissionAt, now);
                if (inactiveDays >= 7) {
                    signals.add("Chưa nộp bài " + inactiveDays + " ngày liên tiếp");
                }
            } else if (!allSubs.isEmpty()) {
                signals.add("Chưa nộp bài nào trong giai đoạn thống kê");
            }
            if (acc.scorePcts.size() >= 2) {
                double last1 = acc.scorePcts.get(acc.scorePcts.size() - 1);
                double last2 = acc.scorePcts.get(acc.scorePcts.size() - 2);
                if (last1 < 60.0 && last2 < 60.0) {
                    signals.add("Điểm dưới 60% hai bài gần nhất");
                }
            }
            for (var e : acc.errorCounts.entrySet()) {
                if (e.getValue() >= 2) {
                    signals.add("Lặp lại lỗi \"" + e.getKey() + "\" (" + e.getValue() + " lần)");
                    break;
                }
            }
            if (!signals.isEmpty()) {
                var w = new EarlyWarningDto();
                w.setStudentId(acc.student.getId());
                w.setStudentName(acc.student.getDisplayName() != null ? acc.student.getDisplayName() : acc.student.getEmail());
                w.setClassName(acc.className);
                w.setSignals(signals);
                w.setSeverity(signals.size() >= 2 ? "HIGH" : "MEDIUM");
                w.setSubmissionCount(acc.submissions);
                warnings.add(w);
            }
        }
        warnings.sort(Comparator.comparing((EarlyWarningDto w) -> "HIGH".equals(w.getSeverity()) ? 0 : 1));

        var res = new ReportsResponseDto();
        res.setTotalSubmissions(allSubs.size());
        res.setReviewedCount(finalizedTotal);
        res.setAverageScorePercent(totalScored > 0 ? Math.round((totalPctSum / totalScored) * 10.0) / 10.0 : null);
        res.setActiveWarningCount(warnings.size());
        res.setProgressOverTime(progress);
        res.setErrorBreakdown(errors);
        res.setHeatmapTopics(topics);
        res.setHeatmap(heatmap);
        res.setClassComparison(comparison);
        res.setEarlyWarnings(warnings);
        return res;
    }

    /** Export privacy-safe CSV (zero original raw student photos or Parent PINs) and record audit log. */
    @Transactional
    public byte[] exportCsv(String email, UUID classId, String rawRange) {
        Teacher teacher = requireTeacher(email);
        ReportsResponseDto report = getReports(email, classId, rawRange);

        StringBuilder sb = new StringBuilder();
        sb.append("Hoc sinh,Lop,Cong (%),Tru (%),Tong hop (%),Trung binh (%),Canh bao\n");
        Map<UUID, EarlyWarningDto> warnByStudent = new HashMap<>();
        for (EarlyWarningDto w : report.getEarlyWarnings()) {
            warnByStudent.put(w.getStudentId(), w);
        }
        for (HeatmapRowDto row : report.getHeatmap()) {
            EarlyWarningDto warn = warnByStudent.get(row.getStudentId());
            sb.append(csvEscape(row.getStudentName())).append(',')
              .append(csvEscape(row.getClassName())).append(',')
              .append(fmtDouble(row.getTopicAverages().get("ADDITION"))).append(',')
              .append(fmtDouble(row.getTopicAverages().get("SUBTRACTION"))).append(',')
              .append(fmtDouble(row.getTopicAverages().get("MIXED"))).append(',')
              .append(fmtDouble(row.getOverallPercent())).append(',')
              .append(csvEscape(warn != null ? String.join("; ", warn.getSignals()) : ""))
              .append('\n');
        }

        AuditEvent audit = new AuditEvent();
        audit.setUser(teacher);
        audit.setEventType("TEACHER_REPORT_CSV_EXPORTED");
        audit.setMetadata(Map.of("classId", classId != null ? classId.toString() : "ALL", "rows", report.getHeatmap().size()));
        auditEventRepository.save(audit);

        byte[] bom = new byte[]{(byte) 0xEF, (byte) 0xBB, (byte) 0xBF};
        byte[] body = sb.toString().getBytes(StandardCharsets.UTF_8);
        byte[] out = new byte[bom.length + body.length];
        System.arraycopy(bom, 0, out, 0, bom.length);
        System.arraycopy(body, 0, out, bom.length, body.length);
        return out;
    }

    /** Printable/PDF student summary DTO strictly excluding raw student photos and Parent PIN. */
    @Transactional
    public PrintableStudentSummaryDto exportStudentPrintableSummary(String email, UUID studentId) {
        Teacher teacher = requireTeacher(email);
        List<Classroom> teacherClasses = classroomRepository.findByTeacher_IdOrderByCreatedAtDesc(teacher.getId()).stream()
                .filter(c -> c.getStudents().stream().anyMatch(s -> s.getId().equals(studentId)))
                .toList();
        if (teacherClasses.isEmpty()) {
            throw new ApiException("FORBIDDEN", "Bạn không có quyền xuất báo cáo học sinh này.", HttpStatus.FORBIDDEN);
        }
        Student student = teacherClasses.getFirst().getStudents().stream()
                .filter(s -> s.getId().equals(studentId)).findFirst().orElseThrow();

        List<Submission> subs = submissionRepository.findAllOwnedByTeacherOrderByCreatedAtAsc(teacher.getId()).stream()
                .filter(s -> s.getStudent() != null && s.getStudent().getId().equals(studentId))
                .sorted(Comparator.comparing(Submission::getCreatedAt).reversed())
                .toList();

        List<PrintableSubmissionItemDto> items = new ArrayList<>();
        Map<String, Integer> errors = new LinkedHashMap<>();
        double pctSum = 0;
        int scored = 0;

        for (Submission s : subs) {
            var it = new PrintableSubmissionItemDto();
            it.setAssignmentTitle(s.getAssignment() != null ? s.getAssignment().getTitle() : "Bài kiểm tra");
            it.setStatus(s.getStatus());
            it.setCreatedAt(s.getCreatedAt());
            int max = s.getAssignment() != null && s.getAssignment().getMaxScore() != null && s.getAssignment().getMaxScore() > 0
                    ? s.getAssignment().getMaxScore() : 10;
            it.setMaxScore(max);
            teacherDecisionRepository.findBySubmission_SubmissionId(s.getSubmissionId()).ifPresent(d -> {
                it.setScore(d.getFinalScore());
                it.setTeacherNote(d.getReason());
            });
            if (it.getScore() != null) {
                pctSum += (it.getScore() * 100.0) / max;
                scored++;
            }
            analysisResultRepository.findBySubmission_SubmissionId(s.getSubmissionId()).ifPresent(ar -> {
                if (ar.getRecognizedExercise() != null && ar.getRecognizedExercise().get("expression") instanceof String ex) {
                    it.setExpression(ex);
                }
                if (ar.getEvidence() != null && ar.getEvidence().get("items") instanceof List<?> evItems) {
                    for (Object obj : evItems) {
                        if (obj instanceof Map<?, ?> m && m.get("description") instanceof String desc && !desc.isBlank()) {
                            errors.merge(desc.trim(), 1, Integer::sum);
                        }
                    }
                }
            });
            items.add(it);
        }

        List<TeacherQuizAttempt> attempts = quizAttemptRepository.findByStudent_IdOrderBySubmittedAtDesc(studentId).stream()
                .filter(a -> a.getQuiz().getTeacher().getId().equals(teacher.getId()))
                .toList();

        AuditEvent audit = new AuditEvent();
        audit.setUser(teacher);
        audit.setEventType("TEACHER_STUDENT_REPORT_EXPORTED");
        audit.setMetadata(Map.of("studentId", studentId.toString(), "includesPhotos", false));
        auditEventRepository.save(audit);

        var res = new PrintableStudentSummaryDto();
        res.setStudentId(studentId);
        res.setStudentName(student.getDisplayName() != null ? student.getDisplayName() : student.getEmail());
        res.setGradeLevel(student.getGradeLevel());
        res.setClassNames(teacherClasses.stream().map(Classroom::getName).toList());
        res.setGeneratedAt(Instant.now());
        res.setTotalSubmissions(subs.size());
        res.setTotalQuizAttempts(attempts.size());
        res.setAverageScorePercent(scored > 0 ? Math.round((pctSum / scored) * 10.0) / 10.0 : null);
        res.setCommonErrors(errors.entrySet().stream()
                .sorted(Map.Entry.<String, Integer>comparingByValue().reversed())
                .limit(5)
                .map(e -> {
                    var c = new ErrorCategoryDto();
                    c.setLabel(e.getKey());
                    c.setCount(e.getValue());
                    return c;
                }).toList());
        res.setRecentSubmissions(items.stream().limit(25).toList());
        return res;
    }

    private static UUID resolveClassId(Submission sub) {
        if (sub.getAssignment() != null && sub.getAssignment().getClassroom() != null) {
            return sub.getAssignment().getClassroom().getClassId();
        }
        if (sub.getBatch() != null && sub.getBatch().getAssignment() != null
                && sub.getBatch().getAssignment().getClassroom() != null) {
            return sub.getBatch().getAssignment().getClassroom().getClassId();
        }
        return null;
    }

    private static String resolveTopicKey(Submission s) {
        if (s.getAssignment() != null && s.getAssignment().getOperationType() != null) {
            return s.getAssignment().getOperationType();
        }
        return "MIXED";
    }

    private static String csvEscape(String val) {
        if (val == null) return "";
        String sanitized = val;
        if (!sanitized.isEmpty() && "=+-@\t\r".indexOf(sanitized.charAt(0)) >= 0) {
            sanitized = "'" + sanitized;
        }
        String clean = sanitized.replace("\"", "\"\"");
        return "\"" + clean + "\"";
    }

    private static String fmtDouble(Double val) {
        return val == null ? "" : String.valueOf(val);
    }

    private static class DailyBucket {
        int submissions;
        int reviewed;
        double scorePctSum;
        int scoredCount;
    }

    private static class StudentReportAcc {
        final Student student;
        final String className;
        int submissions;
        Instant lastSubmissionAt;
        final List<Double> scorePcts = new ArrayList<>();
        final Map<String, List<Double>> topicScores = new HashMap<>();
        final Map<String, Integer> errorCounts = new HashMap<>();

        StudentReportAcc(Student student, String className) {
            this.student = student;
            this.className = className;
        }
    }

    @Data
    public static class ProgressPointDto {
        private String date;
        private String label;
        private int submissions;
        private int reviewed;
        private Double averageScorePercent;
    }

    @Data
    public static class ErrorCategoryDto {
        private String label;
        private int count;
        private double percent;
    }

    @Data
    public static class HeatmapRowDto {
        private UUID studentId;
        private String studentName;
        private String className;
        private Map<String, Double> topicAverages;
        private Double overallPercent;
    }

    @Data
    public static class ClassComparisonDto {
        private UUID classId;
        private String className;
        private Integer gradeLevel;
        private int studentCount;
        private int submissionCount;
        private int reviewedCount;
        private Double averageScorePercent;
    }

    @Data
    public static class EarlyWarningDto {
        private UUID studentId;
        private String studentName;
        private String className;
        private String severity;
        private int submissionCount;
        private List<String> signals;
    }

    @Data
    public static class ReportsResponseDto {
        private int totalSubmissions;
        private int reviewedCount;
        private Double averageScorePercent;
        private int activeWarningCount;
        private List<ProgressPointDto> progressOverTime;
        private List<ErrorCategoryDto> errorBreakdown;
        private List<String> heatmapTopics;
        private List<HeatmapRowDto> heatmap;
        private List<ClassComparisonDto> classComparison;
        private List<EarlyWarningDto> earlyWarnings;
    }

    @Data
    public static class PrintableSubmissionItemDto {
        private String assignmentTitle;
        private String expression;
        private String status;
        private Integer score;
        private Integer maxScore;
        private String teacherNote;
        private Instant createdAt;
    }

    @Data
    public static class PrintableStudentSummaryDto {
        private UUID studentId;
        private String studentName;
        private Integer gradeLevel;
        private List<String> classNames;
        private Instant generatedAt;
        private int totalSubmissions;
        private int totalQuizAttempts;
        private Double averageScorePercent;
        private List<ErrorCategoryDto> commonErrors;
        private List<PrintableSubmissionItemDto> recentSubmissions;
    }
}
