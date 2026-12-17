package com.mathvisionkids.api.lesson;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.mathvisionkids.api.audit.AuditEvent;
import com.mathvisionkids.api.audit.AuditEventRepository;
import com.mathvisionkids.api.common.ApiException;
import com.mathvisionkids.api.lesson.dto.LessonDtos.*;
import com.mathvisionkids.api.user.User;
import com.mathvisionkids.api.user.UserRepository;
import jakarta.persistence.criteria.Join;
import jakarta.persistence.criteria.Predicate;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.text.Normalizer;
import java.time.Instant;
import java.util.*;

@Service
public class LessonCatalogService {
    private static final TypeReference<List<LessonExampleItem>> EXAMPLES_TYPE = new TypeReference<>() {};
    private static final TypeReference<List<LessonPracticeItem>> PRACTICE_TYPE = new TypeReference<>() {};

    private final LessonChapterRepository chapterRepository;
    private final LessonRepository lessonRepository;
    private final UserRepository userRepository;
    private final AuditEventRepository auditEventRepository;
    private final ObjectMapper objectMapper;

    public LessonCatalogService(
            LessonChapterRepository chapterRepository,
            LessonRepository lessonRepository,
            UserRepository userRepository,
            AuditEventRepository auditEventRepository,
            ObjectMapper objectMapper
    ) {
        this.chapterRepository = chapterRepository;
        this.lessonRepository = lessonRepository;
        this.userRepository = userRepository;
        this.auditEventRepository = auditEventRepository;
        this.objectMapper = objectMapper;
    }

    @Transactional(readOnly = true)
    public List<LessonChapterSummary> listChapters(Integer gradeLevel) {
        List<LessonChapter> chapters = gradeLevel != null
                ? chapterRepository.findByGradeLevelOrderBySortOrderAsc(validateGrade(gradeLevel))
                : chapterRepository.findAllByOrderByGradeLevelAscSortOrderAsc();
        return chapters.stream()
                .map(c -> new LessonChapterSummary(c.getChapterId(), c.getGradeLevel(), c.getTitle(), c.getIcon(), c.getSortOrder()))
                .toList();
    }

    @Transactional(readOnly = true)
    public Page<AdminLessonSummary> listAdminLessons(
            Integer gradeLevel,
            String chapterId,
            String status,
            String query,
            int page,
            int size
    ) {
        int boundedSize = Math.min(Math.max(size, 1), 100);
        int boundedPage = Math.max(page, 0);
        Pageable pageable = PageRequest.of(
                boundedPage,
                boundedSize,
                Sort.by(
                        Sort.Order.asc("gradeLevel"),
                        Sort.Order.asc("chapter.sortOrder"),
                        Sort.Order.asc("sortOrder"),
                        Sort.Order.asc("lessonId")
                )
        );

        Specification<Lesson> spec = (root, cq, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            Join<Lesson, LessonChapter> chapterJoin = root.join("chapter");
            if (gradeLevel != null) {
                predicates.add(cb.equal(root.get("gradeLevel"), validateGrade(gradeLevel)));
            }
            if (chapterId != null && !chapterId.isBlank()) {
                predicates.add(cb.equal(chapterJoin.get("chapterId"), chapterId.trim()));
            }
            if (status != null && !status.isBlank()) {
                String normalizedStatus = status.trim().toUpperCase(Locale.ROOT);
                if (!List.of(Lesson.STATUS_DRAFT, Lesson.STATUS_PUBLISHED, Lesson.STATUS_HIDDEN).contains(normalizedStatus)) {
                    throw new ApiException("VALIDATION_ERROR", "Trạng thái bài học không hợp lệ", HttpStatus.BAD_REQUEST);
                }
                predicates.add(cb.equal(root.get("status"), normalizedStatus));
            }
            if (query != null && !query.isBlank()) {
                String pattern = "%" + query.trim().toLowerCase(Locale.ROOT) + "%";
                predicates.add(cb.or(
                        cb.like(cb.lower(root.get("draftTitle")), pattern),
                        cb.like(cb.lower(cb.coalesce(root.get("publishedTitle"), "")), pattern),
                        cb.like(cb.lower(chapterJoin.get("title")), pattern)
                ));
            }
            return cb.and(predicates.toArray(new Predicate[0]));
        };

        return lessonRepository.findAll(spec, pageable).map(this::toAdminSummary);
    }

    @Transactional(readOnly = true)
    public AdminLessonDetail getAdminLesson(String lessonId) {
        Lesson lesson = lessonRepository.findByIdWithChapter(lessonId)
                .orElseThrow(() -> new ApiException("NOT_FOUND", "Không tìm thấy bài học", HttpStatus.NOT_FOUND));
        return toAdminDetail(lesson);
    }

    @Transactional
    public AdminLessonDetail createDraft(CreateLessonRequest request, String adminEmail) {
        User admin = getAdminActor(adminEmail);
        int grade = validateGrade(request.gradeLevel());
        LessonChapter chapter = resolveChapterForGrade(request.chapterId(), grade);
        int sortOrder = validateSortOrder(request.sortOrder());
        String title = requireTitle(request.title());

        String lessonId = generateStableLessonId(grade, chapter.getChapterId(), title);
        List<LessonExampleItem> examples = normalizeExamples(request.examples(), lessonId);
        List<LessonPracticeItem> practice = normalizePractice(request.practice(), lessonId);

        Lesson lesson = new Lesson();
        lesson.setLessonId(lessonId);
        lesson.setChapter(chapter);
        lesson.setGradeLevel(grade);
        lesson.setSortOrder(sortOrder);
        lesson.setStatus(Lesson.STATUS_DRAFT);
        lesson.setHasDraftChanges(true);
        lesson.setDraftRevision(1L);
        lesson.setPublishedVersion(0);
        lesson.setDraftTitle(title);
        lesson.setDraftExplanation(request.explanation() != null ? request.explanation().trim() : "");
        lesson.setDraftExamplesJson(writeJson(examples));
        lesson.setDraftPracticeJson(writeJson(practice));
        lesson.setCreatedBy(admin.getId());
        lesson.setUpdatedBy(admin.getId());
        Instant now = Instant.now();
        lesson.setCreatedAt(now);
        lesson.setUpdatedAt(now);

        Lesson saved = lessonRepository.save(lesson);
        recordAudit(admin, "ADMIN_LESSON_CREATED", Map.of(
                "lessonId", saved.getLessonId(),
                "gradeLevel", saved.getGradeLevel(),
                "chapterId", chapter.getChapterId(),
                "title", saved.getDraftTitle()
        ));
        return toAdminDetail(saved);
    }

    @Transactional
    public AdminLessonDetail updateDraft(String lessonId, UpdateLessonRequest request, String adminEmail) {
        User admin = getAdminActor(adminEmail);
        Lesson lesson = lessonRepository.findByIdForUpdate(lessonId)
                .orElseThrow(() -> new ApiException("NOT_FOUND", "Không tìm thấy bài học", HttpStatus.NOT_FOUND));

        checkRevision(lesson, request.revision());

        int grade = request.gradeLevel() != null ? validateGrade(request.gradeLevel()) : lesson.getGradeLevel();
        LessonChapter chapter = request.chapterId() != null
                ? resolveChapterForGrade(request.chapterId(), grade)
                : lesson.getChapter();
        if (!chapter.getGradeLevel().equals(grade)) {
            throw new ApiException("VALIDATION_ERROR", "Chương không thuộc khối đã chọn", HttpStatus.BAD_REQUEST);
        }
        int sortOrder = request.sortOrder() != null ? validateSortOrder(request.sortOrder()) : lesson.getSortOrder();
        String title = requireTitle(request.title());

        List<LessonExampleItem> examples = normalizeExamples(request.examples(), lesson.getLessonId());
        List<LessonPracticeItem> practice = normalizePractice(request.practice(), lesson.getLessonId());

        lesson.setGradeLevel(grade);
        lesson.setChapter(chapter);
        lesson.setSortOrder(sortOrder);
        lesson.setDraftTitle(title);
        lesson.setDraftExplanation(request.explanation() != null ? request.explanation().trim() : "");
        lesson.setDraftExamplesJson(writeJson(examples));
        lesson.setDraftPracticeJson(writeJson(practice));
        lesson.setHasDraftChanges(true);
        lesson.setDraftRevision(lesson.getDraftRevision() + 1);
        lesson.setUpdatedBy(admin.getId());
        lesson.setUpdatedAt(Instant.now());

        Lesson saved = lessonRepository.save(lesson);
        recordAudit(admin, "ADMIN_LESSON_UPDATED", Map.of(
                "lessonId", saved.getLessonId(),
                "gradeLevel", saved.getGradeLevel(),
                "revision", saved.getDraftRevision()
        ));
        return toAdminDetail(saved);
    }

    @Transactional
    public AdminLessonDetail publishLesson(String lessonId, PublishLessonRequest request, String adminEmail) {
        User admin = getAdminActor(adminEmail);
        Lesson lesson = lessonRepository.findByIdForUpdate(lessonId)
                .orElseThrow(() -> new ApiException("NOT_FOUND", "Không tìm thấy bài học", HttpStatus.NOT_FOUND));

        // Idempotency guard: if the same operationId already published this lesson, return current state without bumping version again.
        if (request != null && request.operationId() != null
                && request.operationId().equals(lesson.getLastPublishOperationId())) {
            return toAdminDetail(lesson);
        }

        checkRevision(lesson, request != null ? request.revision() : null);
        validateReadyForPublish(lesson);

        Instant now = Instant.now();
        lesson.setPublishedChapter(lesson.getChapter());
        lesson.setPublishedGradeLevel(lesson.getGradeLevel());
        lesson.setPublishedSortOrder(lesson.getSortOrder());
        lesson.setPublishedTitle(lesson.getDraftTitle());
        lesson.setPublishedExplanation(lesson.getDraftExplanation());
        lesson.setPublishedExamplesJson(lesson.getDraftExamplesJson());
        lesson.setPublishedPracticeJson(lesson.getDraftPracticeJson());
        lesson.setStatus(Lesson.STATUS_PUBLISHED);
        lesson.setHasDraftChanges(false);
        lesson.setPublishedVersion(lesson.getPublishedVersion() + 1);
        lesson.setDraftRevision(lesson.getDraftRevision() + 1);
        lesson.setLastPublishOperationId(request != null ? request.operationId() : null);
        lesson.setPublishedBy(admin.getId());
        lesson.setPublishedAt(now);
        lesson.setUpdatedBy(admin.getId());
        lesson.setUpdatedAt(now);

        Lesson saved = lessonRepository.save(lesson);
        recordAudit(admin, "ADMIN_LESSON_PUBLISHED", Map.of(
                "lessonId", saved.getLessonId(),
                "gradeLevel", saved.getGradeLevel(),
                "publishedVersion", saved.getPublishedVersion(),
                "title", saved.getPublishedTitle()
        ));
        return toAdminDetail(saved);
    }

    @Transactional
    public AdminLessonDetail hideLesson(String lessonId, HideLessonRequest request, String adminEmail) {
        User admin = getAdminActor(adminEmail);
        Lesson lesson = lessonRepository.findByIdForUpdate(lessonId)
                .orElseThrow(() -> new ApiException("NOT_FOUND", "Không tìm thấy bài học", HttpStatus.NOT_FOUND));

        checkRevision(lesson, request != null ? request.revision() : null);

        lesson.setStatus(Lesson.STATUS_HIDDEN);
        lesson.setDraftRevision(lesson.getDraftRevision() + 1);
        lesson.setUpdatedBy(admin.getId());
        lesson.setUpdatedAt(Instant.now());

        Lesson saved = lessonRepository.save(lesson);
        recordAudit(admin, "ADMIN_LESSON_HIDDEN", Map.of(
                "lessonId", saved.getLessonId(),
                "gradeLevel", saved.getGradeLevel(),
                "publishedVersion", saved.getPublishedVersion()
        ));
        return toAdminDetail(saved);
    }

    @Transactional(readOnly = true)
    public StudentLessonCatalogResponse getPublishedCatalogForStudent(Integer gradeLevel) {
        int grade = validateGrade(gradeLevel);
        List<LessonChapter> chapters = chapterRepository.findByGradeLevelOrderBySortOrderAsc(grade);
        List<Lesson> publishedLessons = lessonRepository.findPublishedByGrade(grade);

        Map<String, List<StudentLessonDto>> lessonsByChapter = new LinkedHashMap<>();
        for (Lesson lesson : publishedLessons) {
            lessonsByChapter
                    .computeIfAbsent(lesson.getPublishedChapter().getChapterId(), k -> new ArrayList<>())
                    .add(toStudentDto(lesson));
        }

        List<StudentChapterDto> chapterDtos = new ArrayList<>();
        for (LessonChapter chapter : chapters) {
            List<StudentLessonDto> items = lessonsByChapter.getOrDefault(chapter.getChapterId(), List.of());
            if (!items.isEmpty()) {
                chapterDtos.add(new StudentChapterDto(
                        chapter.getChapterId(),
                        chapter.getGradeLevel(),
                        chapter.getTitle(),
                        chapter.getIcon(),
                        chapter.getSortOrder(),
                        items
                ));
            }
        }
        return new StudentLessonCatalogResponse(grade, chapterDtos);
    }

    @Transactional(readOnly = true)
    public StudentLessonDto getPublishedLessonForStudent(String lessonId) {
        Lesson lesson = lessonRepository.findPublishedByIdWithChapter(lessonId)
                .orElseThrow(() -> new ApiException("NOT_FOUND", "Không tìm thấy bài học", HttpStatus.NOT_FOUND));
        return toStudentDto(lesson);
    }

    private void validateReadyForPublish(Lesson lesson) {
        Map<String, Object> fieldErrors = new LinkedHashMap<>();
        if (lesson.getDraftTitle() == null || lesson.getDraftTitle().isBlank()) {
            fieldErrors.put("title", "Tên bài học không được để trống");
        }
        if (lesson.getDraftExplanation() == null || lesson.getDraftExplanation().isBlank()) {
            fieldErrors.put("explanation", "Cần có nội dung lý thuyết trước khi xuất bản");
        }
        List<LessonExampleItem> examples = readExamples(lesson.getDraftExamplesJson());
        if (examples.isEmpty() || examples.stream().anyMatch(e -> isBlank(e.prompt()) || isBlank(e.answer()))) {
            fieldErrors.put("examples", "Cần ít nhất một ví dụ có đầy đủ đề bài và lời giải");
        } else if (examples.stream().map(LessonExampleItem::id).distinct().count() != examples.size()) {
            fieldErrors.put("examples", "Mỗi ví dụ cần có một ID riêng");
        }
        List<LessonPracticeItem> practice = readPractice(lesson.getDraftPracticeJson());
        if (practice.isEmpty()) {
            fieldErrors.put("practice", "Cần ít nhất một câu bài luyện tập trước khi xuất bản");
        } else {
            Set<String> seenIds = new HashSet<>();
            for (int i = 0; i < practice.size(); i++) {
                LessonPracticeItem item = practice.get(i);
                if (isBlank(item.id()) || !seenIds.add(item.id())) {
                    fieldErrors.put("practice[" + i + "].id", "ID câu luyện tập bị thiếu hoặc trùng lặp");
                }
                if (isBlank(item.prompt())) {
                    fieldErrors.put("practice[" + i + "].prompt", "Câu " + (i + 1) + " thiếu đề bài");
                }
                if (isBlank(item.answer())) {
                    fieldErrors.put("practice[" + i + "].answer", "Câu " + (i + 1) + " thiếu đáp án");
                }
            }
        }
        if (!fieldErrors.isEmpty()) {
            throw new ApiException(
                    "VALIDATION_ERROR",
                    "Bài học chưa đủ điều kiện xuất bản. Vui lòng kiểm tra các mục còn thiếu.",
                    HttpStatus.BAD_REQUEST,
                    fieldErrors
            );
        }
    }

    private void checkRevision(Lesson lesson, Long expectedRevision) {
        if (expectedRevision == null || !expectedRevision.equals(lesson.getDraftRevision())) {
            throw new ApiException(
                    "LESSON_CONFLICT",
                    "Bài học đã được cập nhật bởi phiên khác. Vui lòng tải lại bản mới nhất trước khi lưu hoặc xuất bản.",
                    HttpStatus.CONFLICT,
                    Map.of("currentRevision", lesson.getDraftRevision())
            );
        }
    }

    private int validateGrade(Integer gradeLevel) {
        if (gradeLevel == null || gradeLevel < 1 || gradeLevel > 5) {
            throw new ApiException("VALIDATION_ERROR", "Khối phải từ 1 đến 5", HttpStatus.BAD_REQUEST);
        }
        return gradeLevel;
    }

    private int validateSortOrder(Integer sortOrder) {
        if (sortOrder == null || sortOrder < 1 || sortOrder > 999) {
            throw new ApiException("VALIDATION_ERROR", "Thứ tự bài học phải là số nguyên dương", HttpStatus.BAD_REQUEST);
        }
        return sortOrder;
    }

    private String requireTitle(String title) {
        if (title == null || title.isBlank()) {
            throw new ApiException("VALIDATION_ERROR", "Tên bài học không được để trống", HttpStatus.BAD_REQUEST,
                    Map.of("title", "Tên bài học là bắt buộc"));
        }
        String trimmed = title.trim();
        if (trimmed.length() > 255) {
            throw new ApiException("VALIDATION_ERROR", "Tên bài học tối đa 255 ký tự", HttpStatus.BAD_REQUEST);
        }
        return trimmed;
    }

    private LessonChapter resolveChapterForGrade(String chapterId, int grade) {
        if (chapterId == null || chapterId.isBlank()) {
            throw new ApiException("VALIDATION_ERROR", "Vui lòng chọn chương", HttpStatus.BAD_REQUEST,
                    Map.of("chapterId", "Chương là bắt buộc"));
        }
        LessonChapter chapter = chapterRepository.findById(chapterId.trim())
                .orElseThrow(() -> new ApiException("VALIDATION_ERROR", "Chương không tồn tại", HttpStatus.BAD_REQUEST));
        if (!chapter.getGradeLevel().equals(grade)) {
            throw new ApiException("VALIDATION_ERROR", "Chương đã chọn không thuộc khối " + grade, HttpStatus.BAD_REQUEST);
        }
        return chapter;
    }

    private List<LessonExampleItem> normalizeExamples(List<LessonExampleItem> input, String lessonId) {
        if (input == null) return List.of();
        List<LessonExampleItem> result = new ArrayList<>();
        Set<String> ids = new HashSet<>();
        for (int i = 0; i < input.size(); i++) {
            LessonExampleItem item = input.get(i);
            String level = "advanced".equalsIgnoreCase(item.level()) ? "advanced" : "easy";
            String id = !isBlank(item.id()) ? item.id().trim() : lessonId + "-ex-" + (i + 1);
            if (!ids.add(id)) id = id + "-" + (i + 1);
            result.add(new LessonExampleItem(
                    id,
                    level,
                    item.prompt() != null ? item.prompt().trim() : "",
                    item.answer() != null ? item.answer().trim() : "",
                    item.hint() != null && !item.hint().isBlank() ? item.hint().trim() : null
            ));
        }
        return result;
    }

    private List<LessonPracticeItem> normalizePractice(List<LessonPracticeItem> input, String lessonId) {
        if (input == null) return List.of();
        List<LessonPracticeItem> result = new ArrayList<>();
        Set<String> ids = new HashSet<>();
        for (int i = 0; i < input.size(); i++) {
            LessonPracticeItem item = input.get(i);
            String id = !isBlank(item.id()) ? item.id().trim() : lessonId + "-q-" + UUID.randomUUID().toString().substring(0, 8);
            if (!ids.add(id)) id = id + "-" + (i + 1);
            result.add(new LessonPracticeItem(
                    id,
                    item.prompt() != null ? item.prompt().trim() : "",
                    item.answer() != null ? item.answer().trim() : "",
                    item.hint() != null && !item.hint().isBlank() ? item.hint().trim() : null,
                    item.curriculumProblemId() != null && !item.curriculumProblemId().isBlank() ? item.curriculumProblemId().trim() : null
            ));
        }
        return result;
    }

    private String generateStableLessonId(int grade, String chapterId, String title) {
        String ascii = Normalizer.normalize(title, Normalizer.Form.NFD)
                .replaceAll("\\p{M}+", "")
                .replace('đ', 'd').replace('Đ', 'd')
                .toLowerCase(Locale.ROOT)
                .replaceAll("[^a-z0-9]+", "-")
                .replaceAll("^-+|-+$", "");
        if (ascii.length() > 40) ascii = ascii.substring(0, 40).replaceAll("-+$", "");
        if (ascii.isBlank()) ascii = "bai";
        String base = chapterId + "-" + ascii;
        if (!lessonRepository.existsById(base)) return base;
        return base + "-" + UUID.randomUUID().toString().substring(0, 6);
    }

    private AdminLessonSummary toAdminSummary(Lesson lesson) {
        String displayTitle = lesson.getDraftTitle() != null && !lesson.getDraftTitle().isBlank()
                ? lesson.getDraftTitle()
                : lesson.getPublishedTitle();
        return new AdminLessonSummary(
                lesson.getLessonId(),
                lesson.getChapter().getChapterId(),
                lesson.getChapter().getTitle(),
                lesson.getChapter().getSortOrder(),
                lesson.getGradeLevel(),
                lesson.getSortOrder(),
                displayTitle,
                lesson.getStatus(),
                lesson.isHasDraftChanges(),
                lesson.getDraftRevision(),
                lesson.getPublishedVersion(),
                lesson.getUpdatedAt(),
                lesson.getPublishedAt()
        );
    }

    private AdminLessonDetail toAdminDetail(Lesson lesson) {
        LessonContentSnapshot draft = new LessonContentSnapshot(
                lesson.getDraftTitle(),
                lesson.getDraftExplanation(),
                readExamples(lesson.getDraftExamplesJson()),
                readPractice(lesson.getDraftPracticeJson())
        );
        LessonContentSnapshot published = lesson.getPublishedVersion() > 0 && lesson.getPublishedTitle() != null
                ? new LessonContentSnapshot(
                        lesson.getPublishedTitle(),
                        lesson.getPublishedExplanation() != null ? lesson.getPublishedExplanation() : "",
                        readExamples(lesson.getPublishedExamplesJson()),
                        readPractice(lesson.getPublishedPracticeJson())
                )
                : null;
        return new AdminLessonDetail(
                lesson.getLessonId(),
                lesson.getChapter().getChapterId(),
                lesson.getChapter().getTitle(),
                lesson.getGradeLevel(),
                lesson.getSortOrder(),
                lesson.getStatus(),
                lesson.isHasDraftChanges(),
                lesson.getDraftRevision(),
                lesson.getPublishedVersion(),
                draft,
                published,
                lesson.getCreatedAt(),
                lesson.getUpdatedAt(),
                lesson.getPublishedAt()
        );
    }

    private StudentLessonDto toStudentDto(Lesson lesson) {
        return new StudentLessonDto(
                lesson.getLessonId(),
                lesson.getPublishedChapter().getChapterId(),
                lesson.getPublishedGradeLevel(),
                lesson.getPublishedSortOrder(),
                lesson.getPublishedVersion(),
                lesson.getPublishedTitle(),
                lesson.getPublishedExplanation() != null ? lesson.getPublishedExplanation() : "",
                readExamples(lesson.getPublishedExamplesJson()),
                readPractice(lesson.getPublishedPracticeJson()).stream()
                        .map(item -> new StudentPracticeItem(item.id(), item.prompt(), item.answer(), item.hint(),
                                item.curriculumProblemId(), completionKey(lesson.getLessonId(), item)))
                        .toList()
        );
    }

    private static String completionKey(String lessonId, LessonPracticeItem item) {
        try {
            var digest = MessageDigest.getInstance("SHA-256");
            for (String part : List.of(lessonId, item.id(), item.prompt(), item.answer())) {
                digest.update((part.length() + ":").getBytes(StandardCharsets.UTF_8));
                digest.update(part.getBytes(StandardCharsets.UTF_8));
            }
            return HexFormat.of().formatHex(digest.digest());
        } catch (NoSuchAlgorithmException error) {
            throw new IllegalStateException("SHA-256 unavailable", error);
        }
    }

    private List<LessonExampleItem> readExamples(String json) {
        if (json == null || json.isBlank()) return List.of();
        try {
            return objectMapper.readValue(json, EXAMPLES_TYPE);
        } catch (Exception e) {
            return List.of();
        }
    }

    private List<LessonPracticeItem> readPractice(String json) {
        if (json == null || json.isBlank()) return List.of();
        try {
            return objectMapper.readValue(json, PRACTICE_TYPE);
        } catch (Exception e) {
            return List.of();
        }
    }

    private String writeJson(Object value) {
        try {
            return objectMapper.writeValueAsString(value);
        } catch (Exception e) {
            throw new ApiException("INTERNAL_ERROR", "Không thể lưu nội dung bài học", HttpStatus.INTERNAL_SERVER_ERROR);
        }
    }

    private boolean isBlank(String value) {
        return value == null || value.isBlank();
    }

    private User getAdminActor(String email) {
        return userRepository.findByEmail(email)
                .orElseThrow(() -> new ApiException("UNAUTHORIZED", "Admin user not found", HttpStatus.UNAUTHORIZED));
    }

    private void recordAudit(User actor, String eventType, Map<String, Object> metadata) {
        AuditEvent event = new AuditEvent();
        event.setUser(actor);
        event.setEventType(eventType);
        event.setMetadata(metadata);
        auditEventRepository.save(event);
    }
}
