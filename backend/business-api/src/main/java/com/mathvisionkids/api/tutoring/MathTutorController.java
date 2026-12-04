package com.mathvisionkids.api.tutoring;

import com.mathvisionkids.api.common.ApiErrorResponse;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.security.core.Authentication;

import static com.mathvisionkids.api.tutoring.MathTutorDtos.*;

/** Student role is enforced by the existing /api/v1/student/** security rule. */
@RestController
@RequestMapping("/api/v1/student/tutor")
public class MathTutorController {
    private final MathTutorService service;
    private final com.mathvisionkids.api.quiz.QuizSources quizSources;

    public MathTutorController(MathTutorService service, com.mathvisionkids.api.quiz.QuizSources quizSources) {
        this.service = service;
        this.quizSources = quizSources;
    }

    @PostMapping(value = "/read", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ReadResponse read(@RequestParam(value = "file", required = false) MultipartFile file,
                             @RequestParam(value = "privacyConfirmed", defaultValue = "false") boolean privacyConfirmed) {
        return service.read(file, privacyConfirmed);
    }

    @PostMapping(value = "/guide", consumes = MediaType.APPLICATION_JSON_VALUE)
    public GuideResponse guide(@Valid @RequestBody GuideRequest request) {
        return service.guide(request);
    }

    @PostMapping(value = "/inspect", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public NotebookRead inspect(@RequestParam(value = "file", required = false) MultipartFile file,
                                @RequestParam(value = "privacyConfirmed", defaultValue = "false") boolean privacyConfirmed) {
        return service.inspect(file, privacyConfirmed);
    }

    @PostMapping(value = "/coach", consumes = MediaType.APPLICATION_JSON_VALUE)
    public GuideResponse coach(@Valid @RequestBody CoachRequest request) {
        return service.coach(request);
    }

    @PostMapping(value = "/division/check", consumes = MediaType.APPLICATION_JSON_VALUE)
    public DivisionCheckResponse checkDivision(@Valid @RequestBody DivisionCheckRequest request) {
        return service.checkDivision(request);
    }

    @PostMapping(value = "/work-review", consumes = MediaType.APPLICATION_JSON_VALUE)
    public WorkReviewResponse reviewWork(@Valid @RequestBody WorkReviewRequest request, Authentication authentication) {
        var result = service.reviewWork(request);
        try { quizSources.record(authentication.getName(), "WORK_REVIEW", request.sourceId(), request.problemText(), true); }
        catch (RuntimeException ex) { quizSources.warnUnavailable(); }
        return result;
    }

    @PostMapping(value = "/lesson/prepare", consumes = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<LessonPreparationStatus> prepareLesson(@Valid @RequestBody LessonDraft request, Authentication authentication) {
        return ResponseEntity.ok().cacheControl(org.springframework.http.CacheControl.noStore())
                .body(service.prepareLesson(request, authentication.getName()));
    }

    @PostMapping(value = "/lesson", consumes = MediaType.APPLICATION_JSON_VALUE)
    public LessonResponse lesson(@Valid @RequestBody LessonRequest request, Authentication authentication) {
        return service.lesson(request, authentication.getName());
    }

    @PostMapping(value = "/lesson/answer", consumes = MediaType.APPLICATION_JSON_VALUE)
    public LessonResponse answer(@Valid @RequestBody LessonAnswer request, Authentication authentication) {
        return service.answer(request, authentication.getName());
    }

    @PostMapping(value = "/lesson/preparation", consumes = MediaType.APPLICATION_JSON_VALUE)
    public LessonResponse preparation(@Valid @RequestBody LessonPreparation request, Authentication authentication) {
        return service.preparation(request, authentication.getName());
    }

    @PostMapping(value = "/lesson/resume", consumes = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<LessonResponse> resume(@Valid @RequestBody LessonResume request, Authentication authentication) {
        return ResponseEntity.ok().cacheControl(org.springframework.http.CacheControl.noStore())
                .body(service.resume(request, authentication.getName()));
    }

    @PostMapping(value = "/lesson/checkpoint", consumes = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<LearningCheck> checkpoint(@Valid @RequestBody LessonCheckpoint request, Authentication authentication) {
        return ResponseEntity.ok().cacheControl(org.springframework.http.CacheControl.noStore())
                .body(service.checkpoint(request, authentication.getName()));
    }

    @PostMapping(value = "/lesson/ask", consumes = MediaType.APPLICATION_JSON_VALUE)
    public LessonReply ask(@Valid @RequestBody LessonQuestion request, Authentication authentication) {
        return service.ask(request, authentication.getName());
    }

    @PostMapping(value = "/lesson/example/ask", consumes = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<LessonReply> askExample(@Valid @RequestBody ExampleQuestion request) {
        return ResponseEntity.ok().cacheControl(org.springframework.http.CacheControl.noStore())
                .body(service.askExample(request));
    }



    @PostMapping(value="/lesson/media/prepare", consumes=MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<java.util.Map<String,Object>> prepareMedia(@Valid @RequestBody MediaPrepareRequest request, Authentication authentication) {
        return ResponseEntity.ok().cacheControl(org.springframework.http.CacheControl.noStore()).body(service.prepareMedia(request,authentication.getName()));
    }

    @PostMapping(value="/lesson/narration", consumes=MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<byte[]> narration(@Valid @RequestBody NarrationRequest request, Authentication authentication) {
        return ResponseEntity.ok().contentType(MediaType.parseMediaType("audio/wav"))
                .cacheControl(org.springframework.http.CacheControl.noStore()).body(service.narration(request, authentication.getName()));
    }

    @PostMapping(value="/lesson/narration/status", consumes=MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<java.util.Map<String,Object>> narrationStatus(@Valid @RequestBody NarrationRequest request, Authentication authentication) {
        return ResponseEntity.ok().cacheControl(org.springframework.http.CacheControl.noStore())
                .body(service.narrationStatus(request, authentication.getName()));
    }

    @PostMapping(value="/lesson/example/narration", consumes=MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<byte[]> exampleNarration(@Valid @RequestBody ExampleNarrationRequest request, Authentication authentication) {
        return ResponseEntity.ok().contentType(MediaType.parseMediaType("audio/wav"))
                .cacheControl(org.springframework.http.CacheControl.noStore()).body(service.exampleNarration(request, authentication.getName()));
    }

    @PostMapping(value="/lesson/narration/prepare", consumes=MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<java.util.Map<String,Object>> prepareNarration(@Valid @RequestBody NarrationRequest request, Authentication authentication) {
        return ResponseEntity.ok().cacheControl(org.springframework.http.CacheControl.noStore()).body(service.prepareNarration(request,authentication.getName()));
    }





    @PostMapping(value = "/transcribe", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public Transcript transcribe(@RequestParam(value = "file", required = false) MultipartFile file,
                                @RequestParam(value = "audioConsent", defaultValue = "false") boolean consent, Authentication authentication) {
        return service.transcribe(file, consent, authentication.getName());
    }

    @ExceptionHandler({HttpMessageNotReadableException.class, MethodArgumentTypeMismatchException.class,
            MethodArgumentNotValidException.class})
    public ResponseEntity<ApiErrorResponse> invalidInput() {
        return ResponseEntity.status(HttpStatus.BAD_REQUEST).contentType(MediaType.APPLICATION_JSON).body(new ApiErrorResponse(
                new ApiErrorResponse.ErrorDetail("VALIDATION_ERROR", "Em hãy kiểm tra lại thông tin bài toán.", null, null)));
    }
}
