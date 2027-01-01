package com.mathvisionkids.api.classroom;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ClassroomJoinRequestRepository extends JpaRepository<ClassroomJoinRequest, UUID> {
    List<ClassroomJoinRequest> findByClassroom_ClassIdOrderByCreatedAtDesc(UUID classId);
    List<ClassroomJoinRequest> findByClassroom_ClassIdAndStatusOrderByCreatedAtDesc(UUID classId, String status);
    List<ClassroomJoinRequest> findByClassroom_Teacher_IdAndStatusOrderByCreatedAtDesc(UUID teacherId, String status);
    List<ClassroomJoinRequest> findByStudent_IdOrderByCreatedAtDesc(UUID studentId);
    Optional<ClassroomJoinRequest> findFirstByClassroom_ClassIdAndStudent_IdAndStatus(UUID classId, UUID studentId, String status);
}
