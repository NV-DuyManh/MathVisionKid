package com.mathvisionkids.api.exam;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.mathvisionkids.api.classroom.Classroom;
import com.mathvisionkids.api.classroom.ClassroomRepository;
import com.mathvisionkids.api.common.ApiException;
import com.mathvisionkids.api.storage.ObjectStorageService;
import com.mathvisionkids.api.user.Student;
import com.mathvisionkids.api.user.StudentRepository;
import com.mathvisionkids.api.user.Teacher;
import com.mathvisionkids.api.user.TeacherRepository;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.font.PDType1Font;
import org.apache.pdfbox.pdmodel.font.Standard14Fonts;
import org.apache.pdfbox.pdmodel.graphics.image.LosslessFactory;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.transaction.TestTransaction;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.*;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import static com.mathvisionkids.api.exam.ExamDtos.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = "ai.service.base-url=")
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class ExamTimedGradingIntegrationTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private TeacherRepository teacherRepo;
    @Autowired private StudentRepository studentRepo;
    @Autowired private ClassroomRepository classroomRepo;
    @Autowired private ExamPeriodService periodService;
    @Autowired private ExamGradingService gradingService;
    @Autowired private ExamDocumentProcessor documentProcessor;
    @Autowired private ExamSubmissionRepository submissionRepo;
    @Autowired private ExamAiJobRepository aiJobRepo;
    @Autowired private TimedAttemptRepository attemptRepo;
    @Autowired private TransactionTemplate transactions;
    @MockBean private ObjectStorageService storage;

    private final Map<String, byte[]> inMemoryBlobStore = new HashMap<>();

    @Value("${ai.callback.api-key:test-internal-key}")
    private String internalKey;

    private Teacher coLan;
    private Teacher coMai;
    private Student minh;
    private Student an;
    private Student dup1;
    private Student dup2;
    private List<Student> extraRoster = new ArrayList<>();
    private Classroom class3A;
    private byte[] validPngBytes;

    @BeforeEach
    void setUp() throws Exception {
        coLan = new Teacher();
        coLan.setEmail("colan+" + UUID.randomUUID() + "@school.vn");
        coLan.setPasswordHash("unused");
        coLan.setRole("TEACHER");
        coLan.setDisplayName("Cô Lan");
        coLan = teacherRepo.save(coLan);

        coMai = new Teacher();
        coMai.setEmail("comai+" + UUID.randomUUID() + "@school.vn");
        coMai.setPasswordHash("unused");
        coMai.setRole("TEACHER");
        coMai.setDisplayName("Cô Mai");
        coMai = teacherRepo.save(coMai);

        minh = saveStudent("minh+" + UUID.randomUUID() + "@student.vn", "Nguyễn Văn Minh", 3);
        an = saveStudent("an+" + UUID.randomUUID() + "@student.vn", "Trần Bình An", 3);
        dup1 = saveStudent("nam1+" + UUID.randomUUID() + "@student.vn", "Nguyễn Bảo Nam", 3);
        dup2 = saveStudent("nam2+" + UUID.randomUUID() + "@student.vn", "Nguyễn Bảo Nam", 3);

        extraRoster.clear();
        for (int i = 1; i <= 30; i++) {
            extraRoster.add(saveStudent("hs" + i + "+" + UUID.randomUUID() + "@student.vn", "Học sinh Số " + i, 3));
        }

        class3A = new Classroom();
        class3A.setName("Lớp 3A");
        class3A.setGradeLevel(3);
        class3A.setTeacher(coLan);
        Set<Student> students = new HashSet<>(extraRoster);
        students.addAll(List.of(minh, an, dup1, dup2));
        class3A.setStudents(students);
        class3A = classroomRepo.save(class3A);

        BufferedImage img = new BufferedImage(320, 240, BufferedImage.TYPE_INT_RGB);
        var g = img.createGraphics();
        g.drawLine(10, 10, 280, 200);
        g.drawRect(40, 40, 120, 120);
        g.dispose();
        ByteArrayOutputStream baos = new ByteArrayOutputStream();
        ImageIO.write(img, "png", baos);
        validPngBytes = baos.toByteArray();

        inMemoryBlobStore.clear();
        org.mockito.Mockito.when(storage.store(org.mockito.ArgumentMatchers.any(), org.mockito.ArgumentMatchers.anyString()))
                .thenAnswer(inv -> {
                    org.springframework.web.multipart.MultipartFile f = inv.getArgument(0);
                    String dir = inv.getArgument(1);
                    String key = dir + "/" + UUID.randomUUID() + "_" + f.getOriginalFilename();
                    inMemoryBlobStore.put(key, f.getBytes());
                    return key;
                });
        org.mockito.Mockito.when(storage.loadBytes(org.mockito.ArgumentMatchers.anyString()))
                .thenAnswer(inv -> {
                    String key = inv.getArgument(0);
                    byte[] data = inMemoryBlobStore.get(key);
                    if (data == null) throw new java.io.IOException("Missing " + key);
                    return data;
                });
    }

    private Student saveStudent(String email, String name, int grade) {
        Student s = new Student();
        s.setEmail(email);
        s.setPasswordHash("unused");
        s.setRole("STUDENT");
        s.setDisplayName(name);
        s.setGradeLevel(grade);
        return studentRepo.save(s);
    }

    @Test
    @SuppressWarnings("unchecked")
    void endToEndPaperExamLargeClassGradingRecheckAndRubricReuse() throws Exception {
        // 1. Create PAPER_EXAM period with 34 students (> 30 limit in old batch flow)
        var createReq = new CreateExamPeriodRequest();
        createReq.setCreationRequestId(UUID.randomUUID());
        createReq.setClassId(class3A.getClassId());
        createReq.setTitle("Kiểm tra giữa kỳ Toán 3");
        createReq.setSourceMode("PAPER_EXAM");

        var created = periodService.createPeriod(coLan.getEmail(), createReq);
        UUID periodId = (UUID) created.get("examPeriodId");
        assertEquals(34L, ((Map<String, Object>) created.get("counts")).get("missing"));

        // Outside teacher Co Mai is strictly forbidden
        assertThrows(ApiException.class, () -> periodService.getTeacherPeriodDetail(coMai.getEmail(), periodId));

        // 2. Upload PDF prompt and answer key with intentional discrepancy (47+28 vs 65)
        byte[] promptPdf = pdfFixture("Ma de A", "Cau 1: 47 + 28 2 diem", "Cau 2: 52 - 27 2 diem");
        byte[] keyPdf = pdfFixture("Ma de A", "Cau 1: 65", "Cau 2: 25");

        var promptResult = periodService.uploadSpecAssets(coLan.getEmail(), periodId, "PROMPT_DOC", "A",
                List.of(new MockMultipartFile("files", "de-A.pdf", "application/pdf", promptPdf)));
        assertEquals(1, ((List<?>) promptResult.get("acceptedFiles")).size());

        var afterKey = periodService.uploadSpecAssets(coLan.getEmail(), periodId, "ANSWER_KEY_DOC", "A",
                List.of(new MockMultipartFile("files", "dap-an-A.pdf", "application/pdf", keyPdf)));
        List<Map<String, Object>> questions = (List<Map<String, Object>>) afterKey.get("questions");
        assertTrue(questions.size() >= 2);
        Map<String, Object> q1 = questions.get(0);
        Map<String, Object> q2 = questions.get(1);
        assertEquals(false, q1.get("discrepancyResolved"));

        // Locking while discrepancy unresolved must fail with 409 CONFLICT
        var unresolvedSpec = new SaveSpecRequest();
        unresolvedSpec.setHasVariants(true);
        unresolvedSpec.setConfirmAndLock(true);
        unresolvedSpec.setQuestions(List.of(
                specInput("Q1", 1, "A", "47 + 28", "47 + 28", "65", "2.00", false, (String) q1.get("discrepancyNote")),
                specInput("Q2", 2, "A", "52 - 27", "52 - 27", "25", "2.00", true, null)
        ));
        assertThrows(ApiException.class, () -> periodService.saveAndConfirmSpec(coLan.getEmail(), periodId, unresolvedSpec));

        // Teacher fixes answer to 75 and locks spec
        var firstQuestion = specInput("Q1", 1, "A", "47 + 28", "47 + 28", "75", "2.00", true, null);
        firstQuestion.setTemplateRegion(new TemplateRegionDto());
        var secondQuestion = specInput("Q2", 2, "A", "52 - 27", "52 - 27", "25", "2.00", true, null);
        var secondPageRegion = new TemplateRegionDto();
        secondPageRegion.setPageIndex(2);
        secondQuestion.setTemplateRegion(secondPageRegion);
        unresolvedSpec.setQuestions(List.of(firstQuestion, secondQuestion));
        var locked = periodService.saveAndConfirmSpec(coLan.getEmail(), periodId, unresolvedSpec);
        assertEquals(1, locked.get("publishedSpecVersion"));

        List<Map<String, Object>> lockedQs = (List<Map<String, Object>>) locked.get("questions");
        UUID q1Id = (UUID) lockedQs.get(0).get("questionId");
        UUID q2Id = (UUID) lockedQs.get(1).get("questionId");

        // 3. Multi-chunk upload for > 30 students (32 pages in 2 chunks) + duplicate name + duplicate hash exception
        List<org.springframework.web.multipart.MultipartFile> chunk1 = new ArrayList<>();
        List<PaperUploadMappingItem> map1 = new ArrayList<>();
        chunk1.add(new MockMultipartFile("files", "minh-deA.png", "image/png", drawUniquePng(1)));
        map1.add(mapping(0, minh.getId(), "A", 1));
        chunk1.add(new MockMultipartFile("files", "an-deA.png", "image/png", drawUniquePng(2)));
        map1.add(mapping(1, an.getId(), "A", 1));
        for (int i = 0; i < 29; i++) {
            chunk1.add(new MockMultipartFile("files", "hs-" + i + ".png", "image/png", drawUniquePng(10 + i)));
            map1.add(mapping(2 + i, extraRoster.get(i).getId(), "A", 1));
        }
        var up1 = periodService.uploadPaperPages(coLan.getEmail(), periodId, chunk1, map1);
        assertEquals(31, ((List<?>) up1.get("uploadedPages")).size());
        periodService.uploadPaperPages(coLan.getEmail(), periodId,
                List.of(new MockMultipartFile("files", "minh-page2.png", "image/png", drawUniquePng(98))),
                List.of(mapping(0, minh.getId(), "A", 2)));

        // Chunk 2: duplicate name file without explicit studentId goes to exceptionPages; hs 30 missing remains ABSENT_NO_PAPER
        var up2 = periodService.uploadPaperPages(coLan.getEmail(), periodId,
                List.of(new MockMultipartFile("files", "Nguyen_Bao_Nam_deA.png", "image/png", drawUniquePng(99))),
                List.of());
        List<Map<String, Object>> exPages = (List<Map<String, Object>>) up2.get("exceptionPages");
        assertFalse(exPages.isEmpty());
        UUID dupPageId = (UUID) exPages.get(0).get("pageId");
        var assignReq = new AssignPageRequest();
        assignReq.setStudentId(dup1.getId());
        assignReq.setVariantCode("A");
        assignReq.setPageOrder(1);
        periodService.assignExceptionPage(coLan.getEmail(), periodId, dupPageId, assignReq);

        ExamSubmission minhSub = submissionRepo.findByExamPeriod_ExamPeriodIdAndStudent_Id(periodId, minh.getId()).orElseThrow();
        ExamSubmission anSub = submissionRepo.findByExamPeriod_ExamPeriodIdAndStudent_Id(periodId, an.getId()).orElseThrow();
        ExamSubmission absentSub = submissionRepo.findByExamPeriod_ExamPeriodIdAndStudent_Id(periodId, extraRoster.get(29).getId()).orElseThrow();
        assertEquals("ABSENT_NO_PAPER", absentSub.getStatus());

        // 4. Analyze Minh's submission -> AI callback marks Q1 = 1.00/2.00 + error box, Q2 = 2.00/2.00
        var analyzedMinh = gradingService.dispatchSubmissionAnalysis(coLan.getEmail(), minhSub.getExamSubmissionId());
        List<Map<String, Object>> minhPages = (List<Map<String, Object>>) analyzedMinh.get("pages");
        UUID minhPageId = (UUID) minhPages.get(0).get("pageId");

        List<ExamAiJob> jobs = aiJobRepo.findByExamSubmissionIdOrderByCreatedAtDesc(minhSub.getExamSubmissionId());
        assertEquals(2, jobs.size());
        ExamAiJob q1Job = jobs.stream().filter(j -> j.getQuestionId().equals(q1Id)).findFirst().orElseThrow();
        ExamAiJob q2Job = jobs.stream().filter(j -> j.getQuestionId().equals(q2Id)).findFirst().orElseThrow();
        assertEquals(minhPageId, q1Job.getPageId());
        assertEquals(minhPages.get(1).get("pageId"), q2Job.getPageId());

        var cb1 = new ExamAiCallbackRequest();
        cb1.setPageVersion(1);
        cb1.setStatus("MATCHED");
        cb1.setOcrTranscript("47 + 28 = 65");
        cb1.setAiProposedScore(new BigDecimal("1.00"));
        cb1.setAiReason("Quên nhớ 1 ở hàng chục");
        var box = new AiBoxDto();
        box.setX(0.3); box.setY(0.4); box.setW(0.2); box.setH(0.15);
        box.setCommentText("Quên cộng 1 chục");
        cb1.setBoxes(List.of(box));
        gradingService.handleAiQuestionCallback(q1Job.getJobId(), internalKey, cb1);

        var cb2 = new ExamAiCallbackRequest();
        cb2.setPageVersion(1);
        cb2.setStatus("MATCHED");
        cb2.setOcrTranscript("52 - 27 = 25");
        cb2.setAiProposedScore(new BigDecimal("2.00"));
        gradingService.handleAiQuestionCallback(q2Job.getJobId(), internalKey, cb2);

        // 5. Teacher finalizes Minh (3.0/4.0) and An (4.0/4.0) -> publishes only finalized, absent stays pending
        var gradeMinh = new SaveGradingRequest();
        gradeMinh.setExpectedLockVersion(0);
        gradeMinh.setFinalizeSubmission(true);
        gradeMinh.setGeneralComment("Em xem lại phép nhớ hàng chục nhé.");
        var qg1 = new QuestionGradeInput(); qg1.setQuestionId(q1Id); qg1.setTeacherScore(new BigDecimal("1.00"));
        var qg2 = new QuestionGradeInput(); qg2.setQuestionId(q2Id); qg2.setTeacherScore(new BigDecimal("2.00"));
        gradeMinh.setQuestionGrades(List.of(qg1, qg2));
        gradingService.saveGrading(coLan.getEmail(), minhSub.getExamSubmissionId(), gradeMinh);

        var staleBox = new AnnotationInput();
        staleBox.setAnnotationId(UUID.randomUUID());
        staleBox.setPageId(minhPageId);
        staleBox.setPageVersion(1);
        staleBox.setQuestionId(q1Id);
        staleBox.setX(0.3); staleBox.setY(0.4); staleBox.setW(0.2); staleBox.setH(0.15);
        staleBox.setCommentText("Khung đã bị xóa trong tab khác");
        var staleAnnotation = new SaveGradingRequest();
        staleAnnotation.setQuestionGrades(List.of());
        staleAnnotation.setAnnotations(List.of(staleBox));
        assertEquals("STALE_ANNOTATION", assertThrows(ApiException.class, () ->
                gradingService.saveGrading(coLan.getEmail(), minhSub.getExamSubmissionId(), staleAnnotation)).getCode());

        // Concurrent tab with stale expectedLockVersion=0 MUST receive 409 VERSION_CONFLICT
        assertThrows(ApiException.class, () -> gradingService.saveGrading(coLan.getEmail(), minhSub.getExamSubmissionId(), gradeMinh));

        var gradeAn = new SaveGradingRequest();
        gradeAn.setFinalizeSubmission(true);
        var ag1 = new QuestionGradeInput(); ag1.setQuestionId(q1Id); ag1.setTeacherScore(new BigDecimal("2.00"));
        var ag2 = new QuestionGradeInput(); ag2.setQuestionId(q2Id); ag2.setTeacherScore(new BigDecimal("2.00"));
        gradeAn.setQuestionGrades(List.of(ag1, ag2));
        gradingService.saveGrading(coLan.getEmail(), anSub.getExamSubmissionId(), gradeAn);

        var pubReq = new PublishSubmissionsRequest();
        pubReq.setOperationId(UUID.randomUUID());
        pubReq.setPublishAllFinalized(true);
        var pubRes = gradingService.publishSubmissions(coLan.getEmail(), periodId, pubReq);
        assertEquals(2, pubRes.get("publishedNowCount"));
        assertEquals("ABSENT_NO_PAPER", submissionRepo.findById(absentSub.getExamSubmissionId()).orElseThrow().getStatus());

        // 6. RBAC: Minh sees his 3.00/4.00 result; An cannot read Minh's result or image!
        var minhResults = gradingService.listStudentPublishedResults(minh.getEmail());
        assertEquals(1, minhResults.size());
        assertEquals(0, new BigDecimal("3.00").compareTo((BigDecimal) minhResults.get(0).get("totalScore")));

        assertThrows(ApiException.class, () -> gradingService.getStudentPublishedDetail(an.getEmail(), minhSub.getExamSubmissionId()));
        assertThrows(ApiException.class, () -> periodService.loadSubmissionPageBytesForStudent(an.getEmail(), minhSub.getExamSubmissionId(), minhPageId));

        // 7. Recheck workflow + Rubric rule reuse
        var recheckReq = new StudentRecheckRequest();
        recheckReq.setRequestId(UUID.randomUUID());
        recheckReq.setQuestionId(q1Id);
        recheckReq.setReason("Câu 1 em có đặt tính đúng, cô xem lại giúp em.");
        var recheckCreated = gradingService.submitRecheckRequest(minh.getEmail(), minhSub.getExamSubmissionId(), recheckReq);
        UUID recheckId = (UUID) recheckCreated.get("recheckId");
        assertEquals(recheckId, gradingService.submitRecheckRequest(
                minh.getEmail(), minhSub.getExamSubmissionId(), recheckReq).get("recheckId"));
        assertEquals("FORBIDDEN", assertThrows(ApiException.class, () ->
                gradingService.submitRecheckRequest(minh.getEmail(),
                        submissionRepo.findByExamPeriod_ExamPeriodIdAndStudent_Id(periodId, an.getId())
                                .orElseThrow().getExamSubmissionId(), recheckReq)).getCode());

        var differentIntent = new StudentRecheckRequest();
        differentIntent.setRequestId(recheckReq.getRequestId());
        differentIntent.setQuestionId(q1Id);
        differentIntent.setReason("Lý do mới cho cùng một mã.");
        assertEquals("IDEMPOTENCY_CONFLICT", assertThrows(ApiException.class, () ->
                gradingService.submitRecheckRequest(minh.getEmail(), minhSub.getExamSubmissionId(), differentIntent)).getCode());


        // Second open recheck for same target blocked
        var dupRecheck = new StudentRecheckRequest();
        dupRecheck.setQuestionId(q1Id);
        dupRecheck.setReason("Gửi lần 2");
        assertThrows(ApiException.class, () -> gradingService.submitRecheckRequest(minh.getEmail(), minhSub.getExamSubmissionId(), dupRecheck));

        // Teacher updates Minh to 4.00/4.00 cleanly keeping beforeScore=3.00, afterScore=4.00
        var replyReq = new TeacherRecheckReplyRequest();
        replyReq.setExpectedLockVersion(1);
        replyReq.setOperationId(UUID.randomUUID());
        replyReq.setReviseGrades(true);
        replyReq.setTeacherResponse("Cô đã kiểm tra lại và cộng thêm 1 điểm.");
        var newQ1 = new QuestionGradeInput(); newQ1.setQuestionId(q1Id); newQ1.setTeacherScore(new BigDecimal("2.00"));
        replyReq.setQuestionGrades(List.of(newQ1));
        var replied = gradingService.replyToRecheckRequest(coLan.getEmail(), recheckId, replyReq);
        Map<String, Object> resolvedRecheck = (Map<String, Object>) replied.get("resolvedRecheck");
        assertEquals(0, new BigDecimal("3.00").compareTo((BigDecimal) resolvedRecheck.get("beforeScore")));
        assertEquals(0, new BigDecimal("4.00").compareTo((BigDecimal) resolvedRecheck.get("afterScore")));

        var replayedReply = (Map<String, Object>) gradingService
                .replyToRecheckRequest(coLan.getEmail(), recheckId, replyReq).get("resolvedRecheck");
        assertEquals(recheckId.toString(), replayedReply.get("recheckId").toString());
        assertEquals(replyReq.getTeacherResponse(), replayedReply.get("teacherResponse"));
        var duplicateReply = new TeacherRecheckReplyRequest();
        duplicateReply.setOperationId(UUID.randomUUID());
        duplicateReply.setTeacherResponse("Phản hồi đến từ tab thứ hai.");
        assertEquals("RECHECK_ALREADY_RESOLVED", assertThrows(ApiException.class, () ->
                gradingService.replyToRecheckRequest(coLan.getEmail(), recheckId, duplicateReply)).getCode());

        // Teacher creates rubric rule & applies only to selected/unfinalized submissions (never overrides finalized/published Minh & An)
        ExamSubmission dupSub = submissionRepo.findByExamPeriod_ExamPeriodIdAndStudent_Id(periodId, dup1.getId()).orElseThrow();
        var ruleReq = new CreateRubricRuleRequest();
        ruleReq.setExamPeriodId(periodId);
        ruleReq.setQuestionCode("Q1");
        ruleReq.setTitle("Đặt đúng cột được 1/2 điểm");
        ruleReq.setTargetScore(new BigDecimal("1.00"));
        ruleReq.setScopeType("SELECTED_SUBMISSIONS");
        ruleReq.setSelectedSubmissionIds(List.of(dupSub.getExamSubmissionId(), minhSub.getExamSubmissionId()));
        ruleReq.setApplyImmediately(true);
        var ruleRes = gradingService.createAndApplyRubricRule(coLan.getEmail(), ruleReq);
        assertEquals(1, ruleRes.get("appliedSubmissionCount")); // Only dup1 (unfinalized); Minh stays PUBLISHED 4.00!

        // Replacing page increments pageVersion cleanly so old annotations don't show on new page
        var afterReplace = gradingService.replaceSubmissionPage(coLan.getEmail(), minhSub.getExamSubmissionId(), minhPageId,
                new MockMultipartFile("file", "new-page.png", "image/png", drawUniquePng(200)));
        assertTrue(((List<?>) afterReplace.get("annotations")).isEmpty());
        assertEquals(2, ((List<Map<String, Object>>) afterReplace.get("pages")).get(0).get("pageVersion"));
    }

    @Test
    @WithMockUser(username = "minh-timed@student.vn", roles = {"STUDENT"})
    @SuppressWarnings("unchecked")
    void timedHomeworkServerTimingTutorLockAndIdempotentSubmit() throws Exception {
        Student timedMinh = saveStudent("minh-timed@student.vn", "Minh Timed", 3);
        class3A.getStudents().add(timedMinh);
        classroomRepo.save(class3A);

        var createReq = new CreateExamPeriodRequest();
        createReq.setClassId(class3A.getClassId());
        createReq.setTitle("Bài tập về nhà có giờ 15 phút");
        createReq.setSourceMode("TIMED_HOMEWORK");
        createReq.setLockTutorDuringWork(true);
        createReq.setWorkOpensAt(Instant.now().minus(5, ChronoUnit.MINUTES));
        createReq.setWorkClosesAt(Instant.now().plus(30, ChronoUnit.MINUTES));
        createReq.setDurationMinutes(15);
        createReq.setUploadGraceMinutes(2);
        var created = periodService.createPeriod(coLan.getEmail(), createReq);
        UUID periodId = (UUID) created.get("examPeriodId");

        byte[] keyPdf = pdfFixture("Cau 1: 75");
        byte[] promptPdf = pdfFixture("Cau 1: 47 + 28");
        periodService.uploadSpecAssets(coLan.getEmail(), periodId, "PROMPT_DOC", "DEFAULT",
                List.of(new MockMultipartFile("files", "de.pdf", "application/pdf", promptPdf)));
        periodService.uploadSpecAssets(coLan.getEmail(), periodId, "ANSWER_KEY_DOC", "DEFAULT",
                List.of(new MockMultipartFile("files", "dapan.pdf", "application/pdf", keyPdf)));

        var lockSpec = new SaveSpecRequest();
        lockSpec.setConfirmAndLock(true);
        lockSpec.setQuestions(List.of(specInput("Q1", 1, "DEFAULT", "47 + 28", "47 + 28", "75", "2.00", true, null)));
        periodService.saveAndConfirmSpec(coLan.getEmail(), periodId, lockSpec);

        // Start attempt twice -> idempotent same attemptId
        var firstStart = periodService.startOrResumeTimedAttempt(timedMinh.getEmail(), periodId);
        var secondStart = periodService.startOrResumeTimedAttempt(timedMinh.getEmail(), periodId);
        assertEquals(firstStart.get("attemptId"), secondStart.get("attemptId"));
        UUID attemptId = (UUID) firstStart.get("attemptId");

        // Tutor endpoints MUST be locked (423) while attempt is IN_PROGRESS with lockTutorDuringWork=true
        mockMvc.perform(post("/api/v1/student/tutor/division/check")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"dividend\":12,\"divisor\":3,\"quotient\":4,\"remainder\":0}"))
                .andExpect(status().is(423))
                .andExpect(jsonPath("$.error.code").value("TUTOR_LOCKED_DURING_EXAM"));

        // Uploading exam photo to dedicated assessment endpoint stays open and strips metadata
        periodService.uploadAttemptPage(timedMinh.getEmail(), attemptId,
                new MockMultipartFile("file", "bai-vo.png", "image/png", validPngBytes), 1);

        // Submit with requestId -> receipt returned -> replay returns same receipt & unlocks tutor
        var subReq = new StudentSubmitRequest();
        subReq.setSubmitRequestId(UUID.randomUUID());
        var receipt1 = periodService.submitTimedAttempt(timedMinh.getEmail(), attemptId, subReq);
        var receipt2 = periodService.submitTimedAttempt(timedMinh.getEmail(), attemptId, subReq);
        assertEquals(receipt1.get("receiptCode"), receipt2.get("receiptCode"));
        assertFalse(attemptRepo.hasActiveTutorLock(timedMinh.getId(), Instant.now()));
    }

    @Test
    void concurrentStartsReturnTheSameAttemptAndDeadline() throws Exception {
        var request = new CreateExamPeriodRequest();
        request.setClassId(class3A.getClassId());
        request.setTitle("Timed arithmetic");
        request.setSourceMode("TIMED_HOMEWORK");
        request.setWorkOpensAt(Instant.now().minus(5, ChronoUnit.MINUTES));
        request.setWorkClosesAt(Instant.now().plus(30, ChronoUnit.MINUTES));
        request.setDurationMinutes(15);
        request.setUploadGraceMinutes(2);
        UUID periodId = (UUID) periodService.createPeriod(coLan.getEmail(), request).get("examPeriodId");
        var spec = new SaveSpecRequest();
        spec.setConfirmAndLock(true);
        spec.setQuestions(List.of(specInput("Q1", 1, "DEFAULT", "47 + 28", "47 + 28", "75", "2.00", true, null)));
        periodService.saveAndConfirmSpec(coLan.getEmail(), periodId, spec);
        TestTransaction.flagForCommit();
        TestTransaction.end();

        CountDownLatch attemptCreated = new CountDownLatch(1);
        CountDownLatch secondRequestStarted = new CountDownLatch(1);
        CountDownLatch allowCommit = new CountDownLatch(1);
        try (var pool = Executors.newFixedThreadPool(2)) {
            var first = pool.submit(() -> transactions.execute(status -> {
                var attempt = periodService.startOrResumeTimedAttempt(minh.getEmail(), periodId);
                attemptCreated.countDown();
                awaitLatch(allowCommit);
                return attempt;
            }));
            try {
                awaitLatch(attemptCreated);
                var second = pool.submit(() -> {
                    secondRequestStarted.countDown();
                    return periodService.startOrResumeTimedAttempt(minh.getEmail(), periodId);
                });
                awaitLatch(secondRequestStarted);
                assertThrows(java.util.concurrent.TimeoutException.class, () -> second.get(400, TimeUnit.MILLISECONDS));
                allowCommit.countDown();
                var created = first.get(10, TimeUnit.SECONDS);
                var resumed = second.get(10, TimeUnit.SECONDS);
                assertEquals(created.get("attemptId"), resumed.get("attemptId"));
                Instant firstDeadline = (Instant) created.get("workEndsAt");
                Instant resumedDeadline = (Instant) resumed.get("workEndsAt");
                assertTrue(Duration.between(firstDeadline, resumedDeadline).abs().toNanos() <= 1_000);
                assertEquals(1, attemptRepo.findByExamPeriod_ExamPeriodId(periodId).size());
            } finally {
                allowCommit.countDown();
            }
        }
    }

    private static void awaitLatch(CountDownLatch latch) {
        try {
            assertTrue(latch.await(10, TimeUnit.SECONDS));
        } catch (InterruptedException error) {
            Thread.currentThread().interrupt();
            throw new AssertionError(error);
        }
    }

    @Test
    @SuppressWarnings("unchecked")
    void expiredAttemptKeepsUploadedPage() throws Exception {
        var createReq = new CreateExamPeriodRequest();
        createReq.setClassId(class3A.getClassId());
        createReq.setTitle("Bài tập hết thời gian nộp");
        createReq.setSourceMode("TIMED_HOMEWORK");
        createReq.setWorkOpensAt(Instant.now().minus(5, ChronoUnit.MINUTES));
        createReq.setWorkClosesAt(Instant.now().plus(30, ChronoUnit.MINUTES));
        createReq.setDurationMinutes(15);
        createReq.setUploadGraceMinutes(2);
        UUID periodId = (UUID) periodService.createPeriod(coLan.getEmail(), createReq).get("examPeriodId");

        var spec = new SaveSpecRequest();
        spec.setConfirmAndLock(true);
        spec.setQuestions(List.of(specInput("Q1", 1, "DEFAULT", "47 + 28", "47 + 28", "75", "2.00", true, null)));
        periodService.saveAndConfirmSpec(coLan.getEmail(), periodId, spec);
        UUID attemptId = (UUID) periodService.startOrResumeTimedAttempt(minh.getEmail(), periodId).get("attemptId");
        var uploaded = periodService.uploadAttemptPage(minh.getEmail(), attemptId,
                new MockMultipartFile("file", "bai-vo.png", "image/png", validPngBytes), 1);
        List<Map<String, Object>> pages = (List<Map<String, Object>>) uploaded.get("uploadedPages");
        UUID pageId = (UUID) pages.getFirst().get("pageId");

        var second = new MockMultipartFile("file", "trang-2.png", "image/png", drawUniquePng(211));
        ApiException duplicatePage = assertThrows(ApiException.class,
                () -> periodService.uploadAttemptPage(minh.getEmail(), attemptId, second, 1));
        assertEquals("ATTEMPT_PAGE_ORDER_CONFLICT", duplicatePage.getCode());
        var next = periodService.uploadAttemptPage(minh.getEmail(), attemptId, second, null);
        pages = (List<Map<String, Object>>) next.get("uploadedPages");
        assertEquals(List.of(1, 2), pages.stream().map(page -> page.get("pageOrder")).toList());

        TimedAttempt expiredAttempt = attemptRepo.findById(attemptId).orElseThrow();
        expiredAttempt.setWorkEndsAt(Instant.now().minus(3, ChronoUnit.MINUTES));
        expiredAttempt.setSubmitEndsAt(Instant.now().minus(1, ChronoUnit.MINUTES));
        attemptRepo.save(expiredAttempt);

        ApiException error = assertThrows(ApiException.class,
                () -> periodService.deleteAttemptPage(minh.getEmail(), attemptId, pageId));
        assertEquals("SUBMIT_DEADLINE_PASSED", error.getCode());
        var resumed = periodService.startOrResumeTimedAttempt(minh.getEmail(), periodId);
        assertEquals("EXPIRED", resumed.get("status"));
        assertEquals(pages, resumed.get("uploadedPages"));
    }

    @Test
    @SuppressWarnings("unchecked")
    void draftAssetDeletionClearingQuestionsAndDraftPeriodDeletionRespectRbacAndLock() throws Exception {
        var createReq = new CreateExamPeriodRequest();
        createReq.setCreationRequestId(UUID.randomUUID());
        createReq.setClassId(class3A.getClassId());
        createReq.setTitle("Kỳ nháp xóa tài liệu");
        createReq.setSourceMode("PAPER_EXAM");

        var created = periodService.createPeriod(coLan.getEmail(), createReq);
        UUID periodId = (UUID) created.get("examPeriodId");

        byte[] png = drawUniquePng(77);
        var uploaded = periodService.uploadSpecAssets(coLan.getEmail(), periodId, "PROMPT_DOC", "DEFAULT",
                List.of(new MockMultipartFile("files", "de-sai.png", "image/png", png)));
        List<Map<String, Object>> assets = (List<Map<String, Object>>) uploaded.get("assets");
        assertEquals(1, assets.size());
        UUID assetId = (UUID) assets.get(0).get("assetId");

        // Outside teacher cannot delete the draft asset or draft period
        assertThrows(ApiException.class, () -> periodService.deleteSpecAsset(coMai.getEmail(), periodId, assetId));
        assertThrows(ApiException.class, () -> periodService.deleteDraftPeriod(coMai.getEmail(), periodId));

        // Owner teacher deletes uploaded asset cleanly
        var afterDeleteAsset = periodService.deleteSpecAsset(coLan.getEmail(), periodId, assetId);
        assertTrue(((List<?>) afterDeleteAsset.get("assets")).isEmpty());
        assertTrue(((List<?>) afterDeleteAsset.get("sourcePages")).isEmpty());

        // Saving draft with 2 questions then clearing to 0 questions works when confirmAndLock=false
        var draftSpec = new SaveSpecRequest();
        draftSpec.setConfirmAndLock(false);
        draftSpec.setQuestions(List.of(
                specInput("Q1", 1, "DEFAULT", "10 + 20", "10 + 20", "30", "2.00", true, null),
                specInput("Q2", 2, "DEFAULT", "15 + 25", "15 + 25", "40", "2.00", true, null)
        ));
        var savedTwo = periodService.saveAndConfirmSpec(coLan.getEmail(), periodId, draftSpec);
        assertEquals(2, ((List<?>) savedTwo.get("questions")).size());

        draftSpec.setQuestions(List.of());
        var cleared = periodService.saveAndConfirmSpec(coLan.getEmail(), periodId, draftSpec);
        assertTrue(((List<?>) cleared.get("questions")).isEmpty());

        // Locking empty questions must fail
        draftSpec.setConfirmAndLock(true);
        assertThrows(ApiException.class, () -> periodService.saveAndConfirmSpec(coLan.getEmail(), periodId, draftSpec));

        // Delete entire unconfirmed draft period
        periodService.deleteDraftPeriod(coLan.getEmail(), periodId);
        assertThrows(ApiException.class, () -> periodService.getTeacherPeriodDetail(coLan.getEmail(), periodId));
    }

    @org.junit.jupiter.params.ParameterizedTest
    @org.junit.jupiter.params.provider.ValueSource(ints = {30, 31, 35})
    void savesAllQuestionsInExamSpecifications(int count) {
        var create = new CreateExamPeriodRequest();
        create.setCreationRequestId(UUID.randomUUID());
        create.setClassId(class3A.getClassId());
        create.setTitle("Kiểm tra câu hỏi lớp 3");
        create.setSourceMode("PAPER_EXAM");
        UUID period = (UUID) periodService.createPeriod(coLan.getEmail(), create).get("examPeriodId");

        var questions = new ArrayList<QuestionSpecInput>();
        for (int i = 1; i <= count; i++) {
            String expression = i + " + 20";
            questions.add(specInput("Q" + i, i, "DEFAULT", expression, expression,
                    Integer.toString(i + 20), "0.25", true, null));
        }
        var spec = new SaveSpecRequest();
        spec.setConfirmAndLock(true);
        spec.setQuestions(questions);
        var published = periodService.saveAndConfirmSpec(coLan.getEmail(), period, spec);
        assertEquals(1, published.get("publishedSpecVersion"));
        assertEquals(count, ((List<?>) published.get("questions")).size());
        assertEquals(count, ((List<?>) periodService.getTeacherPeriodDetail(coLan.getEmail(), period)
                .get("questions")).size());
    }

    private QuestionSpecInput specInput(String code, int order, String variant, String prompt, String expr, String ans, String max, boolean resolved, String note) {
        var q = new QuestionSpecInput();
        q.setQuestionCode(code);
        q.setDisplayOrder(order);
        q.setVariantCode(variant);
        q.setPromptText(prompt);
        q.setNormalizedExpression(expr);
        q.setReferenceAnswer(ans);
        q.setMaxScore(new BigDecimal(max));
        q.setDiscrepancyResolved(resolved);
        q.setDiscrepancyNote(note);
        return q;
    }

    private PaperUploadMappingItem mapping(int idx, UUID studentId, String variant, int order) {
        var m = new PaperUploadMappingItem();
        m.setFileIndex(idx);
        m.setStudentId(studentId);
        m.setVariantCode(variant);
        m.setPageOrder(order);
        return m;
    }

    @Test
    void scannedPdfRendersEveryPageAndPreservesImagePixels() throws Exception {
        try (var document = new PDDocument()) {
            for (int color : new int[]{0xFF0000, 0x0000FF}) {
                var page = new PDPage();
                document.addPage(page);
                var scan = new BufferedImage(8, 8, BufferedImage.TYPE_INT_RGB);
                for (int y = 0; y < scan.getHeight(); y++) {
                    for (int x = 0; x < scan.getWidth(); x++) scan.setRGB(x, y, color);
                }
                try (var content = new PDPageContentStream(document, page)) {
                    content.drawImage(LosslessFactory.createFromImage(document, scan), 100, 200, 400, 400);
                }
            }
            var bytes = new ByteArrayOutputStream();
            document.save(bytes);
            var pages = documentProcessor.ingestDocumentOrImage(bytes.toByteArray(), "scan.pdf", "application/pdf", 0);
            assertEquals(List.of(1, 2), pages.stream().map(ExamDocumentProcessor.NormalizedPage::pageIndex).toList());
            for (int i = 0; i < 2; i++) {
                var raster = ImageIO.read(new java.io.ByteArrayInputStream(pages.get(i).pngOrJpegBytes()));
                int pixel = raster.getRGB(raster.getWidth() / 2, raster.getHeight() / 2) & 0xFFFFFF;
                assertEquals(i == 0 ? 0xFF0000 : 0x0000FF, pixel);
                assertTrue(pages.get(i).extractedText().isBlank());
            }
        }
    }

    private byte[] pdfFixture(String... lines) throws Exception {
        try (var document = new PDDocument()) {
            var page = new PDPage();
            document.addPage(page);
            try (var content = new PDPageContentStream(document, page)) {
                content.beginText();
                content.setFont(new PDType1Font(Standard14Fonts.FontName.HELVETICA), 14);
                content.setLeading(20);
                content.newLineAtOffset(50, 730);
                for (String line : lines) {
                    content.showText(line);
                    content.newLine();
                }
                content.endText();
            }
            var bytes = new ByteArrayOutputStream();
            document.save(bytes);
            return bytes.toByteArray();
        }
    }

    private byte[] drawUniquePng(int seed) throws Exception {
        BufferedImage img = new BufferedImage(320, 240, BufferedImage.TYPE_INT_RGB);
        var g = img.createGraphics();
        g.drawRect(10 + seed, 20, 80, 80);
        g.drawLine(0, seed, 300, 200);
        g.dispose();
        ByteArrayOutputStream baos = new ByteArrayOutputStream();
        ImageIO.write(img, "png", baos);
        return baos.toByteArray();
    }
}
