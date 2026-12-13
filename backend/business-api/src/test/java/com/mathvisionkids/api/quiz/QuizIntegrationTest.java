package com.mathvisionkids.api.quiz;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.mathvisionkids.api.common.ApiException;
import com.mathvisionkids.api.studentprofile.StudentRewards;
import com.mathvisionkids.api.user.*;
import org.junit.jupiter.api.*;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import java.time.*;
import java.util.*;
import java.util.concurrent.*;
import static com.mathvisionkids.api.quiz.QuizDtos.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest @AutoConfigureMockMvc @ActiveProfiles("test")
class QuizIntegrationTest {
    @Autowired QuizService service; @Autowired QuizSources sources; @Autowired QuizRepository quizzes;
    @Autowired QuizAttemptRepository attempts; @Autowired StudentRepository students;
    @Autowired MockMvc mvc; @Autowired ObjectMapper json;
    @Autowired com.mathvisionkids.api.tutoring.MathTutorService tutor;
    @Autowired QuizNarration speech;
    @Autowired QuizPreparations preparations;
    @Autowired QuizPreparationRepository prepared;
    @Autowired QuizGenerator generator;
    @Autowired org.springframework.jdbc.core.JdbcTemplate db;
    @Autowired StudentRewards rewards;
    String owner, other;
    Preparation prepareAndWait(String principal, Prepare request) {
        var response=preparations.prepare(principal,request);
        for(int i=0;i<300 && "GENERATING".equals(response.status());i++) {
            try { Thread.sleep(20); } catch(InterruptedException ex) { Thread.currentThread().interrupt(); throw new AssertionError(ex); }
            response=preparations.status(principal,response.preparationId());
        }
        assertNotEquals("GENERATING",response.status(),"Background generation must finish within its bounded wait");
        return response;
    }

    @BeforeEach void accounts() { owner=account(); other=account(); }

    @Test void verifiedDecimalSequencePublishesChoicesAndGradesTheSelectionWithoutExposingTheAnswerEarly() throws Exception {
        var http=(org.springframework.web.client.RestTemplate)org.springframework.test.util.ReflectionTestUtils.getField(generator,"http");
        var factory=http.getRequestFactory();
        var remote=org.springframework.test.web.client.MockRestServiceServer.bindTo(http).build();
        String source="Sắp xếp 1,25; 0,98; 3,56 theo thứ tự từ bé đến lớn.";
        var response=json.createObjectNode().put("sourceFingerprint",QuizSources.fingerprint(source))
                .put("verification","TUTOR_VERIFIED").put("review",false).put("topic","Sắp xếp số thập phân")
                .put("questionText","Chọn dãy tăng dần.\nA. 1,26; 0,98; 3,56\nB. 0,98; 1,26; 3,56")
                .put("answerFormat","CHOICE").put("answer","2").put("unit","")
                .put("solution","So sánh phần nguyên và phần thập phân: 0,98 < 1,26 < 3,56. Chọn B.");
        org.springframework.test.util.ReflectionTestUtils.setField(generator,"adaptiveEnabled",true);
        try {
            remote.expect(org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo("http://localhost:8000/internal/v1/tutor/quiz/variant"))
                    .andRespond(org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess(json.writeValueAsString(response),MediaType.APPLICATION_JSON));
            assertEquals("READY",prepareAndWait(owner,new Prepare(UUID.randomUUID(),1,source,true)).status());
            sources.record(owner,"LESSON","sequence-source",source,false); sources.complete(owner,"sequence-source", false);
            var quiz=service.fromLearning(owner,new FromLearning("LESSON","sequence-source")).quiz();
            assertEquals("CHOICE",quiz.answerFormat()); assertNull(quiz.correctAnswer()); assertNull(quiz.explanationText());
            quiz=service.start(owner,quiz.quizId());
            assertTrue(quiz.questionText().contains("\nB. 0,98; 1,26; 3,56"));
            assertTrue(service.submit(owner,quiz.quizId(),new Submission(UUID.randomUUID(),"2")).attempt().correct());
            remote.verify();
        } finally {
            remote.reset(); http.setRequestFactory(factory);
            org.springframework.test.util.ReflectionTestUtils.setField(generator,"adaptiveEnabled",false);
        }
    }

    @Test void completedGardenLessonCanReplaceAnUnsupportedPreparationWithAGroupOfCheckedAnswers() throws Exception {
        var http = (org.springframework.web.client.RestTemplate) org.springframework.test.util.ReflectionTestUtils.getField(generator, "http");
        var factory = http.getRequestFactory();
        var remote = org.springframework.test.web.client.MockRestServiceServer.bindTo(http).build();
        String source = "Một mảnh vườn 120 m² dành 5/12 trồng dưa chuột, 3/10 trồng cà rốt, còn lại trồng bông cải xanh. Tính diện tích từng loại.";
        UUID student = students.findByEmail(owner).orElseThrow().getId();
        var stale = new QuizPreparation();
        stale.studentId = student;
        stale.workflowKey = UUID.randomUUID();
        stale.revision = 1;
        stale.fingerprint = QuizSources.fingerprint(source);
        stale.confirmedProblemText = source;
        stale.problemConfirmed = true;
        stale.generatorVersion = "confirmed-problem-v12";
        stale.status = "UNSUPPORTED";
        stale.errorCode = "QUIZ_UNSUPPORTED";
        prepared.saveAndFlush(stale);
        var response = Map.of("sourceFingerprint", stale.fingerprint, "verification", "TUTOR_VERIFIED", "review", false,
                "topic", "Diện tích theo phân số", "answerFormat", "CHOICE", "unit", "m²", "answer", "2",
                "questionText", "Một mảnh vườn 240 m². Tính diện tích từng loại.\nA. 101 m²; 72 m²; 68 m²\nB. 100 m²; 72 m²; 68 m²\nC. 100 m²; 73 m²; 68 m²\nD. 100 m²; 72 m²; 69 m²",
                "solution", "240 × 5/12 = 100 m²; 240 × 3/10 = 72 m²; 240 − 100 − 72 = 68 m².");
        org.springframework.test.util.ReflectionTestUtils.setField(generator, "adaptiveEnabled", true);
        try {
            remote.expect(org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo("http://localhost:8000/internal/v1/tutor/quiz/variant"))
                    .andRespond(org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess(json.writeValueAsString(response), MediaType.APPLICATION_JSON));
            sources.record(owner, "LESSON", "garden-quiz", source, false);
            sources.complete(owner, "garden-quiz", false);
            var request = new FromLearning("LESSON", "garden-quiz");
            var invitation = service.fromLearning(owner, request);
            var quiz = invitation.quiz();
            assertTrue(invitation.offered());
            assertEquals("CHOICE", quiz.answerFormat());
            assertNull(quiz.correctAnswer());
            assertEquals(quiz.quizId(), service.fromLearning(owner, request).quiz().quizId());
            assertTrue(service.start(owner, quiz.quizId()).questionText().contains("100 m²; 72 m²; 68 m²"));
            assertTrue(service.submit(owner, quiz.quizId(), new Submission(UUID.randomUUID(), "2")).attempt().correct());
            remote.verify();
        } finally {
            remote.reset();
            http.setRequestFactory(factory);
            org.springframework.test.util.ReflectionTestUtils.setField(generator, "adaptiveEnabled", false);
        }
    }

    @Test void tutorVerifiedVariantIsPreparedPrivatelyThenPublishedOnlyForItsCompletedSource() throws Exception {
        var http=(org.springframework.web.client.RestTemplate)org.springframework.test.util.ReflectionTestUtils.getField(generator,"http");
        var originalFactory=http.getRequestFactory();
        var remote=org.springframework.test.web.client.MockRestServiceServer.bindTo(http).build();
        String source="15 dm 2 cm = ... dm";
        var response=Map.of("sourceFingerprint",QuizSources.fingerprint(source),"verification","TUTOR_VERIFIED",
                "review",false,"topic","Viết số đo theo một đơn vị","questionText","16 dm 2 cm = ... dm",
                "answer","81/5","unit","dm","solution","16 + 2 / 10 = 81/5 dm");
        org.springframework.test.util.ReflectionTestUtils.setField(generator,"adaptiveEnabled",true);
        try {
            remote.expect(org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo("http://localhost:8000/internal/v1/tutor/quiz/variant"))
                    .andRespond(org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess(json.writeValueAsString(response),MediaType.APPLICATION_JSON));
            var preparation=prepareAndWait(owner,new Prepare(UUID.randomUUID(),1,source,true));
            assertEquals("READY",preparation.status());
            sources.record(owner,"LESSON","adaptive-source",source,false);
            var request=new FromLearning("LESSON","adaptive-source");
            assertThrows(ApiException.class,() -> service.fromLearning(owner,request));
            sources.complete(owner,"adaptive-source", false);
            var quiz=service.fromLearning(owner,request).quiz();
            assertEquals(QuizGenerator.ADAPTIVE,quiz.topicCode());
            assertEquals("TUTOR_VERIFIED",quiz.verificationStatus());
            assertNull(quiz.correctAnswer());
            assertEquals(quiz.quizId(),service.fromLearning(owner,request).quiz().quizId());
            assertThrows(ApiException.class,() -> service.fromLearning(other,request));
            service.start(owner,quiz.quizId());
            assertTrue(service.submit(owner,quiz.quizId(),new Submission(UUID.randomUUID(),"16.2")).attempt().correct());
            remote.verify();
            remote.reset();
            var review=new HashMap<String,Object>(response);
            review.put("review",true); review.put("questionText",source); review.put("answer","76/5");
            review.put("solution","15 + 2 / 10 = 76/5 dm");
            remote.expect(org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo("http://localhost:8000/internal/v1/tutor/quiz/variant"))
                    .andRespond(org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess(json.writeValueAsString(review),MediaType.APPLICATION_JSON));
            assertEquals("QUIZ_VARIANTS_EXHAUSTED", assertThrows(ApiException.class,
                    () -> service.replay(owner, quiz.quizId(), "CHALLENGE")).getCode());
            assertEquals("COMPLETED", service.get(owner, quiz.quizId()).status());
            var replay = service.replay(owner, quiz.quizId(), "PRACTICE");
            assertEquals("PRACTICE", replay.replayMode());
            assertEquals("16 dm 2 cm = ... dm", replay.questionText());
            assertEquals(0, service.submit(owner, quiz.quizId(), new Submission(UUID.randomUUID(), "16.2")).attempt().stars());
            remote.verify();
        } finally {
            remote.reset();
            http.setRequestFactory(originalFactory);
            org.springframework.test.util.ReflectionTestUtils.setField(generator,"adaptiveEnabled",false);
        }
    }

    @org.junit.jupiter.params.ParameterizedTest
    @org.junit.jupiter.params.provider.ValueSource(strings={"confirmed-problem-v7","confirmed-problem-v9","confirmed-problem-v10","confirmed-problem-v11","confirmed-problem-v12"})
    void reportedClassFractionRecoversThePreviouslyUnsupportedDraft(String oldVersion) {
        var preparation = prepareAndWait(owner, new Prepare(UUID.randomUUID(), 1, QuizMathTest.CLASS_EXAM, true));
        assertEquals("READY", preparation.status());
        var row = prepared.findById(preparation.preparationId()).orElseThrow();
        row.generatorVersion = oldVersion;
        row.status = "UNSUPPORTED";
        row.validatedDraft = null;
        row.errorCode = "QUIZ_UNSUPPORTED";
        prepared.saveAndFlush(row);
        sources.record(owner, "LESSON", "reported-class-fraction", QuizMathTest.CLASS_EXAM, false);
        var request = new FromLearning("LESSON", "reported-class-fraction");
        assertThrows(ApiException.class, () -> service.fromLearning(owner, request));
        sources.complete(owner, "reported-class-fraction", false);
        var invitation = service.fromLearning(owner, request);
        assertTrue(invitation.offered());
        assertEquals(QuizMath.CLASS_COMPLEMENT, invitation.quiz().topicCode());
        assertNull(invitation.quiz().correctAnswer());
        assertEquals(invitation.quiz().quizId(), service.fromLearning(owner, request).quiz().quizId());
        assertThrows(ApiException.class, () -> service.fromLearning(other, request));
        var opened = service.start(owner, invitation.quiz().quizId());
        var verified = QuizMath.analyzeConfirmed(opened.questionText()).orElseThrow();
        assertTrue(service.submit(owner, opened.quizId(), new Submission(UUID.randomUUID(), verified.answer().toString())).attempt().correct());
    }

    @org.junit.jupiter.params.ParameterizedTest
    @org.junit.jupiter.params.provider.ValueSource(strings={QuizMath.FOUNDATION_REVIEW, QuizGenerator.REVIEW})
    void confirmedPurchasePublishesAFreshQuizAndPreservesCompletedLegacyReviews(String legacyTopic) {
        String question=QuizMathTest.PURCHASE_EXAM;
        var preparation=prepareAndWait(owner,new Prepare(UUID.randomUUID(),1,question,true));
        assertEquals("READY",preparation.status());
        assertEquals(question,prepared.findById(preparation.preparationId()).orElseThrow().confirmedProblemText);
        var student=students.findByEmail(owner).orElseThrow();
        var legacy=new Quiz();
        legacy.studentId=student.getId(); legacy.sourceType="LESSON"; legacy.sourceId="purchase-exam";
        legacy.sourceFingerprint=QuizSources.fingerprint(question);
        boolean sourceReview = QuizGenerator.REVIEW.equals(legacyTopic);
        legacy.topicCode=legacyTopic; legacy.topicName="Ôn bài cũ"; legacy.skillCode="COMPUTE_SUM";
        legacy.gradeLevel=3; legacy.questionText=sourceReview ? question : "Tính: 368 + 469"; legacy.unit="";
        legacy.originalQuestionText=legacy.questionText;
        legacy.answerSpec=sourceReview ? "53000" : "837";
        legacy.validatedSolution=sourceReview ? "Đáp số: 53 000 đồng." : "368 + 469 = 837";
        legacy.createdAt=Instant.now(); legacy.updatedAt=legacy.createdAt;
        quizzes.saveAndFlush(legacy);
        service.start(owner,legacy.id);
        service.submit(owner,legacy.id,new Submission(UUID.randomUUID(),legacy.answerSpec));
        sources.record(owner,"LESSON","purchase-exam",question,false);
        var request=new FromLearning("LESSON","purchase-exam");
        assertThrows(ApiException.class,() -> service.fromLearning(owner,request));
        sources.complete(owner,"purchase-exam", false);
        var invitation=service.fromLearning(owner,request);
        var id=invitation.quiz().quizId();
        assertNotEquals(legacy.id,id);
        assertEquals("COMPLETED",service.get(owner,legacy.id).status());
        assertEquals(QuizMath.PURCHASE,invitation.quiz().topicCode());
        assertNull(invitation.quiz().correctAnswer());
        assertEquals(id,service.fromLearning(owner,request).quiz().quizId());
        assertThrows(ApiException.class,() -> service.fromLearning(other,request));
        var opened=service.start(owner,id);
        var checked=QuizMath.analyzeConfirmed(opened.questionText()).orElseThrow();
        assertTrue(service.submit(owner,id,new Submission(UUID.randomUUID(),checked.answer().toString())).attempt().correct());
        var replay=service.replay(owner,id,"CHALLENGE");
        var variant=QuizMath.analyzeConfirmed(replay.questionText()).orElseThrow();
        assertEquals(QuizMath.PURCHASE,variant.code());
        assertNotEquals(Rational.of(53_000),variant.answer());
        assertNotEquals(checked.answer(),variant.answer());
    }

    @Test void unsupportedCompletionNeverPublishesAnUnrelatedExercise() {
        String question="Điền vào chỗ chấm để 15 dm 2 cm = ... dm.";
        sources.record(owner,"LESSON","no-prefetch",question,true);
        assertEquals("QUIZ_UNSUPPORTED",assertThrows(ApiException.class,
                () -> service.fromLearning(owner,new FromLearning("LESSON","no-prefetch"))).getCode());
        prepareAndWait(owner,new Prepare(UUID.randomUUID(),1,question,true));
        assertEquals("QUIZ_UNSUPPORTED",assertThrows(ApiException.class,
                () -> service.fromLearning(owner,new FromLearning("LESSON","no-prefetch"))).getCode());
        assertEquals(0,service.counts(owner).pendingCount());
        String edited="Đổi 9 tấn 4 kg sang tấn.";
        UUID workflow=UUID.randomUUID();
        prepareAndWait(owner,new Prepare(workflow,1,edited,true));
        sources.record(owner,"LESSON","edit-before-quiz",edited,true);
        prepareAndWait(owner,new Prepare(workflow,2,"",false));
        assertEquals("QUIZ_SOURCE_CHANGED",assertThrows(ApiException.class,
                () -> service.fromLearning(owner,new FromLearning("LESSON","edit-before-quiz"))).getCode());
    }
    @Test void completedExamCalculationPublishesOnePreparedQuizWithoutASecondLesson() {
        String question="Câu 6. Kết quả của phép tính (17)/(25) + (32)/(15) là: A. 49/40 B. 211/75 C. 211/40 D. 49/75";
        var preparation=prepareAndWait(owner,new Prepare(UUID.randomUUID(),1,question,true));
        assertEquals("READY",preparation.status());
        sources.record(owner,"LESSON","exam-question-six",question,false);
        assertThrows(ApiException.class,() -> service.fromLearning(owner,new FromLearning("LESSON","exam-question-six")));
        sources.complete(owner,"exam-question-six", false);
        var offer=service.fromLearning(owner,new FromLearning("LESSON","exam-question-six"));
        assertTrue(offer.offered()); assertEquals("READY",offer.quiz().status());
        assertNotEquals("211/75",answer(offer.quiz().quizId()));
        assertEquals(offer.quiz().quizId(),service.fromLearning(owner,new FromLearning("LESSON","exam-question-six")).quiz().quizId());
        assertThrows(ApiException.class,() -> service.fromLearning(other,new FromLearning("LESSON","exam-question-six")));
    }
    String account() {
        var student=new Student(); student.setEmail("quiz-"+UUID.randomUUID()+"@test.invalid"); student.setRole("STUDENT");
        student.setDisplayName("Quiz test"); student.setGradeLevel(4); student.setPasswordHash("not-a-login-password"); students.saveAndFlush(student);
        return student.getEmail();
    }
    View ready() { return ready(UUID.randomUUID().toString()); }
    View ready(String sourceId) {
        sources.record(owner,"LESSON",sourceId,QuizMathTest.TREE,true);
        return service.fromLearning(owner,new FromLearning("LESSON",sourceId)).quiz();
    }
    String answer(UUID id) { return quizzes.findById(id).orElseThrow().answerSpec; }
    void allowNext(UUID id) { var q=quizzes.findById(id).orElseThrow(); q.lastSubmittedAt=Instant.now().minusSeconds(2); quizzes.saveAndFlush(q); }
    @Test void activeTimerIsOwnedRunScopedAndStopsWhenPaused() throws Exception {
        var q=ready(); var started=service.start(owner,q.quizId());
        assertTrue(started.timerRunning());
        var paused=service.activity(owner,q.quizId(),new Activity(false,started.startedAt()));
        assertFalse(paused.timerRunning());
        assertEquals(paused.elapsedMillis(),service.get(owner,q.quizId()).elapsedMillis());
        var stale=service.activity(owner,q.quizId(),new Activity(true,started.startedAt().minusSeconds(1)));
        assertFalse(stale.timerRunning());
        assertTrue(service.activity(owner,q.quizId(),new Activity(true,started.startedAt())).timerRunning());
        mvc.perform(post("/api/v1/student/quizzes/"+q.quizId()+"/activity").with(SecurityMockMvcRequestPostProcessors.user(other).roles("STUDENT"))
            .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(new Activity(false,started.startedAt())))).andExpect(status().isNotFound());
        mvc.perform(post("/api/v1/student/quizzes/"+q.quizId()+"/activity").with(SecurityMockMvcRequestPostProcessors.user(owner).roles("STUDENT"))
            .contentType(MediaType.APPLICATION_JSON).content("{\"active\":true,\"startedAt\":\""+started.startedAt()+"\",\"elapsedMillis\":0}")).andExpect(status().isBadRequest());
    }
    @Test void questionAudioDoesNotUnlockTheSolutionButAskingHelpIsAssisted() {
        var q=ready();
        assertThrows(ApiException.class,()->service.authorizedQuestion(owner,q.quizId()));
        assertThrows(ApiException.class,()->service.help(owner,q.quizId()));
        var started=service.start(owner,q.quizId());
        assertEquals(started.questionText(),service.authorizedQuestion(owner,q.quizId()));
        assertThrows(ApiException.class,()->service.authorizedQuestion(other,q.quizId()));
        assertThrows(ApiException.class,()->service.authorizedSolution(owner,q.quizId()));
        assertTrue(service.help(owner,q.quizId()).solutionViewed());
        var result=service.submit(owner,q.quizId(),new Submission(UUID.randomUUID(),answer(q.quizId())));
        assertEquals(1,result.attempt().stars());
        var frozen=result.quiz().elapsedMillis(); service.activity(owner,q.quizId(),new Activity(true,result.quiz().startedAt()));
        assertEquals(frozen,service.get(owner,q.quizId()).elapsedMillis());
    }
    @Test void confirmedTextPreparesPrivatelyBeforeCompletionThenReusesTheSameVerifiedDraft() throws Exception {
        UUID workflow=UUID.randomUUID();
        var draft=prepareAndWait(owner,new Prepare(workflow,1,QuizMathTest.REPORTED_TREE,true));
        assertEquals("READY",draft.status()); assertEquals(0,service.counts(owner).pendingCount());
        var stored=prepared.findById(draft.preparationId()).orElseThrow();
        var generated=json.readValue(stored.validatedDraft,QuizMath.Verified.class);
        assertNotEquals(Rational.of(60),generated.answer());
        sources.record(owner,"LESSON","early",QuizMathTest.REPORTED_TREE,false);
        assertThrows(ApiException.class,() -> service.fromLearning(owner,new FromLearning("LESSON","early")));
        sources.complete(owner,"early", false); var invitation=service.fromLearning(owner,new FromLearning("LESSON","early"));
        var saved=quizzes.findById(invitation.quiz().quizId()).orElseThrow();
        assertEquals(generated.question(),saved.questionText); assertEquals(generated.answer().toString(),saved.answerSpec);
        assertNull(invitation.quiz().correctAnswer()); assertNull(invitation.quiz().explanationText());
        service.defer(owner,saved.id); assertEquals(1,service.counts(owner).pendingCount());
        service.start(owner,saved.id);
        assertEquals(3,service.submit(owner,saved.id,new Submission(UUID.randomUUID(),saved.answerSpec)).quiz().stars());
        assertEquals(0,service.counts(owner).pendingCount());
    }
    @Test void editsInvalidateOldDraftAndPendingQuizWhileStaleRequestsCannotOverwriteTheNewRevision() {
        UUID workflow=UUID.randomUUID();
        prepareAndWait(owner,new Prepare(workflow,1,QuizMathTest.REPORTED_TREE,true));
        sources.record(owner,"LESSON","old-lesson",QuizMathTest.REPORTED_TREE,true);
        var old=service.fromLearning(owner,new FromLearning("LESSON","old-lesson")).quiz();
        prepareAndWait(owner,new Prepare(workflow,2,"",false));
        assertEquals(0,service.counts(owner).pendingCount()); assertThrows(ApiException.class,() -> service.get(owner,old.quizId()));
        assertThrows(ApiException.class,() -> service.start(owner,old.quizId()));
        assertEquals("QUIZ_SOURCE_CHANGED",assertThrows(ApiException.class,() -> service.fromLearning(owner,new FromLearning("LESSON","old-lesson"))).getCode());
        var current=prepareAndWait(owner,new Prepare(workflow,3,QuizMathTest.CANDY,true));
        assertEquals(3,prepareAndWait(owner,new Prepare(workflow,1,QuizMathTest.REPORTED_TREE,true)).revision());
        var stored=prepared.findById(current.preparationId()).orElseThrow(); assertEquals(QuizSources.fingerprint(QuizMathTest.CANDY),stored.fingerprint);
        sources.record(owner,"LESSON","new-lesson",QuizMathTest.CANDY,true);
        assertTrue(service.fromLearning(owner,new FromLearning("LESSON","new-lesson")).offered());
    }
    @Test void duplicateConcurrentPreparationsHaveOnePrivateRowAndOneGeneratedQuestion() throws Exception {
        UUID workflow=UUID.randomUUID();
        try(var workers=Executors.newFixedThreadPool(2)) {
            var gate=new CountDownLatch(1);
            Callable<Preparation> run=() -> { gate.await(); return prepareAndWait(owner,new Prepare(workflow,1,QuizMathTest.REPORTED_TREE,true)); };
            var a=workers.submit(run); var b=workers.submit(run); gate.countDown();
            assertEquals(a.get(15,TimeUnit.SECONDS).preparationId(),b.get(15,TimeUnit.SECONDS).preparationId());
        }
        assertEquals(0,service.counts(owner).pendingCount());
    }
    @Test void failedBackgroundGenerationCanRetryAtTrustedCompletionWithoutBeingMislabelledUnsupported() {
        var response=prepareAndWait(owner,new Prepare(UUID.randomUUID(),1,QuizMathTest.REPORTED_TREE,true));
        var row=prepared.findById(response.preparationId()).orElseThrow(); row.status="FAILED"; row.errorCode="QUIZ_GENERATION_FAILED"; row.validatedDraft=null; prepared.saveAndFlush(row);
        sources.record(owner,"LESSON","retry-generation",QuizMathTest.REPORTED_TREE,true);
        var quiz=service.fromLearning(owner,new FromLearning("LESSON","retry-generation")).quiz();
        assertEquals("READY",quiz.status()); assertNotEquals("60",answer(quiz.quizId()));
        assertFalse(service.fromLearning(owner,new FromLearning("LESSON","retry-generation")).offered());
    }
    @Test void reconfirmingTheSameTextCannotResetElapsedTimeOrWrongAttemptsOrCreateAnotherQuiz() {
        UUID workflow=UUID.randomUUID(); prepareAndWait(owner,new Prepare(workflow,1,QuizMathTest.REPORTED_TREE,true));
        sources.record(owner,"LESSON","same-text-before-edit",QuizMathTest.REPORTED_TREE,true);
        var old=service.fromLearning(owner,new FromLearning("LESSON","same-text-before-edit")).quiz();
        var started=service.start(owner,old.quizId()); service.submit(owner,old.quizId(),new Submission(UUID.randomUUID(),"999999"));
        prepareAndWait(owner,new Prepare(workflow,2,"",false));
        prepareAndWait(owner,new Prepare(workflow,3,QuizMathTest.REPORTED_TREE,true));
        sources.record(owner,"LESSON","same-text-reconfirmed",QuizMathTest.REPORTED_TREE,true);
        var restored=service.fromLearning(owner,new FromLearning("LESSON","same-text-reconfirmed"));
        assertFalse(restored.offered()); assertEquals(old.quizId(),restored.quiz().quizId()); assertEquals(started.startedAt(),restored.quiz().startedAt());
        assertEquals(1,restored.quiz().wrongAttempts()); assertEquals("IN_PROGRESS",restored.quiz().status()); assertEquals(1,service.counts(owner).pendingCount());
    }
    @Test void malformedOrUnconfirmedInputCannotPrepareAndUntrustedWrongAnswerCannotBePublished() throws Exception {
        UUID workflow=UUID.randomUUID();
        assertEquals("INVALIDATED",prepareAndWait(owner,new Prepare(workflow,1,QuizMathTest.REPORTED_TREE,false)).status());
        assertEquals("UNSUPPORTED",prepareAndWait(owner,new Prepare(workflow,2,QuizMathTest.REPORTED_TREE.replace("16","[?]"),true)).status());
        assertEquals("UNSUPPORTED",prepareAndWait(owner,new Prepare(workflow,3,"Vườn có 1/3 số cây là cây táo.",true)).status());
        var ready=prepareAndWait(owner,new Prepare(workflow,4,QuizMathTest.REPORTED_TREE,true));
        var row=prepared.findById(ready.preparationId()).orElseThrow();
        var object=json.readTree(row.validatedDraft); ((com.fasterxml.jackson.databind.node.ObjectNode)object.get("answer")).put("numerator",999999);
        row.validatedDraft=json.writeValueAsString(object); prepared.saveAndFlush(row);
        sources.record(owner,"LESSON","untrusted-generated-answer",QuizMathTest.REPORTED_TREE,true);
        assertEquals("QUIZ_GENERATION_FAILED",assertThrows(ApiException.class,() -> service.fromLearning(owner,new FromLearning("LESSON","untrusted-generated-answer"))).getCode());
        assertEquals(0,service.counts(owner).pendingCount());
    }
    @Test void preparationEndpointDoesNotLeakQuestionsAnswersOrSolutionsAndEnforcesStudentRole() throws Exception {
        var request=json.writeValueAsString(new Prepare(UUID.randomUUID(),1,QuizMathTest.REPORTED_TREE,true));
        mvc.perform(post("/api/v1/student/quizzes/prepare").with(SecurityMockMvcRequestPostProcessors.user(owner).roles("STUDENT"))
            .contentType(MediaType.APPLICATION_JSON).content(request)).andExpect(status().isOk()).andExpect(jsonPath("status").value("GENERATING"))
            .andExpect(jsonPath("answer").doesNotExist()).andExpect(jsonPath("validatedDraft").doesNotExist()).andExpect(jsonPath("questionText").doesNotExist());
        for(String role:List.of("ADMIN","TEACHER")) mvc.perform(post("/api/v1/student/quizzes/prepare").with(SecurityMockMvcRequestPostProcessors.user(owner).roles(role))
            .contentType(MediaType.APPLICATION_JSON).content(request)).andExpect(status().isForbidden());
        var row=prepareAndWait(owner,new Prepare(UUID.randomUUID(),1,QuizMathTest.REPORTED_TREE,true));
        assertTrue(prepared.findByIdAndStudentId(row.preparationId(),students.findByEmail(other).orElseThrow().getId()).isEmpty());
    }
    @Test void sourcesCannotBeForgedAndIncompleteLessonsCannotCreateQuiz() {
        assertThrows(ApiException.class,() -> service.fromLearning(owner,new FromLearning("LESSON","forged")));
        sources.record(owner,"LESSON","incomplete",QuizMathTest.TREE,false);
        assertThrows(ApiException.class,() -> service.fromLearning(owner,new FromLearning("LESSON","incomplete")));
        sources.complete(owner,"incomplete", false); assertTrue(service.fromLearning(owner,new FromLearning("LESSON","incomplete")).offered());
    }
    @Test void completedConfirmedLearningSuppliesDifficultyWithoutChangingTheStudentProfile() {
        var student=students.findByEmail(owner).orElseThrow(); student.setGradeLevel(3); students.saveAndFlush(student);
        sources.record(owner,"LESSON","confirmed-advanced-learning",QuizMathTest.TREE,true);
        var quiz=service.fromLearning(owner,new FromLearning("LESSON","confirmed-advanced-learning")).quiz();
        assertEquals("READY",quiz.status()); assertEquals(4,quiz.gradeLevel());
        assertEquals(3,students.findByEmail(owner).orElseThrow().getGradeLevel());
    }
    @Test void fullAnnotatedConfirmedTextIsStoredBeforeGenerationAndStatusIsOwned() {
        String original="  "+QuizMathTest.REPORTED_TREE+" (2 điểm)  ";
        var response=preparations.prepare(owner,new Prepare(UUID.randomUUID(),1,original,true));
        assertEquals("GENERATING",response.status());
        var row=prepared.findById(response.preparationId()).orElseThrow();
        assertEquals(original,row.confirmedProblemText); assertTrue(row.problemConfirmed);
        assertThrows(ApiException.class,() -> preparations.status(other,row.id));
        for(int i=0;i<300 && "GENERATING".equals(preparations.status(owner,row.id).status());i++) {
            try { Thread.sleep(20); } catch(InterruptedException ex) { throw new AssertionError(ex); }
        }
        assertEquals("READY",preparations.status(owner,row.id).status());
        sources.record(owner,"LESSON","actual-phone-score-suffix",original,true);
        var quiz=service.fromLearning(owner,new FromLearning("LESSON","actual-phone-score-suffix")).quiz();
        assertNotEquals("60",answer(quiz.quizId())); assertEquals("READY",quiz.status());
    }
    @Test void aLateConfirmationStillBindsThePublishedQuizSoEditsCannotLeaveItActive() {
        UUID workflow=UUID.randomUUID();
        sources.record(owner,"LESSON","confirmation-arrived-late",QuizMathTest.REPORTED_TREE,true);
        prepareAndWait(owner,new Prepare(workflow,1,QuizMathTest.REPORTED_TREE,true));
        var quiz=service.fromLearning(owner,new FromLearning("LESSON","confirmation-arrived-late")).quiz();
        assertEquals(1,service.counts(owner).pendingCount());
        prepareAndWait(owner,new Prepare(workflow,2,"",false));
        assertEquals(0,service.counts(owner).pendingCount());
        assertThrows(ApiException.class,() -> service.start(owner,quiz.quizId()));
    }
    @Test void actualTutorBoundaryPersistsConfirmedSourceAndOnlyMarksItCompleteAfterValidatedCompleteResponse() throws Exception {
        var http=(org.springframework.web.client.RestTemplate)org.springframework.test.util.ReflectionTestUtils.getField(tutor,"http");
        var remote=org.springframework.test.web.client.MockRestServiceServer.bindTo(http).build();
        String session=UUID.randomUUID().toString();
        Map<String,Object> step=Map.of("title","Tính tổng","explanation","Em cộng hai số.","question","Em tính được bao nhiêu?","choices",List.of(),"expression","12+8","unit","","workExcerpt","");
        var response=new HashMap<String,Object>(); response.put("sessionId",session); response.put("revision",0); response.put("topic","Cộng số"); response.put("goal","Tìm tổng");
        response.put("outline",List.of("Hiểu đề","Tính tổng")); response.put("stepIndex",0); response.put("completed",List.of()); response.put("status","READY"); response.put("feedback",""); response.put("step",step);
        remote.expect(org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo("http://localhost:8000/internal/v1/tutor/lesson"))
            .andRespond(org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess(json.writeValueAsString(response),MediaType.APPLICATION_JSON));
        mvc.perform(post("/api/v1/student/tutor/lesson").with(SecurityMockMvcRequestPostProcessors.user(owner).roles("STUDENT"))
            .contentType(MediaType.APPLICATION_JSON).content("{\"problemText\":\"Tính: 12 + 8\",\"workText\":\"\",\"problemConfirmed\":true,\"workConfirmed\":false}"))
            .andExpect(status().isOk());
        assertThrows(ApiException.class,() -> service.fromLearning(owner,new FromLearning("LESSON",session)));
        remote.verify(); remote.reset();
        response.put("revision",1); response.put("stepIndex",2); response.put("status","COMPLETE"); response.put("step",null);
        response.put("completed",List.of(Map.of("title","Hiểu đề","expression","","answer","Cộng","unit","","explanation","Tìm tổng hai số."),
            Map.of("title","Tính tổng","expression","12+8","answer","20","unit","","explanation","Em đã tìm tổng.")));
        remote.expect(org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo("http://localhost:8000/internal/v1/tutor/lesson/answer"))
            .andRespond(org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess(json.writeValueAsString(response),MediaType.APPLICATION_JSON));
        mvc.perform(post("/api/v1/student/tutor/lesson/answer").with(SecurityMockMvcRequestPostProcessors.user(owner).roles("STUDENT"))
            .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(Map.of("sessionId",session,"revision",0,"answer","20","hint",false))))
            .andExpect(status().isOk());
        assertTrue(service.fromLearning(owner,new FromLearning("LESSON",session)).offered()); remote.verify();
    }
    @ParameterizedTest
    @ValueSource(booleans = {true, false})
    void workReviewDoesNotRegisterOrOfferAQuiz(boolean correct) throws Exception {
        var http=(org.springframework.web.client.RestTemplate)org.springframework.test.util.ReflectionTestUtils.getField(tutor,"http");
        var factory = http.getRequestFactory();
        var remote = org.springframework.test.web.client.MockRestServiceServer.bindTo(http).build();
        String source = "work-" + UUID.randomUUID();
        String state = correct ? "CORRECT" : "NEEDS_REVISION";
        String work = correct ? "12+8=20" : "12+8=21";
        var response = Map.of("sourceId", source, "status", state, "summary", "Đã kiểm tra phép cộng.",
            "praise", correct ? "Em đã tính đúng." : "", "nextAction", correct ? "Hoàn tất nhận xét." : "Em kiểm tra lại phép cộng.",
            "alternative", "", "complete", true, "arithmeticVerified", correct,
            "rows", List.of(Map.of("lineIndex", 0, "sourceText", work, "status", correct ? "OK" : "FIX",
                "feedback", "Đã đối chiếu phép cộng.", "hints", List.of())));
        try {
            remote.expect(org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo("http://localhost:8000/internal/v1/tutor/work-review"))
                .andRespond(org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess(json.writeValueAsString(response), MediaType.APPLICATION_JSON));
            mvc.perform(post("/api/v1/student/tutor/work-review").with(SecurityMockMvcRequestPostProcessors.user(owner).roles("STUDENT"))
                .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(Map.of("sourceId", source,
                    "problemText", "Tính: 12 + 8", "workText", work, "problemConfirmed", true, "workConfirmed", true))))
                .andExpect(status().isOk()).andExpect(jsonPath("status").value(state));
            assertEquals(0, db.queryForObject("select count(*) from quiz_learning_sources where source_id = ?", Integer.class, source));
            mvc.perform(post("/api/v1/student/quizzes/from-learning").with(SecurityMockMvcRequestPostProcessors.user(owner).roles("STUDENT"))
                .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(new FromLearning("WORK_REVIEW", source))))
                .andExpect(status().isUnprocessableEntity()).andExpect(jsonPath("$.error.code").value("QUIZ_UNSUPPORTED"));
            assertEquals(0, service.counts(owner).pendingCount());
            remote.verify();
        } finally {
            http.setRequestFactory(factory);
        }
    }
    @Test void duplicateSourcesAndConcurrentInvitationCallsOfferOnlyOnce() throws Exception {
        sources.record(owner,"LESSON","completed",QuizMathTest.TREE,true);
        try(var workers=Executors.newFixedThreadPool(2)) {
            var gate=new CountDownLatch(1);
            Callable<Invitation> create=() -> { gate.await(); return service.fromLearning(owner,new FromLearning("LESSON","completed")); };
            var a=workers.submit(create); var b=workers.submit(create); gate.countDown();
            var first=a.get(15,TimeUnit.SECONDS); var second=b.get(15,TimeUnit.SECONDS);
            assertEquals(first.quiz().quizId(),second.quiz().quizId()); assertNotEquals(first.offered(),second.offered());
        }
        assertEquals(1,service.counts(owner).pendingCount());
        sources.record(owner,"LESSON","second-session-same-problem",QuizMathTest.TREE,true);
        assertFalse(service.fromLearning(owner,new FromLearning("LESSON","second-session-same-problem")).offered());
    }
    @Test void secretAnswersAndAudioRemainLockedThroughTwoWrongAttemptsUntilExplicitReveal() throws Exception {
        var q=ready(); service.start(owner,q.quizId());
        for(int wrong=1;wrong<=2;wrong++) {
            var graded=service.submit(owner,q.quizId(),new Submission(UUID.randomUUID(),"999999"));
            assertEquals(wrong,graded.quiz().wrongAttempts()); assertEquals(0,graded.quiz().stars());
            assertNull(graded.quiz().explanationText()); assertNull(graded.quiz().correctAnswer());
            assertEquals(wrong==2,graded.quiz().canRevealSolution());
            assertThrows(ApiException.class,() -> service.authorizedSolution(owner,q.quizId()));
            if(wrong==1) assertThrows(ApiException.class,() -> service.reveal(owner,q.quizId()));
            allowNext(q.quizId());
        }
        var revealed=service.reveal(owner,q.quizId()); assertNotNull(revealed.explanationText());
        assertEquals(revealed.explanationText(),service.authorizedSolution(owner,q.quizId()));
        var completed=service.submit(owner,q.quizId(),new Submission(UUID.randomUUID(),answer(q.quizId()))).quiz();
        assertEquals("COMPLETED",completed.status()); assertTrue(completed.completedWithSolution()); assertEquals(1,completed.stars());
        assertEquals(0, completed.verifiedStars());
        assertEquals(0, service.counts(owner).verifiedStars());
    }
    @Test void wrongThenCorrectStillRewardsIndependentWorkAndHistorySurvivesReload() throws Exception {
        var q=ready(); service.start(owner,q.quizId());
        service.submit(owner,q.quizId(),new Submission(UUID.randomUUID(),"999999")); allowNext(q.quizId());
        var result=service.submit(owner,q.quizId(),new Submission(UUID.randomUUID(),answer(q.quizId()))).quiz();
        assertEquals(3,result.stars()); assertEquals(2,result.attempts().size());
        assertEquals(1, result.verifiedStars());
        var reloaded=service.get(owner,q.quizId()); assertEquals(result.attempts(),reloaded.attempts());
        assertEquals(3,service.reveal(owner,q.quizId()).stars()); assertEquals(3,service.counts(owner).totalStars());
        rewards.record(sources.student(owner), StudentRewards.Source.LESSON, "other-source-event", "other-source-content");
        assertEquals(1, service.counts(owner).verifiedStars());
        mvc.perform(get("/api/v1/student/quizzes/pending-count")
                        .with(SecurityMockMvcRequestPostProcessors.user(owner).roles("STUDENT")))
                .andExpect(status().isOk()).andExpect(jsonPath("$.verifiedStars").value(1));
        assertEquals(0, service.counts(other).verifiedStars());
    }
    @Test void concurrentRepeatedSubmissionDoesNotDuplicateAttemptsOrRewards() throws Exception {
        var q=ready(); service.start(owner,q.quizId()); var request=new Submission(UUID.randomUUID(),answer(q.quizId()));
        try(var workers=Executors.newFixedThreadPool(2)) {
            var gate=new CountDownLatch(1);
            Callable<Graded> submit=() -> { gate.await(); return service.submit(owner,q.quizId(),request); };
            var a=workers.submit(submit); var b=workers.submit(submit); gate.countDown();
            assertEquals(3,a.get(15,TimeUnit.SECONDS).quiz().stars()); assertEquals(3,b.get(15,TimeUnit.SECONDS).quiz().stars());
        }
        assertEquals(1,attempts.countByQuizId(q.quizId())); assertEquals(3,service.counts(owner).totalStars());
        assertEquals(1, service.counts(owner).verifiedStars());
        assertEquals(1L, db.queryForObject("""
                SELECT SUM(a.stars) FROM student_verified_activities a JOIN users u ON u.id = a.student_id
                WHERE u.email = ? AND a.source = 'QUIZ'
                """, Long.class, owner));
        assertThrows(ApiException.class,() -> service.submit(owner,q.quizId(),new Submission(UUID.randomUUID(),request.answer())));
        assertThrows(ApiException.class,() -> service.submit(owner,q.quizId(),new Submission(request.requestId(),"changed")));
    }
    @Test void serverTimesScoreAndFreezeEachRunAndBothReplayModesStartFresh() {
        for (int seconds : List.of(15,45,90)) {
            owner=account(); var q=ready(); service.start(owner,q.quizId());
            var entity=quizzes.findById(q.quizId()).orElseThrow();
            entity.activeElapsedMillis=seconds*1000; entity.activeSince=null; entity.activeUntil=null; quizzes.saveAndFlush(entity);
            var result=service.submit(owner,q.quizId(),new Submission(UUID.randomUUID(),answer(q.quizId())));
            assertEquals(seconds<=30 ? 3 : seconds<=60 ? 2 : 1,result.attempt().stars());
            assertEquals(result.quiz().elapsedMillis(),service.get(owner,q.quizId()).elapsedMillis());
            for (String mode : List.of("PRACTICE","CHALLENGE")) {
                var next=service.replay(owner,q.quizId(),mode);
                assertNotEquals(result.quiz().startedAt(),next.startedAt());
                assertTrue(next.elapsedMillis()<10000); assertNull(next.completedAt());
                var completed=service.submit(owner,q.quizId(),new Submission(UUID.randomUUID(),answer(q.quizId())));
                assertEquals(mode.equals("PRACTICE") ? 0 : 3,completed.attempt().stars());
                assertEquals(completed.quiz().elapsedMillis(),service.get(owner,q.quizId()).elapsedMillis());
            }
        }
    }
    @Test void deferResumeAndStartNeverResetElapsedTimeAndCountsReflectUnfinishedWork() {
        var first=ready(); sources.record(owner,"LESSON","lesson-2","Tính: 12 + 8",true);
        var second=service.fromLearning(owner,new FromLearning("LESSON","lesson-2")).quiz();
        assertEquals(2,service.counts(owner).pendingCount()); service.defer(owner,first.quizId());
        assertEquals(2,service.list(owner,"PENDING",0,12).totalElements()); assertEquals(2,service.counts(owner).pendingCount());
        service.start(owner,first.quizId()); var entity=quizzes.findById(first.quizId()).orElseThrow();
        entity.activeElapsedMillis=90000; entity.activeSince=null; entity.activeUntil=null; quizzes.saveAndFlush(entity);
        service.defer(owner,first.quizId()); var resumed=service.start(owner,first.quizId()); assertTrue(resumed.elapsedMillis()>=90000);
        assertEquals(1,service.submit(owner,first.quizId(),new Submission(UUID.randomUUID(),answer(first.quizId()))).quiz().stars());
        assertEquals(1,service.counts(owner).pendingCount()); assertEquals(1,service.list(owner,"COMPLETED",0,12).totalElements());
        assertEquals("READY",service.get(owner,second.quizId()).status());
    }
    @Test void studentBCannotReadMutateGradeRevealOrNarrateStudentAQuiz() throws Exception {
        var q=ready();
        mvc.perform(get("/api/v1/student/quizzes/"+q.quizId()).with(SecurityMockMvcRequestPostProcessors.user(other).roles("STUDENT"))).andExpect(status().isNotFound());
        for(String action : List.of("start","resume","defer","pause","reveal-solution","submit","narration")) {
            String body=action.equals("submit") ? json.writeValueAsString(new Submission(UUID.randomUUID(),"48")) : action.equals("narration") ? "{\"voice\":\"vi-VN-NamMinhNeural\"}" : "{}";
            mvc.perform(post("/api/v1/student/quizzes/"+q.quizId()+"/"+action).with(SecurityMockMvcRequestPostProcessors.user(other).roles("STUDENT"))
                    .contentType(MediaType.APPLICATION_JSON).content(body)).andExpect(status().isNotFound());
        }
        assertEquals(0,service.counts(other).pendingCount());
    }
    @Test void apiRejectsAnonymousTeacherAdminAndRewardTimeOwnerForgery() throws Exception {
        var q=ready();
        mvc.perform(get("/api/v1/student/quizzes")).andExpect(status().isUnauthorized());
        for(String role: List.of("TEACHER","ADMIN")) mvc.perform(get("/api/v1/student/quizzes").with(SecurityMockMvcRequestPostProcessors.user(owner).roles(role))).andExpect(status().isForbidden());
        mvc.perform(get("/api/v1/student/quizzes/"+q.quizId()).with(SecurityMockMvcRequestPostProcessors.user(owner).roles("STUDENT")))
            .andExpect(status().isOk()).andExpect(header().string("Cache-Control","no-store"))
            .andExpect(jsonPath("correctAnswer").isEmpty()).andExpect(jsonPath("explanationText").isEmpty());
        service.start(owner,q.quizId());
        for(String field: List.of("stars","elapsedSeconds","studentId","isCorrect"))
            mvc.perform(post("/api/v1/student/quizzes/"+q.quizId()+"/submit").with(SecurityMockMvcRequestPostProcessors.user(owner).roles("STUDENT"))
                .contentType(MediaType.APPLICATION_JSON).content("{\"requestId\":\""+UUID.randomUUID()+"\",\"answer\":\"48\",\""+field+"\":3}"))
                .andExpect(status().isBadRequest());
        assertEquals(0,attempts.countByQuizId(q.quizId()));
        mvc.perform(post("/api/v1/student/quizzes/"+q.quizId()+"/narration").with(SecurityMockMvcRequestPostProcessors.user(owner).roles("STUDENT"))
            .contentType(MediaType.APPLICATION_JSON).content("{\"voice\":\"vi-VN-NamMinhNeural\"}" )).andExpect(status().isConflict());
        mvc.perform(get("/api/v1/student/quizzes?size=1000").with(SecurityMockMvcRequestPostProcessors.user(owner).roles("STUDENT"))).andExpect(status().isBadRequest());
    }
    @Test void quizSpeechUsesThePublishedQuizTextAndExistingInternalBoundaryWithoutFakeLessonSessions() throws Exception {
        var q=ready(); service.start(owner,q.quizId());
        service.submit(owner,q.quizId(),new Submission(UUID.randomUUID(),"999999")); allowNext(q.quizId());
        service.submit(owner,q.quizId(),new Submission(UUID.randomUUID(),"999998")); service.reveal(owner,q.quizId());
        String solution=service.authorizedSolution(owner,q.quizId());
        var http=(org.springframework.web.client.RestTemplate)org.springframework.test.util.ReflectionTestUtils.getField(speech,"http");
        var remote=org.springframework.test.web.client.MockRestServiceServer.bindTo(http).build();
        byte[] wav=new byte[48]; System.arraycopy("RIFF".getBytes(),0,wav,0,4); System.arraycopy("WAVE".getBytes(),0,wav,8,4);
        remote.expect(org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo("http://localhost:8000/internal/v1/tutor/quiz/narration"))
            .andExpect(org.springframework.test.web.client.match.MockRestRequestMatchers.header("X-Internal-API-Key","test-internal-key"))
            .andExpect(org.springframework.test.web.client.match.MockRestRequestMatchers.jsonPath("$.quizId").value(q.quizId().toString()))
            .andExpect(org.springframework.test.web.client.match.MockRestRequestMatchers.jsonPath("$.text").value(solution))
            .andExpect(org.springframework.test.web.client.match.MockRestRequestMatchers.jsonPath("$.sessionId").doesNotExist())
            .andRespond(org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess(wav,MediaType.parseMediaType("audio/wav")));
        mvc.perform(post("/api/v1/student/quizzes/"+q.quizId()+"/narration").with(SecurityMockMvcRequestPostProcessors.user(owner).roles("STUDENT"))
            .contentType(MediaType.APPLICATION_JSON).content("{\"voice\":\"vi-VN-HoaiMyNeural\"}"))
            .andExpect(status().isOk()).andExpect(header().string("Cache-Control","no-store")).andExpect(content().bytes(wav));
        remote.verify(); remote.reset();
        remote.expect(org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo("http://localhost:8000/internal/v1/tutor/quiz/narration"))
            .andRespond(org.springframework.test.web.client.response.MockRestResponseCreators.withStatus(org.springframework.http.HttpStatus.SERVICE_UNAVAILABLE));
        mvc.perform(post("/api/v1/student/quizzes/"+q.quizId()+"/narration").with(SecurityMockMvcRequestPostProcessors.user(owner).roles("STUDENT"))
            .contentType(MediaType.APPLICATION_JSON).content("{\"voice\":\"vi-VN-HoaiMyNeural\"}"))
            .andExpect(status().isServiceUnavailable());
        assertEquals(solution,service.get(owner,q.quizId()).explanationText()); remote.verify();
    }
    @Test void replayAllowsImprovingStarsWithoutInflatingPendingBadgeCount() {
        var q=ready(); service.start(owner,q.quizId());
        // Two wrong answers, then assisted completion earns exactly one star.
        service.submit(owner,q.quizId(),new Submission(UUID.randomUUID(),"999999")); allowNext(q.quizId());
        service.submit(owner,q.quizId(),new Submission(UUID.randomUUID(),"999999")); allowNext(q.quizId());
        service.reveal(owner,q.quizId());
        var firstCompletion=service.submit(owner,q.quizId(),new Submission(UUID.randomUUID(),answer(q.quizId()))).quiz();
        assertEquals("COMPLETED",firstCompletion.status()); assertEquals(1,firstCompletion.stars());
        assertEquals(1,service.counts(owner).totalStars()); assertEquals(0,service.counts(owner).pendingCount());

        // Replay: must hide solution, reset in-progress, but NOT inflate pending badge count
        var replaying=service.replay(owner,q.quizId());
        assertEquals("IN_PROGRESS",replaying.status());
        assertNull(replaying.explanationText());
        assertEquals(0,service.counts(owner).pendingCount()); // Not inflated!

        // Now solve correctly on replay in <30s without viewing solution
        allowNext(q.quizId());
        var replayedResult=service.submit(owner,q.quizId(),new Submission(UUID.randomUUID(),answer(q.quizId()))).quiz();
        assertEquals("COMPLETED",replayedResult.status());
        assertEquals(3,replayedResult.stars()); // Upgraded to 3 stars!
        assertEquals(3,service.counts(owner).totalStars()); // Student star total upgraded!
        assertEquals(0,service.counts(owner).pendingCount());
        assertEquals(4,replayedResult.attempts().size());
        assertEquals(3,replayedResult.attempts().get(3).stars());
    }

    @Test void digitAppendEndToEndPreparationAndResolution() {
        String problem="Tìm một số biết rằng nếu viết thêm chữ số 6 vào bên phải số đó thì được số mới lớn hơn số phải tìm 537 đơn vị.";
        var prep=prepareAndWait(owner,new Prepare(UUID.randomUUID(),1,problem,true));
        assertEquals("READY",prep.status());
        sources.record(owner,"LESSON","digit-session",problem,true);
        var inv=service.fromLearning(owner,new FromLearning("LESSON","digit-session"));
        assertTrue(inv.offered());
        assertEquals(QuizMath.DIGIT_APPEND,inv.quiz().topicCode());
        assertEquals("INTEGER",inv.quiz().answerFormat());
        var started=service.start(owner,inv.quiz().quizId());
        assertEquals("IN_PROGRESS",started.status());
        var graded=service.submit(owner,inv.quiz().quizId(),new Submission(UUID.randomUUID(),answer(inv.quiz().quizId())));
        assertTrue(graded.attempt().correct());
        assertEquals("COMPLETED",graded.quiz().status());
        assertEquals(3,graded.quiz().stars());
    }

    @Test void practiceReplayRetainsQuestionAndDoesNotAwardNewStarsWhenAnswerDisclosed() {
        var q=ready(); service.start(owner,q.quizId());
        String originalQuestion = service.get(owner, q.quizId()).questionText();
        // Reveal solution and complete
        service.submit(owner,q.quizId(),new Submission(UUID.randomUUID(),"999999")); allowNext(q.quizId());
        service.submit(owner,q.quizId(),new Submission(UUID.randomUUID(),"999999")); allowNext(q.quizId());
        service.reveal(owner,q.quizId());
        String originalAns = answer(q.quizId());
        var firstComp = service.submit(owner,q.quizId(),new Submission(UUID.randomUUID(),originalAns)).quiz();
        assertEquals(1, firstComp.stars());
        assertTrue(firstComp.completedWithSolution());
        assertEquals(1, service.counts(owner).totalStars());

        // Ôn lại bài cũ (PRACTICE)
        var practiceView = service.replay(owner, q.quizId(), "PRACTICE");
        assertEquals("IN_PROGRESS", practiceView.status());
        assertEquals("PRACTICE", practiceView.replayMode());
        assertEquals(originalQuestion, practiceView.questionText());
        assertEquals(0, service.counts(owner).pendingCount());

        // Submit correct answer to the original question in < 30s
        allowNext(q.quizId());
        var practiceResult = service.submit(owner, q.quizId(), new Submission(UUID.randomUUID(), originalAns));
        assertTrue(practiceResult.attempt().correct());
        assertEquals(0, practiceResult.attempt().stars()); // NO stars granted for repeating known answer!
        assertEquals(1, practiceResult.quiz().stars()); // Previous assisted award is retained.
        assertEquals(1, service.counts(owner).totalStars()); // totalStars not inflated
    }

    @Test void totalStarsTracksBestStarsAndDoesNotAccumulateAcrossReplays() {
        var q=ready(); service.start(owner,q.quizId());
        // Initial solve: simulate taking 70s (>60s) -> 1 star
        var quizEntity = quizzes.findById(q.quizId()).orElseThrow();
        quizEntity.activeElapsedMillis = 75000; quizEntity.activeSince=null; quizEntity.activeUntil=null;
        quizzes.saveAndFlush(quizEntity);

        var firstResult = service.submit(owner, q.quizId(), new Submission(UUID.randomUUID(), answer(q.quizId()))).quiz();
        assertEquals(1, firstResult.stars());
        assertEquals(1, service.counts(owner).totalStars());

        // Replay Challenge 1: solves in <30s -> earns 3 stars
        var challenge1 = service.replay(owner, q.quizId(), "CHALLENGE");
        assertEquals("IN_PROGRESS", challenge1.status());
        assertEquals("CHALLENGE", challenge1.replayMode());
        assertNotEquals(answer(q.quizId()), firstResult.answerFormat()); // Variant has different data
        assertEquals(0, service.counts(owner).pendingCount()); // No pending badge inflation

        allowNext(q.quizId());
        var res1 = service.submit(owner, q.quizId(), new Submission(UUID.randomUUID(), answer(q.quizId()))).quiz();
        assertEquals(3, res1.stars());
        // CRITICAL CHECK: totalStars is 3, NOT 1 + 3 = 4!
        assertEquals(3, service.counts(owner).totalStars());

        // Replay Challenge 2: solves in 45s (31-60s) -> earns 2 stars
        var challenge2 = service.replay(owner, q.quizId(), "CHALLENGE");
        assertEquals("IN_PROGRESS", challenge2.status());
        var quizEntity2 = quizzes.findById(q.quizId()).orElseThrow();
        quizEntity2.activeElapsedMillis = 45000; quizEntity2.activeSince=null; quizEntity2.activeUntil=null;
        quizzes.saveAndFlush(quizEntity2);

        allowNext(q.quizId());
        UUID reqId = UUID.randomUUID();
        var res2 = service.submit(owner, q.quizId(), new Submission(reqId, answer(q.quizId()))).quiz();
        // CRITICAL CHECK: bestStars remains 3 (max of 3 and 2)
        assertEquals(3, res2.stars());
        // CRITICAL CHECK: totalStars remains 3, NOT 3 + 2 = 5!
        assertEquals(3, service.counts(owner).totalStars());

        // Reusing request ID is idempotent and does not increment stars
        var replayedReq = service.submit(owner, q.quizId(), new Submission(reqId, answer(q.quizId())));
        assertEquals(3, replayedReq.quiz().stars());
        assertEquals(3, service.counts(owner).totalStars());
    }

    @Test void duplicateReplayCannotResetTimerQuestionOrSwitchModeWhileActive() {
        var q=ready(); service.start(owner,q.quizId());
        service.submit(owner,q.quizId(),new Submission(UUID.randomUUID(),answer(q.quizId())));
        var first=service.replay(owner,q.quizId(),"CHALLENGE");
        var retry=service.replay(owner,q.quizId(),"CHALLENGE");
        assertEquals(first.startedAt(),retry.startedAt());
        assertEquals(first.questionText(),retry.questionText());
        assertEquals("QUIZ_REPLAY_ACTIVE",assertThrows(ApiException.class,
            () -> service.replay(owner,q.quizId(),"PRACTICE")).getCode());
    }
    @Test void challengeNeverRepeatsAnyPreviouslyKnownAnswerIncludingTheLearningSource() {
        String problem="Tìm một số biết rằng nếu viết thêm chữ số 6 vào bên phải số đó thì được số mới lớn hơn số phải tìm 537 đơn vị.";
        sources.record(owner,"LESSON","digit-history",problem,true);
        var q=service.fromLearning(owner,new FromLearning("LESSON","digit-history")).quiz();
        service.start(owner,q.quizId());
        var seen=new HashSet<String>(); seen.add("59"); seen.add(answer(q.quizId()));
        service.submit(owner,q.quizId(),new Submission(UUID.randomUUID(),answer(q.quizId())));
        for(int i=0;i<50;i++) {
            var next=service.replay(owner,q.quizId(),"CHALLENGE");
            assertTrue(seen.add(answer(q.quizId())),"Repeated known answer on replay "+i);
            service.submit(owner,q.quizId(),new Submission(UUID.randomUUID(),answer(q.quizId())));
        }
    }
    @Test void editingPreparationDuringReplayPreservesCompletedHistoryAndBestStars() {
        UUID workflow=UUID.randomUUID(); prepareAndWait(owner,new Prepare(workflow,1,QuizMathTest.REPORTED_TREE,true));
        sources.record(owner,"LESSON","replay-edit",QuizMathTest.REPORTED_TREE,true);
        var q=service.fromLearning(owner,new FromLearning("LESSON","replay-edit")).quiz();
        service.start(owner,q.quizId()); service.submit(owner,q.quizId(),new Submission(UUID.randomUUID(),answer(q.quizId())));
        service.replay(owner,q.quizId(),"CHALLENGE");
        prepareAndWait(owner,new Prepare(workflow,2,"",false));
        assertEquals(3,service.counts(owner).totalStars());
        assertEquals("IN_PROGRESS",service.get(owner,q.quizId()).status());
        assertEquals(1,service.get(owner,q.quizId()).attempts().size());
    }
    @Test void readyViewDoesNotPublishTheQuestionBeforeStarting() {
        var q=ready();
        assertNotEquals(quizzes.findById(q.quizId()).orElseThrow().questionText,q.originalQuestionText());
    }

    @Test void immutableHistoryKeepsEachQuestionAndAssistedCompletionDoesNotEraseBestStars() {
        var q=ready(); var initial=service.start(owner,q.quizId());
        var first=service.submit(owner,q.quizId(),new Submission(UUID.randomUUID(),answer(q.quizId())));
        service.replay(owner,q.quizId(),"CHALLENGE");
        service.submit(owner,q.quizId(),new Submission(UUID.randomUUID(),"999999")); allowNext(q.quizId());
        service.submit(owner,q.quizId(),new Submission(UUID.randomUUID(),"999999")); allowNext(q.quizId());
        var revealed=service.reveal(owner,q.quizId());
        var done=service.submit(owner,q.quizId(),new Submission(UUID.randomUUID(),answer(q.quizId())));
        assertEquals(1,done.attempt().stars()); assertTrue(done.quiz().completedWithSolution()); assertEquals(3,done.quiz().stars());
        assertEquals(first.attempt(),done.quiz().attempts().get(0));
        assertEquals(initial.questionText(),done.quiz().attempts().get(0).questionText());
        assertEquals(revealed.questionText(),done.attempt().questionText()); assertTrue(done.attempt().solutionViewed());
        assertFalse(done.quiz().attempts().get(0).solutionViewed());
    }
    @Test void legacyReviewSourceCannotOfferAnExistingLessonQuiz() {
        ready();
        sources.record(owner,"WORK_REVIEW","same-across-source",QuizMathTest.TREE,true);
        var error=assertThrows(ApiException.class,() -> service.fromLearning(owner,new FromLearning("WORK_REVIEW","same-across-source")));
        assertEquals("QUIZ_UNSUPPORTED",error.getCode());
        assertEquals(1,service.counts(owner).pendingCount());
    }

    @Test void legacyCorrectAttemptsWithDifferentVariantUnitsStillExcludeTheirAnswers() {
        var q=ready(); service.start(owner,q.quizId());
        String original=answer(q.quizId()); service.submit(owner,q.quizId(),new Submission(UUID.randomUUID(),original));
        var challenge=service.replay(owner,q.quizId(),"CHALLENGE"); String previous=answer(q.quizId());
        service.submit(owner,q.quizId(),new Submission(UUID.randomUUID(),previous+" "+challenge.unit()));
        for(var a:attempts.findByQuizIdOrderByAttemptNumber(q.quizId())) { a.answerSpec=null; a.questionText=null; attempts.saveAndFlush(a); }
        service.replay(owner,q.quizId(),"CHALLENGE");
        assertNotEquals(original,answer(q.quizId())); assertNotEquals(previous,answer(q.quizId()));
    }
}
