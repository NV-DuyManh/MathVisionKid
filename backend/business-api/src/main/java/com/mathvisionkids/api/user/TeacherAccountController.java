package com.mathvisionkids.api.user;

import com.mathvisionkids.api.audit.AuditEvent;
import com.mathvisionkids.api.audit.AuditEventRepository;
import com.mathvisionkids.api.classroom.ClassroomRepository;
import com.mathvisionkids.api.common.ApiException;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Data;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.security.Principal;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/teacher/me")
public class TeacherAccountController {

    private final TeacherRepository teacherRepository;
    private final ClassroomRepository classroomRepository;
    private final AuditEventRepository auditEventRepository;
    private final PasswordEncoder passwordEncoder;

    public TeacherAccountController(TeacherRepository teacherRepository,
                                    ClassroomRepository classroomRepository,
                                    AuditEventRepository auditEventRepository,
                                    PasswordEncoder passwordEncoder) {
        this.teacherRepository = teacherRepository;
        this.classroomRepository = classroomRepository;
        this.auditEventRepository = auditEventRepository;
        this.passwordEncoder = passwordEncoder;
    }

    @GetMapping
    @Transactional(readOnly = true)
    public ResponseEntity<TeacherMeResponse> getProfile(Principal principal) {
        Teacher teacher = teacherRepository.findByEmail(principal.getName())
                .orElseThrow(() -> new ApiException("NOT_FOUND", "Không tìm thấy hồ sơ giáo viên.", HttpStatus.NOT_FOUND));

        long classesCount = classroomRepository.countByTeacher_IdAndArchivedFalse(teacher.getId());
        TeacherMeResponse response = new TeacherMeResponse();
        response.setUserId(teacher.getId());
        response.setEmail(teacher.getEmail());
        response.setDisplayName(teacher.getDisplayName());
        response.setRole(teacher.getRole());
        response.setActive(teacher.getActive());
        response.setMustChangePassword(teacher.isMustChangePassword());
        response.setAssignedClassesCount(Math.toIntExact(classesCount));
        response.setCreatedAt(teacher.getCreatedAt());
        response.setUpdatedAt(teacher.getUpdatedAt());
        return ResponseEntity.ok(response);
    }

    @PostMapping("/change-password")
    @Transactional
    public ResponseEntity<Map<String, String>> changePassword(
            Principal principal,
            @Valid @RequestBody ChangePasswordRequest request) {
        Teacher teacher = teacherRepository.findByEmail(principal.getName())
                .orElseThrow(() -> new ApiException("NOT_FOUND", "Không tìm thấy hồ sơ giáo viên.", HttpStatus.NOT_FOUND));

        if (!passwordEncoder.matches(request.getCurrentPassword(), teacher.getPasswordHash())) {
            throw new ApiException("INVALID_CURRENT_PASSWORD", "Mật khẩu hiện tại chưa đúng.", HttpStatus.BAD_REQUEST);
        }
        if (request.getCurrentPassword().equals(request.getNewPassword())) {
            throw new ApiException("PASSWORD_UNCHANGED", "Mật khẩu mới phải khác mật khẩu hiện tại.", HttpStatus.BAD_REQUEST);
        }

        teacher.setPasswordHash(passwordEncoder.encode(request.getNewPassword()));
        teacher.setMustChangePassword(false);
        teacher.setFailedLoginAttempts(0);
        teacher.setLockedUntil(null);
        teacherRepository.save(teacher);

        AuditEvent event = new AuditEvent();
        event.setUser(teacher);
        event.setEventType("TEACHER_PASSWORD_CHANGED");
        event.setMetadata(Map.of("teacherId", teacher.getId().toString()));
        auditEventRepository.save(event);

        return ResponseEntity.ok(Map.of("message", "Đã cập nhật mật khẩu thành công."));
    }

    @Data
    public static class TeacherMeResponse {
        private UUID userId;
        private String email;
        private String displayName;
        private String role;
        private Boolean active;
        private boolean mustChangePassword;
        private int assignedClassesCount;
        private Instant createdAt;
        private Instant updatedAt;
    }

    @Data
    public static class ChangePasswordRequest {
        @NotBlank(message = "Vui lòng nhập mật khẩu hiện tại.")
        private String currentPassword;

        @NotBlank(message = "Vui lòng nhập mật khẩu mới.")
        @Size(min = 6, max = 128, message = "Mật khẩu mới cần từ 6 đến 128 ký tự.")
        private String newPassword;
    }
}
