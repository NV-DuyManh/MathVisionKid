package com.mathvisionkids.api.notification;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.UUID;

public interface TeacherNotificationRepository extends JpaRepository<TeacherNotification, UUID> {
    List<TeacherNotification> findByTeacherIdOrderByCreatedAtDesc(UUID teacherId);
    long countByTeacherIdAndReadFalse(UUID teacherId);

    @Modifying
    @Query("update TeacherNotification n set n.read = true where n.teacherId = :teacherId and n.read = false")
    int markAllRead(@Param("teacherId") UUID teacherId);
}
