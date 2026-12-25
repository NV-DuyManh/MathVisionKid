package com.mathvisionkids.api.exam;

import com.mathvisionkids.api.user.StudentRepository;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.HandlerInterceptor;

import java.time.Instant;

/**
 * Enforces server-side Tutor / Snap-and-Ask lock when a student has an active timed exam attempt
 * whose teacher enabled lockTutorDuringWork=true and workEndsAt has not elapsed yet.
 */
@Component
public class ExamTutorLockInterceptor implements HandlerInterceptor {
    private final StudentRepository studentRepository;
    private final TimedAttemptRepository timedAttemptRepository;

    public ExamTutorLockInterceptor(StudentRepository studentRepository, TimedAttemptRepository timedAttemptRepository) {
        this.studentRepository = studentRepository;
        this.timedAttemptRepository = timedAttemptRepository;
    }

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) throws Exception {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated() || auth.getName() == null) {
            return true;
        }
        var studentOpt = studentRepository.findByEmail(auth.getName());
        if (studentOpt.isEmpty()) {
            return true;
        }
        if (timedAttemptRepository.hasActiveTutorLock(studentOpt.get().getId(), Instant.now())) {
            response.setStatus(423);
            response.setContentType("application/json;charset=UTF-8");
            response.getWriter().write("{\"error\":{\"code\":\"TUTOR_LOCKED_DURING_EXAM\",\"message\":\"Chụp hỏi bài và Trợ lý AI tạm khóa trong thời gian làm bài có giờ. Em vẫn có thể chụp vở để nộp bài kiểm tra.\",\"requestId\":null,\"details\":null}}");
            return false;
        }
        return true;
    }
}
