package com.mathvisionkids.api.lesson;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface TeacherLessonCollectionItemRepository extends JpaRepository<TeacherLessonCollectionItem, UUID> {
    List<TeacherLessonCollectionItem> findByCollection_CollectionIdOrderBySortOrderAscCreatedAtAsc(UUID collectionId);
    Optional<TeacherLessonCollectionItem> findByCollection_CollectionIdAndLessonId(UUID collectionId, String lessonId);
    void deleteByCollection_CollectionIdAndLessonId(UUID collectionId, String lessonId);
}
