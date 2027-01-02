package com.mathvisionkids.api.classroom;

import com.mathvisionkids.api.user.UserResponse;
import lombok.Data;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

@Data
public class ClassroomResponse {
    private UUID classId;
    private String name;
    private Integer gradeLevel;
    private String academicYear;
    private String description;
    private String joinCode;
    private boolean joinCodeEnabled;
    private boolean archived;
    private Instant createdAt;
    private Instant archivedAt;
    private int pendingJoinRequestsCount;
    private int studentCount;
    private List<UserResponse> students;
}
