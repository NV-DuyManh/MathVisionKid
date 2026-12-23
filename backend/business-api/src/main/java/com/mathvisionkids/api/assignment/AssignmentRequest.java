package com.mathvisionkids.api.assignment;

import com.fasterxml.jackson.core.JsonParser;
import com.fasterxml.jackson.core.JsonToken;
import com.fasterxml.jackson.databind.DeserializationContext;
import com.fasterxml.jackson.databind.JsonDeserializer;
import com.fasterxml.jackson.databind.annotation.JsonDeserialize;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.Data;

import java.io.IOException;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

@Data
public class AssignmentRequest {
    private UUID creationRequestId;

    @NotNull
    private UUID classId;

    @NotBlank
    private String title;

    @NotBlank
    private String operationType;

    @NotNull(message = "Thang điểm tối đa là bắt buộc")
    @Min(value = 1, message = "Thang điểm tối đa phải lớn hơn hoặc bằng 1")
    @Max(value = 100, message = "Thang điểm tối đa không được vượt quá 100")
    @JsonDeserialize(using = MaxScoreDeserializer.class)
    private Integer maxScore;

    private String description;
    private Instant dueAt;
    private Instant scheduledAt;
    @Min(value = 1, message = "Số lượt nộp tối thiểu là 1")
    @Max(value = 20, message = "Số lượt nộp tối đa là 20")
    private Integer maxAttempts;
    private Boolean hintsEnabled;
    private String difficulty;
    private String targetMode;
    private List<UUID> targetStudentIds;
    private List<String> lessonIds;
    private String status;

    static class MaxScoreDeserializer extends JsonDeserializer<Integer> {
        @Override
        public Integer deserialize(JsonParser parser, DeserializationContext context) throws IOException {
            try {
                if (parser.currentToken().isNumeric()) {
                    return parser.getDecimalValue().intValueExact();
                }
                if (parser.hasToken(JsonToken.VALUE_STRING)) {
                    return Integer.valueOf(parser.getText().trim());
                }
            } catch (ArithmeticException | NumberFormatException invalidInteger) {
                return context.reportInputMismatch(Integer.class, "Expected an integer maxScore");
            }
            return context.reportInputMismatch(Integer.class, "Expected an integer maxScore");
        }
    }
}
