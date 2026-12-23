-- Teacher Web Days 2-5 full features: class join codes & join requests, private teacher notes,
-- submission review workflow extensions (optimistic lock version, retake reason, undo window),
-- extended assignments & targets, teacher quizzes & student attempts, lesson favorites & collections,
-- one-way class announcements, notifications, and notification preferences.

ALTER TABLE classrooms
    ADD COLUMN IF NOT EXISTS join_code VARCHAR(16) NULL,
    ADD COLUMN IF NOT EXISTS join_code_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS description TEXT NULL,
    ADD COLUMN IF NOT EXISTS archived_at TIMESTAMP WITH TIME ZONE NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_classrooms_join_code
    ON classrooms (join_code)
    WHERE join_code IS NOT NULL;

CREATE TABLE IF NOT EXISTS classroom_join_requests (
    request_id UUID PRIMARY KEY,
    class_id UUID NOT NULL REFERENCES classrooms(class_id) ON DELETE CASCADE,
    student_id UUID NOT NULL REFERENCES students(student_id) ON DELETE CASCADE,
    status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    note TEXT NULL,
    reviewed_by UUID NULL REFERENCES users(user_id),
    reviewed_at TIMESTAMP WITH TIME ZONE NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_join_requests_class_status
    ON classroom_join_requests (class_id, status, created_at);
CREATE INDEX IF NOT EXISTS idx_join_requests_student_class
    ON classroom_join_requests (student_id, class_id);

CREATE TABLE IF NOT EXISTS teacher_student_notes (
    note_id UUID PRIMARY KEY,
    teacher_id UUID NOT NULL REFERENCES teachers(teacher_id) ON DELETE CASCADE,
    student_id UUID NOT NULL REFERENCES students(student_id) ON DELETE CASCADE,
    class_id UUID NULL REFERENCES classrooms(class_id) ON DELETE SET NULL,
    content TEXT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_teacher_student_notes_lookup
    ON teacher_student_notes (teacher_id, student_id, created_at DESC);

ALTER TABLE submissions
    ADD COLUMN IF NOT EXISTS version BIGINT NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS teacher_comment TEXT NULL,
    ADD COLUMN IF NOT EXISTS retake_reason TEXT NULL,
    ADD COLUMN IF NOT EXISTS previous_status VARCHAR(50) NULL,
    ADD COLUMN IF NOT EXISTS undo_expires_at TIMESTAMP WITH TIME ZONE NULL;

ALTER TABLE assignments
    ADD COLUMN IF NOT EXISTS description TEXT NULL,
    ADD COLUMN IF NOT EXISTS due_at TIMESTAMP WITH TIME ZONE NULL,
    ADD COLUMN IF NOT EXISTS scheduled_at TIMESTAMP WITH TIME ZONE NULL,
    ADD COLUMN IF NOT EXISTS closed_at TIMESTAMP WITH TIME ZONE NULL,
    ADD COLUMN IF NOT EXISTS max_attempts INTEGER NOT NULL DEFAULT 3,
    ADD COLUMN IF NOT EXISTS hints_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS difficulty VARCHAR(20) NULL,
    ADD COLUMN IF NOT EXISTS target_mode VARCHAR(20) NOT NULL DEFAULT 'ALL_CLASS',
    ADD COLUMN IF NOT EXISTS lesson_ids_json JSONB NOT NULL DEFAULT '[]'::jsonb;

CREATE TABLE IF NOT EXISTS assignment_targets (
    target_id UUID PRIMARY KEY,
    assignment_id UUID NOT NULL REFERENCES assignments(assignment_id) ON DELETE CASCADE,
    student_id UUID NOT NULL REFERENCES students(student_id) ON DELETE CASCADE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (assignment_id, student_id)
);

CREATE TABLE IF NOT EXISTS teacher_quizzes (
    quiz_id UUID PRIMARY KEY,
    teacher_id UUID NOT NULL REFERENCES teachers(teacher_id) ON DELETE CASCADE,
    class_id UUID NULL REFERENCES classrooms(class_id) ON DELETE SET NULL,
    title VARCHAR(255) NOT NULL,
    description TEXT NULL,
    grade_level SMALLINT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'DRAFT',
    time_limit_minutes INTEGER NULL,
    shuffle_questions BOOLEAN NOT NULL DEFAULT FALSE,
    hints_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    due_at TIMESTAMP WITH TIME ZONE NULL,
    opened_at TIMESTAMP WITH TIME ZONE NULL,
    closed_at TIMESTAMP WITH TIME ZONE NULL,
    deleted_at TIMESTAMP WITH TIME ZONE NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_teacher_quizzes_teacher_status
    ON teacher_quizzes (teacher_id, status, deleted_at);
CREATE INDEX IF NOT EXISTS idx_teacher_quizzes_class_status
    ON teacher_quizzes (class_id, status, deleted_at);

CREATE TABLE IF NOT EXISTS teacher_quiz_questions (
    question_id UUID PRIMARY KEY,
    quiz_id UUID NOT NULL REFERENCES teacher_quizzes(quiz_id) ON DELETE CASCADE,
    sort_order INTEGER NOT NULL DEFAULT 0,
    question_type VARCHAR(20) NOT NULL DEFAULT 'NUMERIC',
    operation_type VARCHAR(30) NULL,
    difficulty VARCHAR(20) NULL,
    prompt TEXT NOT NULL,
    operand_a INTEGER NULL,
    operand_b INTEGER NULL,
    operator_symbol VARCHAR(8) NULL,
    choices_json JSONB NULL,
    correct_answer VARCHAR(128) NOT NULL,
    hint TEXT NULL,
    explanation TEXT NULL,
    points INTEGER NOT NULL DEFAULT 1,
    lesson_id VARCHAR(160) NULL REFERENCES lessons(lesson_id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_teacher_quiz_questions_quiz
    ON teacher_quiz_questions (quiz_id, sort_order);

CREATE TABLE IF NOT EXISTS teacher_quiz_attempts (
    attempt_id UUID PRIMARY KEY,
    quiz_id UUID NOT NULL REFERENCES teacher_quizzes(quiz_id) ON DELETE CASCADE,
    student_id UUID NOT NULL REFERENCES students(student_id) ON DELETE CASCADE,
    answers_json JSONB NOT NULL,
    correct_count INTEGER NOT NULL DEFAULT 0,
    total_questions INTEGER NOT NULL DEFAULT 0,
    score INTEGER NOT NULL DEFAULT 0,
    max_score INTEGER NOT NULL DEFAULT 0,
    started_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    submitted_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_teacher_quiz_attempts_quiz_student
    ON teacher_quiz_attempts (quiz_id, student_id, submitted_at DESC);

CREATE TABLE IF NOT EXISTS teacher_lesson_favorites (
    favorite_id UUID PRIMARY KEY,
    teacher_id UUID NOT NULL REFERENCES teachers(teacher_id) ON DELETE CASCADE,
    lesson_id VARCHAR(160) NOT NULL REFERENCES lessons(lesson_id) ON DELETE CASCADE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (teacher_id, lesson_id)
);

CREATE TABLE IF NOT EXISTS teacher_lesson_collections (
    collection_id UUID PRIMARY KEY,
    teacher_id UUID NOT NULL REFERENCES teachers(teacher_id) ON DELETE CASCADE,
    name VARCHAR(120) NOT NULL,
    description TEXT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS teacher_lesson_collection_items (
    item_id UUID PRIMARY KEY,
    collection_id UUID NOT NULL REFERENCES teacher_lesson_collections(collection_id) ON DELETE CASCADE,
    lesson_id VARCHAR(160) NOT NULL REFERENCES lessons(lesson_id) ON DELETE CASCADE,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (collection_id, lesson_id)
);

CREATE TABLE IF NOT EXISTS teacher_announcements (
    announcement_id UUID PRIMARY KEY,
    teacher_id UUID NOT NULL REFERENCES teachers(teacher_id) ON DELETE CASCADE,
    class_id UUID NOT NULL REFERENCES classrooms(class_id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    content TEXT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_teacher_announcements_class_created
    ON teacher_announcements (class_id, created_at DESC);

CREATE TABLE IF NOT EXISTS teacher_notifications (
    notification_id UUID PRIMARY KEY,
    teacher_id UUID NOT NULL REFERENCES teachers(teacher_id) ON DELETE CASCADE,
    type VARCHAR(40) NOT NULL,
    title VARCHAR(255) NOT NULL,
    body TEXT NOT NULL,
    link_path VARCHAR(255) NULL,
    reference_id UUID NULL,
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_teacher_notifications_teacher_read
    ON teacher_notifications (teacher_id, is_read, created_at DESC);

CREATE TABLE IF NOT EXISTS teacher_preferences (
    teacher_id UUID PRIMARY KEY REFERENCES teachers(teacher_id) ON DELETE CASCADE,
    notify_pending_review BOOLEAN NOT NULL DEFAULT TRUE,
    notify_retake_or_complaint BOOLEAN NOT NULL DEFAULT TRUE,
    notify_late_submission BOOLEAN NOT NULL DEFAULT TRUE,
    notify_quiz_ended BOOLEAN NOT NULL DEFAULT TRUE,
    notify_early_warning BOOLEAN NOT NULL DEFAULT TRUE,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);
