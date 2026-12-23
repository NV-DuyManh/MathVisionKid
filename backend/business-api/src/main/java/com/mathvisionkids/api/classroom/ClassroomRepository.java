package com.mathvisionkids.api.classroom;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ClassroomRepository extends JpaRepository<Classroom, UUID>, JpaSpecificationExecutor<Classroom> {
    List<Classroom> findByTeacher_Id(UUID teacherId);
    List<Classroom> findByTeacher_IdOrderByCreatedAtDesc(UUID teacherId);
    List<Classroom> findByTeacher_IdAndArchivedOrderByCreatedAtDesc(UUID teacherId, boolean archived);
    Optional<Classroom> findByJoinCodeIgnoreCase(String joinCode);
    boolean existsByJoinCodeIgnoreCase(String joinCode);
    List<Classroom> findByStudents_Id(UUID studentId);
    long countByTeacher_IdAndArchivedFalse(UUID teacherId);

    @Query("""
            select count(distinct s.id)
            from Classroom c
            join c.students s
            where c.teacher.id = :teacherId
              and c.archived = false
              and (:classId is null or c.classId = :classId)
            """)
    long countAssignedStudents(@Param("teacherId") UUID teacherId, @Param("classId") UUID classId);
}
