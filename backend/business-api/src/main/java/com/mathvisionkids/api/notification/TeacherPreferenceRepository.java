package com.mathvisionkids.api.notification;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.UUID;

public interface TeacherPreferenceRepository extends JpaRepository<TeacherPreference, UUID> {
}
