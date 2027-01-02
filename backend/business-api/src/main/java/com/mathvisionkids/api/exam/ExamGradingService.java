package com.mathvisionkids.api.exam;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.mathvisionkids.api.common.ApiException;
import com.mathvisionkids.api.storage.ByteArrayMultipartFile;
import com.mathvisionkids.api.storage.ObjectStorageService;
import com.mathvisionkids.api.user.Student;
import com.mathvisionkids.api.user.Teacher;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.client.RestTemplate;
import org.springframework.web.client.RestClientException;
import org.springframework.web.multipart.MultipartFile;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.*;

import static com.mathvisionkids.api.exam.ExamDtos.*;

@Service
public class ExamGradingService {
    private final ExamPeriodService periodService;
    private final ExamPeriodRepository periodRepo;
    private final ExamSpecVersionRepository specRepo;
    private final ExamQuestionRepository questionRepo;
    private final ExamSubmissionRepository submissionRepo;
    private final ExamSubmissionPageRepository subPageRepo;
    private final ExamQuestionGradeRepository qGradeRepo;
    private final ExamErrorAnnotationRepository annotationRepo;
    private final ExamGradeVersionRepository gradeVersionRepo;
    private final GradeRecheckRequestRepository recheckRepo;
    private final RubricRuleRepository rubricRepo;
    private final ExamAiJobRepository aiJobRepo;
    private final ExamDocumentProcessor docProcessor;
    private final ObjectStorageService storage;
    private final ExamIdempotencyService idempotencyService;
    private final ObjectMapper objectMapper;
    private final RestTemplate restTemplate;
    private final String aiBaseUrl;
    private final String internalApiKey;

    public ExamGradingService(
            ExamPeriodService periodService,
            ExamPeriodRepository periodRepo,
            ExamSpecVersionRepository specRepo,
            ExamQuestionRepository questionRepo,
            ExamSubmissionRepository submissionRepo,
            ExamSubmissionPageRepository subPageRepo,
            ExamQuestionGradeRepository qGradeRepo,
            ExamErrorAnnotationRepository annotationRepo,
            ExamGradeVersionRepository gradeVersionRepo,
            GradeRecheckRequestRepository recheckRepo,
            RubricRuleRepository rubricRepo,
            ExamAiJobRepository aiJobRepo,
            ExamDocumentProcessor docProcessor,
            ObjectStorageService storage,
            ExamIdempotencyService idempotencyService,
            ObjectMapper objectMapper,
            @Value("${ai.service.base-url:}") String aiBaseUrl,
            @Value("${ai.callback.api-key:secret-key-default}") String internalApiKey) {
        this.periodService = periodService;
        this.periodRepo = periodRepo;
        this.specRepo = specRepo;
        this.questionRepo = questionRepo;
        this.submissionRepo = submissionRepo;
        this.subPageRepo = subPageRepo;
        this.qGradeRepo = qGradeRepo;
        this.annotationRepo = annotationRepo;
        this.gradeVersionRepo = gradeVersionRepo;
        this.recheckRepo = recheckRepo;
        this.rubricRepo = rubricRepo;
        this.aiJobRepo = aiJobRepo;
        this.docProcessor = docProcessor;
        this.storage = storage;
        this.idempotencyService = idempotencyService;
        this.objectMapper = objectMapper;
        var requests = new SimpleClientHttpRequestFactory();
        requests.setConnectTimeout(2000);
        requests.setReadTimeout(4000);
        this.restTemplate = new RestTemplate(requests);
        this.aiBaseUrl = aiBaseUrl != null ? aiBaseUrl.replaceAll("/+$", "") : "";
        this.internalApiKey = internalApiKey;
    }

    @Transactional
    public Map<String, Object> dispatchSubmissionAnalysis(String teacherEmail, UUID examSubmissionId) {
        Teacher teacher = periodService.requireTeacher(teacherEmail);
        ExamSubmission sub = submissionRepo.findForUpdate(examSubmissionId)
                .orElseThrow(() -> new ApiException("NOT_FOUND", "Không tìm thấy bài nộp.", HttpStatus.NOT_FOUND));
        if (!sub.getExamPeriod().isOwnedByTeacher(teacher.getId())) {
            throw new ApiException("FORBIDDEN", "Bạn không phụ trách lớp này.", HttpStatus.FORBIDDEN);
        }
        if ("ABSENT_NO_PAPER".equals(sub.getStatus())) {
            throw new ApiException("NO_PAGES_TO_ANALYZE", "Học sinh chưa có bài nộp, không thể phân tích.", HttpStatus.CONFLICT);
        }
        if ("FINALIZED".equals(sub.getStatus()) || "PUBLISHED".equals(sub.getStatus())) {
            throw new ApiException("GRADE_ALREADY_FINALIZED", "Bài đã chốt điểm.", HttpStatus.CONFLICT);
        }

        List<ExamSubmissionPage> pages = subPageRepo
                .findByExamSubmission_ExamSubmissionIdAndIsActiveTrueOrderByPageOrderAscCreatedAtAsc(examSubmissionId);
        if (pages.isEmpty()) {
            throw new ApiException("NO_PAGES_TO_ANALYZE", "Bài làm chưa có ảnh hợp lệ.", HttpStatus.CONFLICT);
        }

        List<ExamQuestion> questions = loadQuestionsForSubmission(sub);
        sub.setStatus("ANALYZING");
        sub.setUpdatedAt(Instant.now());
        submissionRepo.save(sub);

        boolean runtimeAvailable = !aiBaseUrl.isBlank();
        for (ExamQuestion q : questions) {
            ExamQuestionGrade qGrade = qGradeRepo
                    .findByExamSubmission_ExamSubmissionIdAndQuestion_QuestionId(examSubmissionId, q.getQuestionId())
                    .orElseGet(ExamQuestionGrade::new);
            qGrade.setExamSubmission(sub);
            qGrade.setQuestion(q);
            qGrade.setAiJobId(null);
            qGrade.setAiProposedScore(null);
            qGrade.setOcrTranscript(null);
            qGrade.setAiStatus("PENDING");
            qGrade.setAiReason(null);
            qGrade.setStatus(qGrade.getTeacherScore() == null ? "PENDING" : "GRADED");
            qGrade.setUpdatedAt(Instant.now());

            TemplateRegionDto region = readQuestionRegion(q);
            List<ExamSubmissionPage> matchedPages = region != null
                    ? pages.stream().filter(p -> p.getPageOrder() == region.getPageIndex()).toList()
                    : q.getTemplateRegionJson() == null ? pages : List.of();
            ExamSubmissionPage page = matchedPages.size() == 1 ? matchedPages.getFirst() : null;
            if (page == null || (!runtimeAvailable && !aiBaseUrl.isBlank())) {
                requireManualGrading(qGrade, page == null
                        ? "Chưa xác định được trang của câu này. Giáo viên cần kiểm tra bài làm."
                        : "Dịch vụ đọc bài chưa phản hồi. Giáo viên có thể chấm tay.");
                qGradeRepo.save(qGrade);
                sub.setStatus("NEEDS_REVIEW");
                continue;
            }

            ExamAiJob job = new ExamAiJob();
            job.setExamPeriodId(sub.getExamPeriod().getExamPeriodId());
            job.setExamSubmissionId(sub.getExamSubmissionId());
            job.setQuestionId(q.getQuestionId());
            job.setPageId(page.getPageId());
            job.setPageVersion(page.getPageVersion());
            job.setSpecVersionId(sub.getSpecVersion().getSpecVersionId());
            job.setJobType("QUESTION_GRADE");
            job.setStatus("PENDING");
            job = aiJobRepo.save(job);

            qGrade.setAiJobId(job.getJobId());
            qGradeRepo.save(qGrade);

            if (runtimeAvailable && !dispatchQuestionJobToAiRuntime(job, sub, page, q, region)) {
                runtimeAvailable = false;
                job.setStatus("FAILED");
                job.setCompletedAt(Instant.now());
                requireManualGrading(qGrade, "Dịch vụ đọc bài chưa phản hồi. Giáo viên có thể chấm tay.");
                sub.setStatus("NEEDS_REVIEW");
            }
        }

        return getTeacherSubmissionDetail(teacherEmail, examSubmissionId);
    }

    private TemplateRegionDto readQuestionRegion(ExamQuestion question) {
        if (question.getTemplateRegionJson() == null || question.getTemplateRegionJson().isBlank()) return null;
        try {
            return objectMapper.readValue(question.getTemplateRegionJson(), TemplateRegionDto.class);
        } catch (com.fasterxml.jackson.core.JsonProcessingException invalidRegion) {
            return null;
        }
    }

    private void requireManualGrading(ExamQuestionGrade grade, String message) {
        grade.setAiStatus("AI_ERROR");
        grade.setAiReason(message);
        grade.setStatus(grade.getTeacherScore() == null ? "MANUAL_REQUIRED" : "GRADED");
    }

    private boolean dispatchQuestionJobToAiRuntime(ExamAiJob job, ExamSubmission sub, ExamSubmissionPage page,
                                                    ExamQuestion q, TemplateRegionDto region) {
        try {
            HttpHeaders headers = new HttpHeaders();
            headers.setContentType(MediaType.APPLICATION_JSON);
            headers.set("X-Internal-API-Key", internalApiKey);
            Map<String, Object> body = new LinkedHashMap<>();
            body.put("jobId", job.getJobId());
            body.put("examPeriodId", sub.getExamPeriod().getExamPeriodId());
            body.put("examSubmissionId", sub.getExamSubmissionId());
            body.put("questionId", q.getQuestionId());
            body.put("pageId", page.getPageId());
            body.put("pageVersion", page.getPageVersion());
            body.put("specVersionId", sub.getSpecVersion().getSpecVersionId());
            body.put("imageReference", page.getStorageKey());
            body.put("expectedExpression", q.getNormalizedExpression());
            body.put("referenceAnswer", q.getReferenceAnswer());
            body.put("maxScore", q.getMaxScore());
            body.put("templateRegion", region);
            var result = restTemplate.postForObject(aiBaseUrl + "/internal/v1/exam/grade-question",
                    new HttpEntity<>(body, headers), com.fasterxml.jackson.databind.JsonNode.class);
            if (result == null || !job.getJobId().toString().equals(result.path("jobId").asText())) return false;
            ExamAiCallbackRequest response = objectMapper.convertValue(result, ExamAiCallbackRequest.class);
            if (response.getStatus() == null || !page.getPageId().equals(response.getPageId())
                    || !page.getPageVersion().equals(response.getPageVersion())
                    || !q.getQuestionId().equals(response.getQuestionId())
                    || !job.getSpecVersionId().equals(response.getSpecVersionId())
                    || !job.getExamSubmissionId().equals(response.getExamSubmissionId())
                    || !job.getExamPeriodId().equals(response.getExamPeriodId())) return false;
            handleAiQuestionCallback(job.getJobId(), internalApiKey, response);
            return true;
        } catch (RestClientException | IllegalArgumentException invalidResponse) {
            return false;
        }
    }

    @Transactional
    public void handleAiQuestionCallback(UUID jobId, String apiKeyHeader, ExamAiCallbackRequest req) {
        if (apiKeyHeader == null || !apiKeyHeader.equals(internalApiKey)) {
            throw new ApiException("UNAUTHORIZED", "Invalid internal callback key", HttpStatus.UNAUTHORIZED);
        }
        ExamAiJob job = aiJobRepo.findById(jobId)
                .orElseThrow(() -> new ApiException("NOT_FOUND", "Exam AI job not found", HttpStatus.NOT_FOUND));
        if ("COMPLETED".equals(job.getStatus()) || "SUPERSEDED".equals(job.getStatus()) || "FAILED".equals(job.getStatus())) {
            return;
        }
        ExamSubmission sub = submissionRepo.findForUpdate(job.getExamSubmissionId()).orElseThrow();

        // Reject stale callbacks targeting superseded pageVersion, specVersion, or already finalized/published submissions
        if (req.getPageVersion() != null && job.getPageVersion() != null && !req.getPageVersion().equals(job.getPageVersion())) {
            job.setStatus("SUPERSEDED");
            aiJobRepo.save(job);
            return;
        }
        if ("FINALIZED".equals(sub.getStatus()) || "PUBLISHED".equals(sub.getStatus())) {
            job.setStatus("SUPERSEDED");
            aiJobRepo.save(job);
            return;
        }
        ExamQuestionGrade qGrade = qGradeRepo
                .findByExamSubmission_ExamSubmissionIdAndQuestion_QuestionId(sub.getExamSubmissionId(), job.getQuestionId())
                .orElseThrow();
        if (!jobId.equals(qGrade.getAiJobId())) {
            job.setStatus("SUPERSEDED");
            aiJobRepo.save(job);
            return;
        }
        if (req.getPageId() != null && !req.getPageId().equals(job.getPageId())) {
            return;
        }

        ExamSubmissionPage page = subPageRepo.findById(job.getPageId()).orElse(null);
        if (page == null || !page.isActive() || !page.getPageVersion().equals(job.getPageVersion())) {
            job.setStatus("SUPERSEDED");
            aiJobRepo.save(job);
            return;
        }

        job.setStatus("COMPLETED");
        job.setCompletedAt(Instant.now());
        aiJobRepo.save(job);

        String aiStatus = req.getStatus() != null ? req.getStatus().toUpperCase(Locale.ROOT) : "AI_ERROR";
        if (!Set.of("MATCHED", "NEEDS_QUESTION_CHECK", "UNREADABLE", "OUT_OF_SCOPE", "AI_ERROR").contains(aiStatus)) {
            aiStatus = "AI_ERROR";
        }
        qGrade.setOcrTranscript(req.getOcrTranscript());
        qGrade.setAiStatus(aiStatus);
        qGrade.setAiReason(req.getAiReason());
        qGrade.setUpdatedAt(Instant.now());

        if ("UNREADABLE".equals(aiStatus) || "AI_ERROR".equals(aiStatus) || "OUT_OF_SCOPE".equals(aiStatus)) {
            // Never auto-assign 0 when OCR cannot read or AI fails
            qGrade.setAiProposedScore(null);
            qGrade.setStatus("MANUAL_REQUIRED");
        } else if ("NEEDS_QUESTION_CHECK".equals(aiStatus)) {
            qGrade.setAiProposedScore(null);
            qGrade.setStatus("NEEDS_QUESTION_CHECK");
        } else {
            BigDecimal capped = req.getAiProposedScore();
            if (capped != null) {
                if (capped.compareTo(BigDecimal.ZERO) < 0) capped = BigDecimal.ZERO;
                if (capped.compareTo(qGrade.getQuestion().getMaxScore()) > 0) capped = qGrade.getQuestion().getMaxScore();
            }
            qGrade.setAiProposedScore(capped);
            qGrade.setStatus(capped == null ? "MANUAL_REQUIRED" : "AI_PROPOSED");
        }
        if (qGrade.getTeacherScore() != null) qGrade.setStatus("GRADED");
        qGradeRepo.save(qGrade);

        if (req.getBoxes() != null) {
            for (AiBoxDto box : req.getBoxes()) {
                if (isFiniteNormalizedBox(box.getX(), box.getY(), box.getW(), box.getH())) {
                    ExamErrorAnnotation ann = new ExamErrorAnnotation();
                    ann.setExamSubmission(sub);
                    ann.setQuestion(qGrade.getQuestion());
                    ann.setPage(page);
                    ann.setPageVersion(page.getPageVersion());
                    ann.setBboxX(BigDecimal.valueOf(box.getX()));
                    ann.setBboxY(BigDecimal.valueOf(box.getY()));
                    ann.setBboxW(BigDecimal.valueOf(box.getW()));
                    ann.setBboxH(BigDecimal.valueOf(box.getH()));
                    ann.setCommentText(box.getCommentText() != null && !box.getCommentText().isBlank()
                            ? box.getCommentText() : "Cần kiểm tra lại bước làm.");
                    ann.setSourceType("AI");
                    annotationRepo.save(ann);
                }
            }
        }

        sub.setStatus("NEEDS_REVIEW");
        sub.setUpdatedAt(Instant.now());
        submissionRepo.save(sub);
    }

    @Transactional
    public Map<String, Object> rotateSubmissionPage(String teacherEmail, UUID examSubmissionId, UUID pageId, int rotateDeg) {
        Teacher teacher = periodService.requireTeacher(teacherEmail);
        ExamSubmission sub = submissionRepo.findForUpdate(examSubmissionId)
                .orElseThrow(() -> new ApiException("NOT_FOUND", "Không tìm thấy bài nộp.", HttpStatus.NOT_FOUND));
        if (!sub.getExamPeriod().isOwnedByTeacher(teacher.getId())) {
            throw new ApiException("FORBIDDEN", "Bạn không có quyền xoay ảnh bài này.", HttpStatus.FORBIDDEN);
        }
        ExamSubmissionPage page = subPageRepo.findById(pageId)
                .orElseThrow(() -> new ApiException("NOT_FOUND", "Không tìm thấy trang ảnh.", HttpStatus.NOT_FOUND));
        if (!page.getExamSubmission().getExamSubmissionId().equals(examSubmissionId)) {
            throw new ApiException("FORBIDDEN", "Trang ảnh không thuộc bài nộp này.", HttpStatus.FORBIDDEN);
        }
        try {
            byte[] raw = storage.loadBytes(page.getStorageKey());
            ExamDocumentProcessor.NormalizedPage rotated = docProcessor.normalizeSingleImage(
                    raw, page.getContentType(), page.getPageOrder(), "", rotateDeg);
            String ext = "image/png".equals(rotated.contentType()) ? ".png" : ".jpg";
            String newKey = storage.store(
                    new ByteArrayMultipartFile(rotated.pngOrJpegBytes(), "page", "rot-" + UUID.randomUUID() + ext, rotated.contentType()),
                    "exam-papers/" + sub.getExamPeriod().getExamPeriodId());
            page.setStorageKey(newKey);
            page.setWidthPx(rotated.widthPx());
            page.setHeightPx(rotated.heightPx());
            page.setFileSize((long) rotated.pngOrJpegBytes().length);
            page.setSha256(rotated.sha256());
            page.setOrientationDeg((page.getOrientationDeg() + rotateDeg + 360) % 360);
            subPageRepo.save(page);
        } catch (Exception ex) {
            throw new ApiException("IMAGE_ROTATE_FAILED", "Không xoay được ảnh.", HttpStatus.UNPROCESSABLE_ENTITY);
        }
        return getTeacherSubmissionDetail(teacherEmail, examSubmissionId);
    }

    @Transactional
    public Map<String, Object> replaceSubmissionPage(String teacherEmail, UUID examSubmissionId, UUID oldPageId, MultipartFile newFile) {
        Teacher teacher = periodService.requireTeacher(teacherEmail);
        ExamSubmission sub = submissionRepo.findForUpdate(examSubmissionId)
                .orElseThrow(() -> new ApiException("NOT_FOUND", "Không tìm thấy bài nộp.", HttpStatus.NOT_FOUND));
        if (!sub.getExamPeriod().isOwnedByTeacher(teacher.getId())) {
            throw new ApiException("FORBIDDEN", "Không có quyền thay ảnh bài này.", HttpStatus.FORBIDDEN);
        }
        ExamSubmissionPage oldPage = subPageRepo.findById(oldPageId)
                .orElseThrow(() -> new ApiException("NOT_FOUND", "Không tìm thấy ảnh cũ.", HttpStatus.NOT_FOUND));
        if (!oldPage.getExamSubmission().getExamSubmissionId().equals(examSubmissionId)) {
            throw new ApiException("FORBIDDEN", "Ảnh không thuộc bài nộp này.", HttpStatus.FORBIDDEN);
        }

        byte[] bytes;
        try {
            bytes = newFile != null ? newFile.getBytes() : new byte[0];
        } catch (Exception ex) {
            throw new ApiException("IMAGE_READ_ERROR", "Không đọc được ảnh mới.", HttpStatus.BAD_REQUEST);
        }
        ExamDocumentProcessor.NormalizedPage normalized = docProcessor.ingestDocumentOrImage(
                bytes, newFile.getOriginalFilename(), newFile.getContentType(), 0).get(0);

        oldPage.setActive(false);
        subPageRepo.save(oldPage);

        int nextVer = subPageRepo.findByExamSubmission_ExamSubmissionIdOrderByPageVersionDescPageOrderAsc(examSubmissionId)
                .stream().mapToInt(ExamSubmissionPage::getPageVersion).max().orElse(1) + 1;

        String ext = "image/png".equals(normalized.contentType()) ? ".png" : ".jpg";
        String newKey;
        try {
            newKey = storage.store(
                    new ByteArrayMultipartFile(normalized.pngOrJpegBytes(), "page", "replace-" + UUID.randomUUID() + ext, normalized.contentType()),
                    "exam-papers/" + sub.getExamPeriod().getExamPeriodId());
        } catch (java.io.IOException ex) {
            throw new ApiException("STORAGE_ERROR", "Không lưu được ảnh mới.", HttpStatus.INTERNAL_SERVER_ERROR);
        }

        ExamSubmissionPage replaced = new ExamSubmissionPage();
        replaced.setExamSubmission(sub);
        replaced.setExamPeriod(sub.getExamPeriod());
        replaced.setPageVersion(nextVer);
        replaced.setPageOrder(oldPage.getPageOrder());
        replaced.setActive(true);
        replaced.setStorageKey(newKey);
        replaced.setContentType(normalized.contentType());
        replaced.setFileSize((long) normalized.pngOrJpegBytes().length);
        replaced.setSha256(normalized.sha256());
        replaced.setWidthPx(normalized.widthPx());
        replaced.setHeightPx(normalized.heightPx());
        replaced.setDetectedVariantCode(oldPage.getDetectedVariantCode());
        replaced.setUploadedByRole("TEACHER");
        subPageRepo.save(replaced);

        // Supersede any queued/pending AI jobs on older pageVersion
        for (ExamAiJob job : aiJobRepo.findByExamSubmissionIdOrderByCreatedAtDesc(examSubmissionId)) {
            if ("PENDING".equals(job.getStatus()) || "QUEUED".equals(job.getStatus())) {
                job.setStatus("SUPERSEDED");
                aiJobRepo.save(job);
            }
        }
        sub.setStatus("UPLOADED");
        sub.setUpdatedAt(Instant.now());
        submissionRepo.save(sub);

        return getTeacherSubmissionDetail(teacherEmail, examSubmissionId);
    }

    @Transactional
    public Map<String, Object> saveGrading(String teacherEmail, UUID examSubmissionId, SaveGradingRequest req) {
        Teacher teacher = periodService.requireTeacher(teacherEmail);
        ExamSubmission sub = submissionRepo.findForUpdate(examSubmissionId)
                .orElseThrow(() -> new ApiException("NOT_FOUND", "Không tìm thấy bài nộp.", HttpStatus.NOT_FOUND));
        if (!sub.getExamPeriod().isOwnedByTeacher(teacher.getId())) {
            throw new ApiException("FORBIDDEN", "Bạn không có quyền chấm bài này.", HttpStatus.FORBIDDEN);
        }

        String payloadHash = idempotencyService.hashPayload(Map.of("subId", examSubmissionId, "req", req));
        if (req.getOperationId() != null) {
            var replay = idempotencyService.findReplay(teacher.getId(), "TEACHER_SAVE_GRADING", req.getOperationId(), payloadHash, Map.class);
            if (replay.isPresent()) {
                @SuppressWarnings("unchecked")
                Map<String, Object> body = replay.get().getBody();
                return body;
            }
        }

        Optional<ExamGradeVersion> latestGradeOpt = gradeVersionRepo
                .findFirstByExamSubmission_ExamSubmissionIdOrderByVersionNumberDesc(examSubmissionId);
        int currentLockVersion = latestGradeOpt.map(ExamGradeVersion::getLockVersion).orElse(0);
        if (req.getExpectedLockVersion() != null && !req.getExpectedLockVersion().equals(currentLockVersion)) {
            throw new ApiException("VERSION_CONFLICT",
                    "Bài làm vừa được cập nhật ở tab hoặc phiên khác. Vui lòng tải lại trước khi lưu.", HttpStatus.CONFLICT);
        }

        List<ExamQuestion> questions = loadQuestionsForSubmission(sub);
        Map<UUID, ExamQuestion> questionById = new HashMap<>();
        for (ExamQuestion q : questions) {
            questionById.put(q.getQuestionId(), q);
        }

        for (QuestionGradeInput qIn : req.getQuestionGrades()) {
            ExamQuestion q = questionById.get(qIn.getQuestionId());
            if (q == null) {
                throw new ApiException("VALIDATION_ERROR", "Câu hỏi không thuộc phiên bản đề của bài này.", HttpStatus.BAD_REQUEST);
            }
            BigDecimal computedScore = qIn.getTeacherScore();
            if (computedScore == null && qIn.getCriteriaScores() != null && !qIn.getCriteriaScores().isEmpty()) {
                computedScore = qIn.getCriteriaScores().stream()
                        .map(CriteriaScoreDto::getScore)
                        .filter(Objects::nonNull)
                        .reduce(BigDecimal.ZERO, BigDecimal::add);
            }
            if (computedScore != null && (computedScore.compareTo(BigDecimal.ZERO) < 0 || computedScore.compareTo(q.getMaxScore()) > 0)) {
                throw new ApiException("SCORE_OUT_OF_RANGE",
                        "Điểm câu " + q.getQuestionCode() + " vượt quá thang tối đa " + q.getMaxScore(), HttpStatus.BAD_REQUEST);
            }
            ExamQuestionGrade gradeRow = qGradeRepo
                    .findByExamSubmission_ExamSubmissionIdAndQuestion_QuestionId(examSubmissionId, q.getQuestionId())
                    .orElseGet(ExamQuestionGrade::new);
            gradeRow.setExamSubmission(sub);
            gradeRow.setQuestion(q);
            if (qIn.getOcrTranscript() != null) {
                gradeRow.setOcrTranscript(qIn.getOcrTranscript());
            }
            gradeRow.setTeacherScore(computedScore);
            try {
                gradeRow.setTeacherCriteriaScoresJson(objectMapper.writeValueAsString(
                        qIn.getCriteriaScores() != null ? qIn.getCriteriaScores() : List.of()));
            } catch (Exception ignored) {
                gradeRow.setTeacherCriteriaScoresJson("[]");
            }
            gradeRow.setTeacherComment(qIn.getTeacherComment());
            if (qIn.getAppliedRubricRuleId() != null) {
                rubricRepo.findById(qIn.getAppliedRubricRuleId()).ifPresent(r -> {
                    gradeRow.setAppliedRubricRule(r);
                    gradeRow.setAppliedRubricVersion(qIn.getAppliedRubricVersion() != null ? qIn.getAppliedRubricVersion() : r.getRuleVersion());
                });
            }
            if (computedScore != null) {
                gradeRow.setStatus("GRADED");
            }
            gradeRow.setUpdatedAt(Instant.now());
            qGradeRepo.save(gradeRow);
        }

        // Sync active-page annotations cleanly bound to pageVersion
        if (req.getAnnotations() != null) {
            List<ExamErrorAnnotation> existingAnns = annotationRepo
                    .findByExamSubmission_ExamSubmissionIdAndDeletedFalseOrderByCreatedAtAsc(examSubmissionId);
            Set<UUID> keepIds = new HashSet<>();
            for (AnnotationInput aIn : req.getAnnotations()) {
                if (!isFiniteNormalizedBox(aIn.getX(), aIn.getY(), aIn.getW(), aIn.getH())) {
                    throw new ApiException("INVALID_ANNOTATION_BOX", "Khung lỗi phải có tọa độ hữu hạn trong [0, 1].", HttpStatus.BAD_REQUEST);
                }
                ExamQuestion q = questionById.get(aIn.getQuestionId());
                if (q == null) {
                    throw new ApiException("VALIDATION_ERROR", "Khung lỗi trỏ sai câu hỏi.", HttpStatus.BAD_REQUEST);
                }
                ExamSubmissionPage pg = subPageRepo.findById(aIn.getPageId())
                        .orElseThrow(() -> new ApiException("NOT_FOUND", "Không tìm thấy trang ảnh của khung lỗi.", HttpStatus.NOT_FOUND));
                if (!pg.getExamSubmission().getExamSubmissionId().equals(examSubmissionId)
                        || !pg.isActive()
                        || !pg.getPageVersion().equals(aIn.getPageVersion())) {
                    throw new ApiException("STALE_PAGE_VERSION",
                            "Khung lỗi không khớp phiên bản trang ảnh hiện hành.", HttpStatus.CONFLICT);
                }
                ExamErrorAnnotation ann = new ExamErrorAnnotation();
                if (aIn.getAnnotationId() != null) {
                    ann = existingAnns.stream()
                            .filter(existing -> aIn.getAnnotationId().equals(existing.getAnnotationId())
                                    && pg.getPageId().equals(existing.getPage().getPageId())
                                    && pg.getPageVersion().equals(existing.getPageVersion()))
                            .findFirst()
                            .orElseThrow(() -> new ApiException("STALE_ANNOTATION",
                                    "Khung lỗi đã thay đổi. Vui lòng tải lại bài trước khi lưu.", HttpStatus.CONFLICT));
                }
                ann.setExamSubmission(sub);
                ann.setQuestion(q);
                ann.setPage(pg);
                ann.setPageVersion(pg.getPageVersion());
                ann.setBboxX(BigDecimal.valueOf(aIn.getX()));
                ann.setBboxY(BigDecimal.valueOf(aIn.getY()));
                ann.setBboxW(BigDecimal.valueOf(aIn.getW()));
                ann.setBboxH(BigDecimal.valueOf(aIn.getH()));
                ann.setCommentText(aIn.getCommentText().trim());
                ann.setSourceType("TEACHER");
                ann.setDeleted(false);
                ann.setUpdatedAt(Instant.now());
                ann = annotationRepo.save(ann);
                keepIds.add(ann.getAnnotationId());
            }
            // Soft-delete annotations removed by teacher on active pages only
            for (ExamErrorAnnotation oldAnn : existingAnns) {
                if (oldAnn.getPage().isActive() && oldAnn.getPageVersion().equals(oldAnn.getPage().getPageVersion())
                        && !keepIds.contains(oldAnn.getAnnotationId())) {
                    oldAnn.setDeleted(true);
                    oldAnn.setUpdatedAt(Instant.now());
                    annotationRepo.save(oldAnn);
                }
            }
        }

        if (req.isFinalizeSubmission()) {
            createNextGradeVersion(sub, teacher, questions, req.getEditClassification(), req.getReason(), req.getGeneralComment(), false);
            sub.setStatus("FINALIZED");
        } else if (!"PUBLISHED".equals(sub.getStatus()) && !"FINALIZED".equals(sub.getStatus())) {
            sub.setStatus("NEEDS_REVIEW");
        }
        sub.setUpdatedAt(Instant.now());
        submissionRepo.save(sub);

        Map<String, Object> detail = getTeacherSubmissionDetail(teacherEmail, examSubmissionId);
        idempotencyService.saveRecord(teacher.getId(), "TEACHER_SAVE_GRADING", req.getOperationId(), payloadHash, 200, detail);
        return detail;
    }

    @Transactional
    public Map<String, Object> publishSubmissions(String teacherEmail, UUID examPeriodId, PublishSubmissionsRequest req) {
        Teacher teacher = periodService.requireTeacher(teacherEmail);
        String payloadHash = idempotencyService.hashPayload(Map.of("periodId", examPeriodId, "req", req));
        if (req.getOperationId() != null) {
            var replay = idempotencyService.findReplay(teacher.getId(), "TEACHER_PUBLISH_GRADES", req.getOperationId(), payloadHash, Map.class);
            if (replay.isPresent()) {
                @SuppressWarnings("unchecked")
                Map<String, Object> body = replay.get().getBody();
                return body;
            }
        }

        ExamPeriod period = periodService.requireOwnedPeriodForUpdate(teacher, examPeriodId);
        List<ExamSubmission> candidates;
        if (req.isPublishAllFinalized()) {
            candidates = submissionRepo.findByExamPeriod_ExamPeriodIdOrderByCreatedAtAsc(examPeriodId).stream()
                    .filter(s -> "FINALIZED".equals(s.getStatus()))
                    .toList();
        } else {
            candidates = new ArrayList<>();
            for (UUID sid : req.getExamSubmissionIds()) {
                ExamSubmission sub = submissionRepo.findForUpdate(sid)
                        .orElseThrow(() -> new ApiException("NOT_FOUND", "Không tìm thấy bài nộp.", HttpStatus.NOT_FOUND));
                if (!sub.getExamPeriod().getExamPeriodId().equals(examPeriodId)) {
                    throw new ApiException("FORBIDDEN", "Bài không thuộc kỳ kiểm tra này.", HttpStatus.FORBIDDEN);
                }
                if (!"FINALIZED".equals(sub.getStatus()) && !"PUBLISHED".equals(sub.getStatus())) {
                    throw new ApiException("SUBMISSION_NOT_FINALIZED",
                            "Cần Chốt điểm trước khi Trả bài cho học sinh.", HttpStatus.CONFLICT);
                }
                candidates.add(sub);
            }
        }

        Instant now = Instant.now();
        int publishedCount = 0;
        for (ExamSubmission sub : candidates) {
            ExamGradeVersion latest = gradeVersionRepo
                    .findFirstByExamSubmission_ExamSubmissionIdOrderByVersionNumberDesc(sub.getExamSubmissionId())
                    .orElseThrow(() -> new ApiException("NO_GRADE_VERSION", "Bài chưa có bản chốt điểm.", HttpStatus.CONFLICT));
            if (!latest.isPublished()) {
                latest.setPublished(true);
                latest.setPublishedAt(now);
                gradeVersionRepo.save(latest);
            }
            sub.setCurrentPublishedVersionId(latest.getGradeVersionId());
            sub.setStatus("PUBLISHED");
            sub.setUpdatedAt(now);
            submissionRepo.save(sub);
            publishedCount++;
        }

        Map<String, Object> result = new LinkedHashMap<>(periodService.buildPeriodDetail(period));
        result.put("publishedNowCount", publishedCount);
        idempotencyService.saveRecord(teacher.getId(), "TEACHER_PUBLISH_GRADES", req.getOperationId(), payloadHash, 200, result);
        return result;
    }

    // ─────────────────────────────────────────────────────────────────────────────
    // STUDENT RESULTS & GRADE RECHECK REQUESTS
    // ─────────────────────────────────────────────────────────────────────────────

    @Transactional(readOnly = true)
    public List<Map<String, Object>> listStudentPublishedResults(String studentEmail) {
        Student student = periodService.requireStudent(studentEmail);
        return submissionRepo.findByStudent_IdAndCurrentPublishedVersionIdIsNotNullOrderByUpdatedAtDesc(student.getId())
                .stream()
                .map(sub -> {
                    ExamGradeVersion ver = gradeVersionRepo.findById(sub.getCurrentPublishedVersionId()).orElse(null);
                    Map<String, Object> m = new LinkedHashMap<>();
                    m.put("examSubmissionId", sub.getExamSubmissionId());
                    m.put("examPeriodId", sub.getExamPeriod().getExamPeriodId());
                    m.put("title", sub.getExamPeriod().getTitle());
                    m.put("sourceChannel", sub.getSourceChannel());
                    m.put("variantCode", sub.getVariantCode());
                    m.put("publishedVersionNumber", ver != null ? ver.getVersionNumber() : null);
                    m.put("totalScore", ver != null ? ver.getTotalScore() : null);
                    m.put("maxScore", ver != null ? ver.getMaxScore() : null);
                    m.put("publishedAt", ver != null ? ver.getPublishedAt() : null);
                    m.put("openRecheckCount", recheckRepo.findByExamSubmission_ExamSubmissionIdAndStatusIn(
                            sub.getExamSubmissionId(), List.of("SUBMITTED", "REVIEWING")).size());
                    return m;
                }).toList();
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getStudentPublishedDetail(String studentEmail, UUID examSubmissionId) {
        Student student = periodService.requireStudent(studentEmail);
        ExamSubmission sub = submissionRepo.findById(examSubmissionId)
                .orElseThrow(() -> new ApiException("NOT_FOUND", "Không tìm thấy bài đã chấm.", HttpStatus.NOT_FOUND));
        if (sub.getStudent() == null || !sub.getStudent().getId().equals(student.getId())) {
            throw new ApiException("FORBIDDEN", "Bạn không được xem bài chấm của học sinh khác.", HttpStatus.FORBIDDEN);
        }
        if (sub.getCurrentPublishedVersionId() == null) {
            throw new ApiException("NOT_PUBLISHED", "Bài chưa được giáo viên trả kết quả.", HttpStatus.FORBIDDEN);
        }

        ExamGradeVersion published = gradeVersionRepo.findById(sub.getCurrentPublishedVersionId()).orElseThrow();
        List<ExamSubmissionPage> activePages = subPageRepo
                .findByExamSubmission_ExamSubmissionIdAndIsActiveTrueOrderByPageOrderAscCreatedAtAsc(examSubmissionId);
        List<ExamErrorAnnotation> visibleBoxes = new ArrayList<>();
        for (ExamSubmissionPage pg : activePages) {
            visibleBoxes.addAll(annotationRepo
                    .findByExamSubmission_ExamSubmissionIdAndPage_PageIdAndPageVersionAndDeletedFalseOrderByCreatedAtAsc(
                            examSubmissionId, pg.getPageId(), pg.getPageVersion()));
        }

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("examSubmissionId", sub.getExamSubmissionId());
        out.put("examPeriodId", sub.getExamPeriod().getExamPeriodId());
        out.put("title", sub.getExamPeriod().getTitle());
        out.put("sourceChannel", sub.getSourceChannel());
        out.put("publishedGradeVersionId", published.getGradeVersionId());
        out.put("versionNumber", published.getVersionNumber());
        out.put("totalScore", published.getTotalScore());
        out.put("maxScore", published.getMaxScore());
        out.put("generalComment", published.getGeneralComment());
        out.put("publishedAt", published.getPublishedAt());
        out.put("questionSnapshotJson", published.getQuestionScoresSnapshotJson());
        out.put("pages", activePages.stream().map(pg -> Map.of(
                "pageId", pg.getPageId(),
                "pageOrder", pg.getPageOrder(),
                "pageVersion", pg.getPageVersion(),
                "widthPx", pg.getWidthPx(),
                "heightPx", pg.getHeightPx())).toList());
        out.put("annotations", visibleBoxes.stream().map(a -> Map.of(
                "annotationId", a.getAnnotationId(),
                "questionId", a.getQuestion().getQuestionId(),
                "pageId", a.getPage().getPageId(),
                "pageVersion", a.getPageVersion(),
                "x", a.getBboxX(),
                "y", a.getBboxY(),
                "w", a.getBboxW(),
                "h", a.getBboxH(),
                "commentText", a.getCommentText())).toList());
        out.put("rechecks", recheckRepo.findByExamSubmission_ExamSubmissionIdOrderByCreatedAtDesc(examSubmissionId).stream()
                .map(r -> {
                    Map<String, Object> rm = new LinkedHashMap<>();
                    rm.put("recheckId", r.getRecheckId());
                    rm.put("questionId", r.getQuestion() != null ? r.getQuestion().getQuestionId() : null);
                    rm.put("reason", r.getReason());
                    rm.put("status", r.getStatus());
                    rm.put("teacherResponse", r.getTeacherResponse());
                    rm.put("beforeScore", r.getBeforeScore());
                    rm.put("afterScore", r.getAfterScore());
                    rm.put("createdAt", r.getCreatedAt());
                    rm.put("resolvedAt", r.getResolvedAt());
                    return rm;
                }).toList());
        return out;
    }

    @Transactional
    public Map<String, Object> submitRecheckRequest(String studentEmail, UUID examSubmissionId, StudentRecheckRequest req) {
        Student student = periodService.requireStudentForUpdate(studentEmail);
        ExamSubmission sub = submissionRepo.findForUpdate(examSubmissionId)
                .orElseThrow(() -> new ApiException("NOT_FOUND", "Không tìm thấy bài nộp.", HttpStatus.NOT_FOUND));
        if (sub.getStudent() == null || !sub.getStudent().getId().equals(student.getId())) {
            throw new ApiException("FORBIDDEN", "Không có quyền yêu cầu xem lại bài của học sinh khác.", HttpStatus.FORBIDDEN);
        }
        String reason = req.getReason().trim();
        if (req.getRequestId() != null) {
            var replay = recheckRepo.findByStudent_IdAndRequestId(student.getId(), req.getRequestId());
            if (replay.isPresent()) {
                GradeRecheckRequest previous = replay.get();
                UUID previousQuestion = previous.getQuestion() == null ? null : previous.getQuestion().getQuestionId();
                if (!examSubmissionId.equals(previous.getExamSubmission().getExamSubmissionId())
                        || !Objects.equals(req.getQuestionId(), previousQuestion)
                        || !reason.equals(previous.getReason())) {
                    throw new ApiException("IDEMPOTENCY_CONFLICT",
                            "Mã yêu cầu đã được dùng cho nội dung khác.", HttpStatus.CONFLICT);
                }
                return toRecheckDto(previous);
            }
        }
        if (sub.getCurrentPublishedVersionId() == null) {
            throw new ApiException("NOT_PUBLISHED", "Chỉ gửi yêu cầu xem lại cho bài đã được trả.", HttpStatus.CONFLICT);
        }

        List<GradeRecheckRequest> openReqs = recheckRepo.findByExamSubmission_ExamSubmissionIdAndStatusIn(
                examSubmissionId, List.of("SUBMITTED", "REVIEWING"));
        boolean duplicateOpenTarget = openReqs.stream().anyMatch(r -> {
            UUID existingQ = r.getQuestion() != null ? r.getQuestion().getQuestionId() : null;
            return Objects.equals(existingQ, req.getQuestionId());
        });
        if (duplicateOpenTarget) {
            throw new ApiException("RECHECK_ALREADY_OPEN",
                    "Em đã có yêu cầu xem lại đang chờ xử lý cho mục này.", HttpStatus.CONFLICT);
        }

        ExamGradeVersion published = gradeVersionRepo.findById(sub.getCurrentPublishedVersionId()).orElseThrow();
        ExamQuestion targetQ = null;
        if (req.getQuestionId() != null) {
            targetQ = loadQuestionsForSubmission(sub).stream()
                    .filter(question -> question.getQuestionId().equals(req.getQuestionId()))
                    .findFirst()
                    .orElseThrow(() -> new ApiException("NOT_FOUND", "Không tìm thấy câu hỏi trong bài nộp.", HttpStatus.NOT_FOUND));
        }

        GradeRecheckRequest rr = new GradeRecheckRequest();
        rr.setExamSubmission(sub);
        rr.setPublishedGradeVersion(published);
        rr.setQuestion(targetQ);
        rr.setStudent(student);
        rr.setRequestId(req.getRequestId());
        rr.setReason(reason);
        rr.setStatus("SUBMITTED");
        rr.setBeforeScore(published.getTotalScore());
        rr = recheckRepo.save(rr);
        return toRecheckDto(rr);
    }

    @Transactional
    public Map<String, Object> replyToRecheckRequest(String teacherEmail, UUID recheckId, TeacherRecheckReplyRequest req) {
        Teacher teacher = periodService.requireTeacher(teacherEmail);
        UUID submissionId = recheckRepo.findSubmissionId(recheckId)
                .orElseThrow(() -> new ApiException("NOT_FOUND", "Không tìm thấy yêu cầu xem lại.", HttpStatus.NOT_FOUND));
        ExamSubmission sub = submissionRepo.findForUpdate(submissionId)
                .orElseThrow(() -> new ApiException("NOT_FOUND", "Không tìm thấy bài nộp.", HttpStatus.NOT_FOUND));
        if (!sub.getExamPeriod().isOwnedByTeacher(teacher.getId())) {
            throw new ApiException("FORBIDDEN", "Bạn không phụ trách lớp của học sinh này.", HttpStatus.FORBIDDEN);
        }

        String payloadHash = idempotencyService.hashPayload(Map.of("recheckId", recheckId, "req", req));
        if (req.getOperationId() != null) {
            var replay = idempotencyService.findReplay(teacher.getId(), "TEACHER_REPLY_RECHECK", req.getOperationId(), payloadHash, Map.class);
            if (replay.isPresent()) {
                @SuppressWarnings("unchecked")
                Map<String, Object> body = replay.get().getBody();
                return body;
            }
        }

        GradeRecheckRequest recheck = recheckRepo.findById(recheckId)
                .orElseThrow(() -> new ApiException("NOT_FOUND", "Không tìm thấy yêu cầu xem lại.", HttpStatus.NOT_FOUND));
        if ("RESOLVED".equals(recheck.getStatus())) {
            throw new ApiException("RECHECK_ALREADY_RESOLVED", "Yêu cầu xem lại này đã được giải quyết.", HttpStatus.CONFLICT);
        }

        ExamGradeVersion publishedBefore = gradeVersionRepo.findById(sub.getCurrentPublishedVersionId()).orElseThrow();
        ExamGradeVersion latestBefore = gradeVersionRepo
                .findFirstByExamSubmission_ExamSubmissionIdOrderByVersionNumberDesc(sub.getExamSubmissionId())
                .orElse(publishedBefore);
        if (req.getExpectedLockVersion() != null && !req.getExpectedLockVersion().equals(latestBefore.getLockVersion())) {
            throw new ApiException("VERSION_CONFLICT", "Bản điểm đã thay đổi từ tab khác. Vui lòng tải lại.", HttpStatus.CONFLICT);
        }

        Instant now = Instant.now();
        ExamGradeVersion resolvedVersion = publishedBefore;

        if (req.isReviseGrades() || req.isCommentOnly()) {
            SaveGradingRequest saveReq = new SaveGradingRequest();
            saveReq.setExpectedLockVersion(req.getExpectedLockVersion());
            saveReq.setEditClassification(req.isCommentOnly() ? "COMMENT_ONLY" : "RECHECK_RESPONSE");
            saveReq.setReason(req.getTeacherResponse());
            saveReq.setGeneralComment(req.getGeneralComment() != null ? req.getGeneralComment() : publishedBefore.getGeneralComment());
            saveReq.setQuestionGrades(req.isCommentOnly() ? List.of() : (req.getQuestionGrades() != null ? req.getQuestionGrades() : List.of()));
            saveReq.setAnnotations(req.getAnnotations());
            saveReq.setFinalizeSubmission(false);
            saveGrading(teacherEmail, sub.getExamSubmissionId(), saveReq);

            List<ExamQuestion> questions = loadQuestionsForSubmission(sub);
            resolvedVersion = createNextGradeVersion(
                    sub,
                    teacher,
                    questions,
                    req.isCommentOnly() ? "COMMENT_ONLY" : "RECHECK_RESPONSE",
                    req.getTeacherResponse(),
                    saveReq.getGeneralComment(),
                    true);
            sub.setCurrentPublishedVersionId(resolvedVersion.getGradeVersionId());
            sub.setStatus("PUBLISHED");
            sub.setUpdatedAt(now);
            submissionRepo.save(sub);
        }

        recheck.setStatus("RESOLVED");
        recheck.setTeacherResponse(req.getTeacherResponse().trim());
        recheck.setResolvedGradeVersion(resolvedVersion);
        recheck.setBeforeScore(publishedBefore.getTotalScore());
        recheck.setAfterScore(resolvedVersion.getTotalScore());
        recheck.setResolvedAt(now);
        recheck.setUpdatedAt(now);
        recheck = recheckRepo.save(recheck);

        Map<String, Object> result = getTeacherSubmissionDetail(teacherEmail, sub.getExamSubmissionId());
        result.put("resolvedRecheck", toRecheckDto(recheck));
        idempotencyService.saveRecord(teacher.getId(), "TEACHER_REPLY_RECHECK", req.getOperationId(), payloadHash, 200, result);
        return result;
    }

    // ─────────────────────────────────────────────────────────────────────────────
    // RUBRIC RULE LEARNING, IMPACT PREVIEW & REUSE
    // ─────────────────────────────────────────────────────────────────────────────

    @Transactional
    public Map<String, Object> createAndApplyRubricRule(String teacherEmail, CreateRubricRuleRequest req) {
        Teacher teacher = periodService.requireTeacher(teacherEmail);
        String payloadHash = idempotencyService.hashPayload(req);
        if (req.getOperationId() != null) {
            var replay = idempotencyService.findReplay(teacher.getId(), "TEACHER_CREATE_RUBRIC", req.getOperationId(), payloadHash, Map.class);
            if (replay.isPresent()) {
                @SuppressWarnings("unchecked")
                Map<String, Object> body = replay.get().getBody();
                return body;
            }
        }

        ExamPeriod period = null;
        if (req.getExamPeriodId() != null) {
            period = periodService.requireOwnedPeriod(teacher, req.getExamPeriodId());
        }

        int nextVer = rubricRepo.findByTeacher_IdAndActiveTrueOrderByConfirmedAtDesc(teacher.getId()).stream()
                .filter(r -> Objects.equals(r.getQuestionCode(), req.getQuestionCode()) && r.getTitle().equals(req.getTitle().trim()))
                .mapToInt(RubricRule::getRuleVersion).max().orElse(0) + 1;

        RubricRule rule = new RubricRule();
        rule.setTeacher(teacher);
        rule.setExamPeriod(period);
        rule.setQuestionCode(req.getQuestionCode());
        rule.setRuleVersion(nextVer);
        rule.setTitle(req.getTitle().trim());
        rule.setConditionSpecJson(req.getConditionSpecJson() != null ? req.getConditionSpecJson() : "{}");
        rule.setStepCriteriaJson(req.getStepCriteriaJson() != null ? req.getStepCriteriaJson() : "[]");
        rule.setTargetScore(req.getTargetScore());
        rule.setSourceType("TEACHER_RULE");
        rule.setScopeType(req.getScopeType().trim().toUpperCase(Locale.ROOT));
        rule.setActive(true);
        rule.setConfirmedBy(teacher);
        rule.setConfirmedAt(Instant.now());
        final RubricRule savedRule = rubricRepo.save(rule);

        List<UUID> affectedSubmissionIds = new ArrayList<>();
        if (req.isApplyImmediately() && period != null && req.getQuestionCode() != null) {
            List<ExamSubmission> candidates = submissionRepo.findByExamPeriod_ExamPeriodIdOrderByCreatedAtAsc(period.getExamPeriodId())
                    .stream()
                    .filter(s -> !"ABSENT_NO_PAPER".equals(s.getStatus())
                            && !"FINALIZED".equals(s.getStatus())
                            && !"PUBLISHED".equals(s.getStatus()))
                    .filter(s -> !"SELECTED_SUBMISSIONS".equals(savedRule.getScopeType())
                            || (req.getSelectedSubmissionIds() != null && req.getSelectedSubmissionIds().contains(s.getExamSubmissionId())))
                    .toList();

            for (ExamSubmission s : candidates) {
                for (ExamQuestion q : loadQuestionsForSubmission(s)) {
                    if (req.getQuestionCode().equals(q.getQuestionCode())) {
                        if (savedRule.getTargetScore() != null && savedRule.getTargetScore().compareTo(q.getMaxScore()) <= 0) {
                            ExamQuestionGrade g = qGradeRepo
                                    .findByExamSubmission_ExamSubmissionIdAndQuestion_QuestionId(s.getExamSubmissionId(), q.getQuestionId())
                                    .orElseGet(ExamQuestionGrade::new);
                            g.setExamSubmission(s);
                            g.setQuestion(q);
                            g.setTeacherScore(savedRule.getTargetScore());
                            g.setAppliedRubricRule(savedRule);
                            g.setAppliedRubricVersion(savedRule.getRuleVersion());
                            g.setStatus("GRADED");
                            g.setUpdatedAt(Instant.now());
                            qGradeRepo.save(g);
                            affectedSubmissionIds.add(s.getExamSubmissionId());
                        }
                    }
                }
            }
        }

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("ruleId", savedRule.getRuleId());
        out.put("title", savedRule.getTitle());
        out.put("ruleVersion", savedRule.getRuleVersion());
        out.put("scopeType", savedRule.getScopeType());
        out.put("targetScore", savedRule.getTargetScore());
        out.put("questionCode", savedRule.getQuestionCode());
        out.put("appliedSubmissionCount", affectedSubmissionIds.size());
        out.put("appliedSubmissionIds", affectedSubmissionIds);
        idempotencyService.saveRecord(teacher.getId(), "TEACHER_CREATE_RUBRIC", req.getOperationId(), payloadHash, 201, out);
        return out;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> previewRubricImpact(String teacherEmail, UUID examPeriodId, String questionCode) {
        Teacher teacher = periodService.requireTeacher(teacherEmail);
        periodService.requireOwnedPeriod(teacher, examPeriodId);
        List<Map<String, Object>> candidates = submissionRepo.findByExamPeriod_ExamPeriodIdOrderByCreatedAtAsc(examPeriodId)
                .stream()
                .filter(s -> !"ABSENT_NO_PAPER".equals(s.getStatus())
                        && !"FINALIZED".equals(s.getStatus())
                        && !"PUBLISHED".equals(s.getStatus()))
                .map(s -> Map.<String, Object>of(
                        "examSubmissionId", s.getExamSubmissionId(),
                        "studentName", s.getStudent() != null ? s.getStudent().getDisplayName() : "Chưa gán",
                        "status", s.getStatus()))
                .toList();
        return Map.of(
                "examPeriodId", examPeriodId,
                "questionCode", questionCode != null ? questionCode : "",
                "eligibleCount", candidates.size(),
                "candidates", candidates);
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> listTeacherRubricRules(String teacherEmail) {
        Teacher teacher = periodService.requireTeacher(teacherEmail);
        return rubricRepo.findByTeacher_IdAndActiveTrueOrderByConfirmedAtDesc(teacher.getId()).stream()
                .map(r -> {
                    Map<String, Object> m = new LinkedHashMap<>();
                    m.put("ruleId", r.getRuleId());
                    m.put("title", r.getTitle());
                    m.put("ruleVersion", r.getRuleVersion());
                    m.put("questionCode", r.getQuestionCode());
                    m.put("scopeType", r.getScopeType());
                    m.put("targetScore", r.getTargetScore());
                    m.put("stepCriteriaJson", r.getStepCriteriaJson());
                    m.put("conditionSpecJson", r.getConditionSpecJson());
                    m.put("confirmedAt", r.getConfirmedAt());
                    return m;
                }).toList();
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getTeacherSubmissionDetail(String teacherEmail, UUID examSubmissionId) {
        Teacher teacher = periodService.requireTeacher(teacherEmail);
        ExamSubmission sub = submissionRepo.findById(examSubmissionId)
                .orElseThrow(() -> new ApiException("NOT_FOUND", "Không tìm thấy bài nộp.", HttpStatus.NOT_FOUND));
        if (!sub.getExamPeriod().isOwnedByTeacher(teacher.getId())) {
            throw new ApiException("FORBIDDEN", "Bạn không có quyền xem bài làm này.", HttpStatus.FORBIDDEN);
        }

        List<ExamQuestion> questions = loadQuestionsForSubmission(sub);
        List<ExamQuestionGrade> grades = qGradeRepo.findByExamSubmission_ExamSubmissionId(examSubmissionId);
        Map<UUID, ExamQuestionGrade> gradeByQ = new HashMap<>();
        for (ExamQuestionGrade g : grades) {
            gradeByQ.put(g.getQuestion().getQuestionId(), g);
        }

        List<ExamSubmissionPage> activePages = subPageRepo
                .findByExamSubmission_ExamSubmissionIdAndIsActiveTrueOrderByPageOrderAscCreatedAtAsc(examSubmissionId);
        List<ExamErrorAnnotation> activeBoxes = new ArrayList<>();
        for (ExamSubmissionPage pg : activePages) {
            activeBoxes.addAll(annotationRepo
                    .findByExamSubmission_ExamSubmissionIdAndPage_PageIdAndPageVersionAndDeletedFalseOrderByCreatedAtAsc(
                            examSubmissionId, pg.getPageId(), pg.getPageVersion()));
        }

        List<ExamGradeVersion> versions = gradeVersionRepo.findByExamSubmission_ExamSubmissionIdOrderByVersionNumberDesc(examSubmissionId);
        int currentLockVersion = versions.isEmpty() ? 0 : versions.get(0).getLockVersion();

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("examSubmissionId", sub.getExamSubmissionId());
        out.put("examPeriodId", sub.getExamPeriod().getExamPeriodId());
        out.put("examTitle", sub.getExamPeriod().getTitle());
        out.put("studentId", sub.getStudent() != null ? sub.getStudent().getId() : null);
        out.put("studentName", sub.getStudent() != null ? sub.getStudent().getDisplayName() : "Chưa gán học sinh");
        out.put("sourceChannel", sub.getSourceChannel());
        out.put("variantCode", sub.getVariantCode());
        out.put("specVersionNumber", sub.getSpecVersion().getVersionNumber());
        out.put("status", sub.getStatus());
        out.put("lockVersion", currentLockVersion);
        out.put("currentPublishedVersionId", sub.getCurrentPublishedVersionId());
        out.put("pages", activePages.stream().map(pg -> Map.of(
                "pageId", pg.getPageId(),
                "pageOrder", pg.getPageOrder(),
                "pageVersion", pg.getPageVersion(),
                "widthPx", pg.getWidthPx(),
                "heightPx", pg.getHeightPx(),
                "orientationDeg", pg.getOrientationDeg(),
                "exceptionFlag", pg.getExceptionFlag() != null ? pg.getExceptionFlag() : "")).toList());
        out.put("questions", questions.stream().map(q -> {
            ExamQuestionGrade g = gradeByQ.get(q.getQuestionId());
            Map<String, Object> qm = new LinkedHashMap<>();
            qm.put("questionId", q.getQuestionId());
            qm.put("questionCode", q.getQuestionCode());
            qm.put("displayOrder", q.getDisplayOrder());
            qm.put("promptText", q.getPromptText());
            qm.put("normalizedExpression", q.getNormalizedExpression());
            qm.put("referenceAnswer", q.getReferenceAnswer());
            qm.put("maxScore", q.getMaxScore());
            qm.put("criteriaJson", q.getCriteriaJson());
            qm.put("ocrTranscript", g != null ? g.getOcrTranscript() : null);
            qm.put("aiProposedScore", g != null ? g.getAiProposedScore() : null);
            qm.put("aiStatus", g != null ? g.getAiStatus() : "PENDING");
            qm.put("aiReason", g != null ? g.getAiReason() : null);
            qm.put("teacherScore", g != null ? g.getTeacherScore() : null);
            qm.put("teacherCriteriaScoresJson", g != null ? g.getTeacherCriteriaScoresJson() : "[]");
            qm.put("teacherComment", g != null ? g.getTeacherComment() : null);
            qm.put("gradeStatus", g != null ? g.getStatus() : "PENDING");
            return qm;
        }).toList());
        out.put("annotations", activeBoxes.stream().map(a -> Map.of(
                "annotationId", a.getAnnotationId(),
                "questionId", a.getQuestion().getQuestionId(),
                "pageId", a.getPage().getPageId(),
                "pageVersion", a.getPageVersion(),
                "x", a.getBboxX(),
                "y", a.getBboxY(),
                "w", a.getBboxW(),
                "h", a.getBboxH(),
                "commentText", a.getCommentText(),
                "sourceType", a.getSourceType())).toList());
        out.put("gradeHistory", versions.stream().map(v -> {
            Map<String, Object> vm = new LinkedHashMap<>();
            vm.put("gradeVersionId", v.getGradeVersionId());
            vm.put("versionNumber", v.getVersionNumber());
            vm.put("totalScore", v.getTotalScore());
            vm.put("maxScore", v.getMaxScore());
            vm.put("editClassification", v.getEditClassification());
            vm.put("reason", v.getReason());
            vm.put("isPublished", v.isPublished());
            vm.put("publishedAt", v.getPublishedAt());
            vm.put("createdAt", v.getCreatedAt());
            return vm;
        }).toList());
        out.put("recheckRequests", recheckRepo.findByExamSubmission_ExamSubmissionIdOrderByCreatedAtDesc(examSubmissionId).stream()
                .map(this::toRecheckDto).toList());
        return out;
    }

    private ExamGradeVersion createNextGradeVersion(
            ExamSubmission sub,
            Teacher teacher,
            List<ExamQuestion> questions,
            String classification,
            String reason,
            String generalComment,
            boolean publishNow) {
        List<ExamQuestionGrade> grades = qGradeRepo.findByExamSubmission_ExamSubmissionId(sub.getExamSubmissionId());
        Map<UUID, ExamQuestionGrade> byQ = new HashMap<>();
        for (ExamQuestionGrade g : grades) {
            byQ.put(g.getQuestion().getQuestionId(), g);
        }

        BigDecimal total = BigDecimal.ZERO;
        BigDecimal max = BigDecimal.ZERO;
        List<Map<String, Object>> snapshot = new ArrayList<>();
        for (ExamQuestion q : questions) {
            max = max.add(q.getMaxScore());
            ExamQuestionGrade g = byQ.get(q.getQuestionId());
            BigDecimal qScore = g != null && g.getTeacherScore() != null
                    ? g.getTeacherScore()
                    : (g != null && g.getAiProposedScore() != null ? g.getAiProposedScore() : null);
            if (qScore != null) {
                if (qScore.compareTo(q.getMaxScore()) > 0) {
                    throw new ApiException("SCORE_OUT_OF_RANGE", "Điểm câu vượt thang.", HttpStatus.BAD_REQUEST);
                }
                total = total.add(qScore);
            }
            Map<String, Object> item = new LinkedHashMap<>();
            item.put("questionId", q.getQuestionId());
            item.put("questionCode", q.getQuestionCode());
            item.put("promptText", q.getPromptText());
            item.put("score", qScore);
            item.put("maxScore", q.getMaxScore());
            item.put("comment", g != null ? g.getTeacherComment() : null);
            snapshot.add(item);
        }

        Optional<ExamGradeVersion> prevOpt = gradeVersionRepo
                .findFirstByExamSubmission_ExamSubmissionIdOrderByVersionNumberDesc(sub.getExamSubmissionId());
        int nextVer = prevOpt.map(v -> v.getVersionNumber() + 1).orElse(1);
        int nextLock = prevOpt.map(v -> v.getLockVersion() + 1).orElse(1);

        ExamGradeVersion gv = new ExamGradeVersion();
        gv.setExamSubmission(sub);
        gv.setVersionNumber(nextVer);
        gv.setLockVersion(nextLock);
        gv.setTotalScore(total);
        gv.setMaxScore(max.compareTo(BigDecimal.ZERO) > 0 ? max : BigDecimal.ONE);
        try {
            gv.setQuestionScoresSnapshotJson(objectMapper.writeValueAsString(snapshot));
        } catch (Exception ignored) {
            gv.setQuestionScoresSnapshotJson("[]");
        }
        gv.setGeneralComment(generalComment);
        gv.setReason(reason);
        gv.setEditClassification(classification != null ? classification : "INITIAL_FINALIZE");
        gv.setPublished(publishNow);
        gv.setPublishedAt(publishNow ? Instant.now() : null);
        gv.setCreatedBy(teacher);
        return gradeVersionRepo.save(gv);
    }

    private List<ExamQuestion> loadQuestionsForSubmission(ExamSubmission sub) {
        List<ExamQuestion> qList = questionRepo.findBySpecVersion_SpecVersionIdAndVariantCodeOrderByDisplayOrderAsc(
                sub.getSpecVersion().getSpecVersionId(), sub.getVariantCode());
        if (qList.isEmpty() && !"DEFAULT".equals(sub.getVariantCode())) {
            qList = questionRepo.findBySpecVersion_SpecVersionIdAndVariantCodeOrderByDisplayOrderAsc(
                    sub.getSpecVersion().getSpecVersionId(), "DEFAULT");
        }
        return qList;
    }

    private boolean isFiniteNormalizedBox(double x, double y, double w, double h) {
        return Double.isFinite(x) && Double.isFinite(y) && Double.isFinite(w) && Double.isFinite(h)
                && x >= 0.0 && y >= 0.0 && w > 0.0 && h > 0.0 && (x + w) <= 1.0001 && (y + h) <= 1.0001;
    }

    private Map<String, Object> toRecheckDto(GradeRecheckRequest r) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("recheckId", r.getRecheckId());
        m.put("examSubmissionId", r.getExamSubmission().getExamSubmissionId());
        m.put("questionId", r.getQuestion() != null ? r.getQuestion().getQuestionId() : null);
        m.put("studentId", r.getStudent().getId());
        m.put("studentName", r.getStudent().getDisplayName());
        m.put("reason", r.getReason());
        m.put("status", r.getStatus());
        m.put("teacherResponse", r.getTeacherResponse());
        m.put("beforeScore", r.getBeforeScore());
        m.put("afterScore", r.getAfterScore());
        m.put("createdAt", r.getCreatedAt());
        m.put("resolvedAt", r.getResolvedAt());
        return m;
    }
}
