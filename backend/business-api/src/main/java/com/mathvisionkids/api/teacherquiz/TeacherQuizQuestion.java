package com.mathvisionkids.api.teacherquiz;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.util.List;
import java.util.UUID;

@Entity
@Table(name = "teacher_quiz_questions")
@Getter
@Setter
@NoArgsConstructor
public class TeacherQuizQuestion {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    @Column(name = "question_id")
    private UUID questionId;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "quiz_id", nullable = false)
    private TeacherQuiz quiz;

    @Column(name = "sort_order", nullable = false)
    private Integer sortOrder = 0;

    @Column(name = "question_type", nullable = false, length = 20)
    private String questionType = "NUMERIC";

    @Column(name = "operation_type", length = 30)
    private String operationType;

    @Column(length = 20)
    private String difficulty;

    @Column(nullable = false, columnDefinition = "TEXT")
    private String prompt;

    @Column(name = "operand_a")
    private Integer operandA;

    @Column(name = "operand_b")
    private Integer operandB;

    @Column(name = "operator_symbol", length = 8)
    private String operatorSymbol;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "choices_json", columnDefinition = "jsonb")
    private List<String> choices;

    @Column(name = "correct_answer", nullable = false, length = 128)
    private String correctAnswer;

    @Column(columnDefinition = "TEXT")
    private String hint;

    @Column(columnDefinition = "TEXT")
    private String explanation;

    @Column(nullable = false)
    private Integer points = 1;

    @Column(name = "lesson_id", length = 160)
    private String lessonId;
}
