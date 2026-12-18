package com.mathvisionkids.api.auth;

import com.mathvisionkids.api.common.ApiException;
import com.mathvisionkids.api.studentprofile.StudentProfileService;
import com.mathvisionkids.api.user.User;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.HexFormat;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Single-use, nonce-bound opaque handoff for native Android Google sign-in.
 * Raw Google ID tokens, JWTs and refresh tokens never cross into WebView JS or URLs.
 */
@Service
public class GoogleWebHandoffService {
    private static final int READY_TTL_SECONDS = 60;
    private static final int SETUP_TTL_SECONDS = 300;
    private static final int MAX_ACTIVE_TICKETS = 2000;

    private final GoogleAuthService googleAuthService;
    private final SecureRandom secureRandom = new SecureRandom();
    private final Map<String, ReadyTicket> readyTickets = new ConcurrentHashMap<>();
    private final Map<String, SetupTicket> setupTickets = new ConcurrentHashMap<>();

    public GoogleWebHandoffService(GoogleAuthService googleAuthService) {
        this.googleAuthService = googleAuthService;
    }

    public record StartRequest(
            @NotBlank @Size(max = 8192) String credential,
            @NotBlank @Pattern(regexp = "^[a-zA-Z0-9_-]{16,128}$") String nonce,
            @Pattern(regexp = "^(STUDENT|TEACHER)$") String role,
            @Min(1) @Max(5) Integer gradeLevel
    ) {}

    public record StartResponse(String status, String code, String setupCode, int expiresIn) {}

    public record ExchangeRequest(
            @NotBlank @Pattern(regexp = "^[a-f0-9]{64}$") String code,
            @NotBlank @Pattern(regexp = "^[a-zA-Z0-9_-]{16,128}$") String nonce
    ) {}

    public record CompleteSetupRequest(
            @NotBlank @Pattern(regexp = "^[a-f0-9]{64}$") String setupCode,
            @NotBlank @Pattern(regexp = "^[a-zA-Z0-9_-]{16,128}$") String nonce,
            @NotNull @Min(1) @Max(5) Integer gradeLevel
    ) {}

    private record ReadyTicket(UUID userId, Object picture, byte[] nonceHash, Instant expiresAt) {}

    private record SetupTicket(GoogleAuthService.VerifiedGoogleIdentity identity, byte[] nonceHash, Instant expiresAt) {}

    public StartResponse start(StartRequest request) {
        pruneExpired();
        GoogleAuthService.VerifiedGoogleIdentity identity = googleAuthService.verifyCredential(request.credential());
        String expectedNonceHashHex = sha256Hex(request.nonce());
        if (identity.nonce() == null || !constantTimeEquals(identity.nonce(), expectedNonceHashHex)) {
            throw new ApiException("INVALID_GOOGLE_NONCE", "Google sign-in nonce did not match", HttpStatus.UNAUTHORIZED);
        }

        byte[] nonceHash = sha256Bytes(request.nonce());
        if (readyTickets.size() >= MAX_ACTIVE_TICKETS) {
            throw new ApiException("HANDOFF_BUSY", "Please try signing in again shortly", HttpStatus.SERVICE_UNAVAILABLE);
        }
        User existing = googleAuthService.findOrLinkExistingUser(identity);
        if (existing != null) {
            if (!Boolean.TRUE.equals(existing.getActive())) {
                throw new ApiException("ACCOUNT_INACTIVE", "Account is disabled", HttpStatus.FORBIDDEN);
            }
            String code = randomCode();
            Object picture = StudentProfileService.isGoogleAvatarUrl(identity.picture()) ? identity.picture() : null;
            readyTickets.put(code, new ReadyTicket(existing.getId(), picture, nonceHash, Instant.now().plusSeconds(READY_TTL_SECONDS)));
            return new StartResponse("READY", code, null, READY_TTL_SECONDS);
        }

        String role = request.role() == null ? "STUDENT" : request.role();
        if ("STUDENT".equals(role) && request.gradeLevel() == null) {
            if (setupTickets.size() >= MAX_ACTIVE_TICKETS) {
                throw new ApiException("HANDOFF_BUSY", "Please try signing in again shortly", HttpStatus.SERVICE_UNAVAILABLE);
            }
            String setupCode = randomCode();
            setupTickets.put(setupCode, new SetupTicket(identity, nonceHash, Instant.now().plusSeconds(SETUP_TTL_SECONDS)));
            return new StartResponse("GRADE_REQUIRED", null, setupCode, SETUP_TTL_SECONDS);
        }

        User created = googleAuthService.resolveOrCreateUser(identity, role, request.gradeLevel());
        String code = randomCode();
        Object picture = StudentProfileService.isGoogleAvatarUrl(identity.picture()) ? identity.picture() : null;
        readyTickets.put(code, new ReadyTicket(created.getId(), picture, nonceHash, Instant.now().plusSeconds(READY_TTL_SECONDS)));
        return new StartResponse("READY", code, null, READY_TTL_SECONDS);
    }

    public AuthResponse exchange(ExchangeRequest request) {
        pruneExpired();
        ReadyTicket ticket = readyTickets.get(request.code());
        if (ticket == null || Instant.now().isAfter(ticket.expiresAt())
                || !MessageDigest.isEqual(ticket.nonceHash(), sha256Bytes(request.nonce()))
                || !readyTickets.remove(request.code(), ticket)) {
            throw new ApiException("INVALID_HANDOFF_CODE", "Sign-in code is invalid or expired", HttpStatus.UNAUTHORIZED);
        }
        return googleAuthService.issueSessionForExistingUser(ticket.userId(), ticket.picture());
    }

    public AuthResponse completeStudentSetup(CompleteSetupRequest request) {
        pruneExpired();
        SetupTicket ticket = setupTickets.get(request.setupCode());
        if (ticket == null || Instant.now().isAfter(ticket.expiresAt())
                || !MessageDigest.isEqual(ticket.nonceHash(), sha256Bytes(request.nonce()))
                || !setupTickets.remove(request.setupCode(), ticket)) {
            throw new ApiException("INVALID_HANDOFF_CODE", "Sign-in setup session is invalid or expired", HttpStatus.UNAUTHORIZED);
        }
        User created = googleAuthService.resolveOrCreateUser(ticket.identity(), "STUDENT", request.gradeLevel());
        return googleAuthService.issueSession(created, ticket.identity(), null);
    }

    private void pruneExpired() {
        Instant now = Instant.now();
        readyTickets.entrySet().removeIf(entry -> now.isAfter(entry.getValue().expiresAt()));
        setupTickets.entrySet().removeIf(entry -> now.isAfter(entry.getValue().expiresAt()));
    }

    private String randomCode() {
        byte[] bytes = new byte[32];
        secureRandom.nextBytes(bytes);
        return HexFormat.of().formatHex(bytes);
    }

    static String sha256Hex(String value) {
        return HexFormat.of().formatHex(sha256Bytes(value));
    }

    private static byte[] sha256Bytes(String value) {
        try {
            return MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8));
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException(ex);
        }
    }

    private static boolean constantTimeEquals(String a, String b) {
        return MessageDigest.isEqual(a.getBytes(StandardCharsets.UTF_8), b.getBytes(StandardCharsets.UTF_8));
    }
}
