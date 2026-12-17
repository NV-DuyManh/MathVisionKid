CREATE TABLE IF NOT EXISTS lesson_chapters (
    chapter_id VARCHAR(120) PRIMARY KEY,
    grade_level SMALLINT NOT NULL CHECK (grade_level BETWEEN 1 AND 5),
    title VARCHAR(200) NOT NULL,
    icon VARCHAR(32) NOT NULL DEFAULT 'number',
    sort_order INTEGER NOT NULL CHECK (sort_order >= 1)
);

CREATE INDEX IF NOT EXISTS idx_lesson_chapters_grade_order
    ON lesson_chapters (grade_level, sort_order);

CREATE TABLE IF NOT EXISTS lessons (
    lesson_id VARCHAR(160) PRIMARY KEY,
    chapter_id VARCHAR(120) NOT NULL REFERENCES lesson_chapters(chapter_id),
    grade_level SMALLINT NOT NULL CHECK (grade_level BETWEEN 1 AND 5),
    sort_order INTEGER NOT NULL CHECK (sort_order >= 1),
    status VARCHAR(20) NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'PUBLISHED', 'HIDDEN')),
    has_draft_changes BOOLEAN NOT NULL DEFAULT FALSE,
    draft_revision BIGINT NOT NULL DEFAULT 1,
    published_version INTEGER NOT NULL DEFAULT 0,
    last_publish_operation_id UUID NULL,
    draft_title VARCHAR(255) NOT NULL,
    draft_explanation TEXT NOT NULL DEFAULT '',
    draft_examples_json TEXT NOT NULL DEFAULT '[]',
    draft_practice_json TEXT NOT NULL DEFAULT '[]',
    published_title VARCHAR(255) NULL,
    published_explanation TEXT NULL,
    published_examples_json TEXT NULL,
    published_practice_json TEXT NULL,
    created_by UUID NULL,
    updated_by UUID NULL,
    published_by UUID NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    published_at TIMESTAMP WITH TIME ZONE NULL
);

CREATE INDEX IF NOT EXISTS idx_lessons_grade_chapter_order
    ON lessons (grade_level, chapter_id, sort_order);

CREATE INDEX IF NOT EXISTS idx_lessons_status_grade
    ON lessons (status, grade_level);
