package com.mathvisionkids.api.assignment;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface AssignmentRepository extends JpaRepository<Assignment, UUID> {
    @Query("select a from Assignment a where a.classroom.teacher.id = :teacherId")
    List<Assignment> findByAssignedTeacher(@Param("teacherId") UUID teacherId);

    List<Assignment> findByClassroom_ClassId(UUID classId);

    Optional<Assignment> findByTeacher_IdAndCreationRequestId(UUID teacherId, UUID creationRequestId);

    @Query("""
            select a.assignmentId as assignmentId, a.title as title, a.operationType as operationType,
                   c.classId as classId, c.name as className, a.createdAt as createdAt,
                   count(distinct s.submissionId) as submissionCount
            from Assignment a
            join a.classroom c
            left join Submission s on s.assignment = a
            where c.teacher.id = :teacherId
              and c.archived = false
              and a.status = 'ACTIVE'
              and (:classId is null or c.classId = :classId)
            group by a.assignmentId, a.title, a.operationType, c.classId, c.name, a.createdAt
            order by a.createdAt desc
            """)
    List<OpenAssignmentProjection> findOpenAssignmentsForDashboard(
            @Param("teacherId") UUID teacherId,
            @Param("classId") UUID classId);

    interface OpenAssignmentProjection {
        UUID getAssignmentId();
        String getTitle();
        String getOperationType();
        UUID getClassId();
        String getClassName();
        java.time.Instant getCreatedAt();
        long getSubmissionCount();
    }
}
