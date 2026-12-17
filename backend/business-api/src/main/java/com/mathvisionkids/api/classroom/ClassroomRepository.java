package com.mathvisionkids.api.classroom;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import java.util.List;
import java.util.UUID;

public interface ClassroomRepository extends JpaRepository<Classroom, UUID>, JpaSpecificationExecutor<Classroom> {
    List<Classroom> findByTeacher_Id(UUID teacherId);
    List<Classroom> findByStudents_Id(UUID studentId);
}
