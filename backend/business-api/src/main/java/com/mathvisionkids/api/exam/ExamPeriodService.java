package com.mathvisionkids.api.exam;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.mathvisionkids.api.classroom.Classroom;
import com.mathvisionkids.api.classroom.ClassroomRepository;
import com.mathvisionkids.api.common.ApiException;
import com.mathvisionkids.api.storage.ByteArrayMultipartFile;
import com.mathvisionkids.api.storage.ObjectStorageService;
import com.mathvisionkids.api.user.Student;
import com.mathvisionkids.api.user.StudentRepository;
import com.mathvisionkids.api.user.Teacher;
import com.mathvisionkids.api.user.TeacherRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.math.BigDecimal;
import java.text.Normalizer;
import java.time.Duration;
import java.time.Instant;
import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static com.mathvisionkids.api.exam.ExamDtos.*;

@Service
public class ExamPeriodService {
    private static final Pattern VARIANT_TAG = Pattern.compile("(?i)(?:^|[_\\-\\s])(?:de|ma|variant)?([AB])(?:[_\\-.\\s]|$)");

    private final ExamPeriodRepository periodRepo;
    private final ExamSpecVersionRepository specRepo;
    private final ExamSourceAssetRepository assetRepo;
    private final ExamSourcePageRepository sourcePageRepo;
    private final ExamQuestionRepository questionRepo;
    private final TimedStudentOverrideRepository overrideRepo;
    private final TimedAttemptRepository attemptRepo;
    private final ExamSubmissionRepository submissionRepo;
    private final ExamSubmissionPageRepository subPageRepo;
    private final ClassroomRepository classroomRepo;
    private final TeacherRepository teacherRepo;
    private final StudentRepository studentRepo;
    private final ObjectStorageService storage;
    private final ExamDocumentProcessor docProcessor;
    private final ExamIdempotencyService idempotencyService;
    private final ObjectMapper objectMapper;

    public ExamPeriodService(
            ExamPeriodRepository periodRepo,
            ExamSpecVersionRepository specRepo,
            ExamSourceAssetRepository assetRepo,
            ExamSourcePageRepository sourcePageRepo,
            ExamQuestionRepository questionRepo,
            TimedStudentOverrideRepository overrideRepo,
            TimedAttemptRepository attemptRepo,
            ExamSubmissionRepository submissionRepo,
            ExamSubmissionPageRepository subPageRepo,
            ClassroomRepository classroomRepo,
            TeacherRepository teacherRepo,
            StudentRepository studentRepo,
            ObjectStorageService storage,
            ExamDocumentProcessor docProcessor,
            ExamIdempotencyService idempotencyService,
            ObjectMapper objectMapper) {
        this.periodRepo = periodRepo;
        this.specRepo = specRepo;
        this.assetRepo = assetRepo;
        this.sourcePageRepo = sourcePageRepo;
        this.questionRepo = questionRepo;
        this.overrideRepo = overrideRepo;
        this.attemptRepo = attemptRepo;
        this.submissionRepo = submissionRepo;
        this.subPageRepo = subPageRepo;
        this.classroomRepo = classroomRepo;
        this.teacherRepo = teacherRepo;
        this.studentRepo = studentRepo;
        this.storage = storage;
        this.docProcessor = docProcessor;
        this.idempotencyService = idempotencyService;
        this.objectMapper = objectMapper;
    }

    @Transactional
    public Map<String, Object> createPeriod(String teacherEmail, CreateExamPeriodRequest req) {
        Teacher teacher = requireTeacher(teacherEmail);
        String sourceMode = req.getSourceMode().trim().toUpperCase(Locale.ROOT);
        if (!"PAPER_EXAM".equals(sourceMode) && !"TIMED_HOMEWORK".equals(sourceMode)) {
            throw new ApiException("VALIDATION_ERROR", "Nguồn bài phải là PAPER_EXAM hoặc TIMED_HOMEWORK.", HttpStatus.BAD_REQUEST);
        }
        if ("TIMED_HOMEWORK".equals(sourceMode)) {
            validateSchedule(req.getWorkOpensAt(), req.getWorkClosesAt(), req.getDurationMinutes(), req.getUploadGraceMinutes());
        }

        if (req.getCreationRequestId() != null) {
            teacherRepo.lockForAssignmentCreation(teacher.getId()).orElseThrow();
            var existing = periodRepo.findByTeacher_IdAndCreationRequestId(teacher.getId(), req.getCreationRequestId());
            if (existing.isPresent()) {
                ExamPeriod saved = existing.get();
                if (!req.getClassId().equals(saved.getClassroom().getClassId())
                        || !req.getTitle().trim().equals(saved.getTitle())
                        || !sourceMode.equals(saved.getSourceMode())) {
                    throw new ApiException("IDEMPOTENCY_CONFLICT", "Mã tạo kỳ thi đã được dùng cho nội dung khác.", HttpStatus.CONFLICT);
                }
                return buildPeriodSummary(saved);
            }
        }

        Classroom classroom = classroomRepo.findById(req.getClassId())
                .orElseThrow(() -> new ApiException("NOT_FOUND", "Không tìm thấy lớp học.", HttpStatus.NOT_FOUND));
        if (!teacher.getId().equals(classroom.getTeacher().getId())) {
            throw new ApiException("FORBIDDEN", "Bạn không phụ trách lớp học này.", HttpStatus.FORBIDDEN);
        }

        ExamPeriod period = new ExamPeriod();
        period.setCreationRequestId(req.getCreationRequestId());
        period.setClassroom(classroom);
        period.setTeacher(teacher);
        period.setTitle(req.getTitle().trim());
        period.setSourceMode(sourceMode);
        period.setStatus("DRAFT");
        period.setLockTutorDuringWork(req.isLockTutorDuringWork());
        period.setWorkOpensAt(req.getWorkOpensAt());
        period.setWorkClosesAt(req.getWorkClosesAt());
        period.setDurationMinutes(req.getDurationMinutes());
        period.setUploadGraceMinutes(req.getUploadGraceMinutes() != null ? req.getUploadGraceMinutes() : 5);
        period = periodRepo.save(period);

        ExamSpecVersion spec = new ExamSpecVersion();
        spec.setExamPeriod(period);
        spec.setVersionNumber(1);
        spec.setStatus("DRAFT");
        spec = specRepo.save(spec);

        if ("PAPER_EXAM".equals(sourceMode)) {
            seedClassRosterSubmissions(period, spec, classroom.getStudents());
        }
        return buildPeriodSummary(period);
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> listTeacherPeriods(String teacherEmail) {
        Teacher teacher = requireTeacher(teacherEmail);
        return periodRepo.findByTeacher_IdOrderByCreatedAtDesc(teacher.getId()).stream()
                .map(this::buildPeriodSummary)
                .toList();
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getTeacherPeriodDetail(String teacherEmail, UUID examPeriodId) {
        Teacher teacher = requireTeacher(teacherEmail);
        ExamPeriod period = requireOwnedPeriod(teacher, examPeriodId);
        return buildPeriodDetail(period);
    }

    @Transactional
    public Map<String, Object> uploadSpecAssets(
            String teacherEmail,
            UUID examPeriodId,
            String assetRole,
            String variantCode,
            List<MultipartFile> files) {
        Teacher teacher = requireTeacher(teacherEmail);
        ExamPeriod period = requireOwnedPeriodForUpdate(teacher, examPeriodId);
        String role = assetRole == null ? "" : assetRole.trim().toUpperCase(Locale.ROOT);
        if (!"PROMPT_DOC".equals(role) && !"ANSWER_KEY_DOC".equals(role)) {
            throw new ApiException("VALIDATION_ERROR", "assetRole phải là PROMPT_DOC hoặc ANSWER_KEY_DOC.", HttpStatus.BAD_REQUEST);
        }
        if (files == null || files.isEmpty()) {
            throw new ApiException("VALIDATION_ERROR", "Vui lòng chọn ít nhất 1 tệp PDF, JPEG hoặc PNG.", HttpStatus.BAD_REQUEST);
        }

        ExamSpecVersion spec = getOrCreateEditableDraftSpec(period);
        String safeVariant = normalizeVariant(variantCode);
        if (!"DEFAULT".equals(safeVariant)) {
            spec.setHasVariants(true);
            specRepo.save(spec);
        }

        List<Map<String, Object>> accepted = new ArrayList<>();
        List<Map<String, Object>> rejected = new ArrayList<>();

        int existingPages = sourcePageRepo
                .findBySpecVersion_SpecVersionIdAndAssetRoleOrderByVariantCodeAscPageIndexAsc(spec.getSpecVersionId(), role)
                .size();

        for (MultipartFile file : files) {
            String filename = file.getOriginalFilename() != null ? file.getOriginalFilename() : "document";
            try {
                byte[] rawBytes = file.getBytes();
                List<ExamDocumentProcessor.NormalizedPage> pages = docProcessor.ingestDocumentOrImage(
                        rawBytes, filename, file.getContentType(), 0);
                String masterType = docProcessor.isPdf(rawBytes) ? "application/pdf"
                        : pages.get(0).contentType();
                String storedAssetKey = storage.store(
                        new ByteArrayMultipartFile(rawBytes, "asset", sanitizeFilename(filename), masterType),
                        "exam-specs/" + examPeriodId);

                ExamSourceAsset asset = new ExamSourceAsset();
                asset.setSpecVersion(spec);
                asset.setAssetRole(role);
                asset.setVariantCode(safeVariant);
                asset.setOriginalFilename(filename);
                asset.setContentType(masterType);
                asset.setFileSize((long) rawBytes.length);
                asset.setStorageKey(storedAssetKey);
                asset.setSha256(docProcessor.sha256(rawBytes));
                asset.setPageCount(pages.size());
                asset.setParseStatus("PARSED");
                asset = assetRepo.save(asset);

                for (ExamDocumentProcessor.NormalizedPage p : pages) {
                    existingPages++;
                    String ext = "image/png".equals(p.contentType()) ? ".png" : ".jpg";
                    String pageKey = storage.store(
                            new ByteArrayMultipartFile(p.pngOrJpegBytes(), "page", "page-" + existingPages + ext, p.contentType()),
                            "exam-spec-pages/" + examPeriodId);
                    ExamSourcePage sp = new ExamSourcePage();
                    sp.setAsset(asset);
                    sp.setSpecVersion(spec);
                    sp.setAssetRole(role);
                    sp.setVariantCode(safeVariant);
                    sp.setPageIndex(existingPages);
                    sp.setStorageKey(pageKey);
                    sp.setContentType(p.contentType());
                    sp.setFileSize((long) p.pngOrJpegBytes().length);
                    sp.setWidthPx(p.widthPx());
                    sp.setHeightPx(p.heightPx());
                    sp.setExtractedText(p.extractedText());
                    sourcePageRepo.save(sp);
                }
                accepted.add(Map.of(
                        "assetId", asset.getAssetId(),
                        "filename", filename,
                        "variantCode", safeVariant,
                        "pageCount", pages.size()));
            } catch (Exception ex) {
                rejected.add(Map.of(
                        "filename", filename,
                        "reason", ex instanceof ApiException apiEx ? apiEx.getMessage() : "Không đọc được tệp hợp lệ."));
            }
        }

        // Rebuild extracted draft questions for this spec whenever prompt or answer key updates
        if (!accepted.isEmpty()) {
            rebuildDraftQuestionsFromExtractedPages(spec);
        }

        Map<String, Object> result = new LinkedHashMap<>(buildPeriodDetail(period));
        result.put("acceptedFiles", accepted);
        result.put("rejectedFiles", rejected);
        return result;
    }

    private void rebuildDraftQuestionsFromExtractedPages(ExamSpecVersion spec) {
        List<ExamSourcePage> allPages = sourcePageRepo
                .findBySpecVersion_SpecVersionIdOrderByAssetRoleAscVariantCodeAscPageIndexAsc(spec.getSpecVersionId());
        StringBuilder promptText = new StringBuilder();
        StringBuilder keyText = new StringBuilder();
        for (ExamSourcePage p : allPages) {
            if (p.getExtractedText() == null || p.getExtractedText().isBlank()) continue;
            if ("PROMPT_DOC".equals(p.getAssetRole())) {
                if (!"DEFAULT".equals(p.getVariantCode())) {
                    promptText.append("\nMã đề ").append(p.getVariantCode()).append('\n');
                }
                promptText.append(p.getExtractedText()).append('\n');
            } else if ("ANSWER_KEY_DOC".equals(p.getAssetRole())) {
                if (!"DEFAULT".equals(p.getVariantCode())) {
                    keyText.append("\nMã đề ").append(p.getVariantCode()).append('\n');
                }
                keyText.append(p.getExtractedText()).append('\n');
            }
        }
        List<ExamDocumentProcessor.ExtractedQuestionDraft> extracted =
                docProcessor.extractDraftQuestions(promptText.toString(), keyText.toString());
        if (extracted.isEmpty()) {
            return;
        }
        List<ExamQuestion> existingQuestions = questionRepo
                .findBySpecVersion_SpecVersionIdOrderByVariantCodeAscDisplayOrderAsc(spec.getSpecVersionId());
        Map<String, ExamQuestion> existingByKey = new HashMap<>();
        for (ExamQuestion q : existingQuestions) {
            existingByKey.put(q.getVariantCode() + ":" + q.getQuestionCode(), q);
        }
        boolean hasVariants = spec.isHasVariants();
        for (ExamDocumentProcessor.ExtractedQuestionDraft d : extracted) {
            String vCode = normalizeVariant(d.variantCode());
            if (!"DEFAULT".equals(vCode)) hasVariants = true;
            String mapKey = vCode + ":" + d.questionCode();
            ExamQuestion q = existingByKey.getOrDefault(mapKey, new ExamQuestion());
            q.setSpecVersion(spec);
            q.setQuestionCode(d.questionCode());
            q.setDisplayOrder(d.displayOrder());
            q.setVariantCode(vCode);
            q.setPromptText(d.promptText());
            q.setNormalizedExpression(d.normalizedExpression());
            q.setReferenceAnswer(d.referenceAnswer());
            if (q.getMaxScore() == null) {
                q.setMaxScore(d.maxScore());
            }
            if (q.getCriteriaJson() == null || q.getCriteriaJson().isBlank() || "[]".equals(q.getCriteriaJson())) {
                BigDecimal half = q.getMaxScore().divide(new BigDecimal("2"), 2, java.math.RoundingMode.HALF_UP);
                BigDecimal rem = q.getMaxScore().subtract(half);
                try {
                    q.setCriteriaJson(objectMapper.writeValueAsString(List.of(
                            Map.of("label", "Đặt tính đúng", "maxPoints", half),
                            Map.of("label", "Kết quả đúng", "maxPoints", rem)
                    )));
                } catch (Exception ignored) {
                    q.setCriteriaJson("[]");
                }
            }
            q.setDiscrepancyNote(d.discrepancyNote());
            q.setDiscrepancyResolved(d.discrepancyResolved());
            questionRepo.save(q);
        }
        spec.setHasVariants(hasVariants);
        specRepo.save(spec);
    }

    @Transactional
    public Map<String, Object> saveAndConfirmSpec(String teacherEmail, UUID examPeriodId, SaveSpecRequest req) {
        Teacher teacher = requireTeacher(teacherEmail);
        ExamPeriod period = requireOwnedPeriodForUpdate(teacher, examPeriodId);
        List<QuestionSpecInput> incomingQuestions = req.getQuestions() != null ? req.getQuestions() : List.of();
        if (req.isConfirmAndLock() && incomingQuestions.isEmpty()) {
            throw new ApiException("VALIDATION_ERROR", "Cần ít nhất 1 câu hỏi để xác nhận và khóa đề.", HttpStatus.BAD_REQUEST);
        }

        ExamSpecVersion spec = getOrCreateEditableDraftSpec(period);
        // Upsert questions stably by (variantCode, questionCode), deleting removed codes from this draft
        List<ExamQuestion> current = questionRepo.findBySpecVersion_SpecVersionIdOrderByVariantCodeAscDisplayOrderAsc(spec.getSpecVersionId());
        Map<String, ExamQuestion> byKey = new HashMap<>();
        for (ExamQuestion q : current) {
            byKey.put(q.getVariantCode() + ":" + q.getQuestionCode(), q);
        }
        Set<String> keepKeys = new HashSet<>();
        boolean detectedVariants = req.isHasVariants();

        for (QuestionSpecInput input : incomingQuestions) {
            String variant = normalizeVariant(input.getVariantCode());
            if (!"DEFAULT".equals(variant)) detectedVariants = true;
            String code = input.getQuestionCode().trim();
            String k = variant + ":" + code;
            if (!keepKeys.add(k)) {
                throw new ApiException("DUPLICATE_QUESTION_CODE", "Trùng mã câu " + code + " trong mã đề " + variant, HttpStatus.BAD_REQUEST);
            }
            if (req.isConfirmAndLock() && input.getDiscrepancyNote() != null && !input.getDiscrepancyNote().isBlank() && !input.isDiscrepancyResolved()) {
                throw new ApiException("DISCREPANCY_UNRESOLVED",
                        "Còn sai lệch chưa xác nhận ở câu " + code + ": " + input.getDiscrepancyNote(), HttpStatus.CONFLICT);
            }
            ExamQuestion q = byKey.getOrDefault(k, new ExamQuestion());
            q.setSpecVersion(spec);
            q.setQuestionCode(code);
            q.setDisplayOrder(input.getDisplayOrder());
            q.setVariantCode(variant);
            q.setPromptText(input.getPromptText().trim());
            q.setNormalizedExpression(input.getNormalizedExpression());
            q.setReferenceAnswer(input.getReferenceAnswer());
            q.setMaxScore(input.getMaxScore());
            try {
                q.setCriteriaJson(objectMapper.writeValueAsString(input.getCriteria() != null ? input.getCriteria() : List.of()));
                q.setTemplateRegionJson(input.getTemplateRegion() != null ? objectMapper.writeValueAsString(input.getTemplateRegion()) : null);
            } catch (Exception ex) {
                throw new ApiException("VALIDATION_ERROR", "Dữ liệu tiêu chí/vùng mẫu không hợp lệ.", HttpStatus.BAD_REQUEST);
            }
            q.setDiscrepancyNote(input.isDiscrepancyResolved() ? null : input.getDiscrepancyNote());
            q.setDiscrepancyResolved(input.isDiscrepancyResolved());
            questionRepo.save(q);
        }

        for (ExamQuestion old : current) {
            if (!keepKeys.contains(old.getVariantCode() + ":" + old.getQuestionCode())) {
                questionRepo.delete(old);
            }
        }

        spec.setHasVariants(detectedVariants);
        if (req.isConfirmAndLock()) {
            spec.setStatus("CONFIRMED");
            spec.setConfirmedBy(teacher);
            spec.setConfirmedAt(Instant.now());
            period.setPublishedSpecVersion(spec.getVersionNumber());
            period.setStatus("TIMED_HOMEWORK".equals(period.getSourceMode()) ? "ACTIVE" : "CONFIRMED");
            period.setUpdatedAt(Instant.now());
            periodRepo.save(period);
        }
        specRepo.save(spec);
        return buildPeriodDetail(period);
    }

    @Transactional
    public Map<String, Object> deleteSpecAsset(String teacherEmail, UUID examPeriodId, UUID assetId) {
        Teacher teacher = requireTeacher(teacherEmail);
        ExamPeriod period = requireOwnedPeriodForUpdate(teacher, examPeriodId);
        ExamSourceAsset asset = assetRepo.findById(assetId)
                .orElseThrow(() -> new ApiException("NOT_FOUND", "Không tìm thấy tài liệu nguồn.", HttpStatus.NOT_FOUND));
        ExamSpecVersion spec = asset.getSpecVersion();
        if (!spec.getExamPeriod().getExamPeriodId().equals(examPeriodId)) {
            throw new ApiException("FORBIDDEN", "Tài liệu không thuộc kỳ kiểm tra này.", HttpStatus.FORBIDDEN);
        }
        if ("CONFIRMED".equals(spec.getStatus())) {
            throw new ApiException("SPEC_LOCKED", "Phiên bản đề đã được chốt, không thể xóa tài liệu nguồn.", HttpStatus.CONFLICT);
        }

        List<ExamSourcePage> assetPages = sourcePageRepo.findByAsset_AssetId(assetId);
        List<String> keysToDelete = new ArrayList<>();
        for (ExamSourcePage pg : assetPages) {
            if (pg.getStorageKey() != null) keysToDelete.add(pg.getStorageKey());
        }
        if (asset.getStorageKey() != null) keysToDelete.add(asset.getStorageKey());

        sourcePageRepo.deleteAll(assetPages);
        sourcePageRepo.flush();
        assetRepo.delete(asset);
        assetRepo.flush();

        boolean stillHasVariants = assetRepo.findBySpecVersion_SpecVersionIdOrderByCreatedAtAsc(spec.getSpecVersionId()).stream()
                .anyMatch(a -> !"DEFAULT".equals(a.getVariantCode()))
                || questionRepo.findBySpecVersion_SpecVersionIdOrderByVariantCodeAscDisplayOrderAsc(spec.getSpecVersionId()).stream()
                        .anyMatch(q -> !"DEFAULT".equals(q.getVariantCode()));
        spec.setHasVariants(stillHasVariants);
        specRepo.save(spec);

        for (String key : keysToDelete) {
            try {
                storage.delete(key);
            } catch (IOException ignored) {
                // Storage blob cleanup is best-effort once DB metadata is removed.
            }
        }
        return buildPeriodDetail(period);
    }

    @Transactional
    public void deleteDraftPeriod(String teacherEmail, UUID examPeriodId) {
        Teacher teacher = requireTeacher(teacherEmail);
        ExamPeriod period = requireOwnedPeriodForUpdate(teacher, examPeriodId);
        if (!"DRAFT".equals(period.getStatus()) || period.getPublishedSpecVersion() != null) {
            throw new ApiException("PERIOD_LOCKED", "Chỉ có thể hủy và xóa kỳ kiểm tra đang ở trạng thái nháp.", HttpStatus.CONFLICT);
        }
        List<ExamSubmission> subs = submissionRepo.findByExamPeriod_ExamPeriodIdOrderByCreatedAtAsc(examPeriodId);
        boolean hasWork = subs.stream().anyMatch(s -> !"ABSENT_NO_PAPER".equals(s.getStatus()));
        if (hasWork) {
            throw new ApiException("PERIOD_HAS_SUBMISSIONS", "Kỳ kiểm tra đã có bài làm nên không thể xóa.", HttpStatus.CONFLICT);
        }
        submissionRepo.deleteAll(subs);
        submissionRepo.flush();
        overrideRepo.deleteAll(overrideRepo.findByExamPeriod_ExamPeriodId(examPeriodId));
        overrideRepo.flush();

        List<String> keysToDelete = new ArrayList<>();
        for (ExamSpecVersion spec : specRepo.findByExamPeriod_ExamPeriodIdOrderByVersionNumberDesc(examPeriodId)) {
            List<ExamSourceAsset> assets = assetRepo.findBySpecVersion_SpecVersionIdOrderByCreatedAtAsc(spec.getSpecVersionId());
            for (ExamSourceAsset a : assets) {
                for (ExamSourcePage pg : sourcePageRepo.findByAsset_AssetId(a.getAssetId())) {
                    if (pg.getStorageKey() != null) keysToDelete.add(pg.getStorageKey());
                    sourcePageRepo.delete(pg);
                }
                if (a.getStorageKey() != null) keysToDelete.add(a.getStorageKey());
            }
            sourcePageRepo.flush();
            assetRepo.deleteAll(assets);
            assetRepo.flush();
            questionRepo.deleteBySpecVersion_SpecVersionId(spec.getSpecVersionId());
            questionRepo.flush();
            specRepo.delete(spec);
        }
        specRepo.flush();
        periodRepo.delete(period);

        for (String key : keysToDelete) {
            try {
                storage.delete(key);
            } catch (IOException ignored) {
                // Storage cleanup is best-effort once draft records are deleted.
            }
        }
    }

    @Transactional
    public Map<String, Object> updateSchedule(String teacherEmail, UUID examPeriodId, UpdateScheduleRequest req) {
        Teacher teacher = requireTeacher(teacherEmail);
        ExamPeriod period = requireOwnedPeriodForUpdate(teacher, examPeriodId);
        validateSchedule(req.getWorkOpensAt(), req.getWorkClosesAt(), req.getDurationMinutes(), req.getUploadGraceMinutes());
        period.setLockTutorDuringWork(req.isLockTutorDuringWork());
        period.setWorkOpensAt(req.getWorkOpensAt());
        period.setWorkClosesAt(req.getWorkClosesAt());
        period.setDurationMinutes(req.getDurationMinutes());
        period.setUploadGraceMinutes(req.getUploadGraceMinutes());
        period.setUpdatedAt(Instant.now());
        periodRepo.save(period);
        return buildPeriodDetail(period);
    }

    @Transactional
    public Map<String, Object> upsertStudentOverride(String teacherEmail, UUID examPeriodId, StudentTimingOverrideRequest req) {
        Teacher teacher = requireTeacher(teacherEmail);
        ExamPeriod period = requireOwnedPeriodForUpdate(teacher, examPeriodId);
        Student student = studentRepo.findById(req.getStudentId())
                .orElseThrow(() -> new ApiException("NOT_FOUND", "Không tìm thấy học sinh.", HttpStatus.NOT_FOUND));
        if (!isStudentEnrolled(period.getClassroom(), student.getId())) {
            throw new ApiException("FORBIDDEN", "Học sinh không thuộc lớp của kỳ giao bài.", HttpStatus.FORBIDDEN);
        }
        if (req.getExtraSubmitUntil() != null && (req.getReason() == null || req.getReason().trim().isEmpty())) {
            throw new ApiException("VALIDATION_ERROR", "Cần ghi rõ lý do khi mở cửa sổ nộp bổ sung.", HttpStatus.BAD_REQUEST);
        }
        TimedStudentOverride ov = overrideRepo.findByExamPeriod_ExamPeriodIdAndStudent_Id(examPeriodId, student.getId())
                .orElseGet(TimedStudentOverride::new);
        ov.setExamPeriod(period);
        ov.setStudent(student);
        ov.setExtraDurationMinutes(req.getExtraDurationMinutes() != null ? req.getExtraDurationMinutes() : 0);
        ov.setCustomWorkClosesAt(req.getCustomWorkClosesAt());
        ov.setCustomUploadGraceMinutes(req.getCustomUploadGraceMinutes());
        ov.setExtraSubmitUntil(req.getExtraSubmitUntil());
        ov.setReason(req.getReason() != null ? req.getReason().trim() : null);
        ov.setGrantedBy(teacher);
        ov.setUpdatedAt(Instant.now());
        overrideRepo.save(ov);

        // If attempt exists and extraSubmitUntil extends past current submitEndsAt, update attempt window
        attemptRepo.findByExamPeriod_ExamPeriodIdAndStudent_Id(examPeriodId, student.getId()).ifPresent(attempt -> {
            if (req.getExtraSubmitUntil() != null && req.getExtraSubmitUntil().isAfter(attempt.getSubmitEndsAt())) {
                attempt.setSubmitEndsAt(req.getExtraSubmitUntil());
                if ("EXPIRED".equals(attempt.getStatus())) {
                    attempt.setStatus("UPLOAD_WINDOW");
                }
                attemptRepo.save(attempt);
            }
        });

        return buildPeriodDetail(period);
    }

    @Transactional
    public Map<String, Object> uploadPaperPages(
            String teacherEmail,
            UUID examPeriodId,
            List<MultipartFile> files,
            List<PaperUploadMappingItem> mappings) {
        Teacher teacher = requireTeacher(teacherEmail);
        ExamPeriod period = requireOwnedPeriodForUpdate(teacher, examPeriodId);
        ExamSpecVersion activeSpec = requireConfirmedOrLatestSpec(period);

        if (files == null || files.isEmpty()) {
            throw new ApiException("VALIDATION_ERROR", "Cần ít nhất 1 tệp ảnh hoặc PDF bài giấy.", HttpStatus.BAD_REQUEST);
        }
        if (!"PAPER_EXAM".equals(period.getSourceMode())) {
            throw new ApiException("VALIDATION_ERROR", "Chỉ kỳ Kiểm tra trên giấy mới dùng luồng nhập bài giấy.", HttpStatus.BAD_REQUEST);
        }

        List<Student> roster = new ArrayList<>(period.getClassroom().getStudents());
        seedClassRosterSubmissions(period, activeSpec, roster);

        Set<String> existingHashes = new HashSet<>();
        for (ExamSubmissionPage existing : subPageRepo.findByExamPeriod_ExamPeriodIdAndIsActiveTrueOrderByCreatedAtAsc(examPeriodId)) {
            existingHashes.add(existing.getSha256());
        }

        Map<Integer, PaperUploadMappingItem> mappingByFileIdx = new HashMap<>();
        if (mappings != null) {
            for (PaperUploadMappingItem item : mappings) {
                mappingByFileIdx.put(item.getFileIndex(), item);
            }
        }

        List<Map<String, Object>> uploaded = new ArrayList<>();
        List<Map<String, Object>> exceptions = new ArrayList<>();
        List<Map<String, Object>> rejected = new ArrayList<>();

        for (int idx = 0; idx < files.size(); idx++) {
            MultipartFile file = files.get(idx);
            String filename = file.getOriginalFilename() != null ? file.getOriginalFilename() : "paper-" + (idx + 1);
            PaperUploadMappingItem explicit = mappingByFileIdx.get(idx);
            try {
                byte[] rawBytes = file.getBytes();
                List<ExamDocumentProcessor.NormalizedPage> pages = docProcessor.ingestDocumentOrImage(
                        rawBytes, filename, file.getContentType(), 0);
                for (ExamDocumentProcessor.NormalizedPage p : pages) {
                    boolean duplicateSha = !existingHashes.add(p.sha256());
                    MatchCandidate match = explicit != null && explicit.getStudentId() != null
                            ? new MatchCandidate(
                                    roster.stream().filter(s -> s.getId().equals(explicit.getStudentId())).findFirst().orElse(null),
                                    null,
                                    1.0,
                                    normalizeVariant(explicit.getVariantCode()))
                            : matchStudentFromFilenameOrText(filename, p.extractedText(), roster, activeSpec.isHasVariants());

                    String exceptionFlag = null;
                    if (duplicateSha) {
                        exceptionFlag = "DUPLICATE_IMAGE";
                    } else if (p.blurryRisk()) {
                        exceptionFlag = "BLURRY_IMAGE";
                    } else if (match.ambiguousReason != null) {
                        exceptionFlag = match.ambiguousReason;
                    } else if (match.student == null) {
                        exceptionFlag = "UNMATCHED_STUDENT";
                    } else if (activeSpec.isHasVariants() && "DEFAULT".equals(match.variantCode)) {
                        exceptionFlag = "MISSING_VARIANT_CODE";
                    }

                    ExamSubmission targetSub;
                    if (exceptionFlag == null && match.student != null) {
                        targetSub = submissionRepo.findByExamPeriod_ExamPeriodIdAndStudent_Id(examPeriodId, match.student.getId())
                                .orElseGet(() -> createEmptySubmission(period, activeSpec, match.student, "TEACHER_PAPER_UPLOAD"));
                        targetSub.setVariantCode(match.variantCode);
                        if ("ABSENT_NO_PAPER".equals(targetSub.getStatus())) {
                            targetSub.setStatus("UPLOADED");
                        }
                        targetSub.setExceptionReason(null);
                        targetSub.setUpdatedAt(Instant.now());
                        targetSub = submissionRepo.save(targetSub);
                    } else {
                        targetSub = new ExamSubmission();
                        targetSub.setExamPeriod(period);
                        targetSub.setSpecVersion(activeSpec);
                        targetSub.setStudent(null);
                        targetSub.setSourceChannel("TEACHER_PAPER_UPLOAD");
                        targetSub.setVariantCode(match.variantCode);
                        targetSub.setStatus("UNASSIGNED_EXCEPTION");
                        targetSub.setExceptionReason(exceptionFlag);
                        targetSub = submissionRepo.save(targetSub);
                    }

                    int nextVersion = 1;
                    int nextOrder = explicit != null && explicit.getPageOrder() > 0 ? explicit.getPageOrder() : p.pageIndex();
                    if (explicit != null && explicit.isReplaceActivePage() && explicit.getTargetSubmissionId() != null) {
                        ExamSubmission oldTarget = submissionRepo.findForUpdate(explicit.getTargetSubmissionId()).orElse(targetSub);
                        List<ExamSubmissionPage> activePages = subPageRepo
                                .findByExamSubmission_ExamSubmissionIdAndIsActiveTrueOrderByPageOrderAscCreatedAtAsc(oldTarget.getExamSubmissionId());
                        int maxV = 0;
                        for (ExamSubmissionPage ap : activePages) {
                            maxV = Math.max(maxV, ap.getPageVersion());
                            if (ap.getPageOrder().equals(nextOrder)) {
                                ap.setActive(false);
                                subPageRepo.save(ap);
                            }
                        }
                        nextVersion = maxV + 1;
                        targetSub = oldTarget;
                    }

                    String ext = "image/png".equals(p.contentType()) ? ".png" : ".jpg";
                    String pageKey = storage.store(
                            new ByteArrayMultipartFile(p.pngOrJpegBytes(), "page", "paper-" + UUID.randomUUID() + ext, p.contentType()),
                            "exam-papers/" + examPeriodId);

                    ExamSubmissionPage pageEntity = new ExamSubmissionPage();
                    pageEntity.setExamSubmission(targetSub);
                    pageEntity.setExamPeriod(period);
                    pageEntity.setPageVersion(nextVersion);
                    pageEntity.setPageOrder(nextOrder);
                    pageEntity.setActive(true);
                    pageEntity.setStorageKey(pageKey);
                    pageEntity.setContentType(p.contentType());
                    pageEntity.setFileSize((long) p.pngOrJpegBytes().length);
                    pageEntity.setSha256(p.sha256());
                    pageEntity.setWidthPx(p.widthPx());
                    pageEntity.setHeightPx(p.heightPx());
                    pageEntity.setDetectedVariantCode(match.variantCode);
                    pageEntity.setMatchConfidence(BigDecimal.valueOf(match.confidence));
                    pageEntity.setExceptionFlag(exceptionFlag);
                    pageEntity.setUploadedByRole("TEACHER");
                    pageEntity = subPageRepo.save(pageEntity);

                    if (exceptionFlag != null) {
                        exceptions.add(Map.of(
                                "pageId", pageEntity.getPageId(),
                                "examSubmissionId", targetSub.getExamSubmissionId(),
                                "filename", filename,
                                "exceptionFlag", exceptionFlag));
                    } else {
                        uploaded.add(Map.of(
                                "pageId", pageEntity.getPageId(),
                                "examSubmissionId", targetSub.getExamSubmissionId(),
                                "studentId", match.student.getId(),
                                "studentName", match.student.getDisplayName(),
                                "variantCode", targetSub.getVariantCode(),
                                "pageOrder", pageEntity.getPageOrder()));
                    }
                }
            } catch (Exception ex) {
                rejected.add(Map.of(
                        "filename", filename,
                        "reason", ex instanceof ApiException apiEx ? apiEx.getMessage() : "Tệp không hợp lệ."));
            }
        }

        Map<String, Object> resp = new LinkedHashMap<>(buildPeriodDetail(period));
        resp.put("uploadedPages", uploaded);
        resp.put("exceptionPages", exceptions);
        resp.put("rejectedFiles", rejected);
        return resp;
    }

    @Transactional
    public Map<String, Object> assignExceptionPage(String teacherEmail, UUID examPeriodId, UUID pageId, AssignPageRequest req) {
        Teacher teacher = requireTeacher(teacherEmail);
        ExamPeriod period = requireOwnedPeriodForUpdate(teacher, examPeriodId);
        ExamSpecVersion spec = requireConfirmedOrLatestSpec(period);

        ExamSubmissionPage page = subPageRepo.findById(pageId)
                .orElseThrow(() -> new ApiException("NOT_FOUND", "Không tìm thấy trang bài làm.", HttpStatus.NOT_FOUND));
        if (!page.getExamPeriod().getExamPeriodId().equals(examPeriodId)) {
            throw new ApiException("FORBIDDEN", "Trang ảnh không thuộc kỳ kiểm tra này.", HttpStatus.FORBIDDEN);
        }

        Student student = studentRepo.findById(req.getStudentId())
                .orElseThrow(() -> new ApiException("NOT_FOUND", "Không tìm thấy học sinh.", HttpStatus.NOT_FOUND));
        if (!isStudentEnrolled(period.getClassroom(), student.getId())) {
            throw new ApiException("FORBIDDEN", "Học sinh không thuộc lớp học này.", HttpStatus.FORBIDDEN);
        }

        ExamSubmission oldSub = page.getExamSubmission();
        ExamSubmission targetSub = submissionRepo.findByExamPeriod_ExamPeriodIdAndStudent_Id(examPeriodId, student.getId())
                .orElseGet(() -> createEmptySubmission(period, spec, student, "TEACHER_PAPER_UPLOAD"));
        targetSub.setVariantCode(normalizeVariant(req.getVariantCode()));
        if ("ABSENT_NO_PAPER".equals(targetSub.getStatus()) || "UNASSIGNED_EXCEPTION".equals(targetSub.getStatus())) {
            targetSub.setStatus("UPLOADED");
        }
        targetSub.setExceptionReason(null);
        targetSub.setUpdatedAt(Instant.now());
        targetSub = submissionRepo.save(targetSub);

        page.setExamSubmission(targetSub);
        page.setPageOrder(req.getPageOrder());
        page.setDetectedVariantCode(targetSub.getVariantCode());
        page.setExceptionFlag(null);
        subPageRepo.save(page);

        if ("UNASSIGNED_EXCEPTION".equals(oldSub.getStatus())
                && subPageRepo.findByExamSubmission_ExamSubmissionIdAndIsActiveTrueOrderByPageOrderAscCreatedAtAsc(oldSub.getExamSubmissionId()).isEmpty()) {
            submissionRepo.delete(oldSub);
        }
        return buildPeriodDetail(period);
    }

    // ─────────────────────────────────────────────────────────────────────────────
    // STUDENT TIMED HOMEWORK FLOW
    // ─────────────────────────────────────────────────────────────────────────────

    @Transactional(readOnly = true)
    public List<Map<String, Object>> listStudentTimedHomeworks(String studentEmail) {
        Student student = requireStudent(studentEmail);
        Instant now = Instant.now();
        List<ExamPeriod> periods = periodRepo.findTimedHomeworkForStudent(student.getId());
        List<Map<String, Object>> out = new ArrayList<>();
        for (ExamPeriod p : periods) {
            Optional<TimedAttempt> attemptOpt = attemptRepo.findByExamPeriod_ExamPeriodIdAndStudent_Id(p.getExamPeriodId(), student.getId());
            Optional<TimedStudentOverride> ovOpt = overrideRepo.findByExamPeriod_ExamPeriodIdAndStudent_Id(p.getExamPeriodId(), student.getId());
            Map<String, Object> item = new LinkedHashMap<>();
            item.put("examPeriodId", p.getExamPeriodId());
            item.put("title", p.getTitle());
            item.put("className", p.getClassroom().getName());
            item.put("lockTutorDuringWork", p.isLockTutorDuringWork());
            item.put("workOpensAt", p.getWorkOpensAt());
            item.put("workClosesAt", ovOpt.map(TimedStudentOverride::getCustomWorkClosesAt).orElse(p.getWorkClosesAt()));
            item.put("durationMinutes", p.getDurationMinutes() + ovOpt.map(TimedStudentOverride::getExtraDurationMinutes).orElse(0));
            item.put("uploadGraceMinutes", ovOpt.map(TimedStudentOverride::getCustomUploadGraceMinutes).orElse(p.getUploadGraceMinutes()));
            item.put("serverNow", now);
            item.put("canStart", now.compareTo(p.getWorkOpensAt()) >= 0
                    && now.compareTo(effectiveCloseAt(p, ovOpt.orElse(null))) < 0
                    && attemptOpt.isEmpty());
            if (attemptOpt.isPresent()) {
                TimedAttempt a = attemptOpt.get();
                item.put("attemptId", a.getAttemptId());
                item.put("attemptStatus", computeEffectiveAttemptStatus(a, now));
                item.put("workEndsAt", a.getWorkEndsAt());
                item.put("submitEndsAt", a.getSubmitEndsAt());
                item.put("submittedAt", a.getSubmittedAt());
                item.put("receiptCode", a.getReceiptCode());
            } else {
                item.put("attemptStatus", "NOT_STARTED");
            }
            out.add(item);
        }
        return out;
    }

    @Transactional
    public Map<String, Object> startOrResumeTimedAttempt(String studentEmail, UUID examPeriodId) {
        // The attempt row does not exist yet on first start. Serialize starts on the owning student.
        Student student = requireStudentForUpdate(studentEmail);
        ExamPeriod period = periodRepo.findById(examPeriodId)
                .orElseThrow(() -> new ApiException("NOT_FOUND", "Không tìm thấy bài giao có giờ.", HttpStatus.NOT_FOUND));
        if (!"TIMED_HOMEWORK".equals(period.getSourceMode())
                || !isStudentEnrolled(period.getClassroom(), student.getId())) {
            throw new ApiException("FORBIDDEN", "Bạn không có quyền truy cập bài giao này.", HttpStatus.FORBIDDEN);
        }
        if ("DRAFT".equals(period.getStatus()) || period.getPublishedSpecVersion() == null) {
            throw new ApiException("EXAM_NOT_READY", "Giáo viên chưa xác nhận đề bài.", HttpStatus.CONFLICT);
        }

        Optional<TimedAttempt> existingOpt = attemptRepo.findByExamPeriod_ExamPeriodIdAndStudent_Id(examPeriodId, student.getId());
        Instant now = Instant.now();
        if (existingOpt.isPresent()) {
            TimedAttempt locked = attemptRepo.findForUpdate(existingOpt.get().getAttemptId()).orElseThrow();
            return buildStudentAttemptResponse(locked, now);
        }

        TimedStudentOverride ov = overrideRepo.findByExamPeriod_ExamPeriodIdAndStudent_Id(examPeriodId, student.getId()).orElse(null);
        Instant effectiveClose = effectiveCloseAt(period, ov);
        if (period.getWorkOpensAt() != null && now.isBefore(period.getWorkOpensAt())) {
            throw new ApiException("EXAM_NOT_OPEN", "Chưa tới giờ mở bài.", HttpStatus.CONFLICT);
        }
        if (effectiveClose != null && !now.isBefore(effectiveClose)) {
            throw new ApiException("EXAM_CLOSED", "Đã quá giờ bắt đầu làm bài.", HttpStatus.CONFLICT);
        }

        ExamSpecVersion spec = specRepo.findByExamPeriod_ExamPeriodIdAndVersionNumber(examPeriodId, period.getPublishedSpecVersion())
                .orElseThrow();

        int totalDurMin = (period.getDurationMinutes() != null ? period.getDurationMinutes() : 15)
                + (ov != null && ov.getExtraDurationMinutes() != null ? ov.getExtraDurationMinutes() : 0);
        int graceMin = ov != null && ov.getCustomUploadGraceMinutes() != null
                ? ov.getCustomUploadGraceMinutes()
                : (period.getUploadGraceMinutes() != null ? period.getUploadGraceMinutes() : 5);

        Instant rawWorkEnd = now.plus(Duration.ofMinutes(totalDurMin));
        Instant workEndsAt = (effectiveClose != null && effectiveClose.isBefore(rawWorkEnd)) ? effectiveClose : rawWorkEnd;
        Instant submitEndsAt = workEndsAt.plus(Duration.ofMinutes(graceMin));
        if (ov != null && ov.getExtraSubmitUntil() != null && ov.getExtraSubmitUntil().isAfter(submitEndsAt)) {
            submitEndsAt = ov.getExtraSubmitUntil();
        }

        String assignedVariant = resolveVariantForStudent(spec, student.getId());

        TimedAttempt attempt = new TimedAttempt();
        attempt.setExamPeriod(period);
        attempt.setSpecVersion(spec);
        attempt.setStudent(student);
        attempt.setVariantCode(assignedVariant);
        attempt.setStartedAt(now);
        attempt.setWorkEndsAt(workEndsAt);
        attempt.setSubmitEndsAt(submitEndsAt);
        attempt.setTutorLocked(period.isLockTutorDuringWork());
        attempt.setStatus("IN_PROGRESS");
        attempt = attemptRepo.save(attempt);

        ExamSubmission sub = submissionRepo.findByExamPeriod_ExamPeriodIdAndStudent_Id(examPeriodId, student.getId())
                .orElseGet(() -> createEmptySubmission(period, spec, student, "STUDENT_TIMED_UPLOAD"));
        sub.setAttempt(attempt);
        sub.setVariantCode(assignedVariant);
        sub.setStatus("ABSENT_NO_PAPER");
        submissionRepo.save(sub);

        return buildStudentAttemptResponse(attempt, now);
    }

    @Transactional
    public Map<String, Object> uploadAttemptPage(String studentEmail, UUID attemptId, MultipartFile file, Integer pageOrder) {
        Student student = requireStudent(studentEmail);
        TimedAttempt attempt = attemptRepo.findForUpdate(attemptId)
                .orElseThrow(() -> new ApiException("NOT_FOUND", "Không tìm thấy lượt làm bài.", HttpStatus.NOT_FOUND));
        if (!attempt.getStudent().getId().equals(student.getId())) {
            throw new ApiException("FORBIDDEN", "Bạn không có quyền truy cập lượt làm bài này.", HttpStatus.FORBIDDEN);
        }
        if ("SUBMITTED".equals(attempt.getStatus())) {
            throw new ApiException("ATTEMPT_ALREADY_SUBMITTED", "Bài đã nộp, không thể tải thêm ảnh.", HttpStatus.CONFLICT);
        }
        Instant now = Instant.now();
        Instant effectiveSubmitEnd = effectiveAttemptSubmitEnd(attempt);
        if (now.isAfter(effectiveSubmitEnd)) {
            attempt.setStatus("EXPIRED");
            attempt.setTutorLocked(false);
            attemptRepo.save(attempt);
            throw new ApiException("SUBMIT_DEADLINE_PASSED", "Đã hết thời gian nộp ảnh.", HttpStatus.CONFLICT);
        }

        byte[] rawBytes;
        try {
            rawBytes = file != null ? file.getBytes() : new byte[0];
        } catch (IOException ex) {
            throw new ApiException("IMAGE_READ_ERROR", "Không đọc được tệp ảnh.", HttpStatus.BAD_REQUEST);
        }
        if (docProcessor.isPdf(rawBytes)) {
            throw new ApiException("ATTEMPT_IMAGE_REQUIRED", "Hãy tải từng trang bài làm dưới dạng ảnh.", HttpStatus.UNSUPPORTED_MEDIA_TYPE);
        }
        ExamDocumentProcessor.NormalizedPage normalized = docProcessor.ingestDocumentOrImage(
                rawBytes, file.getOriginalFilename(), file.getContentType(), 0).get(0);

        ExamSubmission sub = submissionRepo.findByExamPeriod_ExamPeriodIdAndStudent_Id(
                attempt.getExamPeriod().getExamPeriodId(), student.getId()).orElseThrow();
        List<ExamSubmissionPage> activePages = subPageRepo
                .findByExamSubmission_ExamSubmissionIdAndIsActiveTrueOrderByPageOrderAscCreatedAtAsc(sub.getExamSubmissionId());
        Set<Integer> usedOrders = new HashSet<>();
        activePages.forEach(page -> usedOrders.add(page.getPageOrder()));
        int order = pageOrder != null && pageOrder > 0 ? pageOrder : 1;
        if (pageOrder != null && pageOrder > 0 && usedOrders.contains(order)) {
            throw new ApiException("ATTEMPT_PAGE_ORDER_CONFLICT", "Số trang này đã có ảnh bài làm.", HttpStatus.CONFLICT);
        }
        while (usedOrders.contains(order)) order++;
        String ext = "image/png".equals(normalized.contentType()) ? ".png" : ".jpg";
        String key;
        try {
            key = storage.store(
                    new ByteArrayMultipartFile(normalized.pngOrJpegBytes(), "page", "attempt-" + UUID.randomUUID() + ext, normalized.contentType()),
                    "exam-attempts/" + attemptId);
        } catch (IOException ex) {
            throw new ApiException("STORAGE_ERROR", "Không lưu được ảnh bài làm.", HttpStatus.INTERNAL_SERVER_ERROR);
        }

        ExamSubmissionPage page = new ExamSubmissionPage();
        page.setExamSubmission(sub);
        page.setExamPeriod(attempt.getExamPeriod());
        page.setPageVersion(1);
        page.setPageOrder(order);
        page.setActive(true);
        page.setStorageKey(key);
        page.setContentType(normalized.contentType());
        page.setFileSize((long) normalized.pngOrJpegBytes().length);
        page.setSha256(normalized.sha256());
        page.setWidthPx(normalized.widthPx());
        page.setHeightPx(normalized.heightPx());
        page.setUploadedByRole("STUDENT");
        subPageRepo.save(page);

        if ("ABSENT_NO_PAPER".equals(sub.getStatus())) {
            sub.setStatus("UPLOADED");
            sub.setUpdatedAt(now);
            submissionRepo.save(sub);
        }

        return buildStudentAttemptResponse(attempt, now);
    }

    @Transactional
    public void deleteAttemptPage(String studentEmail, UUID attemptId, UUID pageId) {
        Student student = requireStudent(studentEmail);
        TimedAttempt attempt = attemptRepo.findForUpdate(attemptId)
                .orElseThrow(() -> new ApiException("NOT_FOUND", "Không tìm thấy lượt làm bài.", HttpStatus.NOT_FOUND));
        if (!attempt.getStudent().getId().equals(student.getId())) {
            throw new ApiException("FORBIDDEN", "Không có quyền xóa ảnh của lượt này.", HttpStatus.FORBIDDEN);
        }
        if ("SUBMITTED".equals(attempt.getStatus())) {
            throw new ApiException("ATTEMPT_ALREADY_SUBMITTED", "Bài đã nộp, không thể xóa ảnh.", HttpStatus.CONFLICT);
        }
        if (Instant.now().isAfter(effectiveAttemptSubmitEnd(attempt))) {
            throw new ApiException("SUBMIT_DEADLINE_PASSED", "Đã hết thời gian nộp ảnh.", HttpStatus.CONFLICT);
        }
        ExamSubmission sub = submissionRepo.findByExamPeriod_ExamPeriodIdAndStudent_Id(
                attempt.getExamPeriod().getExamPeriodId(), student.getId()).orElseThrow();
        ExamSubmissionPage page = subPageRepo.findById(pageId)
                .orElseThrow(() -> new ApiException("NOT_FOUND", "Không tìm thấy ảnh.", HttpStatus.NOT_FOUND));
        if (!page.getExamSubmission().getExamSubmissionId().equals(sub.getExamSubmissionId())) {
            throw new ApiException("FORBIDDEN", "Ảnh không thuộc lượt làm bài này.", HttpStatus.FORBIDDEN);
        }
        page.setActive(false);
        subPageRepo.save(page);
    }

    @Transactional
    public Map<String, Object> submitTimedAttempt(String studentEmail, UUID attemptId, StudentSubmitRequest req) {
        Student student = requireStudent(studentEmail);
        TimedAttempt attempt = attemptRepo.findForUpdate(attemptId)
                .orElseThrow(() -> new ApiException("NOT_FOUND", "Không tìm thấy lượt làm bài.", HttpStatus.NOT_FOUND));
        if (!attempt.getStudent().getId().equals(student.getId())) {
            throw new ApiException("FORBIDDEN", "Bạn không có quyền nộp lượt làm bài này.", HttpStatus.FORBIDDEN);
        }

        // Idempotent replay: already submitted attempt MUST always return same receipt, even after deadline!
        if ("SUBMITTED".equals(attempt.getStatus())) {
            return buildSubmissionReceipt(attempt);
        }
        if (req != null && req.getSubmitRequestId() != null) {
            if (req.getSubmitRequestId().equals(attempt.getSubmitRequestId()) && attempt.getReceiptCode() != null) {
                return buildSubmissionReceipt(attempt);
            }
        }

        Instant now = Instant.now();
        Instant effectiveSubmitEnd = effectiveAttemptSubmitEnd(attempt);
        if (now.isAfter(effectiveSubmitEnd)) {
            attempt.setStatus("EXPIRED");
            attempt.setTutorLocked(false);
            attemptRepo.save(attempt);
            throw new ApiException("SUBMIT_DEADLINE_PASSED", "Đã hết hạn nộp bài.", HttpStatus.CONFLICT);
        }

        ExamSubmission sub = submissionRepo.findByExamPeriod_ExamPeriodIdAndStudent_Id(
                attempt.getExamPeriod().getExamPeriodId(), student.getId()).orElseThrow();
        List<ExamSubmissionPage> activePages = subPageRepo
                .findByExamSubmission_ExamSubmissionIdAndIsActiveTrueOrderByPageOrderAscCreatedAtAsc(sub.getExamSubmissionId());
        if (activePages.isEmpty()) {
            throw new ApiException("NO_PAGES_UPLOADED", "Em hãy chụp hoặc chọn ít nhất 1 ảnh bài làm trước khi nộp.", HttpStatus.BAD_REQUEST);
        }

        attempt.setSubmittedAt(now);
        attempt.setReceiptCode("MVK-" + attempt.getAttemptId().toString().substring(0, 8).toUpperCase(Locale.ROOT));
        attempt.setSubmitRequestId(req != null ? req.getSubmitRequestId() : UUID.randomUUID());
        attempt.setStatus("SUBMITTED");
        attempt.setTutorLocked(false);
        attemptRepo.save(attempt);

        sub.setStatus("UPLOADED");
        sub.setUpdatedAt(now);
        submissionRepo.save(sub);

        return buildSubmissionReceipt(attempt);
    }

    @Transactional(readOnly = true)
    public byte[] loadTeacherSourcePageBytes(String teacherEmail, UUID examPeriodId, UUID sourcePageId) {
        Teacher teacher = requireTeacher(teacherEmail);
        requireOwnedPeriod(teacher, examPeriodId);
        ExamSourcePage page = sourcePageRepo.findById(sourcePageId)
                .orElseThrow(() -> new ApiException("NOT_FOUND", "Không tìm thấy trang tài liệu.", HttpStatus.NOT_FOUND));
        if (!page.getSpecVersion().getExamPeriod().getExamPeriodId().equals(examPeriodId)) {
            throw new ApiException("FORBIDDEN", "Trang tài liệu không thuộc kỳ thi này.", HttpStatus.FORBIDDEN);
        }
        try {
            return storage.loadBytes(page.getStorageKey());
        } catch (IOException ex) {
            throw new ApiException("NOT_FOUND", "Không đọc được tệp trang tài liệu.", HttpStatus.NOT_FOUND);
        }
    }

    @Transactional(readOnly = true)
    public byte[] loadStudentPromptPageBytes(String studentEmail, UUID attemptId, UUID sourcePageId) {
        Student student = requireStudent(studentEmail);
        TimedAttempt attempt = attemptRepo.findById(attemptId)
                .orElseThrow(() -> new ApiException("NOT_FOUND", "Không tìm thấy lượt làm bài.", HttpStatus.NOT_FOUND));
        if (!attempt.getStudent().getId().equals(student.getId())) {
            throw new ApiException("FORBIDDEN", "Không có quyền tải đề.", HttpStatus.FORBIDDEN);
        }
        ExamSourcePage page = sourcePageRepo.findById(sourcePageId)
                .orElseThrow(() -> new ApiException("NOT_FOUND", "Không tìm thấy trang đề.", HttpStatus.NOT_FOUND));
        if (!"PROMPT_DOC".equals(page.getAssetRole())
                || !page.getSpecVersion().getSpecVersionId().equals(attempt.getSpecVersion().getSpecVersionId())) {
            throw new ApiException("FORBIDDEN", "Không được phép truy cập tài liệu đáp án hoặc đề ngoài lượt.", HttpStatus.FORBIDDEN);
        }
        try {
            return storage.loadBytes(page.getStorageKey());
        } catch (IOException ex) {
            throw new ApiException("NOT_FOUND", "Không tải được trang đề.", HttpStatus.NOT_FOUND);
        }
    }

    @Transactional(readOnly = true)
    public byte[] loadSubmissionPageBytesForTeacher(String teacherEmail, UUID pageId) {
        Teacher teacher = requireTeacher(teacherEmail);
        ExamSubmissionPage page = subPageRepo.findById(pageId)
                .orElseThrow(() -> new ApiException("NOT_FOUND", "Không tìm thấy trang bài làm.", HttpStatus.NOT_FOUND));
        if (!page.getExamPeriod().isOwnedByTeacher(teacher.getId())) {
            throw new ApiException("FORBIDDEN", "Bạn không phụ trách lớp của bài làm này.", HttpStatus.FORBIDDEN);
        }
        try {
            return storage.loadBytes(page.getStorageKey());
        } catch (IOException ex) {
            throw new ApiException("NOT_FOUND", "Không đọc được ảnh bài làm.", HttpStatus.NOT_FOUND);
        }
    }

    @Transactional(readOnly = true)
    public byte[] loadSubmissionPageBytesForStudent(String studentEmail, UUID examSubmissionId, UUID pageId) {
        Student student = requireStudent(studentEmail);
        ExamSubmission sub = submissionRepo.findById(examSubmissionId)
                .orElseThrow(() -> new ApiException("NOT_FOUND", "Không tìm thấy bài nộp.", HttpStatus.NOT_FOUND));
        if (sub.getStudent() == null || !sub.getStudent().getId().equals(student.getId())) {
            throw new ApiException("FORBIDDEN", "Không được xem ảnh bài của học sinh khác.", HttpStatus.FORBIDDEN);
        }
        // Student may view their own uploaded attempt pages or published submission pages
        boolean allowed = sub.getCurrentPublishedVersionId() != null || sub.getAttempt() != null;
        if (!allowed) {
            throw new ApiException("FORBIDDEN", "Bài chưa được công bố cho học sinh.", HttpStatus.FORBIDDEN);
        }
        ExamSubmissionPage page = subPageRepo.findById(pageId)
                .orElseThrow(() -> new ApiException("NOT_FOUND", "Không tìm thấy trang ảnh.", HttpStatus.NOT_FOUND));
        if (!page.getExamSubmission().getExamSubmissionId().equals(examSubmissionId)) {
            throw new ApiException("FORBIDDEN", "Trang ảnh không thuộc bài này.", HttpStatus.FORBIDDEN);
        }
        try {
            return storage.loadBytes(page.getStorageKey());
        } catch (IOException ex) {
            throw new ApiException("NOT_FOUND", "Không đọc được tệp ảnh.", HttpStatus.NOT_FOUND);
        }
    }

    // ─────────────────────────────────────────────────────────────────────────────
    // INTERNAL HELPERS & VIEW BUILDERS
    // ─────────────────────────────────────────────────────────────────────────────

    public Map<String, Object> buildPeriodSummary(ExamPeriod p) {
        List<ExamSubmission> subs = submissionRepo.findByExamPeriod_ExamPeriodIdOrderByCreatedAtAsc(p.getExamPeriodId());
        long missing = subs.stream().filter(s -> "ABSENT_NO_PAPER".equals(s.getStatus())).count();
        long analyzing = subs.stream().filter(s -> "UPLOADED".equals(s.getStatus()) || "ANALYZING".equals(s.getStatus())).count();
        long needsReview = subs.stream().filter(s -> "NEEDS_REVIEW".equals(s.getStatus()) || "UNASSIGNED_EXCEPTION".equals(s.getStatus())).count();
        long finalized = subs.stream().filter(s -> "FINALIZED".equals(s.getStatus())).count();
        long published = subs.stream().filter(s -> "PUBLISHED".equals(s.getStatus())).count();

        Map<String, Object> m = new LinkedHashMap<>();
        m.put("examPeriodId", p.getExamPeriodId());
        m.put("classId", p.getClassroom().getClassId());
        m.put("className", p.getClassroom().getName());
        m.put("title", p.getTitle());
        m.put("sourceMode", p.getSourceMode());
        m.put("status", p.getStatus());
        m.put("publishedSpecVersion", p.getPublishedSpecVersion());
        m.put("lockTutorDuringWork", p.isLockTutorDuringWork());
        m.put("workOpensAt", p.getWorkOpensAt());
        m.put("workClosesAt", p.getWorkClosesAt());
        m.put("durationMinutes", p.getDurationMinutes());
        m.put("uploadGraceMinutes", p.getUploadGraceMinutes());
        m.put("counts", Map.of(
                "missing", missing,
                "analyzing", analyzing,
                "needsReview", needsReview,
                "finalized", finalized,
                "published", published
        ));
        m.put("createdAt", p.getCreatedAt());
        return m;
    }

    public Map<String, Object> buildPeriodDetail(ExamPeriod p) {
        Map<String, Object> detail = new LinkedHashMap<>(buildPeriodSummary(p));
        ExamSpecVersion spec = specRepo.findFirstByExamPeriod_ExamPeriodIdOrderByVersionNumberDesc(p.getExamPeriodId()).orElse(null);
        if (spec != null) {
            detail.put("activeSpecVersion", Map.of(
                    "specVersionId", spec.getSpecVersionId(),
                    "versionNumber", spec.getVersionNumber(),
                    "status", spec.getStatus(),
                    "hasVariants", spec.isHasVariants(),
                    "confirmedAt", spec.getConfirmedAt() != null ? spec.getConfirmedAt() : ""
            ));
            detail.put("assets", assetRepo.findBySpecVersion_SpecVersionIdOrderByCreatedAtAsc(spec.getSpecVersionId()).stream()
                    .map(a -> Map.of(
                            "assetId", a.getAssetId(),
                            "assetRole", a.getAssetRole(),
                            "variantCode", a.getVariantCode(),
                            "originalFilename", a.getOriginalFilename(),
                            "pageCount", a.getPageCount(),
                            "parseStatus", a.getParseStatus()))
                    .toList());
            detail.put("sourcePages", sourcePageRepo.findBySpecVersion_SpecVersionIdOrderByAssetRoleAscVariantCodeAscPageIndexAsc(spec.getSpecVersionId()).stream()
                    .map(sp -> Map.of(
                            "sourcePageId", sp.getSourcePageId(),
                            "assetId", sp.getAsset().getAssetId(),
                            "assetRole", sp.getAssetRole(),
                            "variantCode", sp.getVariantCode(),
                            "pageIndex", sp.getPageIndex(),
                            "widthPx", sp.getWidthPx(),
                            "heightPx", sp.getHeightPx(),
                            "extractedText", sp.getExtractedText() != null ? sp.getExtractedText() : ""))
                    .toList());
            detail.put("questions", questionRepo.findBySpecVersion_SpecVersionIdOrderByVariantCodeAscDisplayOrderAsc(spec.getSpecVersionId()).stream()
                    .map(q -> {
                        Map<String, Object> qm = new LinkedHashMap<>();
                        qm.put("questionId", q.getQuestionId());
                        qm.put("questionCode", q.getQuestionCode());
                        qm.put("displayOrder", q.getDisplayOrder());
                        qm.put("variantCode", q.getVariantCode());
                        qm.put("promptText", q.getPromptText());
                        qm.put("normalizedExpression", q.getNormalizedExpression());
                        qm.put("referenceAnswer", q.getReferenceAnswer());
                        qm.put("maxScore", q.getMaxScore());
                        qm.put("criteriaJson", q.getCriteriaJson());
                        qm.put("templateRegionJson", q.getTemplateRegionJson());
                        qm.put("discrepancyNote", q.getDiscrepancyNote());
                        qm.put("discrepancyResolved", q.isDiscrepancyResolved());
                        return qm;
                    }).toList());
        }

        List<ExamSubmission> submissions = submissionRepo.findByExamPeriod_ExamPeriodIdOrderByCreatedAtAsc(p.getExamPeriodId());
        List<Map<String, Object>> subDtos = new ArrayList<>();
        List<Map<String, Object>> exceptionPages = new ArrayList<>();
        for (ExamSubmission sub : submissions) {
            List<ExamSubmissionPage> activePages = subPageRepo
                    .findByExamSubmission_ExamSubmissionIdAndIsActiveTrueOrderByPageOrderAscCreatedAtAsc(sub.getExamSubmissionId());
            for (ExamSubmissionPage pg : activePages) {
                if (pg.getExceptionFlag() != null) {
                    exceptionPages.add(Map.of(
                            "pageId", pg.getPageId(),
                            "examSubmissionId", sub.getExamSubmissionId(),
                            "exceptionFlag", pg.getExceptionFlag(),
                            "variantCode", pg.getDetectedVariantCode() != null ? pg.getDetectedVariantCode() : "DEFAULT",
                            "pageOrder", pg.getPageOrder()));
                }
            }
            Map<String, Object> sDto = new LinkedHashMap<>();
            sDto.put("examSubmissionId", sub.getExamSubmissionId());
            sDto.put("studentId", sub.getStudent() != null ? sub.getStudent().getId() : null);
            sDto.put("studentName", sub.getStudent() != null ? sub.getStudent().getDisplayName() : "Chưa gán học sinh");
            sDto.put("sourceChannel", sub.getSourceChannel());
            sDto.put("variantCode", sub.getVariantCode());
            sDto.put("status", sub.getStatus());
            sDto.put("exceptionReason", sub.getExceptionReason());
            sDto.put("pageCount", activePages.size());
            sDto.put("currentPublishedVersionId", sub.getCurrentPublishedVersionId());
            subDtos.add(sDto);
        }
        detail.put("submissions", subDtos);
        detail.put("exceptionPages", exceptionPages);
        detail.put("studentOverrides", overrideRepo.findByExamPeriod_ExamPeriodId(p.getExamPeriodId()).stream()
                .map(o -> {
                    Map<String, Object> om = new LinkedHashMap<>();
                    om.put("overrideId", o.getOverrideId());
                    om.put("studentId", o.getStudent().getId());
                    om.put("studentName", o.getStudent().getDisplayName());
                    om.put("extraDurationMinutes", o.getExtraDurationMinutes());
                    om.put("customWorkClosesAt", o.getCustomWorkClosesAt());
                    om.put("customUploadGraceMinutes", o.getCustomUploadGraceMinutes());
                    om.put("extraSubmitUntil", o.getExtraSubmitUntil());
                    om.put("reason", o.getReason());
                    return om;
                }).toList());
        detail.put("roster", periodRosterDto(p.getClassroom()));
        return detail;
    }

    private List<Map<String, Object>> periodRosterDto(Classroom c) {
        return c.getStudents().stream()
                .sorted(Comparator.comparing(Student::getDisplayName, Comparator.nullsLast(String::compareTo)))
                .map(s -> Map.<String, Object>of(
                        "studentId", s.getId(),
                        "displayName", s.getDisplayName() != null ? s.getDisplayName() : s.getEmail(),
                        "email", s.getEmail()))
                .toList();
    }

    private Map<String, Object> buildStudentAttemptResponse(TimedAttempt a, Instant now) {
        ExamPeriod p = a.getExamPeriod();
        ExamSubmission sub = submissionRepo.findByExamPeriod_ExamPeriodIdAndStudent_Id(p.getExamPeriodId(), a.getStudent().getId()).orElseThrow();
        List<ExamSourcePage> promptPages = sourcePageRepo
                .findBySpecVersion_SpecVersionIdAndAssetRoleOrderByVariantCodeAscPageIndexAsc(a.getSpecVersion().getSpecVersionId(), "PROMPT_DOC")
                .stream()
                .filter(sp -> "DEFAULT".equals(sp.getVariantCode()) || a.getVariantCode().equals(sp.getVariantCode()))
                .toList();
        List<ExamQuestion> questions = questionRepo
                .findBySpecVersion_SpecVersionIdAndVariantCodeOrderByDisplayOrderAsc(a.getSpecVersion().getSpecVersionId(), a.getVariantCode());
        if (questions.isEmpty() && !"DEFAULT".equals(a.getVariantCode())) {
            questions = questionRepo.findBySpecVersion_SpecVersionIdAndVariantCodeOrderByDisplayOrderAsc(a.getSpecVersion().getSpecVersionId(), "DEFAULT");
        }
        List<ExamSubmissionPage> uploadedPages = subPageRepo
                .findByExamSubmission_ExamSubmissionIdAndIsActiveTrueOrderByPageOrderAscCreatedAtAsc(sub.getExamSubmissionId());

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("attemptId", a.getAttemptId());
        out.put("examPeriodId", p.getExamPeriodId());
        out.put("title", p.getTitle());
        out.put("variantCode", a.getVariantCode());
        out.put("specVersionNumber", a.getSpecVersion().getVersionNumber());
        out.put("startedAt", a.getStartedAt());
        out.put("workEndsAt", a.getWorkEndsAt());
        out.put("submitEndsAt", effectiveAttemptSubmitEnd(a));
        out.put("serverNow", now);
        out.put("tutorLocked", a.isTutorLocked() && "IN_PROGRESS".equals(a.getStatus()) && now.isBefore(a.getWorkEndsAt()));
        out.put("status", computeEffectiveAttemptStatus(a, now));
        out.put("submittedAt", a.getSubmittedAt());
        out.put("receiptCode", a.getReceiptCode());
        out.put("promptPages", promptPages.stream().map(sp -> Map.of(
                "sourcePageId", sp.getSourcePageId(),
                "pageIndex", sp.getPageIndex(),
                "extractedText", sp.getExtractedText() != null ? sp.getExtractedText() : "")).toList());
        out.put("questions", questions.stream().map(q -> Map.of(
                "questionId", q.getQuestionId(),
                "questionCode", q.getQuestionCode(),
                "displayOrder", q.getDisplayOrder(),
                "promptText", q.getPromptText(),
                "maxScore", q.getMaxScore())).toList());
        out.put("uploadedPages", uploadedPages.stream().map(pg -> Map.of(
                "pageId", pg.getPageId(),
                "examSubmissionId", sub.getExamSubmissionId(),
                "pageOrder", pg.getPageOrder(),
                "widthPx", pg.getWidthPx(),
                "heightPx", pg.getHeightPx())).toList());
        return out;
    }

    private Map<String, Object> buildSubmissionReceipt(TimedAttempt a) {
        ExamSubmission sub = submissionRepo.findByExamPeriod_ExamPeriodIdAndStudent_Id(
                a.getExamPeriod().getExamPeriodId(), a.getStudent().getId()).orElseThrow();
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("attemptId", a.getAttemptId());
        out.put("examSubmissionId", sub.getExamSubmissionId());
        out.put("status", "SUBMITTED");
        out.put("submittedAt", a.getSubmittedAt());
        out.put("receiptCode", a.getReceiptCode());
        return out;
    }

    private void seedClassRosterSubmissions(ExamPeriod period, ExamSpecVersion spec, Collection<Student> roster) {
        for (Student s : roster) {
            if (submissionRepo.findByExamPeriod_ExamPeriodIdAndStudent_Id(period.getExamPeriodId(), s.getId()).isEmpty()) {
                createEmptySubmission(period, spec, s, "TEACHER_PAPER_UPLOAD");
            }
        }
    }

    private ExamSubmission createEmptySubmission(ExamPeriod period, ExamSpecVersion spec, Student student, String channel) {
        ExamSubmission sub = new ExamSubmission();
        sub.setExamPeriod(period);
        sub.setSpecVersion(spec);
        sub.setStudent(student);
        sub.setSourceChannel(channel);
        sub.setVariantCode("DEFAULT");
        sub.setStatus("ABSENT_NO_PAPER");
        return submissionRepo.save(sub);
    }

    private ExamSpecVersion getOrCreateEditableDraftSpec(ExamPeriod period) {
        ExamSpecVersion latest = specRepo.findFirstByExamPeriod_ExamPeriodIdOrderByVersionNumberDesc(period.getExamPeriodId())
                .orElse(null);
        if (latest != null && "DRAFT".equals(latest.getStatus())) {
            return latest;
        }
        int nextVer = latest != null ? latest.getVersionNumber() + 1 : 1;
        ExamSpecVersion next = new ExamSpecVersion();
        next.setExamPeriod(period);
        next.setVersionNumber(nextVer);
        next.setStatus("DRAFT");
        next.setHasVariants(latest != null && latest.isHasVariants());
        next = specRepo.save(next);
        if (latest != null) {
            for (ExamQuestion q : questionRepo.findBySpecVersion_SpecVersionIdOrderByVariantCodeAscDisplayOrderAsc(latest.getSpecVersionId())) {
                ExamQuestion clone = new ExamQuestion();
                clone.setSpecVersion(next);
                clone.setQuestionCode(q.getQuestionCode());
                clone.setDisplayOrder(q.getDisplayOrder());
                clone.setVariantCode(q.getVariantCode());
                clone.setPromptText(q.getPromptText());
                clone.setNormalizedExpression(q.getNormalizedExpression());
                clone.setReferenceAnswer(q.getReferenceAnswer());
                clone.setMaxScore(q.getMaxScore());
                clone.setCriteriaJson(q.getCriteriaJson());
                clone.setTemplateRegionJson(q.getTemplateRegionJson());
                questionRepo.save(clone);
            }
        }
        return next;
    }

    private ExamSpecVersion requireConfirmedOrLatestSpec(ExamPeriod period) {
        if (period.getPublishedSpecVersion() != null) {
            return specRepo.findByExamPeriod_ExamPeriodIdAndVersionNumber(period.getExamPeriodId(), period.getPublishedSpecVersion())
                    .orElseThrow();
        }
        return specRepo.findFirstByExamPeriod_ExamPeriodIdOrderByVersionNumberDesc(period.getExamPeriodId())
                .orElseThrow(() -> new ApiException("EXAM_SPEC_MISSING", "Kỳ thi chưa có đề thi.", HttpStatus.CONFLICT));
    }

    private void validateSchedule(Instant opensAt, Instant closesAt, Integer durationMin, Integer graceMin) {
        if (opensAt == null || closesAt == null || durationMin == null) {
            throw new ApiException("VALIDATION_ERROR", "Cần đủ giờ mở, giờ đóng và thời lượng làm bài.", HttpStatus.BAD_REQUEST);
        }
        if (!closesAt.isAfter(opensAt)) {
            throw new ApiException("VALIDATION_ERROR", "Giờ đóng bài phải sau giờ mở bài.", HttpStatus.BAD_REQUEST);
        }
        if (durationMin < 1 || (graceMin != null && graceMin < 0)) {
            throw new ApiException("VALIDATION_ERROR", "Thời lượng và thời gian nộp ảnh không hợp lệ.", HttpStatus.BAD_REQUEST);
        }
    }

    private Instant effectiveCloseAt(ExamPeriod p, TimedStudentOverride ov) {
        if (ov != null && ov.getCustomWorkClosesAt() != null) return ov.getCustomWorkClosesAt();
        return p.getWorkClosesAt();
    }

    private Instant effectiveAttemptSubmitEnd(TimedAttempt attempt) {
        TimedStudentOverride ov = overrideRepo.findByExamPeriod_ExamPeriodIdAndStudent_Id(
                attempt.getExamPeriod().getExamPeriodId(), attempt.getStudent().getId()).orElse(null);
        if (ov != null && ov.getExtraSubmitUntil() != null && ov.getExtraSubmitUntil().isAfter(attempt.getSubmitEndsAt())) {
            return ov.getExtraSubmitUntil();
        }
        return attempt.getSubmitEndsAt();
    }

    private String computeEffectiveAttemptStatus(TimedAttempt a, Instant now) {
        if ("SUBMITTED".equals(a.getStatus())) return "SUBMITTED";
        Instant submitEnd = effectiveAttemptSubmitEnd(a);
        if (now.isAfter(submitEnd)) return "EXPIRED";
        if (!now.isBefore(a.getWorkEndsAt())) return "UPLOAD_WINDOW";
        return "IN_PROGRESS";
    }

    private String resolveVariantForStudent(ExamSpecVersion spec, UUID studentId) {
        if (!spec.isHasVariants()) return "DEFAULT";
        List<String> variants = questionRepo.findBySpecVersion_SpecVersionIdOrderByVariantCodeAscDisplayOrderAsc(spec.getSpecVersionId())
                .stream().map(ExamQuestion::getVariantCode).filter(v -> !"DEFAULT".equals(v)).distinct().toList();
        if (variants.isEmpty()) return "DEFAULT";
        int idx = Math.floorMod(studentId.hashCode(), variants.size());
        return variants.get(idx);
    }

    private record MatchCandidate(Student student, String ambiguousReason, double confidence, String variantCode) {}

    private MatchCandidate matchStudentFromFilenameOrText(String filename, String extractedText, List<Student> roster, boolean hasVariants) {
        String combined = (filename + " " + (extractedText != null ? extractedText : "")).trim();
        String variant = "DEFAULT";
        Matcher vm = VARIANT_TAG.matcher(combined);
        if (vm.find()) {
            variant = vm.group(1).toUpperCase(Locale.ROOT);
        }

        String normTarget = slug(combined);
        List<Student> matches = new ArrayList<>();
        for (Student s : roster) {
            String fullSlug = slug(s.getDisplayName());
            String emailLocal = s.getEmail() != null && s.getEmail().contains("@")
                    ? slug(s.getEmail().substring(0, s.getEmail().indexOf('@')))
                    : "";
            if ((!fullSlug.isEmpty() && normTarget.contains(fullSlug))
                    || (!emailLocal.isEmpty() && normTarget.contains(emailLocal))) {
                matches.add(s);
            }
        }
        if (matches.size() > 1) {
            return new MatchCandidate(null, "AMBIGUOUS_DUPLICATE_NAME", 0.5, variant);
        }
        if (matches.size() == 1) {
            return new MatchCandidate(matches.get(0), null, 0.95, variant);
        }
        return new MatchCandidate(null, "UNMATCHED_STUDENT", 0.0, variant);
    }

    private String slug(String input) {
        if (input == null) return "";
        String decomposed = Normalizer.normalize(input, Normalizer.Form.NFD).replaceAll("\\p{M}+", "");
        return decomposed.replace('đ', 'd').replace('Đ', 'D')
                .toLowerCase(Locale.ROOT)
                .replaceAll("[^a-z0-9]+", " ")
                .trim();
    }

    private String normalizeVariant(String raw) {
        if (raw == null || raw.isBlank()) return "DEFAULT";
        return raw.trim().toUpperCase(Locale.ROOT);
    }

    private String sanitizeFilename(String name) {
        return name.replaceAll("[^a-zA-Z0-9._-]+", "_");
    }

    public Teacher requireTeacher(String email) {
        return teacherRepo.findByEmail(email)
                .orElseThrow(() -> new ApiException("NOT_FOUND", "Không tìm thấy tài khoản giáo viên.", HttpStatus.NOT_FOUND));
    }

    Student requireStudentForUpdate(String email) {
        return studentRepo.findByEmailForUpdate(email)
                .orElseThrow(() -> new ApiException("NOT_FOUND", "Không tìm thấy tài khoản học sinh.", HttpStatus.NOT_FOUND));
    }

    public Student requireStudent(String email) {
        return studentRepo.findByEmail(email)
                .orElseThrow(() -> new ApiException("NOT_FOUND", "Không tìm thấy tài khoản học sinh.", HttpStatus.NOT_FOUND));
    }

    public ExamPeriod requireOwnedPeriod(Teacher teacher, UUID examPeriodId) {
        ExamPeriod p = periodRepo.findById(examPeriodId)
                .orElseThrow(() -> new ApiException("NOT_FOUND", "Không tìm thấy kỳ kiểm tra / bài giao.", HttpStatus.NOT_FOUND));
        if (!p.isOwnedByTeacher(teacher.getId())) {
            throw new ApiException("FORBIDDEN", "Bạn không có quyền truy cập kỳ kiểm tra này.", HttpStatus.FORBIDDEN);
        }
        return p;
    }

    public ExamPeriod requireOwnedPeriodForUpdate(Teacher teacher, UUID examPeriodId) {
        ExamPeriod p = periodRepo.findForUpdate(examPeriodId)
                .orElseThrow(() -> new ApiException("NOT_FOUND", "Không tìm thấy kỳ kiểm tra / bài giao.", HttpStatus.NOT_FOUND));
        if (!p.isOwnedByTeacher(teacher.getId())) {
            throw new ApiException("FORBIDDEN", "Bạn không có quyền chỉnh sửa kỳ kiểm tra này.", HttpStatus.FORBIDDEN);
        }
        return p;
    }

    private boolean isStudentEnrolled(Classroom classroom, UUID studentId) {
        return classroom.getStudents().stream().anyMatch(s -> s.getId().equals(studentId));
    }
}
