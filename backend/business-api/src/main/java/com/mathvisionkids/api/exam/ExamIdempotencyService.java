package com.mathvisionkids.api.exam;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.mathvisionkids.api.common.ApiException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HexFormat;
import java.util.Optional;
import java.util.UUID;

@Service
public class ExamIdempotencyService {
    private final ExamIdempotencyRecordRepository repository;
    private final ObjectMapper objectMapper;

    public ExamIdempotencyService(ExamIdempotencyRecordRepository repository, ObjectMapper objectMapper) {
        this.repository = repository;
        this.objectMapper = objectMapper;
    }

    public String hashPayload(Object payload) {
        try {
            byte[] json = objectMapper.writeValueAsBytes(payload);
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(json));
        } catch (Exception ex) {
            return HexFormat.of().formatHex(String.valueOf(payload).getBytes(StandardCharsets.UTF_8));
        }
    }

    public <T> Optional<ResponseEntity<T>> findReplay(UUID actorId, String actionType, UUID operationId, String payloadHash, Class<T> responseType) {
        if (operationId == null) {
            return Optional.empty();
        }
        Optional<ExamIdempotencyRecord> existing = repository.findByActorIdAndActionTypeAndOperationKey(
                actorId, actionType, operationId.toString());
        if (existing.isEmpty()) {
            return Optional.empty();
        }
        ExamIdempotencyRecord record = existing.get();
        if (!record.getPayloadHash().equals(payloadHash)) {
            throw new ApiException("IDEMPOTENCY_CONFLICT",
                    "Mã thao tác đã được dùng với nội dung khác.", HttpStatus.CONFLICT);
        }
        try {
            T body = objectMapper.readValue(record.getResponseJson(), responseType);
            return Optional.of(ResponseEntity.status(record.getStatusCode()).body(body));
        } catch (Exception ex) {
            throw new ApiException("IDEMPOTENCY_REPLAY_ERROR",
                    "Không khôi phục được kết quả thao tác trước đó.", HttpStatus.INTERNAL_SERVER_ERROR);
        }
    }

    public void saveRecord(UUID actorId, String actionType, UUID operationId, String payloadHash, int statusCode, Object responseBody) {
        if (operationId == null) {
            return;
        }
        if (repository.findByActorIdAndActionTypeAndOperationKey(actorId, actionType, operationId.toString()).isPresent()) {
            return;
        }
        try {
            ExamIdempotencyRecord record = new ExamIdempotencyRecord();
            record.setActorId(actorId);
            record.setActionType(actionType);
            record.setOperationKey(operationId.toString());
            record.setPayloadHash(payloadHash);
            record.setStatusCode(statusCode);
            record.setResponseJson(objectMapper.writeValueAsString(responseBody));
            repository.save(record);
        } catch (Exception ignored) {
            // Best-effort idempotency persistence inside transaction
        }
    }
}
