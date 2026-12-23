package com.mathvisionkids.api.config;

import com.mathvisionkids.api.common.ApiErrorResponse;
import com.mathvisionkids.api.common.ApiException;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.AuthenticationException;
import org.springframework.validation.FieldError;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.multipart.MaxUploadSizeExceededException;

import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

@RestControllerAdvice
public class GlobalExceptionHandler {

    private String getRequestId(HttpServletRequest request) {
        String requestId = request.getHeader("X-Request-ID");
        if (requestId == null || requestId.isEmpty()) {
            requestId = (String) request.getAttribute("X-Request-ID");
            if (requestId == null) {
                requestId = UUID.randomUUID().toString();
                request.setAttribute("X-Request-ID", requestId);
            }
        }
        return requestId;
    }

    private ApiErrorResponse buildError(String code, String message, String requestId, Map<String, Object> details) {
        return new ApiErrorResponse(new ApiErrorResponse.ErrorDetail(code, message, requestId, details));
    }

    @ExceptionHandler(ApiException.class)
    public ResponseEntity<ApiErrorResponse> handleApiException(ApiException ex, HttpServletRequest request) {
        if(request.getRequestURI().startsWith("/api/v1/student/quizzes"))
            org.slf4j.LoggerFactory.getLogger(GlobalExceptionHandler.class).info("quiz_error request={} code={} status={}",getRequestId(request).replaceAll("[^a-zA-Z0-9_-]",""),ex.getCode(),ex.getStatus().value());
        var response = ResponseEntity.status(ex.getStatus()).contentType(org.springframework.http.MediaType.APPLICATION_JSON);
        if (ex.getStatus() == HttpStatus.SERVICE_UNAVAILABLE && ex.getDetails() != null
                && ex.getDetails().get("retryAfterSeconds") instanceof Integer seconds && seconds > 0) {
            response.header(HttpHeaders.RETRY_AFTER, String.valueOf(seconds));
        }
        return response.body(buildError(ex.getCode(), ex.getMessage(), getRequestId(request), ex.getDetails()));
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<ApiErrorResponse> handleValidationException(MethodArgumentNotValidException ex, HttpServletRequest request) {
        Map<String, Object> details = new HashMap<>();
        for (FieldError error : ex.getBindingResult().getFieldErrors()) {
            details.put(error.getField(), error.getDefaultMessage());
        }
        return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                .body(buildError("VALIDATION_ERROR", "Validation failed", getRequestId(request), details));
    }

    @ExceptionHandler(AccessDeniedException.class)
    public ResponseEntity<ApiErrorResponse> handleAccessDenied(AccessDeniedException ex, HttpServletRequest request) {
        return ResponseEntity.status(HttpStatus.FORBIDDEN)
                .body(buildError("FORBIDDEN", "Access Denied", getRequestId(request), null));
    }

    @ExceptionHandler(HttpMessageNotReadableException.class)
    public ResponseEntity<ApiErrorResponse> handleUnreadableRequest(HttpServletRequest request) {
        return ResponseEntity.badRequest()
                .body(buildError("VALIDATION_ERROR", "Nội dung yêu cầu không hợp lệ.", getRequestId(request), null));
    }

    @ExceptionHandler(AuthenticationException.class)
    public ResponseEntity<ApiErrorResponse> handleAuthenticationException(AuthenticationException ex, HttpServletRequest request) {
        return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                .body(buildError("UNAUTHORIZED", "Authentication required", getRequestId(request), null));
    }

    @ExceptionHandler(MaxUploadSizeExceededException.class)
    public ResponseEntity<ApiErrorResponse> handleMaxSizeException(MaxUploadSizeExceededException ex, HttpServletRequest request) {
        return ResponseEntity.status(HttpStatus.PAYLOAD_TOO_LARGE)
                .body(buildError("IMAGE_TOO_LARGE", "File size exceeds limit", getRequestId(request), null));
    }

    @ExceptionHandler({
            org.springframework.web.bind.MissingServletRequestParameterException.class,
            org.springframework.web.multipart.support.MissingServletRequestPartException.class
    })
    public ResponseEntity<ApiErrorResponse> handleMissingParam(Exception ex, HttpServletRequest request) {
        return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                .body(buildError("VALIDATION_ERROR", ex.getMessage(), getRequestId(request), null));
    }

    private static final org.slf4j.Logger logger = org.slf4j.LoggerFactory.getLogger(GlobalExceptionHandler.class);

    @ExceptionHandler({org.springframework.web.servlet.resource.NoResourceFoundException.class,
            org.springframework.web.servlet.NoHandlerFoundException.class})
    public ResponseEntity<ApiErrorResponse> handleNotFound(Exception ex, HttpServletRequest request) {
        return ResponseEntity.status(HttpStatus.NOT_FOUND)
                .contentType(org.springframework.http.MediaType.APPLICATION_JSON)
                .body(buildError("NOT_FOUND", "Không tìm thấy nội dung này.", getRequestId(request), null));
    }

    @ExceptionHandler(org.springframework.orm.ObjectOptimisticLockingFailureException.class)
    public ResponseEntity<ApiErrorResponse> handleOptimisticLock(
            org.springframework.orm.ObjectOptimisticLockingFailureException ex,
            HttpServletRequest request) {
        return ResponseEntity.status(HttpStatus.CONFLICT)
                .body(buildError("CONFLICT", "Bài làm vừa được cập nhật bởi phiên khác. Vui lòng tải lại trang.", getRequestId(request), null));
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<ApiErrorResponse> handleGeneralException(Exception ex, HttpServletRequest request) {
        String requestId = getRequestId(request);
        logger.error("Unhandled exception requestId={}", requestId, ex);
        return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                .body(buildError("INTERNAL_ERROR", "An unexpected error occurred", requestId, null));
    }
}
