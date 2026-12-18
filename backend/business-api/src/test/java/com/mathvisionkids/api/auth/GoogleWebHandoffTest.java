package com.mathvisionkids.api.auth;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.google.api.client.googleapis.auth.oauth2.GoogleIdToken;
import com.google.api.client.googleapis.auth.oauth2.GoogleIdTokenVerifier;
import com.mathvisionkids.api.user.Student;
import com.mathvisionkids.api.user.StudentRepository;
import com.mathvisionkids.api.user.UserRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.servlet.MockMvc;

import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class GoogleWebHandoffTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private GoogleAuthService googleAuthService;
    @Autowired private UserRepository userRepository;
    @Autowired private StudentRepository studentRepository;
    @Autowired private JdbcTemplate jdbcTemplate;
    @Autowired private RefreshTokenService refreshTokenService;

    private GoogleIdTokenVerifier mockVerifier;
    private Object previousVerifier;
    private Object previousEnabled;
    private String existingEmail;
    private String newEmail;
    private Student existingStudent;

    @BeforeEach
    void setUp() {
        previousVerifier = ReflectionTestUtils.getField(googleAuthService, "verifier");
        previousEnabled = ReflectionTestUtils.getField(googleAuthService, "enabled");
        mockVerifier = mock(GoogleIdTokenVerifier.class);
        ReflectionTestUtils.setField(googleAuthService, "verifier", mockVerifier);
        ReflectionTestUtils.setField(googleAuthService, "enabled", true);

        existingEmail = "handoff_" + UUID.randomUUID() + "@gmail.com";
        newEmail = "newhandoff_" + UUID.randomUUID() + "@gmail.com";
        existingStudent = new Student();
        existingStudent.setEmail(existingEmail);
        existingStudent.setGoogleSubject("sub-existing-" + UUID.randomUUID());
        existingStudent.setDisplayName("Handoff Student");
        existingStudent.setPasswordHash("unused");
        existingStudent.setRole("STUDENT");
        existingStudent.setGradeLevel(4);
        existingStudent.setActive(true);
        existingStudent = studentRepository.saveAndFlush(existingStudent);
    }

    @AfterEach
    void tearDown() {
        ReflectionTestUtils.setField(googleAuthService, "verifier", previousVerifier);
        ReflectionTestUtils.setField(googleAuthService, "enabled", previousEnabled);
        for (String email : java.util.List.of(existingEmail, newEmail)) {
            userRepository.findByEmail(email).ifPresent(user -> {
                refreshTokenService.deleteByUserId(user.getId());
                jdbcTemplate.update("DELETE FROM student_profile_preferences WHERE student_id = ?", user.getId());
                userRepository.deleteById(user.getId());
            });
        }
    }

    private void stubToken(String credential, String subject, String email, String rawNonce) throws Exception {
        GoogleIdToken token = mock(GoogleIdToken.class);
        GoogleIdToken.Payload payload = new GoogleIdToken.Payload()
                .setSubject(subject)
                .setEmail(email)
                .setEmailVerified(true)
                .setNonce(rawNonce == null ? null : GoogleWebHandoffService.sha256Hex(rawNonce));
        payload.set("name", "Student Google");
        when(token.getPayload()).thenReturn(payload);
        when(mockVerifier.verify(credential)).thenReturn(token);
    }

    @Test
    void existingStudentHandoffEstablishesHttpOnlyPortalSessionOnceAndRejectsReplay() throws Exception {
        String nonce = "nonce_existing_0123456789abcdef";
        stubToken("id-token-existing", existingStudent.getGoogleSubject(), existingEmail, nonce);

        var startResp = mockMvc.perform(post("/api/v1/auth/google/handoff").secure(true)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "credential", "id-token-existing",
                                "nonce", nonce,
                                "role", "STUDENT"
                        ))))
                .andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(jsonPath("$.status").value("READY"))
                .andExpect(jsonPath("$.code").isString())
                .andExpect(jsonPath("$.accessToken").doesNotExist())
                .andExpect(jsonPath("$.refreshToken").doesNotExist())
                .andReturn().getResponse();

        String code = objectMapper.readTree(startResp.getContentAsString()).get("code").asText();

        // Exchange without X-MathVision-Web: portal is forbidden (never leaks bearer tokens).
        mockMvc.perform(post("/api/v1/auth/google/handoff/exchange").secure(true)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("code", code, "nonce", nonce))))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/v1/auth/google/handoff/exchange").secure(true)
                        .header(WebSessionService.CLIENT, "portal")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("code", code, "nonce", "wrong_nonce_0123456789"))))
                .andExpect(status().isUnauthorized());

        // Valid Portal exchange issues HttpOnly cookie + sessionId (no raw JWT/refresh tokens).
        var exchangeResp = mockMvc.perform(post("/api/v1/auth/google/handoff/exchange").secure(true)
                        .header(WebSessionService.CLIENT, "portal")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("code", code, "nonce", nonce))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.sessionId").isString())
                .andExpect(jsonPath("$.accessToken").doesNotExist())
                .andExpect(jsonPath("$.refreshToken").doesNotExist())
                .andReturn().getResponse();

        var cookie = exchangeResp.getCookie("__Host-mvk_portal_session");
        assertNotNull(cookie);
        assertTrue(cookie.isHttpOnly());
        assertTrue(cookie.getSecure());
        String sessionId = objectMapper.readTree(exchangeResp.getContentAsString()).get("sessionId").asText();

        mockMvc.perform(get("/api/v1/me").secure(true).cookie(cookie)
                        .header(WebSessionService.CLIENT, "portal")
                        .header(WebSessionService.SESSION, sessionId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.userId").value(existingStudent.getId().toString()));

        // Replaying the consumed one-time code fails.
        mockMvc.perform(post("/api/v1/auth/google/handoff/exchange").secure(true)
                        .header(WebSessionService.CLIENT, "portal")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("code", code, "nonce", nonce))))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void mismatchedNonceInGoogleIdTokenIsRejected() throws Exception {
        stubToken("id-token-bad-nonce", existingStudent.getGoogleSubject(), existingEmail, "different_nonce_0123456789");

        mockMvc.perform(post("/api/v1/auth/google/handoff").secure(true)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "credential", "id-token-bad-nonce",
                                "nonce", "expected_nonce_0123456789",
                                "role", "STUDENT"
                        ))))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.error.code").value("INVALID_GOOGLE_NONCE"));
    }

    @Test
    void newStudentRequiresGradeAndCompletesSetupWithoutExposingTokens() throws Exception {
        String nonce = "nonce_new_student_0123456789abcd";
        String newSub = "sub-new-" + UUID.randomUUID();
        stubToken("id-token-new", newSub, newEmail, nonce);

        var startResp = mockMvc.perform(post("/api/v1/auth/google/handoff").secure(true)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "credential", "id-token-new",
                                "nonce", nonce,
                                "role", "STUDENT"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("GRADE_REQUIRED"))
                .andExpect(jsonPath("$.setupCode").isString())
                .andReturn().getResponse();

        var tree = objectMapper.readTree(startResp.getContentAsString());
        assertNull(tree.get("code").textValue());
        String setupCode = tree.get("setupCode").asText();

        var completeResp = mockMvc.perform(post("/api/v1/auth/google/handoff/complete").secure(true)
                        .header(WebSessionService.CLIENT, "portal")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "setupCode", setupCode,
                                "nonce", nonce,
                                "gradeLevel", 3
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.sessionId").isString())
                .andExpect(jsonPath("$.accessToken").doesNotExist())
                .andReturn().getResponse();

        var cookie = completeResp.getCookie("__Host-mvk_portal_session");
        assertNotNull(cookie);
        String sessionId = objectMapper.readTree(completeResp.getContentAsString()).get("sessionId").asText();

        var meResp = mockMvc.perform(get("/api/v1/me").secure(true).cookie(cookie)
                        .header(WebSessionService.CLIENT, "portal")
                        .header(WebSessionService.SESSION, sessionId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.email").value(newEmail))
                .andExpect(jsonPath("$.role").value("STUDENT"))
                .andExpect(jsonPath("$.gradeLevel").value(3))
                .andReturn().getResponse();
        assertEquals(200, meResp.getStatus());

        // Setup code is single-use.
        mockMvc.perform(post("/api/v1/auth/google/handoff/complete").secure(true)
                        .header(WebSessionService.CLIENT, "portal")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "setupCode", setupCode,
                                "nonce", nonce,
                                "gradeLevel", 3
                        ))))
                .andExpect(status().isUnauthorized());
    }
}
