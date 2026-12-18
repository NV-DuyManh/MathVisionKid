package com.mathvisionkids.api.auth;

import com.google.api.client.googleapis.auth.oauth2.GoogleIdToken;
import com.google.api.client.googleapis.auth.oauth2.GoogleIdTokenVerifier;
import com.google.api.client.http.javanet.NetHttpTransport;
import com.google.api.client.json.gson.GsonFactory;
import com.mathvisionkids.api.common.ApiException;
import com.mathvisionkids.api.studentprofile.StudentProfileService;
import com.mathvisionkids.api.user.Student;
import com.mathvisionkids.api.user.StudentRepository;
import com.mathvisionkids.api.user.Teacher;
import com.mathvisionkids.api.user.TeacherRepository;
import com.mathvisionkids.api.user.User;
import com.mathvisionkids.api.user.UserRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.io.IOException;
import java.security.GeneralSecurityException;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

@Service
public class GoogleAuthService {
    private final UserRepository users;
    private final StudentRepository students;
    private final TeacherRepository teachers;
    private final PasswordEncoder passwordEncoder;
    private final RefreshTokenService refreshTokens;
    private final String clientIds;
    private final boolean enabled;
    private final StudentProfileService profiles;
    private final GoogleProfileClient googleProfiles;
    private GoogleIdTokenVerifier verifier;

    public GoogleAuthService(UserRepository users, StudentRepository students, TeacherRepository teachers,
                             PasswordEncoder passwordEncoder, RefreshTokenService refreshTokens, StudentProfileService profiles,
                             GoogleProfileClient googleProfiles,
                             @Value("${app.auth.google.enabled:false}") boolean enabled,
                             @Value("${app.auth.google.client-id:}") String clientIds) {
        this.users = users; this.students = students; this.teachers = teachers;
        this.passwordEncoder = passwordEncoder; this.refreshTokens = refreshTokens;
        this.enabled = enabled; this.clientIds = clientIds; this.profiles = profiles;
        this.googleProfiles = googleProfiles;
    }

    @jakarta.annotation.PostConstruct
    void initializeVerifier() {
        if (!enabled) return;
        List<String> audiences = java.util.Arrays.stream(clientIds.split(","))
                .map(String::trim).filter(value -> !value.isEmpty()).distinct().toList();
        if (audiences.isEmpty()) throw new IllegalStateException("Google login is enabled but GOOGLE_CLIENT_ID is missing.");
        verifier = new GoogleIdTokenVerifier.Builder(new NetHttpTransport(), GsonFactory.getDefaultInstance())
                .setAudience(audiences).build();
    }

    record VerifiedGoogleIdentity(String subject, String email, String displayName, String gender, Object picture, String nonce) {}

    VerifiedGoogleIdentity verifyCredential(String credential) {
        if (!enabled || verifier == null) {
            throw new ApiException("GOOGLE_LOGIN_NOT_CONFIGURED", "Google login is not configured", HttpStatus.SERVICE_UNAVAILABLE);
        }
        GoogleIdToken token;
        try {
            token = verifier.verify(credential);
        } catch (GeneralSecurityException | IOException | IllegalArgumentException exception) {
            throw new ApiException("INVALID_GOOGLE_CREDENTIAL", "Google credential could not be verified", HttpStatus.UNAUTHORIZED);
        }
        if (token == null) throw new ApiException("INVALID_GOOGLE_CREDENTIAL", "Google credential could not be verified", HttpStatus.UNAUTHORIZED);

        GoogleIdToken.Payload payload = token.getPayload();
        String email = payload.getEmail();
        String subject = payload.getSubject();
        boolean trustedEmailDomain = email != null && (email.toLowerCase(Locale.ROOT).endsWith("@gmail.com")
                || payload.getHostedDomain() != null);
        if (!Boolean.TRUE.equals(payload.getEmailVerified()) || !trustedEmailDomain || subject == null || subject.isBlank()) {
            throw new ApiException("UNVERIFIED_GOOGLE_EMAIL", "A verified Google email is required", HttpStatus.UNAUTHORIZED);
        }
        String normalizedEmail = email.trim().toLowerCase(Locale.ROOT);
        Object displayNameObj = payload.get("name");
        String displayName = displayNameObj instanceof String value && !value.isBlank()
                ? value.trim() : normalizedEmail.substring(0, normalizedEmail.indexOf('@'));
        Object picture = payload.get("picture");
        String nonce = payload.getNonce();
        return new VerifiedGoogleIdentity(subject, normalizedEmail, displayName, googleGender(payload.get("gender")), picture, nonce);
    }

    @Transactional
    public AuthResponse login(GoogleLoginRequest request) {
        VerifiedGoogleIdentity identity = verifyCredential(request.getCredential());
        User user = resolveOrCreateUser(identity, request.getRole(), request.getGradeLevel());
        return issueSession(user, identity, request.getProfileAccessToken());
    }

    @Transactional
    User resolveOrCreateUser(VerifiedGoogleIdentity identity, String requestedRole, Integer gradeLevel) {
        User user = findOrLinkExistingUser(identity);
        if (user == null) {
            user = createAccount(identity, requestedRole, gradeLevel);
        }
        if (!Boolean.TRUE.equals(user.getActive())) {
            throw new ApiException("ACCOUNT_INACTIVE", "Account is disabled", HttpStatus.FORBIDDEN);
        }
        return user;
    }

    @Transactional
    User findOrLinkExistingUser(VerifiedGoogleIdentity identity) {
        User user = users.findByGoogleSubject(identity.subject()).orElse(null);
        if (user == null) {
            user = users.findByEmail(identity.email()).orElse(null);
            if (user != null) {
                if (user.getGoogleSubject() != null && !user.getGoogleSubject().equals(identity.subject())) {
                    throw new ApiException("GOOGLE_ACCOUNT_CONFLICT", "This email is linked to a different Google account", HttpStatus.CONFLICT);
                }
                user.setGoogleSubject(identity.subject());
                user = users.save(user);
            }
        } else if (!user.getEmail().equalsIgnoreCase(identity.email())) {
            if (users.existsByEmail(identity.email())) {
                throw new ApiException("GOOGLE_ACCOUNT_CONFLICT", "The Google account email belongs to another user", HttpStatus.CONFLICT);
            }
            user.setEmail(identity.email());
            user = users.save(user);
        }
        return user;
    }

    @Transactional
    AuthResponse issueSession(User user, VerifiedGoogleIdentity identity, String profileAccessToken) {
        if (!Boolean.TRUE.equals(user.getActive())) {
            throw new ApiException("ACCOUNT_INACTIVE", "Account is disabled", HttpStatus.FORBIDDEN);
        }
        Object picture = identity.picture();
        if ("STUDENT".equals(user.getRole()) && !StudentProfileService.isGoogleAvatarUrl(picture)) {
            picture = googleProfiles.avatar(profileAccessToken, identity.subject());
        }
        AuthResponse session = refreshTokens.createSession(user.getId());
        if ("STUDENT".equals(user.getRole())) {
            profiles.captureGoogleAvatar(user.getId(), picture);
        }
        return session;
    }

    @Transactional
    AuthResponse issueSessionForExistingUser(UUID userId, Object picture) {
        User user = users.findById(userId)
                .orElseThrow(() -> new ApiException("UNAUTHORIZED", "Authentication required", HttpStatus.UNAUTHORIZED));
        if (!Boolean.TRUE.equals(user.getActive())) {
            throw new ApiException("ACCOUNT_INACTIVE", "Account is disabled", HttpStatus.FORBIDDEN);
        }
        AuthResponse session = refreshTokens.createSession(user.getId());
        if ("STUDENT".equals(user.getRole()) && StudentProfileService.isGoogleAvatarUrl(picture)) {
            profiles.captureGoogleAvatar(user.getId(), picture);
        }
        return session;
    }

    private User createAccount(VerifiedGoogleIdentity identity, String requestedRole, Integer gradeLevel) {
        String role = requestedRole == null ? "STUDENT" : requestedRole.toUpperCase(Locale.ROOT);
        if (role.equals("STUDENT") && gradeLevel == null) {
            throw new ApiException("GOOGLE_STUDENT_GRADE_REQUIRED", "Choose a grade before creating a student account", HttpStatus.PRECONDITION_REQUIRED);
        }

        User user = role.equals("TEACHER") ? new Teacher() : new Student();
        user.setEmail(identity.email());
        user.setGoogleSubject(identity.subject());
        user.setDisplayName(identity.displayName());
        user.setPasswordHash(passwordEncoder.encode(UUID.randomUUID().toString()));
        user.setRole(role);
        user.setGender(identity.gender());
        user.setActive(true);
        if (user instanceof Student student) {
            student.setGradeLevel(gradeLevel);
            students.saveAndFlush(student);
            profiles.initialize(student.getId());
            return student;
        }
        return teachers.save((Teacher) user);
    }

    private String googleGender(Object claim) {
        if (!(claim instanceof String value)) return "PREFER_NOT_TO_SAY";
        return switch (value.toLowerCase(Locale.ROOT)) {
            case "male" -> "MALE";
            case "female" -> "FEMALE";
            case "other" -> "OTHER";
            default -> "PREFER_NOT_TO_SAY";
        };
    }
}
