package com.mathvisionkids.api.teacherquiz;

import com.mathvisionkids.api.audit.AuditEvent;
import com.mathvisionkids.api.audit.AuditEventRepository;
import com.mathvisionkids.api.classroom.Classroom;
import com.mathvisionkids.api.classroom.ClassroomRepository;
import com.mathvisionkids.api.common.ApiException;
import com.mathvisionkids.api.notification.TeacherNotification;
import com.mathvisionkids.api.notification.TeacherNotificationRepository;
import com.mathvisionkids.api.user.Student;
import com.mathvisionkids.api.user.StudentRepository;
import com.mathvisionkids.api.user.Teacher;
import com.mathvisionkids.api.user.TeacherRepository;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;
import lombok.Data;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;
import java.time.Instant;
import java.util.*;

@Service
public class TeacherQuizService {

    private static final SecureRandom RANDOM = new SecureRandom();

    private final TeacherQuizRepository quizRepository;
    private final TeacherQuizQuestionRepository questionRepository;
    private final TeacherQuizAttemptRepository attemptRepository;
    private final TeacherRepository teacherRepository;
    private final StudentRepository studentRepository;
    private final ClassroomRepository classroomRepository;
    private final TeacherNotificationRepository notificationRepository;
    private final AuditEventRepository auditEventRepository;

    public TeacherQuizService(TeacherQuizRepository quizRepository,
                              TeacherQuizQuestionRepository questionRepository,
                              TeacherQuizAttemptRepository attemptRepository,
                              TeacherRepository teacherRepository,
                              StudentRepository studentRepository,
                              ClassroomRepository classroomRepository,
                              TeacherNotificationRepository notificationRepository,
                              AuditEventRepository auditEventRepository) {
        this.quizRepository = quizRepository;
        this.questionRepository = questionRepository;
        this.attemptRepository = attemptRepository;
        this.teacherRepository = teacherRepository;
        this.studentRepository = studentRepository;
        this.classroomRepository = classroomRepository;
        this.notificationRepository = notificationRepository;
        this.auditEventRepository = auditEventRepository;
    }

    private Teacher requireTeacher(String email) {
        return teacherRepository.findByEmail(email)
                .orElseThrow(() -> new ApiException("NOT_FOUND", "Không tìm thấy tài khoản giáo viên.", HttpStatus.NOT_FOUND));
    }

    private TeacherQuiz requireOwnedQuiz(Teacher teacher, UUID quizId) {
        TeacherQuiz quiz = quizRepository.findById(quizId)
                .orElseThrow(() -> new ApiException("NOT_FOUND", "Không tìm thấy quiz.", HttpStatus.NOT_FOUND));
        if (quiz.getDeletedAt() != null || "DELETED".equals(quiz.getStatus())) {
            throw new ApiException("NOT_FOUND", "Quiz đã bị xóa.", HttpStatus.NOT_FOUND);
        }
        if (!quiz.getTeacher().getId().equals(teacher.getId())) {
            throw new ApiException("FORBIDDEN", "Bạn không có quyền truy cập quiz này.", HttpStatus.FORBIDDEN);
        }
        return quiz;
    }

    @Transactional(readOnly = true)
    public List<QuizSummaryDto> listQuizzes(String email, UUID classId, String status) {
        Teacher teacher = requireTeacher(email);
        return quizRepository.findByTeacher_IdAndDeletedAtIsNullOrderByUpdatedAtDesc(teacher.getId()).stream()
                .filter(q -> classId == null || (q.getClassroom() != null && q.getClassroom().getClassId().equals(classId)))
                .filter(q -> status == null || status.isBlank() || "ALL".equalsIgnoreCase(status)
                        || status.equalsIgnoreCase(q.getStatus()))
                .map(this::toSummary)
                .toList();
    }

    @Transactional(readOnly = true)
    public QuizDetailDto getQuiz(String email, UUID quizId) {
        Teacher teacher = requireTeacher(email);
        TeacherQuiz quiz = requireOwnedQuiz(teacher, quizId);
        return toDetail(quiz);
    }

    @Transactional
    public QuizDetailDto createQuiz(String email, SaveQuizRequest req) {
        Teacher teacher = requireTeacher(email);
        Classroom classroom = resolveOptionalClass(teacher, req.getClassId());

        TeacherQuiz quiz = new TeacherQuiz();
        quiz.setTeacher(teacher);
        quiz.setClassroom(classroom);
        applyQuizFields(quiz, req);
        String nextStatus = "OPEN".equalsIgnoreCase(req.getStatus()) ? "OPEN" : "DRAFT";
        if ("OPEN".equals(nextStatus) && classroom == null) {
            throw new ApiException("VALIDATION_ERROR", "Cần gắn quiz vào một lớp học trước khi mở.", HttpStatus.BAD_REQUEST);
        }
        if ("OPEN".equals(nextStatus) && (req.getQuestions() == null || req.getQuestions().isEmpty())) {
            throw new ApiException("VALIDATION_ERROR", "Quiz phải có ít nhất 1 câu hỏi trước khi mở.", HttpStatus.BAD_REQUEST);
        }
        quiz.setStatus(nextStatus);
        if ("OPEN".equals(nextStatus)) {
            quiz.setOpenedAt(Instant.now());
        }
        TeacherQuiz saved = quizRepository.save(quiz);
        saveQuestions(saved, req.getQuestions());

        AuditEvent audit = new AuditEvent();
        audit.setUser(teacher);
        audit.setEventType("TEACHER_QUIZ_CREATED");
        audit.setMetadata(Map.of("quizId", saved.getQuizId().toString(), "status", saved.getStatus()));
        auditEventRepository.save(audit);
        return toDetail(saved);
    }

    @Transactional
    public QuizDetailDto updateQuiz(String email, UUID quizId, SaveQuizRequest req) {
        Teacher teacher = requireTeacher(email);
        TeacherQuiz quiz = requireOwnedQuiz(teacher, quizId);
        List<TeacherQuizQuestion> existing = questionRepository.findByQuiz_QuizIdOrderBySortOrderAsc(quizId);
        List<TeacherQuizQuestion> proposed = req.getQuestions() == null
                ? existing : questionRows(quiz, req.getQuestions());
        boolean questionsChanged = !sameQuestions(existing, proposed);
        if (questionsChanged && (quiz.getOpenedAt() != null || "OPEN".equals(quiz.getStatus()))) {
            throw new ApiException("QUIZ_QUESTIONS_LOCKED",
                    "Không thể đổi câu hỏi sau khi mở quiz. Hãy tạo quiz mới để giữ kết quả cũ.",
                    HttpStatus.CONFLICT);
        }
        Classroom classroom = resolveOptionalClass(teacher, req.getClassId());
        quiz.setClassroom(classroom);
        applyQuizFields(quiz, req);
        quiz.setUpdatedAt(Instant.now());
        if (req.getStatus() != null && Set.of("DRAFT", "OPEN", "CLOSED").contains(req.getStatus().toUpperCase(Locale.ROOT))) {
            String next = req.getStatus().toUpperCase(Locale.ROOT);
            if ("OPEN".equals(next) && quiz.getClassroom() == null) {
                throw new ApiException("VALIDATION_ERROR", "Cần chọn lớp học trước khi mở quiz.", HttpStatus.BAD_REQUEST);
            }
            if ("OPEN".equals(next) && proposed.isEmpty()) {
                throw new ApiException("VALIDATION_ERROR", "Quiz phải có ít nhất 1 câu hỏi trước khi mở.", HttpStatus.BAD_REQUEST);
            }
            quiz.setStatus(next);
            if ("OPEN".equals(next) && quiz.getOpenedAt() == null) quiz.setOpenedAt(Instant.now());
            if ("CLOSED".equals(next)) quiz.setClosedAt(Instant.now());
        }
        TeacherQuiz saved = quizRepository.save(quiz);
        if (questionsChanged) {
            questionRepository.deleteByQuiz_QuizId(quizId);
            questionRepository.flush();
            questionRepository.saveAll(proposed);
        }
        return toDetail(saved);
    }

    @Transactional
    public QuizSummaryDto setQuizStatus(String email, UUID quizId, String status) {
        Teacher teacher = requireTeacher(email);
        TeacherQuiz quiz = requireOwnedQuiz(teacher, quizId);
        if ("OPEN".equals(status) && quiz.getClassroom() == null) {
            throw new ApiException("VALIDATION_ERROR", "Cần gắn quiz vào một lớp học trước khi mở.", HttpStatus.BAD_REQUEST);
        }
        if ("OPEN".equals(status) && questionRepository.findByQuiz_QuizIdOrderBySortOrderAsc(quizId).isEmpty()) {
            throw new ApiException("VALIDATION_ERROR", "Quiz phải có ít nhất 1 câu hỏi trước khi mở.", HttpStatus.BAD_REQUEST);
        }
        quiz.setStatus(status);
        quiz.setUpdatedAt(Instant.now());
        if ("OPEN".equals(status)) {
            quiz.setOpenedAt(Instant.now());
            quiz.setClosedAt(null);
        } else if ("CLOSED".equals(status)) {
            quiz.setClosedAt(Instant.now());
            TeacherNotification notif = new TeacherNotification();
            notif.setTeacherId(teacher.getId());
            notif.setType("QUIZ_ENDED");
            notif.setTitle("Đã đóng quiz: " + quiz.getTitle());
            notif.setBody("Quiz đã ngừng nhận lượt làm bài mới.");
            notif.setLinkPath("/quizzes/" + quiz.getQuizId());
            notif.setReferenceId(quiz.getQuizId());
            notificationRepository.save(notif);
        }
        return toSummary(quizRepository.save(quiz));
    }

    @Transactional
    public void softDeleteQuiz(String email, UUID quizId) {
        Teacher teacher = requireTeacher(email);
        TeacherQuiz quiz = requireOwnedQuiz(teacher, quizId);
        quiz.setStatus("DELETED");
        quiz.setDeletedAt(Instant.now());
        quiz.setUpdatedAt(Instant.now());
        quizRepository.save(quiz);
        AuditEvent audit = new AuditEvent();
        audit.setUser(teacher);
        audit.setEventType("TEACHER_QUIZ_SOFT_DELETED");
        audit.setMetadata(Map.of("quizId", quizId.toString()));
        auditEventRepository.save(audit);
    }

    /** Exact server-computed vertical arithmetic question generator (zero unverified math). */
    public List<QuestionInput> generateArithmeticQuestions(GenerateQuestionsRequest req) {
        String op = req.getOperationType() != null ? req.getOperationType().trim().toUpperCase(Locale.ROOT) : "MIXED";
        String difficulty = req.getDifficulty() != null ? req.getDifficulty().trim().toUpperCase(Locale.ROOT) : "MEDIUM";
        int gradeLevel = req.getGradeLevel() != null ? Math.max(1, Math.min(5, req.getGradeLevel())) : 3;
        int count = Math.max(1, Math.min(20, req.getCount() != null ? req.getCount() : 5));
        String qType = "MCQ".equalsIgnoreCase(req.getQuestionType()) ? "MCQ" : "NUMERIC";

        List<QuestionInput> generated = new ArrayList<>();
        Set<String> usedPairs = new HashSet<>();

        int attempts = 0;
        while (generated.size() < count && attempts < count * 30) {
            attempts++;
            boolean addition = switch (op) {
                case "ADDITION", "VERTICAL_ADDITION" -> true;
                case "SUBTRACTION", "VERTICAL_SUBTRACTION" -> false;
                default -> RANDOM.nextBoolean();
            };

            int[] range = digitRangeFor(gradeLevel, difficulty);
            int minVal = range[0];
            int maxVal = range[1];
            int a = minVal + RANDOM.nextInt(Math.max(1, maxVal - minVal + 1));
            int b = minVal + RANDOM.nextInt(Math.max(1, maxVal - minVal + 1));
            if (!addition && a < b) {
                int tmp = a;
                a = b;
                b = tmp;
            }
            if (!addition && a == b && a > minVal) {
                b = Math.max(1, b - (1 + RANDOM.nextInt(Math.max(1, b / 2))));
            }
            String symbol = addition ? "+" : "-";
            String key = a + symbol + b;
            if (!usedPairs.add(key)) continue;

            // Exact server-side computation
            int answer = addition ? (a + b) : (a - b);
            boolean hasCarryOrBorrow = hasCarryOrBorrow(a, b, addition);
            if ("MEDIUM".equals(difficulty) && !hasCarryOrBorrow && attempts < count * 15) {
                usedPairs.remove(key);
                continue;
            }

            QuestionInput q = new QuestionInput();
            q.setQuestionType(qType);
            q.setOperationType(addition ? "VERTICAL_ADDITION" : "VERTICAL_SUBTRACTION");
            q.setDifficulty(difficulty);
            q.setOperandA(a);
            q.setOperandB(b);
            q.setOperatorSymbol(symbol);
            q.setPrompt("Đặt tính rồi tính: " + a + " " + symbol + " " + b);
            q.setCorrectAnswer(String.valueOf(answer));
            q.setPoints(1);
            q.setHint(addition
                    ? "Đặt các chữ số cùng hàng thẳng cột với nhau rồi cộng từ phải sang trái (bắt đầu từ hàng đơn vị)."
                    : "Đặt số bị trừ ở trên, số trừ ở dưới thẳng cột rồi trừ từ phải sang trái; nhớ mượn khi chữ số trên nhỏ hơn chữ số dưới.");
            q.setExplanation(buildColumnExplanation(a, b, addition, answer));
            if ("MCQ".equals(qType)) {
                q.setChoices(buildDistractorChoices(answer));
            }
            generated.add(q);
        }
        return generated;
    }

    @Transactional(readOnly = true)
    public QuizAnalyticsDto getQuizAnalytics(String email, UUID quizId) {
        Teacher teacher = requireTeacher(email);
        TeacherQuiz quiz = requireOwnedQuiz(teacher, quizId);
        List<TeacherQuizQuestion> questions = questionRepository.findByQuiz_QuizIdOrderBySortOrderAsc(quizId);
        List<TeacherQuizAttempt> attempts = attemptRepository.findByQuiz_QuizIdOrderBySubmittedAtDesc(quizId);

        int maxScore = questions.stream().mapToInt(TeacherQuizQuestion::getPoints).sum();
        double avgScore = attempts.isEmpty() ? 0.0
                : attempts.stream().mapToInt(TeacherQuizAttempt::getScore).average().orElse(0.0);

        List<QuestionAnalyticsRow> questionStats = new ArrayList<>();
        for (TeacherQuizQuestion q : questions) {
            String qKey = q.getQuestionId().toString();
            int answered = 0;
            int correct = 0;
            Map<String, Integer> wrongCounts = new LinkedHashMap<>();
            for (TeacherQuizAttempt att : attempts) {
                if (att.getAnswers() == null) continue;
                String submitted = att.getAnswers().get(qKey);
                if (submitted == null) continue;
                answered++;
                String trimmed = submitted.trim();
                if (q.getCorrectAnswer().trim().equalsIgnoreCase(trimmed)) {
                    correct++;
                } else if (!trimmed.isBlank()) {
                    wrongCounts.merge(trimmed, 1, Integer::sum);
                }
            }
            var stat = new QuestionAnalyticsRow();
            stat.setQuestionId(q.getQuestionId());
            stat.setPrompt(q.getPrompt());
            stat.setCorrectAnswer(q.getCorrectAnswer());
            stat.setAnsweredCount(answered);
            stat.setCorrectCount(correct);
            stat.setCorrectRatePercent(answered > 0 ? Math.round((correct * 1000.0) / answered) / 10.0 : 0.0);
            stat.setCommonWrongAnswers(wrongCounts.entrySet().stream()
                    .sorted(Map.Entry.<String, Integer>comparingByValue().reversed())
                    .limit(3)
                    .map(e -> {
                        var w = new WrongAnswerCount();
                        w.setAnswer(e.getKey());
                        w.setCount(e.getValue());
                        return w;
                    })
                    .toList());
            questionStats.add(stat);
        }

        List<QuizAttemptRow> attemptRows = attempts.stream().map(a -> {
            var r = new QuizAttemptRow();
            r.setAttemptId(a.getAttemptId());
            r.setStudentId(a.getStudent().getId());
            r.setStudentName(a.getStudent().getDisplayName());
            r.setScore(a.getScore());
            r.setMaxScore(a.getMaxScore());
            r.setCorrectCount(a.getCorrectCount());
            r.setTotalQuestions(a.getTotalQuestions());
            r.setSubmittedAt(a.getSubmittedAt());
            return r;
        }).toList();

        var dto = new QuizAnalyticsDto();
        dto.setQuiz(toSummary(quiz));
        dto.setAttemptCount(attempts.size());
        dto.setMaxScore(maxScore);
        dto.setAverageScore(Math.round(avgScore * 10.0) / 10.0);
        dto.setQuestions(questionStats);
        dto.setAttempts(attemptRows);
        return dto;
    }

    @Transactional(readOnly = true)
    public List<StudentTeacherQuizDto> listOpenQuizzesForStudent(String studentEmail) {
        Student student = studentRepository.findByEmail(studentEmail)
                .orElseThrow(() -> new ApiException("NOT_FOUND", "Student not found", HttpStatus.NOT_FOUND));
        List<UUID> classIds = classroomRepository.findByStudents_Id(student.getId()).stream()
                .filter(c -> !c.isArchived())
                .map(Classroom::getClassId)
                .toList();
        if (classIds.isEmpty()) return List.of();
        return quizRepository.findByClassroom_ClassIdInAndStatusAndDeletedAtIsNullOrderByOpenedAtDesc(classIds, "OPEN").stream()
                .map(q -> {
                    var dto = new StudentTeacherQuizDto();
                    dto.setQuizId(q.getQuizId());
                    dto.setClassId(q.getClassroom().getClassId());
                    dto.setClassName(q.getClassroom().getName());
                    dto.setTitle(q.getTitle());
                    dto.setDescription(q.getDescription());
                    dto.setTimeLimitMinutes(q.getTimeLimitMinutes());
                    dto.setHintsEnabled(q.isHintsEnabled());
                    dto.setDueAt(q.getDueAt());
                    List<TeacherQuizQuestion> qs = questionRepository.findByQuiz_QuizIdOrderBySortOrderAsc(q.getQuizId());
                    dto.setQuestionCount(qs.size());
                    dto.setAttemptsUsed((int) attemptRepository.countByQuiz_QuizIdAndStudent_Id(q.getQuizId(), student.getId()));
                    return dto;
                })
                .toList();
    }

    @Transactional(readOnly = true)
    public StudentQuizPlayDto getStudentQuizPlay(String studentEmail, UUID quizId) {
        Student student = studentRepository.findByEmail(studentEmail)
                .orElseThrow(() -> new ApiException("NOT_FOUND", "Student not found", HttpStatus.NOT_FOUND));
        TeacherQuiz quiz = requireStudentAccessibleQuiz(student, quizId);
        List<TeacherQuizQuestion> questions = new ArrayList<>(questionRepository.findByQuiz_QuizIdOrderBySortOrderAsc(quizId));
        if (quiz.isShuffleQuestions()) {
            Collections.shuffle(questions);
        }
        var dto = new StudentQuizPlayDto();
        dto.setQuizId(quiz.getQuizId());
        dto.setTitle(quiz.getTitle());
        dto.setDescription(quiz.getDescription());
        dto.setClassName(quiz.getClassroom().getName());
        dto.setTimeLimitMinutes(quiz.getTimeLimitMinutes());
        dto.setHintsEnabled(quiz.isHintsEnabled());
        dto.setQuestions(questions.stream().map(q -> {
            var qDto = new StudentQuizQuestionDto();
            qDto.setQuestionId(q.getQuestionId());
            qDto.setQuestionType(q.getQuestionType());
            qDto.setOperationType(q.getOperationType());
            qDto.setPrompt(q.getPrompt());
            qDto.setOperandA(q.getOperandA());
            qDto.setOperandB(q.getOperandB());
            qDto.setOperatorSymbol(q.getOperatorSymbol());
            qDto.setChoices(q.getChoices());
            qDto.setHint(quiz.isHintsEnabled() ? q.getHint() : null);
            qDto.setPoints(q.getPoints());
            return qDto;
        }).toList());
        return dto;
    }

    @Transactional
    public StudentQuizSubmitResultDto submitStudentQuiz(String studentEmail, UUID quizId, SubmitStudentQuizRequest req) {
        Student student = studentRepository.findByEmail(studentEmail)
                .orElseThrow(() -> new ApiException("NOT_FOUND", "Student not found", HttpStatus.NOT_FOUND));
        TeacherQuiz quiz = requireStudentAccessibleQuiz(student, quizId);
        if (!"OPEN".equals(quiz.getStatus())) {
            throw new ApiException("QUIZ_CLOSED", "Quiz hiện không mở nộp bài.", HttpStatus.CONFLICT);
        }
        if (quiz.getDueAt() != null && quiz.getDueAt().isBefore(Instant.now())) {
            throw new ApiException("QUIZ_EXPIRED", "Đã quá hạn nộp bài quiz này.", HttpStatus.CONFLICT);
        }
        List<TeacherQuizQuestion> questions = questionRepository.findByQuiz_QuizIdOrderBySortOrderAsc(quizId);
        Map<String, String> submitted = req.getAnswers() != null ? req.getAnswers() : Map.of();

        int correctCount = 0;
        int score = 0;
        int maxScore = 0;
        List<StudentQuestionFeedbackDto> feedback = new ArrayList<>();
        for (TeacherQuizQuestion q : questions) {
            maxScore += q.getPoints();
            String rawGiven = submitted.get(q.getQuestionId().toString());
            String given = rawGiven != null ? rawGiven.trim() : "";
            boolean isCorrect = !given.isBlank() && q.getCorrectAnswer().trim().equalsIgnoreCase(given);
            if (isCorrect) {
                correctCount++;
                score += q.getPoints();
            }
            var fb = new StudentQuestionFeedbackDto();
            fb.setQuestionId(q.getQuestionId());
            fb.setCorrect(isCorrect);
            fb.setSubmittedAnswer(given);
            fb.setCorrectAnswer(q.getCorrectAnswer());
            fb.setExplanation(q.getExplanation());
            feedback.add(fb);
        }

        TeacherQuizAttempt attempt = new TeacherQuizAttempt();
        attempt.setQuiz(quiz);
        attempt.setStudent(student);
        attempt.setAnswers(submitted);
        attempt.setCorrectCount(correctCount);
        attempt.setTotalQuestions(questions.size());
        attempt.setScore(score);
        attempt.setMaxScore(maxScore);
        TeacherQuizAttempt saved = attemptRepository.save(attempt);

        TeacherNotification notif = new TeacherNotification();
        notif.setTeacherId(quiz.getTeacher().getId());
        notif.setType("QUIZ_ATTEMPT_SUBMITTED");
        notif.setTitle("Học sinh hoàn thành quiz: " + quiz.getTitle());
        notif.setBody((student.getDisplayName() != null ? student.getDisplayName() : student.getEmail())
                + " đạt " + score + "/" + maxScore + " điểm.");
        notif.setLinkPath("/quizzes/" + quiz.getQuizId());
        notif.setReferenceId(saved.getAttemptId());
        notificationRepository.save(notif);

        var res = new StudentQuizSubmitResultDto();
        res.setAttemptId(saved.getAttemptId());
        res.setQuizId(quizId);
        res.setCorrectCount(correctCount);
        res.setTotalQuestions(questions.size());
        res.setScore(score);
        res.setMaxScore(maxScore);
        res.setFeedback(feedback);
        res.setSubmittedAt(saved.getSubmittedAt());
        return res;
    }

    private TeacherQuiz requireStudentAccessibleQuiz(Student student, UUID quizId) {
        TeacherQuiz quiz = quizRepository.findById(quizId)
                .orElseThrow(() -> new ApiException("NOT_FOUND", "Không tìm thấy quiz.", HttpStatus.NOT_FOUND));
        if (quiz.getDeletedAt() != null || "DELETED".equals(quiz.getStatus())) {
            throw new ApiException("NOT_FOUND", "Quiz không tồn tại.", HttpStatus.NOT_FOUND);
        }
        boolean enrolled = quiz.getClassroom() != null
                && !quiz.getClassroom().isArchived()
                && quiz.getClassroom().getStudents().stream().anyMatch(s -> s.getId().equals(student.getId()));
        if (!enrolled) {
            throw new ApiException("FORBIDDEN", "Em không thuộc lớp được giao quiz này.", HttpStatus.FORBIDDEN);
        }
        if (!"OPEN".equals(quiz.getStatus())) {
            throw new ApiException("QUIZ_CLOSED", "Quiz hiện chưa mở hoặc đã đóng.", HttpStatus.CONFLICT);
        }
        return quiz;
    }

    private Classroom resolveOptionalClass(Teacher teacher, UUID classId) {
        if (classId == null) return null;
        Classroom c = classroomRepository.findById(classId)
                .orElseThrow(() -> new ApiException("NOT_FOUND", "Không tìm thấy lớp học.", HttpStatus.NOT_FOUND));
        if (!c.getTeacher().getId().equals(teacher.getId())) {
            throw new ApiException("FORBIDDEN", "Bạn không có quyền truy cập lớp học này.", HttpStatus.FORBIDDEN);
        }
        return c;
    }

    private void applyQuizFields(TeacherQuiz quiz, SaveQuizRequest req) {
        quiz.setTitle(req.getTitle().trim());
        quiz.setDescription(req.getDescription() != null && !req.getDescription().isBlank() ? req.getDescription().trim() : null);
        quiz.setGradeLevel(req.getGradeLevel());
        quiz.setTimeLimitMinutes(req.getTimeLimitMinutes());
        quiz.setShuffleQuestions(Boolean.TRUE.equals(req.getShuffleQuestions()));
        quiz.setHintsEnabled(req.getHintsEnabled() == null || req.getHintsEnabled());
        quiz.setDueAt(req.getDueAt());
    }

    private void saveQuestions(TeacherQuiz quiz, List<QuestionInput> inputs) {
        if (inputs == null || inputs.isEmpty()) return;
        questionRepository.saveAll(questionRows(quiz, inputs));
    }

    private List<TeacherQuizQuestion> questionRows(TeacherQuiz quiz, List<QuestionInput> inputs) {
        List<TeacherQuizQuestion> rows = new ArrayList<>(inputs.size());
        int idx = 0;
        for (QuestionInput in : inputs) {
            TeacherQuizQuestion q = new TeacherQuizQuestion();
            q.setQuiz(quiz);
            q.setSortOrder(idx++);
            q.setQuestionType("MCQ".equalsIgnoreCase(in.getQuestionType()) ? "MCQ" : "NUMERIC");
            q.setOperationType(in.getOperationType());
            q.setDifficulty(in.getDifficulty());
            q.setPrompt(in.getPrompt().trim());
            q.setOperandA(in.getOperandA());
            q.setOperandB(in.getOperandB());
            q.setOperatorSymbol(in.getOperatorSymbol());
            q.setChoices(in.getChoices());
            q.setCorrectAnswer(in.getCorrectAnswer().trim());
            q.setHint(in.getHint());
            q.setExplanation(in.getExplanation());
            q.setPoints(in.getPoints() != null && in.getPoints() > 0 ? in.getPoints() : 1);
            q.setLessonId(in.getLessonId());
            rows.add(q);
        }
        return rows;
    }

    private QuizSummaryDto toSummary(TeacherQuiz q) {
        List<TeacherQuizQuestion> qs = questionRepository.findByQuiz_QuizIdOrderBySortOrderAsc(q.getQuizId());
        List<TeacherQuizAttempt> attempts = attemptRepository.findByQuiz_QuizIdOrderBySubmittedAtDesc(q.getQuizId());
        var dto = new QuizSummaryDto();
        dto.setQuizId(q.getQuizId());
        dto.setClassId(q.getClassroom() != null ? q.getClassroom().getClassId() : null);
        dto.setClassName(q.getClassroom() != null ? q.getClassroom().getName() : null);
        dto.setTitle(q.getTitle());
        dto.setDescription(q.getDescription());
        dto.setGradeLevel(q.getGradeLevel());
        dto.setStatus(q.getStatus());
        dto.setTimeLimitMinutes(q.getTimeLimitMinutes());
        dto.setShuffleQuestions(q.isShuffleQuestions());
        dto.setHintsEnabled(q.isHintsEnabled());
        dto.setDueAt(q.getDueAt());
        dto.setQuestionCount(qs.size());
        dto.setAttemptCount(attempts.size());
        dto.setAverageScore(attempts.isEmpty() ? null
                : Math.round(attempts.stream().mapToInt(TeacherQuizAttempt::getScore).average().orElse(0.0) * 10.0) / 10.0);
        dto.setCreatedAt(q.getCreatedAt());
        dto.setUpdatedAt(q.getUpdatedAt());
        return dto;
    }

    private QuizDetailDto toDetail(TeacherQuiz q) {
        var detail = new QuizDetailDto();
        detail.setQuiz(toSummary(q));
        detail.setQuestions(questionRepository.findByQuiz_QuizIdOrderBySortOrderAsc(q.getQuizId()).stream()
                .map(TeacherQuizService::toQuestionDto).toList());
        return detail;
    }

    private static boolean sameQuestions(List<TeacherQuizQuestion> existing, List<TeacherQuizQuestion> proposed) {
        if (existing.size() != proposed.size()) return false;
        for (int index = 0; index < existing.size(); index++) {
            var current = toQuestionDto(existing.get(index));
            var candidate = toQuestionDto(proposed.get(index));
            candidate.setQuestionId(current.getQuestionId());
            if (!current.equals(candidate)) return false;
        }
        return true;
    }

    private static QuizQuestionDto toQuestionDto(TeacherQuizQuestion item) {
        var dto = new QuizQuestionDto();
        dto.setQuestionId(item.getQuestionId());
        dto.setSortOrder(item.getSortOrder());
        dto.setQuestionType(item.getQuestionType());
        dto.setOperationType(item.getOperationType());
        dto.setDifficulty(item.getDifficulty());
        dto.setPrompt(item.getPrompt());
        dto.setOperandA(item.getOperandA());
        dto.setOperandB(item.getOperandB());
        dto.setOperatorSymbol(item.getOperatorSymbol());
        dto.setChoices(item.getChoices());
        dto.setCorrectAnswer(item.getCorrectAnswer());
        dto.setHint(item.getHint());
        dto.setExplanation(item.getExplanation());
        dto.setPoints(item.getPoints());
        dto.setLessonId(item.getLessonId());
        return dto;
    }

    private static int[] digitRangeFor(int gradeLevel, String difficulty) {
        return switch (difficulty) {
            case "EASY" -> gradeLevel == 1 ? new int[]{2, 19} : new int[]{11, 95};
            case "HARD" -> gradeLevel >= 4 ? new int[]{1024, 98765} : new int[]{245, 4899};
            default -> gradeLevel <= 2 ? new int[]{15, 98} : new int[]{120, 999};
        };
    }

    private static boolean hasCarryOrBorrow(int a, int b, boolean addition) {
        int x = a, y = b;
        while (x > 0 || y > 0) {
            int da = x % 10;
            int db = y % 10;
            if (addition && da + db >= 10) return true;
            if (!addition && da < db) return true;
            x /= 10;
            y /= 10;
        }
        return false;
    }

    private static String buildColumnExplanation(int a, int b, boolean addition, int answer) {
        return (addition ? "Cộng " : "Trừ ") + "theo từng hàng từ phải sang trái: "
                + a + (addition ? " + " : " - ") + b + " = " + answer + ".";
    }

    private static List<String> buildDistractorChoices(int answer) {
        Set<Integer> options = new LinkedHashSet<>();
        options.add(answer);
        int[] offsets = {10, -10, 1, -1, 2, -2, 11, 9};
        for (int off : offsets) {
            if (options.size() == 4) break;
            int cand = answer + off;
            if (cand >= 0) options.add(cand);
        }
        int step = 3;
        while (options.size() < 4) {
            options.add(answer + step++);
        }
        List<String> shuffled = new ArrayList<>(options.stream().map(String::valueOf).toList());
        Collections.shuffle(shuffled, RANDOM);
        return shuffled;
    }

    @Data
    public static class QuestionInput {
        private String questionType = "NUMERIC";
        private String operationType;
        private String difficulty;
        @NotBlank
        private String prompt;
        private Integer operandA;
        private Integer operandB;
        private String operatorSymbol;
        private List<String> choices;
        @NotBlank
        private String correctAnswer;
        private String hint;
        private String explanation;
        private Integer points = 1;
        private String lessonId;
    }

    @Data
    public static class SaveQuizRequest {
        private UUID classId;
        @NotBlank(message = "Tiêu đề quiz là bắt buộc.")
        @Size(max = 255)
        private String title;
        @Size(max = 2000)
        private String description;
        @Min(1)
        @Max(5)
        private Integer gradeLevel;
        private Integer timeLimitMinutes;
        private Boolean shuffleQuestions;
        private Boolean hintsEnabled;
        private Instant dueAt;
        private String status;
        private List<@Valid QuestionInput> questions;
    }

    @Data
    public static class GenerateQuestionsRequest {
        private String operationType;
        private String difficulty;
        @Min(1)
        @Max(5)
        private Integer gradeLevel;
        @Min(1)
        @Max(20)
        private Integer count;
        private String questionType;
    }

    @Data
    public static class QuizSummaryDto {
        private UUID quizId;
        private UUID classId;
        private String className;
        private String title;
        private String description;
        private Integer gradeLevel;
        private String status;
        private Integer timeLimitMinutes;
        private boolean shuffleQuestions;
        private boolean hintsEnabled;
        private Instant dueAt;
        private int questionCount;
        private int attemptCount;
        private Double averageScore;
        private Instant createdAt;
        private Instant updatedAt;
    }

    @Data
    public static class QuizQuestionDto {
        private UUID questionId;
        private int sortOrder;
        private String questionType;
        private String operationType;
        private String difficulty;
        private String prompt;
        private Integer operandA;
        private Integer operandB;
        private String operatorSymbol;
        private List<String> choices;
        private String correctAnswer;
        private String hint;
        private String explanation;
        private int points;
        private String lessonId;
    }

    @Data
    public static class QuizDetailDto {
        private QuizSummaryDto quiz;
        private List<QuizQuestionDto> questions;
    }

    @Data
    public static class WrongAnswerCount {
        private String answer;
        private int count;
    }

    @Data
    public static class QuestionAnalyticsRow {
        private UUID questionId;
        private String prompt;
        private String correctAnswer;
        private int answeredCount;
        private int correctCount;
        private double correctRatePercent;
        private List<WrongAnswerCount> commonWrongAnswers;
    }

    @Data
    public static class QuizAttemptRow {
        private UUID attemptId;
        private UUID studentId;
        private String studentName;
        private int score;
        private int maxScore;
        private int correctCount;
        private int totalQuestions;
        private Instant submittedAt;
    }

    @Data
    public static class QuizAnalyticsDto {
        private QuizSummaryDto quiz;
        private int attemptCount;
        private int maxScore;
        private double averageScore;
        private List<QuestionAnalyticsRow> questions;
        private List<QuizAttemptRow> attempts;
    }

    @Data
    public static class StudentTeacherQuizDto {
        private UUID quizId;
        private UUID classId;
        private String className;
        private String title;
        private String description;
        private Integer timeLimitMinutes;
        private boolean hintsEnabled;
        private Instant dueAt;
        private int questionCount;
        private int attemptsUsed;
    }

    @Data
    public static class StudentQuizQuestionDto {
        private UUID questionId;
        private String questionType;
        private String operationType;
        private String prompt;
        private Integer operandA;
        private Integer operandB;
        private String operatorSymbol;
        private List<String> choices;
        private String hint;
        private int points;
    }

    @Data
    public static class StudentQuizPlayDto {
        private UUID quizId;
        private String title;
        private String description;
        private String className;
        private Integer timeLimitMinutes;
        private boolean hintsEnabled;
        private List<StudentQuizQuestionDto> questions;
    }

    @Data
    public static class SubmitStudentQuizRequest {
        @NotEmpty(message = "Vui lòng trả lời ít nhất một câu hỏi.")
        private Map<String, String> answers;
    }

    @Data
    public static class StudentQuestionFeedbackDto {
        private UUID questionId;
        private boolean correct;
        private String submittedAnswer;
        private String correctAnswer;
        private String explanation;
    }

    @Data
    public static class StudentQuizSubmitResultDto {
        private UUID attemptId;
        private UUID quizId;
        private int correctCount;
        private int totalQuestions;
        private int score;
        private int maxScore;
        private List<StudentQuestionFeedbackDto> feedback;
        private Instant submittedAt;
    }
}
