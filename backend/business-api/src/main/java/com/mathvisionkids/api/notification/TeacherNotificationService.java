package com.mathvisionkids.api.notification;

import com.mathvisionkids.api.audit.AuditEvent;
import com.mathvisionkids.api.audit.AuditEventRepository;
import com.mathvisionkids.api.classroom.Classroom;
import com.mathvisionkids.api.classroom.ClassroomRepository;
import com.mathvisionkids.api.common.ApiException;
import com.mathvisionkids.api.user.Teacher;
import com.mathvisionkids.api.user.TeacherRepository;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Data;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
public class TeacherNotificationService {

    private final TeacherRepository teacherRepository;
    private final TeacherNotificationRepository notificationRepository;
    private final TeacherPreferenceRepository preferenceRepository;
    private final TeacherAnnouncementRepository announcementRepository;
    private final ClassroomRepository classroomRepository;
    private final AuditEventRepository auditEventRepository;

    public TeacherNotificationService(TeacherRepository teacherRepository,
                                      TeacherNotificationRepository notificationRepository,
                                      TeacherPreferenceRepository preferenceRepository,
                                      TeacherAnnouncementRepository announcementRepository,
                                      ClassroomRepository classroomRepository,
                                      AuditEventRepository auditEventRepository) {
        this.teacherRepository = teacherRepository;
        this.notificationRepository = notificationRepository;
        this.preferenceRepository = preferenceRepository;
        this.announcementRepository = announcementRepository;
        this.classroomRepository = classroomRepository;
        this.auditEventRepository = auditEventRepository;
    }

    private Teacher requireTeacher(String email) {
        return teacherRepository.findByEmail(email)
                .orElseThrow(() -> new ApiException("NOT_FOUND", "Không tìm thấy giáo viên.", HttpStatus.NOT_FOUND));
    }

    @Transactional(readOnly = true)
    public NotificationsFeedDto listNotifications(String email) {
        Teacher teacher = requireTeacher(email);
        List<TeacherNotification> list = notificationRepository.findByTeacherIdOrderByCreatedAtDesc(teacher.getId());
        long unread = notificationRepository.countByTeacherIdAndReadFalse(teacher.getId());
        var res = new NotificationsFeedDto();
        res.setUnreadCount(Math.toIntExact(unread));
        res.setItems(list.stream().map(n -> {
            var dto = new NotificationDto();
            dto.setNotificationId(n.getNotificationId());
            dto.setType(n.getType());
            dto.setTitle(n.getTitle());
            dto.setBody(n.getBody());
            dto.setLinkPath(n.getLinkPath());
            dto.setReferenceId(n.getReferenceId());
            dto.setRead(n.isRead());
            dto.setCreatedAt(n.getCreatedAt());
            return dto;
        }).toList());
        return res;
    }

    @Transactional
    public void markRead(String email, UUID notificationId) {
        Teacher teacher = requireTeacher(email);
        TeacherNotification n = notificationRepository.findById(notificationId)
                .orElseThrow(() -> new ApiException("NOT_FOUND", "Không tìm thấy thông báo.", HttpStatus.NOT_FOUND));
        if (!n.getTeacherId().equals(teacher.getId())) {
            throw new ApiException("FORBIDDEN", "Bạn không có quyền cập nhật thông báo này.", HttpStatus.FORBIDDEN);
        }
        n.setRead(true);
        notificationRepository.save(n);
    }

    @Transactional
    public void markAllRead(String email) {
        Teacher teacher = requireTeacher(email);
        notificationRepository.markAllRead(teacher.getId());
    }

    @Transactional
    public PreferenceDto getPreferences(String email) {
        Teacher teacher = requireTeacher(email);
        TeacherPreference pref = preferenceRepository.findById(teacher.getId()).orElseGet(() -> {
            TeacherPreference created = new TeacherPreference();
            created.setTeacherId(teacher.getId());
            return preferenceRepository.save(created);
        });
        return toPreferenceDto(pref);
    }

    @Transactional
    public PreferenceDto updatePreferences(String email, UpdatePreferencesRequest req) {
        Teacher teacher = requireTeacher(email);
        TeacherPreference pref = preferenceRepository.findById(teacher.getId()).orElseGet(() -> {
            TeacherPreference created = new TeacherPreference();
            created.setTeacherId(teacher.getId());
            return created;
        });
        if (req.getNotifyPendingReview() != null) pref.setNotifyPendingReview(req.getNotifyPendingReview());
        if (req.getNotifyRetakeOrComplaint() != null) pref.setNotifyRetakeOrComplaint(req.getNotifyRetakeOrComplaint());
        if (req.getNotifyLateSubmission() != null) pref.setNotifyLateSubmission(req.getNotifyLateSubmission());
        if (req.getNotifyQuizEnded() != null) pref.setNotifyQuizEnded(req.getNotifyQuizEnded());
        if (req.getNotifyEarlyWarning() != null) pref.setNotifyEarlyWarning(req.getNotifyEarlyWarning());
        pref.setUpdatedAt(Instant.now());
        return toPreferenceDto(preferenceRepository.save(pref));
    }

    @Transactional(readOnly = true)
    public List<AnnouncementDto> listAnnouncements(String email, UUID classId) {
        Teacher teacher = requireTeacher(email);
        if (classId != null) {
            Classroom classroom = classroomRepository.findById(classId)
                    .orElseThrow(() -> new ApiException("NOT_FOUND", "Không tìm thấy lớp học.", HttpStatus.NOT_FOUND));
            if (!classroom.getTeacher().getId().equals(teacher.getId())) {
                throw new ApiException("FORBIDDEN", "Bạn không có quyền truy cập lớp học này.", HttpStatus.FORBIDDEN);
            }
        }
        List<TeacherAnnouncement> raw = classId != null
                ? announcementRepository.findByClassroom_ClassIdOrderByCreatedAtDesc(classId)
                : announcementRepository.findByTeacher_IdOrderByCreatedAtDesc(teacher.getId());
        return raw.stream()
                .filter(a -> a.getTeacher().getId().equals(teacher.getId()))
                .map(this::toAnnouncementDto)
                .toList();
    }

    @Transactional
    public AnnouncementDto createAnnouncement(String email, CreateAnnouncementRequest req) {
        Teacher teacher = requireTeacher(email);
        Classroom classroom = classroomRepository.findById(req.getClassId())
                .orElseThrow(() -> new ApiException("NOT_FOUND", "Không tìm thấy lớp học.", HttpStatus.NOT_FOUND));
        if (!classroom.getTeacher().getId().equals(teacher.getId())) {
            throw new ApiException("FORBIDDEN", "Bạn không có quyền gửi thông báo tới lớp học này.", HttpStatus.FORBIDDEN);
        }
        TeacherAnnouncement ann = new TeacherAnnouncement();
        ann.setTeacher(teacher);
        ann.setClassroom(classroom);
        ann.setTitle(req.getTitle().trim());
        ann.setContent(req.getContent().trim());
        TeacherAnnouncement saved = announcementRepository.save(ann);

        AuditEvent audit = new AuditEvent();
        audit.setUser(teacher);
        audit.setEventType("TEACHER_ANNOUNCEMENT_SENT");
        audit.setMetadata(Map.of(
                "announcementId", saved.getAnnouncementId().toString(),
                "classId", classroom.getClassId().toString()
        ));
        auditEventRepository.save(audit);
        return toAnnouncementDto(saved);
    }

    private AnnouncementDto toAnnouncementDto(TeacherAnnouncement a) {
        var dto = new AnnouncementDto();
        dto.setAnnouncementId(a.getAnnouncementId());
        dto.setClassId(a.getClassroom().getClassId());
        dto.setClassName(a.getClassroom().getName());
        dto.setTitle(a.getTitle());
        dto.setContent(a.getContent());
        dto.setCreatedAt(a.getCreatedAt());
        return dto;
    }

    private static PreferenceDto toPreferenceDto(TeacherPreference p) {
        var dto = new PreferenceDto();
        dto.setNotifyPendingReview(p.isNotifyPendingReview());
        dto.setNotifyRetakeOrComplaint(p.isNotifyRetakeOrComplaint());
        dto.setNotifyLateSubmission(p.isNotifyLateSubmission());
        dto.setNotifyQuizEnded(p.isNotifyQuizEnded());
        dto.setNotifyEarlyWarning(p.isNotifyEarlyWarning());
        return dto;
    }

    @Data
    public static class NotificationDto {
        private UUID notificationId;
        private String type;
        private String title;
        private String body;
        private String linkPath;
        private UUID referenceId;
        private boolean read;
        private Instant createdAt;
    }

    @Data
    public static class NotificationsFeedDto {
        private int unreadCount;
        private List<NotificationDto> items;
    }

    @Data
    public static class PreferenceDto {
        private boolean notifyPendingReview;
        private boolean notifyRetakeOrComplaint;
        private boolean notifyLateSubmission;
        private boolean notifyQuizEnded;
        private boolean notifyEarlyWarning;
    }

    @Data
    public static class UpdatePreferencesRequest {
        private Boolean notifyPendingReview;
        private Boolean notifyRetakeOrComplaint;
        private Boolean notifyLateSubmission;
        private Boolean notifyQuizEnded;
        private Boolean notifyEarlyWarning;
    }

    @Data
    public static class CreateAnnouncementRequest {
        @NotNull(message = "Vui lòng chọn lớp nhận thông báo.")
        private UUID classId;
        @NotBlank(message = "Tiêu đề thông báo là bắt buộc.")
        @Size(max = 255)
        private String title;
        @NotBlank(message = "Nội dung thông báo là bắt buộc.")
        @Size(max = 2000)
        private String content;
    }

    @Data
    public static class AnnouncementDto {
        private UUID announcementId;
        private UUID classId;
        private String className;
        private String title;
        private String content;
        private Instant createdAt;
    }
}
