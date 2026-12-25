package com.mathvisionkids.api.exam;

import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

@Configuration
public class ExamWebMvcConfig implements WebMvcConfigurer {
    private final ExamTutorLockInterceptor tutorLockInterceptor;

    public ExamWebMvcConfig(ExamTutorLockInterceptor tutorLockInterceptor) {
        this.tutorLockInterceptor = tutorLockInterceptor;
    }

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(tutorLockInterceptor)
                .addPathPatterns("/api/v1/student/tutor/**");
    }
}
