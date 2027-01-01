package com.mathvisionkids.api.notification;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.security.Principal;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/teacher")
@Tag(name = "Teacher Notifications & Announcements", description = "Thông báo hệ thống, tùy chọn nhận thông báo và thông báo một chiều tới lớp")
public class TeacherNotificationController {

    private final TeacherNotificationService notificationService;

    public TeacherNotificationController(TeacherNotificationService notificationService) {
        this.notificationService = notificationService;
    }

    @GetMapping("/notifications")
    @Operation(summary = "Danh sách thông báo của giáo viên")
    public ResponseEntity<TeacherNotificationService.NotificationsFeedDto> listNotifications(Principal principal) {
        return ResponseEntity.ok(notificationService.listNotifications(principal.getName()));
    }

    @PostMapping("/notifications/{notificationId}/read")
    @Operation(summary = "Đánh dấu đã đọc một thông báo")
    public ResponseEntity<Void> markRead(Principal principal, @PathVariable UUID notificationId) {
        notificationService.markRead(principal.getName(), notificationId);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/notifications/read-all")
    @Operation(summary = "Đánh dấu đã đọc tất cả thông báo")
    public ResponseEntity<Void> markAllRead(Principal principal) {
        notificationService.markAllRead(principal.getName());
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/notifications/preferences")
    @Operation(summary = "Tùy chọn nhận thông báo của giáo viên")
    public ResponseEntity<TeacherNotificationService.PreferenceDto> getPreferences(Principal principal) {
        return ResponseEntity.ok(notificationService.getPreferences(principal.getName()));
    }

    @PutMapping("/notifications/preferences")
    @Operation(summary = "Cập nhật tùy chọn nhận thông báo")
    public ResponseEntity<TeacherNotificationService.PreferenceDto> updatePreferences(
            Principal principal,
            @RequestBody TeacherNotificationService.UpdatePreferencesRequest request) {
        return ResponseEntity.ok(notificationService.updatePreferences(principal.getName(), request));
    }

    @GetMapping("/announcements")
    @Operation(summary = "Danh sách thông báo một chiều giáo viên đã gửi tới lớp")
    public ResponseEntity<List<TeacherNotificationService.AnnouncementDto>> listAnnouncements(
            Principal principal,
            @RequestParam(required = false) UUID classId) {
        return ResponseEntity.ok(notificationService.listAnnouncements(principal.getName(), classId));
    }

    @PostMapping("/announcements")
    @Operation(summary = "Gửi thông báo một chiều tới học sinh trong lớp")
    public ResponseEntity<TeacherNotificationService.AnnouncementDto> createAnnouncement(
            Principal principal,
            @Valid @RequestBody TeacherNotificationService.CreateAnnouncementRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(notificationService.createAnnouncement(principal.getName(), request));
    }
}
