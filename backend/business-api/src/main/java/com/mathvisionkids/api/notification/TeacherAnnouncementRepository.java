package com.mathvisionkids.api.notification;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface TeacherAnnouncementRepository extends JpaRepository<TeacherAnnouncement, UUID> {
    List<TeacherAnnouncement> findByTeacher_IdOrderByCreatedAtDesc(UUID teacherId);
    List<TeacherAnnouncement> findByClassroom_ClassIdOrderByCreatedAtDesc(UUID classId);
    List<TeacherAnnouncement> findByClassroom_ClassIdInOrderByCreatedAtDesc(List<UUID> classIds);
}
