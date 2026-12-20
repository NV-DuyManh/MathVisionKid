package com.mathvisionkids.api.tutoring;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.mathvisionkids.api.common.ApiException;
import org.apache.hc.client5.http.impl.classic.HttpClientBuilder;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.http.client.ClientHttpRequestFactoryBuilder;
import org.springframework.boot.web.client.RestTemplateBuilder;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.web.client.HttpStatusCodeException;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestTemplate;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static com.mathvisionkids.api.tutoring.MathTutorDtos.*;

@Service
public class MathTutorService {
    private static final org.slf4j.Logger logger = org.slf4j.LoggerFactory.getLogger(MathTutorService.class);
    static final long MAX_IMAGE_BYTES = 8L * 1024 * 1024;
    private static final String INSPECT_PATH = "/internal/v1/tutor/inspect";
    private final RestTemplate http;
    private final RestTemplate inspectHttp;
    private final String baseUrl;
    private final String internalKey;
    private com.mathvisionkids.api.quiz.QuizSources quizSources;

    @Autowired
    public MathTutorService(RestTemplateBuilder builder,
                            @Value("${ai.service.base-url}") String baseUrl,
                            @Value("${ai.callback.api-key}") String internalKey,
                            com.mathvisionkids.api.quiz.QuizSources quizSources) {
        // The OCR runtime retries within one 60-second deadline. Forward its
        // final 503 directly instead of replaying the upload at transport level.
        this(builder.connectTimeout(Duration.ofSeconds(5)).readTimeout(Duration.ofSeconds(40)).build(),
                builder.requestFactoryBuilder(ClientHttpRequestFactoryBuilder.httpComponents()
                                .withHttpClientCustomizer(HttpClientBuilder::disableAutomaticRetries))
                        .connectTimeout(Duration.ofSeconds(5)).readTimeout(Duration.ofSeconds(65)).build(),
                baseUrl, internalKey);
        this.quizSources = quizSources;
    }

    MathTutorService(RestTemplate http, String baseUrl, String internalKey) {
        this(http, http, baseUrl, internalKey);
    }

    private MathTutorService(RestTemplate http, RestTemplate inspectHttp, String baseUrl, String internalKey) {
        this.http = http;
        this.inspectHttp = inspectHttp;
        this.baseUrl = baseUrl == null ? "" : baseUrl.replaceAll("/+$", "");
        this.internalKey = internalKey;
    }

    public ReadResponse read(MultipartFile file, boolean privacyConfirmed) {
        byte[] image = validatedImage(file, privacyConfirmed);
        JsonNode body = call("/internal/v1/tutor/read", image, imageType(image));
        String problem = text(body, "problemText", 4000, true);
        String notes = text(body, "notes", 500, true);
        boolean review = flag(body, "needsReview");
        if (problem.isBlank() && !review) throw unavailable();
        return new ReadResponse(problem, review, notes);
    }

    private byte[] validatedImage(MultipartFile file, boolean privacyConfirmed) {
        if (!privacyConfirmed) {
            throw invalid("PRIVACY_REQUIRED", "Em hãy đồng ý sử dụng ảnh trước khi đọc đề.");
        }
        if (file == null || file.isEmpty()) {
            throw invalid("IMAGE_REQUIRED", "Em hãy chọn ảnh bài toán.");
        }
        if (file.getSize() > MAX_IMAGE_BYTES) {
            throw new ApiException("IMAGE_TOO_LARGE", "Ảnh quá lớn. Em hãy chọn ảnh nhỏ hơn 8 MB.", HttpStatus.PAYLOAD_TOO_LARGE);
        }
        byte[] image;
        try {
            image = file.getBytes();
        } catch (IOException ex) {
            throw invalid("IMAGE_INVALID", "Chưa đọc được ảnh. Em hãy chọn lại ảnh bài toán.");
        }
        if (image.length > MAX_IMAGE_BYTES) {
            throw new ApiException("IMAGE_TOO_LARGE", "Ảnh quá lớn. Em hãy chọn ảnh nhỏ hơn 8 MB.", HttpStatus.PAYLOAD_TOO_LARGE);
        }
        return image;
    }

    public NotebookRead inspect(MultipartFile file, boolean privacyConfirmed) {
        byte[] image = validatedImage(file, privacyConfirmed);
        JsonNode body = call(INSPECT_PATH, image, imageType(image));
        String kind = text(body, "kind", 16, false);
        if (!List.of("PROBLEM", "WORK", "MIXED", "MULTIPLE", "UNREADABLE").contains(kind)) throw unavailable();
        JsonNode rows = body.get("lines");
        if (rows == null || !rows.isArray() || rows.size() > 35) throw unavailable();
        java.util.ArrayList<NotebookLine> lines = new java.util.ArrayList<>();
        for (JsonNode row : rows) {
            List<Integer> box = null;
            JsonNode coords = row.get("box");
            if (coords != null && !coords.isNull()) {
                if (!coords.isArray() || coords.size() != 4) throw unavailable();
                for (JsonNode n : coords) if (!n.isIntegralNumber() || n.asInt() < 0 || n.asInt() > 1000) throw unavailable();
                box = List.of(coords.get(0).asInt(), coords.get(1).asInt(), coords.get(2).asInt(), coords.get(3).asInt());
                if (box.get(0) >= box.get(2) || box.get(1) >= box.get(3)) throw unavailable();
            }
            lines.add(new NotebookLine(text(row, "text", 500, false), box, flag(row, "uncertain"), writtenDivision(row.get("division"))));
        }
        String problem = text(body, "problemText", 4000, true);
        boolean needsCrop = body.has("needsCrop") && flag(body, "needsCrop");
        if (needsCrop && (!kind.equals("UNREADABLE") || !problem.isEmpty() || !lines.isEmpty())) throw unavailable();
        java.util.ArrayList<NotebookQuestion> questions = new java.util.ArrayList<>();
        JsonNode candidates = body.get("questions");
        if (candidates != null && !candidates.isNull()) {
            if (!candidates.isArray() || candidates.size() > 30) throw unavailable();
            int total = 0;
            java.util.HashSet<String> distinct = new java.util.HashSet<>();
            for (JsonNode item : candidates) {
                String source = text(item, "problemText", 4000, false);
                total += source.length();
                if (source.strip().length() < 3 || !distinct.add(source.strip()) || total > 24000) throw unavailable();
                questions.add(new NotebookQuestion(text(item, "label", 100, false), source, flag(item, "uncertain") || source.contains("[?]")));
            }
            if (!questions.isEmpty() && (!kind.equals("MULTIPLE") || !problem.isEmpty() || !lines.isEmpty() || needsCrop)) throw unavailable();
        }
        boolean problemNeedsReview = body.has("problemNeedsReview") && flag(body, "problemNeedsReview");
        boolean needsProblem = flag(body, "needsProblem");
        String transcribedText = body.has("transcribedText") ? text(body, "transcribedText", 4000, true).strip() : "";
        if (!transcribedText.isEmpty() && (!kind.equals("UNREADABLE") || !problem.isEmpty()
                || !lines.isEmpty() || !questions.isEmpty() || problemNeedsReview || !needsProblem)) throw unavailable();
        return new NotebookRead(kind, problem, lines, needsProblem, needsCrop, questions, problemNeedsReview, transcribedText);
    }

    private WrittenDivision writtenDivision(JsonNode value) {
        if (value == null || value.isNull()) return null;
        if (!value.isObject()) throw unavailable();
        String dividend = text(value, "dividend", 24, false), divisor = text(value, "divisor", 24, false);
        String quotient = value.hasNonNull("quotient") ? text(value, "quotient", 24, false) : null;
        String numberPattern = "(?:[0-9]|\\[\\?\\])+";
        if (!dividend.matches(numberPattern) || !divisor.matches(numberPattern)
                || (quotient != null && !quotient.matches(numberPattern))) throw unavailable();
        JsonNode rows = value.get("rows");
        if (rows == null || !rows.isArray() || rows.size() > 30) throw unavailable();
        java.util.ArrayList<String> written = new java.util.ArrayList<>();
        for (JsonNode row : rows) {
            if (!row.isTextual() || row.asText().length() > 40 || !row.asText().matches("(?:[0-9 +\\-−]|\\[\\?\\])+")) throw unavailable();
            written.add(row.asText());
        }
        return new WrittenDivision(dividend, divisor, quotient, written);
    }

    public DivisionCheckResponse checkDivision(DivisionCheckRequest request) {
        if (!Boolean.TRUE.equals(request.confirmed()))
            throw invalid("TRANSCRIPTION_CONFIRMATION_REQUIRED", "Em đối chiếu các số với ảnh trước nhé.");
        return DivisionChecker.check(request.division());
    }

    public GuideResponse coach(CoachRequest request) {
        if ((request.problemText() + request.workText()).trim().length() < 3)
            throw invalid("TUTOR_INPUT_INVALID", "Em hãy chụp bài toán hoặc nhập đề bài.");
        if (!request.focusText().isBlank() && !request.workText().contains(request.focusText()))
            throw invalid("TUTOR_INPUT_INVALID", "Em hãy chọn một bước trong bài đã đọc.");
        JsonNode body = call("/internal/v1/tutor/coach", request, MediaType.APPLICATION_JSON);
        String stage = text(body, "stage", 20, false);
        if (!stage.equals(request.stage())) throw unavailable();
        return new GuideResponse(stage, text(body, "hint", 800, false), text(body, "question", 300, false),
                text(body, "feedback", 500, true), flag(body, "guarded"));
    }

    public LessonPreparationStatus prepareLesson(LessonDraft request, String owner) {
        if (request.problemText().contains("[?]") || request.workText().contains("[?]"))
            throw invalid("TRANSCRIPTION_UNCLEAR", "Em kiểm tra lại chỗ chưa đọc rõ nhé.");
        JsonNode body = call("/internal/v1/tutor/lesson/prepare", java.util.Map.of("owner", owner,
                "problemText", request.problemText(), "workText", request.workText()), MediaType.APPLICATION_JSON);
        String phase = text(body, "phase", 16, false);
        if (!List.of("preparing", "ready", "busy", "unavailable").contains(phase)) throw unavailable();
        return new LessonPreparationStatus(phase);
    }

    public LessonResponse lesson(LessonRequest request, String owner) {
        if (!request.isSourceConfirmed())
            throw invalid("TRANSCRIPTION_CONFIRMATION_REQUIRED", "Em kiểm tra lại đề và các số với ảnh trước nhé.");
        var body = new java.util.HashMap<String, Object>(java.util.Map.of("owner", owner,
                "problemText", request.problemText(), "workText", request.workText(),
                "problemConfirmed", true, "workConfirmed", Boolean.TRUE.equals(request.workConfirmed()),
                "guidedUnderstanding", Boolean.TRUE.equals(request.guidedUnderstanding()),
                "startWithReading", Boolean.TRUE.equals(request.startWithReading())));
        if (request.worksheetPart() != null) body.put("worksheetPart", request.worksheetPart());
        if (request.operationId() != null) body.put("operationId", request.operationId());
        var result = lessonResponse(call("/internal/v1/tutor/lesson", body, MediaType.APPLICATION_JSON));
        if (quizSources != null) {
            try { quizSources.record(owner, "LESSON", result.sessionId(), request.problemText(), result.status().equals("COMPLETE")); }
            catch (RuntimeException ex) { quizSources.warnUnavailable(); }
        }
        return result;
    }

    public LessonResponse answer(LessonAnswer request, String owner) {
        var result = lessonResponse(call("/internal/v1/tutor/lesson/answer", java.util.Map.of("owner", owner,
                "sessionId", request.sessionId(), "revision", request.revision(), "answer", request.answer(), "hint", request.hint()), MediaType.APPLICATION_JSON));
        if (quizSources != null && result.status().equals("COMPLETE")) {
            try { quizSources.complete(owner, result.sessionId(), !request.hint() && result.completed().stream()
                    .anyMatch(step -> "MATH".equals(step.kind()) && !step.answer().isBlank())); }
            catch (RuntimeException ex) { quizSources.warnUnavailable(); }
        }
        return result;
    }

    public LessonResponse preparation(LessonPreparation request, String owner) {
        return lessonResponse(call("/internal/v1/tutor/lesson/preparation", java.util.Map.of("owner", owner,
                "sessionId", request.sessionId(), "revision", request.revision(), "retry", request.retry()), MediaType.APPLICATION_JSON));
    }

    public LessonResponse resume(LessonResume request, String owner) {
        return lessonResponse(call("/internal/v1/tutor/lesson/resume", java.util.Map.of("owner",owner,
                "sessionId",request.sessionId(),"problemText",request.problemText()), MediaType.APPLICATION_JSON));
    }

    public LearningCheck checkpoint(LessonCheckpoint request, String owner) {
        JsonNode body=call("/internal/v1/tutor/lesson/checkpoint",java.util.Map.of("owner",owner,
                "sessionId",request.sessionId(),"revision",request.revision(),"answer",request.answer()),MediaType.APPLICATION_JSON);
        return new LearningCheck(text(body,"expression",300,false),text(body,"question",200,false),
                flag(body,"checked"),flag(body,"correct"),text(body,"feedback",300,true));
    }

    public LessonReply ask(LessonQuestion request, String owner) {
        JsonNode body = call("/internal/v1/tutor/lesson/ask", java.util.Map.of("owner", owner,
                "sessionId", request.sessionId(), "revision", request.revision(),
                "stepIndex", request.stepIndex(), "question", request.question()), MediaType.APPLICATION_JSON);
        return lessonReply(body);
    }

    public LessonReply askExample(ExampleQuestion request) {
        String question = request.question().strip();
        if (question.length() < 2) throw invalid("TUTOR_INPUT_INVALID", "Em viết một câu hỏi ngắn nhé.");
        JsonNode example = ExampleNarrationCatalog.SCRIPTS.path(request.lessonId() + ":" + request.level());
        JsonNode part = example.path(request.part());
        JsonNode problem = example.path("problem");
        if (!part.isTextual() || !problem.isTextual())
            throw new ApiException("EXAMPLE_NOT_FOUND", "Chưa tìm được ví dụ này.", HttpStatus.NOT_FOUND);
        return lessonReply(call("/internal/v1/tutor/lesson/example/ask", Map.of(
                "problem", problem.textValue(), "part", part.textValue(), "question", question), MediaType.APPLICATION_JSON));
    }

    private LessonReply lessonReply(JsonNode body) {
        return new LessonReply(text(body, "answer", 650, false), text(body, "spokenExplanation", 1600, false),
                text(body, "followUp", 200, true), flag(body, "guarded"));
    }



    public java.util.Map<String,Object> prepareMedia(MediaPrepareRequest request, String owner) {
        JsonNode body=call("/internal/v1/tutor/lesson/media/prepare",java.util.Map.of("owner",owner,
                "sessionId",request.sessionId(),"revision",request.revision(),"voice",request.voice()),MediaType.APPLICATION_JSON);
        var result=new java.util.LinkedHashMap<String,Object>();
        for (String field: List.of("totalSteps","preparedSteps","preparedCharacters","failedItems")) {
            JsonNode value=body.get(field);
            if(value==null || !value.isIntegralNumber() || !value.canConvertToInt() || value.asInt()<0) throw unavailable();
            result.put(field,value.asInt());
        }
        if(body.path("totalSteps").asInt()<1 || body.path("totalSteps").asInt()>9 || body.path("preparedSteps").asInt()>body.path("totalSteps").asInt()
                || body.path("preparedCharacters").asInt()>72000) throw unavailable();
        return result;
    }







    public java.util.Map<String,Object> narrationStatus(NarrationRequest request, String owner) {
        return narrationProgress(request,owner,"status");
    }

    public java.util.Map<String,Object> prepareNarration(NarrationRequest request, String owner) {
        return narrationProgress(request,owner,"prepare");
    }

    private java.util.Map<String,Object> narrationProgress(NarrationRequest request,String owner,String action) {
        JsonNode body=call("/internal/v1/tutor/lesson/narration/"+action, java.util.Map.of(
                "owner",owner,"sessionId",request.sessionId(),"revision",request.revision(),"paragraphs",request.paragraphs(),"voice",request.voice(),"useFallback",request.useFallback(),"prefetch",request.prefetch()),MediaType.APPLICATION_JSON);
        String phase=text(body,"phase",20,false), mode=text(body,"mode",10,false);
        if (!List.of("waiting","synthesizing","fallback","decoding","ready","failed").contains(phase) || !List.of("online","offline").contains(mode)) throw unavailable();
        for (String field: List.of("percent","elapsedMs","completedChunks","totalChunks"))
            if (!body.path(field).isIntegralNumber() || !body.path(field).canConvertToInt() || body.path(field).asInt()<0) throw unavailable();
        if (body.path("percent").asInt()>100 || body.path("completedChunks").asInt()>body.path("totalChunks").asInt()) throw unavailable();
        return java.util.Map.of("phase",phase,"mode",mode,"percent",body.path("percent").asInt(),"elapsedMs",body.path("elapsedMs").asInt(),
                "completedChunks",body.path("completedChunks").asInt(),"totalChunks",body.path("totalChunks").asInt());
    }

    public byte[] narration(NarrationRequest request, String owner) {
        return requestNarration("/internal/v1/tutor/lesson/narration", Map.of(
                "owner",owner,"sessionId",request.sessionId(),"revision",request.revision(),
                "paragraphs",request.paragraphs(),"voice",request.voice(),"useFallback",request.useFallback()));
    }

    public byte[] exampleNarration(ExampleNarrationRequest request, String owner) {
        String reference = request.lessonId() + ":" + request.level();
        JsonNode script = ExampleNarrationCatalog.SCRIPTS.path(reference).path(request.part());
        if (!script.isTextual()) throw new ApiException("EXAMPLE_NOT_FOUND", "Chưa tìm được lời giảng cho ví dụ này.", HttpStatus.NOT_FOUND);
        // The internal speech renderer already deduplicates by owner, voice, content ID and text.
        UUID contentId = UUID.nameUUIDFromBytes(("example:" + reference + ":" + request.part()).getBytes(StandardCharsets.UTF_8));
        return requestNarration("/internal/v1/tutor/quiz/narration", Map.of(
                "owner", owner, "quizId", contentId.toString(), "text", script.textValue(), "voice", request.voice()));
    }

    private static class ExampleNarrationCatalog {
        private static final JsonNode SCRIPTS = load();

        private static JsonNode load() {
            // Generated from the prepared example scripts by scripts/generate-example-narration.cjs.
            try (var input = MathTutorService.class.getResourceAsStream("/tutoring/prepared-example-narration.json")) {
                if (input == null) throw new IOException("Prepared narration catalog is missing");
                return new ObjectMapper().readTree(input);
            } catch (IOException error) {
                throw new java.io.UncheckedIOException(error);
            }
        }
    }

    private byte[] requestNarration(String path, Map<String, Object> payload) {
        if (baseUrl.isBlank() || internalKey==null || internalKey.isBlank()) throw unavailable();
        HttpHeaders headers=new HttpHeaders(); headers.setContentType(MediaType.APPLICATION_JSON);
        MediaType wav=MediaType.parseMediaType("audio/wav"); headers.setAccept(List.of(wav)); headers.set("X-Internal-API-Key",internalKey);
        try {
            var response=http.postForEntity(baseUrl+path, new HttpEntity<>(payload,headers),byte[].class);
            byte[] bytes=response.getBody();
            if (bytes==null || bytes.length<=44 || bytes.length>8*1024*1024 || response.getHeaders().getContentType()==null
                    || !wav.isCompatibleWith(response.getHeaders().getContentType()) || bytes[0]!='R' || bytes[1]!='I' || bytes[2]!='F' || bytes[3]!='F'
                    || bytes[8]!='W' || bytes[9]!='A' || bytes[10]!='V' || bytes[11]!='E') throw unavailable();
            return bytes;
        } catch (HttpStatusCodeException ex) {
            int status=ex.getStatusCode().value();
            if (status==409 || status==410) throw new ApiException("LESSON_EXPIRED", "Em mở lại bài học để nghe tiếp nhé.",HttpStatus.valueOf(status));
            if (status==400) throw new ApiException("NARRATION_INPUT_INVALID", "Em mở lại lời giảng của bước đang học nhé.",HttpStatus.BAD_REQUEST);
            if (status==429) throw new ApiException("NARRATION_BUSY", "Đang chuẩn bị lời giảng. Em chờ một chút nhé.",HttpStatus.TOO_MANY_REQUESTS);
            throw new ApiException("NARRATION_UNAVAILABLE", "Chưa tạo được giọng đọc lúc này. Em có thể thử lại.",HttpStatus.SERVICE_UNAVAILABLE);
        } catch (RestClientException ex) {
            throw new ApiException("NARRATION_UNAVAILABLE", "Chưa tải được giọng đọc lúc này. Em có thể thử lại.",HttpStatus.SERVICE_UNAVAILABLE);
        }
    }

    public Transcript transcribe(MultipartFile file, boolean consent, String owner) {
        if (!consent) throw invalid("AUDIO_CONSENT_REQUIRED", "Em đồng ý gửi câu hỏi ghi âm trước nhé.");
        if (file == null || file.isEmpty() || file.getSize() > 3L * 1024 * 1024)
            throw invalid("AUDIO_INVALID", "Em ghi một câu hỏi ngắn, tối đa 30 giây nhé.");
        byte[] audio;
        try { audio = file.getBytes(); } catch (IOException ex) { throw unavailable(); }
        if (audio.length < 12 || audio.length > 3L * 1024 * 1024)
            throw invalid("AUDIO_INVALID", "Em thử ghi lại câu hỏi nhé.");
        boolean mp4 = audio[4]=='f' && audio[5]=='t' && audio[6]=='y' && audio[7]=='p';
        boolean webm = audio[0]==0x1a && audio[1]==0x45 && audio[2]==(byte)0xdf && audio[3]==(byte)0xa3;
        boolean wav = audio[0]=='R' && audio[1]=='I' && audio[2]=='F' && audio[3]=='F'
                && audio[8]=='W' && audio[9]=='A' && audio[10]=='V' && audio[11]=='E';
        boolean ogg = audio[0]=='O' && audio[1]=='g' && audio[2]=='g' && audio[3]=='S';
        if (!mp4 && !webm && !wav && !ogg) throw invalid("AUDIO_INVALID", "Chưa đọc được bản ghi âm. Em thử ghi lại nhé.");
        logger.info("Question transcription requested bytes={}",audio.length);
        try {
            return new Transcript(text(call("/internal/v1/tutor/transcribe", audio,
                    MediaType.APPLICATION_OCTET_STREAM), "text", 500, false));
        } catch (ApiException ex) {
            if (ex.getStatus().value()==400 || ex.getStatus().value()==422) throw new ApiException("AUDIO_NOT_CLEAR", "Chưa nghe rõ tiếng nói trong bản ghi. Em thử lại hoặc ghi rõ hơn nhé.",HttpStatus.BAD_REQUEST);
            if (ex.getStatus()==HttpStatus.SERVICE_UNAVAILABLE) throw new ApiException("TRANSCRIPTION_UNAVAILABLE", "Chưa chuyển được bản ghi thành chữ lúc này. Em giữ bản ghi và thử lại nhé.",HttpStatus.SERVICE_UNAVAILABLE);
            throw ex;
        }
    }

    public WorkReviewResponse reviewWork(WorkReviewRequest request) {
        if (request == null || !request.isSourceConfirmed())
            throw invalid("TUTOR_INPUT_INVALID", "Em kiểm tra lại đề và từng dòng bài làm trước khi xác nhận nhé.");
        List<String> source = request.sourceRows();
        var normalized = new WorkReviewRequest(request.sourceId(), request.problemText().strip(),
                String.join("\n", source), true, true);
        JsonNode body = call("/internal/v1/tutor/work-review", normalized, MediaType.APPLICATION_JSON);
        String sourceId = text(body, "sourceId", 100, false), status = text(body, "status", 20, false);
        String summary = text(body, "summary", 500, false), praise = text(body, "praise", 300, true);
        String nextAction = text(body, "nextAction", 300, false), alternative = text(body, "alternative", 600, true);
        Boolean complete = body.hasNonNull("complete") ? flag(body, "complete") : null;
        Boolean arithmeticVerified = body.hasNonNull("arithmeticVerified") ? flag(body, "arithmeticVerified") : null;
        String missingPart = body.has("missingPart") ? text(body, "missingPart", 500, true) : "";
        JsonNode rows = body.get("rows");
        if (!sourceId.equals(request.sourceId()) || !List.of("CORRECT", "NEEDS_REVISION", "NEEDS_REVIEW").contains(status)
                || rows == null || !rows.isArray() || rows.size() != source.size()) throw unavailable();
        java.util.ArrayList<WorkReviewRow> result = new java.util.ArrayList<>();
        for (int index = 0; index < source.size(); index++) {
            JsonNode row = rows.get(index), lineIndex = row.get("lineIndex"), hints = row.get("hints");
            String sourceText = text(row, "sourceText", 500, false), rowStatus = text(row, "status", 10, false);
            if (lineIndex == null || !lineIndex.isIntegralNumber() || !lineIndex.canConvertToInt() || lineIndex.intValue() != index
                    || !sourceText.equals(source.get(index)) || !List.of("OK", "FIX", "UNSURE").contains(rowStatus)
                    || hints == null || !hints.isArray() || hints.size() > 2
                    || (rowStatus.equals("OK") && !hints.isEmpty())) throw unavailable();
            java.util.ArrayList<String> help = new java.util.ArrayList<>();
            for (JsonNode hint : hints) {
                if (!hint.isTextual() || hint.asText().isBlank() || hint.asText().length() > 300) throw unavailable();
                help.add(hint.asText());
            }
            String errorKind = row.has("errorKind") ? text(row, "errorKind", 20, false) : "NONE";
            if (!List.of("NONE", "CALCULATION", "OPERAND", "DEPENDENT", "EXPLANATION", "UNIT").contains(errorKind)
                    || (!rowStatus.equals("FIX") && !errorKind.equals("NONE"))) throw unavailable();
            String rowKind = row.hasNonNull("rowKind") ? text(row, "rowKind", 20, false) : null;
            Boolean arithmeticCorrect = row.hasNonNull("arithmeticCorrect") ? flag(row, "arithmeticCorrect") : null;
            if (rowKind != null && !List.of("HEADING", "EXPLANATION", "CALCULATION", "ANSWER", "UNVERIFIABLE").contains(rowKind)
                    || arithmeticCorrect != null && !"CALCULATION".equals(rowKind)
                    || Boolean.FALSE.equals(arithmeticCorrect) && !rowStatus.equals("FIX")) throw unavailable();
            result.add(new WorkReviewRow(index, sourceText, rowStatus, text(row, "feedback", 400, false), help,
                    errorKind, rowKind, arithmeticCorrect));
        }
        if (status.equals("CORRECT") ? praise.isBlank() || result.stream().anyMatch(row -> !row.status().equals("OK"))
                : !praise.isBlank() || !alternative.isBlank()) throw unavailable();
        if (status.equals("NEEDS_REVISION") && result.stream().noneMatch(row -> row.status().equals("FIX"))) throw unavailable();
        if (status.equals("CORRECT") && (Boolean.FALSE.equals(complete) || !missingPart.isBlank())
                || !missingPart.isBlank() && !Boolean.FALSE.equals(complete)) throw unavailable();
        java.util.ArrayList<MissingWorkPart> missingParts = new java.util.ArrayList<>();
        if (body.has("missingParts")) {
            JsonNode parts = body.get("missingParts");
            if (!parts.isArray() || parts.size() > 8 || !parts.isEmpty() && !Boolean.FALSE.equals(complete)) throw unavailable();
            for (JsonNode part : parts) {
                String kind = text(part, "type", 30, false), evidence = text(part, "evidence", 20, false);
                JsonNode requirement = part.get("requirementIndex"), indices = part.get("relatedLineIndices");
                if (!List.of("MISSING_CALCULATION", "MISSING_INTERMEDIATE", "MISSING_ANSWER", "NOT_STARTED").contains(kind)
                        || !List.of("DUAL_REVIEW", "DETERMINISTIC").contains(evidence)
                        || requirement == null || !requirement.isIntegralNumber() || !requirement.canConvertToInt()
                        || requirement.intValue() < 0 || requirement.intValue() > 7
                        || indices == null || !indices.isArray() || indices.size() > 35) throw unavailable();
                java.util.ArrayList<Integer> related = new java.util.ArrayList<>();
                for (JsonNode index : indices) {
                    if (!index.isIntegralNumber() || !index.canConvertToInt() || index.intValue() < 0
                            || index.intValue() >= result.size() || !result.get(index.intValue()).status().equals("OK")
                            || !Boolean.TRUE.equals(result.get(index.intValue()).arithmeticCorrect())) throw unavailable();
                    related.add(index.intValue());
                }
                missingParts.add(new MissingWorkPart(kind, text(part, "target", 160, false),
                        text(part, "description", 240, false), text(part, "hint", 300, false),
                        requirement.intValue(), related, evidence));
            }
        }
        Integer completionVersion = null;
        if (body.hasNonNull("completionVersion")) {
            JsonNode version = body.get("completionVersion");
            if (!version.isIntegralNumber() || !version.canConvertToInt() || version.intValue() != 2) throw unavailable();
            completionVersion = version.intValue();
        }
        return new WorkReviewResponse(sourceId, status, summary, praise, result, nextAction, alternative, complete, missingPart,
                arithmeticVerified, missingParts, completionVersion);
    }

    private LessonResponse lessonResponse(JsonNode body) {
        JsonNode outline = body.get("outline"), completed = body.get("completed"), step = body.get("step");
        JsonNode count = body.get("understandingSteps");
        if (count != null && (!count.isIntegralNumber() || !count.canConvertToInt() || count.asInt() < 0 || count.asInt() > 3)) throw unavailable();
        int understanding = count == null ? 0 : count.asInt();
        boolean preparing = body.has("preparingMath") && flag(body,"preparingMath");
        if (outline == null || !outline.isArray()
                || (preparing ? outline.size() != understanding : outline.size() - understanding < 1 || outline.size() - understanding > 6)
                || completed == null || !completed.isArray() || completed.size() > outline.size()) throw unavailable();
        java.util.ArrayList<String> titles = new java.util.ArrayList<>();
        for (JsonNode title : outline) {
            if (!title.isTextual() || title.asText().isBlank() || title.asText().length() > 100) throw unavailable();
            titles.add(title.asText());
        }
        java.util.ArrayList<CompletedStep> done = new java.util.ArrayList<>();
        for (JsonNode row : completed) {
            String kind = stepKind(row, done.size() < understanding);
            java.util.ArrayList<String> details = new java.util.ArrayList<>();
            if (row.has("calculationDetails")) {
                JsonNode values = row.get("calculationDetails");
                if (!values.isArray() || values.size() > 5) throw unavailable();
                for (JsonNode detail : values) {
                    if (!detail.isTextual() || detail.asText().isBlank() || detail.asText().length() > 500) throw unavailable();
                    details.add(detail.asText());
                }
            }
            java.util.ArrayList<String> previousChoices = new java.util.ArrayList<>();
            if (row.has("choices")) {
                JsonNode options = row.get("choices");
                if (!options.isArray() || options.size() > 4) throw unavailable();
                for (JsonNode option : options) {
                    if (!option.isTextual() || option.asText().isBlank() || option.asText().length() > 100
                            || previousChoices.contains(option.asText())) throw unavailable();
                    previousChoices.add(option.asText());
                }
                if (!previousChoices.isEmpty() && !previousChoices.contains(text(row, "answer", 100, false))) throw unavailable();
            }
            done.add(new CompletedStep(text(row, "title", 100, false), text(row, "expression", 220, true),
                text(row, "answer", 100, false), text(row, "unit", 20, true), text(row, "explanation", 500, false),
                row.has("solutionSentence") ? text(row, "solutionSentence", 220, true) : "", details, guidance(row), kind,
                row.has("question") ? text(row, "question", 220, true) : "", previousChoices));
        }
        LessonStep current = null;
        if (step != null && !step.isNull()) {
            String kind = stepKind(step, done.size() < understanding);
            JsonNode choices = step.get("choices");
            if (!step.isObject() || choices == null || !choices.isArray() || choices.size() > 4
                    || (kind.equals("UNDERSTAND") && choices.size() < 2)) throw unavailable();
            java.util.ArrayList<String> labels = new java.util.ArrayList<>();
            for (JsonNode choice : choices) {
                if (!choice.isTextual() || choice.asText().isBlank() || choice.asText().length() > 100) throw unavailable();
                labels.add(choice.asText());
            }
            java.util.ArrayList<Boolean> choiceChecks = new java.util.ArrayList<>();
            JsonNode checks = step.get("choiceChecks");
            if (checks != null) {
                if (!checks.isArray() || (checks.size() != 0 && checks.size() != labels.size())) throw unavailable();
                for (JsonNode check : checks) {
                    if (!check.isBoolean()) throw unavailable();
                    choiceChecks.add(check.booleanValue());
                }
                if (!choiceChecks.isEmpty() && (choiceChecks.stream().filter(Boolean::booleanValue).count() != 1
                        || new java.util.HashSet<>(labels).size() != labels.size())) throw unavailable();
            }
            String answerFormat = step.hasNonNull("answerFormat") ? text(step, "answerFormat", 10, false) : null;
            if (answerFormat != null && (!kind.equals("MATH") || !labels.isEmpty()
                    || !List.of("INTEGER", "DECIMAL", "FRACTION").contains(answerFormat))) throw unavailable();
            current = new LessonStep(text(step, "title", 100, false), text(step, "explanation", 500, false),
                    text(step, "question", 220, false), labels, text(step, "expression", 220, true), text(step, "unit", 20, true), text(step, "workExcerpt", 500, true),
                    step.has("solutionSentence") ? text(step, "solutionSentence", 220, true) : "", guidance(step), kind, java.util.List.of(), answerFormat);
        }
        JsonNode revision = body.get("revision"), index = body.get("stepIndex");
        if (revision == null || !revision.isIntegralNumber() || revision.asInt() < 0 || index == null || !index.isIntegralNumber()
                || index.asInt() != done.size() || index.asInt() > titles.size()) throw unavailable();
        String status = text(body, "status", 20, false);
        boolean waiting = List.of("PREPARING", "RETRYABLE", "UNAVAILABLE").contains(status);
        if (!List.of("READY", "HINT", "TRY_AGAIN", "CORRECT", "COMPLETE", "PREPARING", "RETRYABLE", "UNAVAILABLE").contains(status)
                || (waiting && (!preparing || done.size() != understanding))
                || (preparing && status.equals("COMPLETE")) || (current == null) != (status.equals("COMPLETE") || waiting)
                || (current == null ? done.size() != titles.size() : done.size() >= titles.size())) throw unavailable();
        String conclusion = body.has("conclusion") ? text(body, "conclusion", 150, true) : "";
        if (!status.equals("COMPLETE") && !conclusion.isBlank()) throw unavailable();
        LessonSummary summary = null;
        JsonNode quoted = body.get("summary");
        if (quoted != null && !quoted.isNull()) {
            if (index.asInt() < Math.max(0, understanding - 1) || !quoted.isObject()) throw unavailable();
            JsonNode values = quoted.get("givens");
            if (values == null || !values.isArray() || values.isEmpty() || values.size() > 12) throw unavailable();
            java.util.ArrayList<String> givens = new java.util.ArrayList<>();
            for (JsonNode value : values) {
                if (!value.isTextual() || value.asText().isBlank() || value.asText().length() > 200) throw unavailable();
                givens.add(value.asText());
            }
            summary = new LessonSummary(givens, text(quoted, "question", 100, false));
        }
        StepReview review=null;
        JsonNode reviewed=body.get("review");
        if(reviewed!=null&&!reviewed.isNull()){
            JsonNode options=reviewed.get("choices");
            if(done.isEmpty()||options==null||!options.isArray()||options.size()>4)throw unavailable();
            java.util.ArrayList<String> choices=new java.util.ArrayList<>();
            for(JsonNode option:options){if(!option.isTextual()||option.asText().isBlank()||option.asText().length()>100)throw unavailable();choices.add(option.asText());}
            String selected=text(reviewed,"studentAnswer",100,false);
            if(!done.get(done.size()-1).answer().equals(selected)||!choices.isEmpty()&&!choices.contains(selected))throw unavailable();
            review=new StepReview(text(reviewed,"question",220,false),choices,selected);
        }
        int hintLevel = 0, hintCount = 0;
        if (body.has("hintLevel")) {
            JsonNode value = body.get("hintLevel");
            if (!value.isIntegralNumber() || !value.canConvertToInt() || value.asInt() < 0 || value.asInt() > 3) throw unavailable();
            hintLevel = value.asInt();
        }
        if (body.has("hintCount")) {
            JsonNode value = body.get("hintCount");
            if (!value.isIntegralNumber() || !value.canConvertToInt() || value.asInt() < 0 || value.asInt() > 3) throw unavailable();
            hintCount = value.asInt();
        }
        if (hintLevel > hintCount || current == null && (hintLevel != 0 || hintCount != 0)) throw unavailable();
        List<String> revealedHints = body.has("revealedHints") ? paragraphs(body.get("revealedHints"), 3) : null;
        if (revealedHints != null && (revealedHints.size() != hintLevel || revealedHints.stream().distinct().count() != hintLevel
                || current != null && hintLevel < 2 && !current.expression().isEmpty())) throw unavailable();
        JsonNode retryDelay = body.get("retryAfterSeconds");
        int retryAfterSeconds = retryDelay == null ? 0 : retryDelay.asInt(-1);
        if (retryDelay != null && (!retryDelay.isIntegralNumber() || retryAfterSeconds < 0 || retryAfterSeconds > 60)
                || retryAfterSeconds > 0 && (!preparing || !(status.equals("RETRYABLE") || status.equals("UNAVAILABLE")))) throw unavailable();
        return new LessonResponse(text(body, "sessionId", 100, false), revision.asInt(), text(body, "topic", 120, false),
                text(body, "goal", 220, false), titles, index.asInt(), current, done, status, text(body, "feedback", 500, true), conclusion, understanding, summary, preparing, review, hintLevel, hintCount, revealedHints, retryAfterSeconds);
    }

    private static String stepKind(JsonNode step, boolean understanding) {
        String kind = step.has("kind") ? text(step, "kind", 10, false) : "MATH";
        if (!kind.equals(understanding ? "UNDERSTAND" : "MATH")) throw unavailable();
        if (understanding && (!text(step, "expression", 220, true).isEmpty()
                || !text(step, "unit", 20, true).isEmpty()
                || (step.has("solutionSentence") && !text(step, "solutionSentence", 220, true).isEmpty()))) throw unavailable();
        return kind;
    }

    public GuideResponse guide(GuideRequest request) {
        if (!Boolean.TRUE.equals(request.problemConfirmed())) {
            throw invalid("PROBLEM_CONFIRMATION_REQUIRED", "Em hãy kiểm tra và xác nhận đề trước khi nhận gợi ý.");
        }
        String problem = request.problemText() == null ? "" : request.problemText().trim();
        if (problem.length() < 3 || problem.length() > 4000) {
            throw invalid("TUTOR_INPUT_INVALID", "Em hãy nhập đầy đủ đề bài để cùng tìm hướng giải nhé.");
        }
        if ("CHECK_WORK".equals(request.stage())
                && (request.studentAttempt() == null || request.studentAttempt().isBlank())) {
            throw invalid("STUDENT_ATTEMPT_REQUIRED", "Em hãy viết bước em đã làm để cùng kiểm tra nhé.");
        }
        GuideRequest normalized = new GuideRequest(problem, request.problemConfirmed(), request.stage(),
                request.studentAttempt() == null ? "" : request.studentAttempt().trim(), request.hintLevel(),
                request.previousHint() == null ? "" : request.previousHint());
        JsonNode body = call("/internal/v1/tutor/guide", normalized, MediaType.APPLICATION_JSON);
        String stage = text(body, "stage", 20, false);
        if (!stage.equals(request.stage())) throw unavailable();
        return new GuideResponse(stage, text(body, "hint", 800, false), text(body, "question", 300, false),
                text(body, "feedback", 500, true), flag(body, "guarded"));
    }

    private JsonNode call(String path, Object payload, MediaType contentType) {
        if (baseUrl.isBlank() || internalKey == null || internalKey.isBlank()) throw unavailable();
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(contentType);
        headers.setAccept(List.of(MediaType.APPLICATION_JSON));
        headers.set("X-Internal-API-Key", internalKey);
        if (org.springframework.web.context.request.RequestContextHolder.getRequestAttributes()
                instanceof org.springframework.web.context.request.ServletRequestAttributes attributes) {
            Object trace = attributes.getRequest().getAttribute("X-Request-ID");
            if (trace instanceof String value && value.matches("[a-zA-Z0-9_-]{1,100}")) headers.set("X-Request-ID", value);
        }
        long started = System.nanoTime();
        try {
            RestTemplate transport = INSPECT_PATH.equals(path) ? inspectHttp : http;
            JsonNode result = transport.postForObject(baseUrl + path, new HttpEntity<>(payload, headers), JsonNode.class);
            if (result == null || !result.isObject()) throw unavailable();
            logger.info("Tutor upstream finished request={} path={} durationMs={}",
                    headers.getFirst("X-Request-ID"), path, (System.nanoTime() - started) / 1_000_000);
            return result;
        } catch (HttpStatusCodeException ex) {
            logger.warn("Tutor upstream request failed request={} path={} status={}", headers.getFirst("X-Request-ID"), path, ex.getStatusCode().value());
            if (ex.getStatusCode().value() == 429 && List.of("/internal/v1/tutor/lesson/narration/prepare",
                    "/internal/v1/tutor/lesson/narration/status").contains(path)) {
                throw new ApiException("NARRATION_BUSY", "Đang chuẩn bị lời giảng. Em chờ một chút nhé.", HttpStatus.TOO_MANY_REQUESTS);
            }
            if (ex.getStatusCode().value() == 409 || ex.getStatusCode().value() == 410) {
                throw new ApiException("LESSON_EXPIRED", "Em mở lại bài học để tiếp tục nhé.", HttpStatus.valueOf(ex.getStatusCode().value()));
            }
            if (ex.getStatusCode().value() == 400 || ex.getStatusCode().value() == 422) {
                String sourceReason = ex.getResponseHeaders() == null ? "" : ex.getResponseHeaders().getFirst("X-Tutor-Failure");
                if (path.equals("/internal/v1/tutor/lesson")) {
                    String sourceMessage = switch (sourceReason == null ? "" : sourceReason) {
                        case "source_mixed_number" -> "Em đối chiếu phần nguyên và phần phân số với ảnh trước nhé.";
                        case "source_unread_fraction" -> "Có phân số chưa đọc rõ. Em đối chiếu với ảnh rồi điền đủ tử số và mẫu số.";
                        case "source_missing_yield_unit" -> "Đề chưa ghi đơn vị của lượng thóc thu hoạch trên mỗi mét vuông. Em bổ sung đơn vị trước nhé.";
                        case "source_rounding_place" -> "Đề chưa nói làm tròn đến hàng nào. Em bổ sung yêu cầu làm tròn trước nhé.";
                        default -> null;
                    };
                    if (sourceMessage != null) throw new ApiException("TUTOR_SOURCE_NEEDS_REVIEW", sourceMessage, HttpStatus.UNPROCESSABLE_ENTITY);
                }
                throw new ApiException("TUTOR_INPUT_INVALID", "Chưa đọc rõ bài toán. Em hãy kiểm tra lại đề hoặc chọn ảnh rõ hơn.",
                        HttpStatus.valueOf(ex.getStatusCode().value()));
            }
            if (ex.getStatusCode().value() == 413) {
                throw new ApiException("IMAGE_TOO_LARGE", "Ảnh quá lớn. Em hãy chọn ảnh nhỏ hơn 8 MB.", HttpStatus.PAYLOAD_TOO_LARGE);
            }
            if (List.of("/internal/v1/tutor/lesson", "/internal/v1/tutor/lesson/answer",
                    INSPECT_PATH, "/internal/v1/tutor/work-review").contains(path)) {
                String reason = ex.getResponseHeaders() == null ? null : ex.getResponseHeaders().getFirst("X-Tutor-Failure");
                String code = switch (reason == null ? "" : reason) {
                    case "rate_limit" -> "TUTOR_RATE_LIMITED";
                    case "timeout" -> "TUTOR_TIMEOUT";
                    case "configuration" -> "TUTOR_CONFIGURATION";
                    case "validation" -> "LESSON_VALIDATION_FAILED";
                    case "busy" -> "TUTOR_BUSY";
                    default -> "TUTOR_UNAVAILABLE";
                };
                logger.warn("Tutor request unavailable request={} path={} code={}", headers.getFirst("X-Request-ID"), path, code);
                String message = INSPECT_PATH.equals(path) ? "Chưa đọc được ảnh. Ảnh của em vẫn được giữ."
                        : path.equals("/internal/v1/tutor/work-review") ? "Chưa nhận xét được bài. Bài làm của em vẫn được giữ."
                        : "Chưa chuẩn bị được phần hướng dẫn. Đề bài vẫn được giữ.";
                if (INSPECT_PATH.equals(path) && ex.getResponseHeaders() != null) {
                    String retryAfter = ex.getResponseHeaders().getFirst(HttpHeaders.RETRY_AFTER);
                    if (retryAfter != null && retryAfter.matches("[0-9]{1,9}")) {
                        int seconds = Integer.parseInt(retryAfter);
                        if (seconds > 0) {
                            throw new ApiException(code, message, HttpStatus.SERVICE_UNAVAILABLE,
                                    Map.of("retryAfterSeconds", seconds));
                        }
                    }
                }
                throw new ApiException(code, message, HttpStatus.SERVICE_UNAVAILABLE);
            }
            throw unavailable();
        } catch (RestClientException ex) {
            logger.warn("Tutor upstream request failed request={} path={} category={}", headers.getFirst("X-Request-ID"), path, ex.getClass().getSimpleName());
            if (ex.getCause() instanceof java.net.SocketTimeoutException
                    || ex.getCause() instanceof java.net.http.HttpTimeoutException) {
                if (INSPECT_PATH.equals(path)) {
                    throw new ApiException("TUTOR_TIMEOUT", "Đọc ảnh lâu hơn dự kiến. Ảnh vẫn được giữ.", HttpStatus.SERVICE_UNAVAILABLE);
                }
                if (List.of("/internal/v1/tutor/lesson", "/internal/v1/tutor/lesson/answer").contains(path)) {
                    throw new ApiException("TUTOR_TIMEOUT", "Phần hướng dẫn chưa kịp chuẩn bị. Đề bài vẫn được giữ.", HttpStatus.SERVICE_UNAVAILABLE);
                }
            }
            throw unavailable();
        }
    }

    private static MediaType imageType(byte[] image) {
        return com.mathvisionkids.api.storage.ImageContentType.detect(image);
    }

    private static String text(JsonNode body, String field, int limit, boolean allowBlank) {
        JsonNode value = body.get(field);
        if (value == null || !value.isTextual() || value.asText().length() > limit
                || (!allowBlank && value.asText().isBlank())) throw unavailable();
        return value.asText();
    }

    private static List<String> guidance(JsonNode body) {
        JsonNode values = body.get("guidance");
        return values == null ? List.of() : paragraphs(values, 6);
    }

    private static List<String> paragraphs(JsonNode values, int limit) {
        if (!values.isArray() || values.size() > limit) throw unavailable();
        java.util.ArrayList<String> result = new java.util.ArrayList<>();
        for (JsonNode value : values) {
            if (!value.isTextual() || value.asText().isBlank() || value.asText().length() > 500) throw unavailable();
            result.add(value.asText());
        }
        return result;
    }

    private static boolean flag(JsonNode body, String field) {
        JsonNode value = body.get(field);
        if (value == null || !value.isBoolean()) throw unavailable();
        return value.asBoolean();
    }

    private static ApiException invalid(String code, String message) {
        return new ApiException(code, message, HttpStatus.BAD_REQUEST);
    }

    private static ApiException unavailable() {
        return new ApiException("TUTOR_UNAVAILABLE", "Chưa thể tạo gợi ý lúc này. Em hãy thử lại sau nhé.", HttpStatus.SERVICE_UNAVAILABLE);
    }
}
