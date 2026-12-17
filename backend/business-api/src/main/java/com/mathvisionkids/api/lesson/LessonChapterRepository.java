package com.mathvisionkids.api.lesson;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface LessonChapterRepository extends JpaRepository<LessonChapter, String> {
    List<LessonChapter> findByGradeLevelOrderBySortOrderAsc(Integer gradeLevel);
    List<LessonChapter> findAllByOrderByGradeLevelAscSortOrderAsc();
}
