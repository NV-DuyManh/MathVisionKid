package com.mathvisionkids.api.lesson;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@Table(name = "lesson_chapters")
@Getter
@Setter
@NoArgsConstructor
public class LessonChapter {
    @Id
    @Column(name = "chapter_id", length = 120)
    private String chapterId;

    @JdbcTypeCode(SqlTypes.SMALLINT)
    @Column(name = "grade_level", nullable = false)
    private Integer gradeLevel;

    @Column(nullable = false, length = 200)
    private String title;

    @Column(nullable = false, length = 32)
    private String icon = "number";

    @Column(name = "sort_order", nullable = false)
    private Integer sortOrder;
}
