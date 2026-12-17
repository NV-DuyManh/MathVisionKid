ALTER TABLE lessons
    ADD COLUMN published_chapter_id VARCHAR(120) REFERENCES lesson_chapters(chapter_id),
    ADD COLUMN published_grade_level SMALLINT CHECK (published_grade_level BETWEEN 1 AND 5),
    ADD COLUMN published_sort_order INTEGER CHECK (published_sort_order >= 1);

-- V54 stored only one placement. Preserve the placement currently visible to students.
UPDATE lessons
SET published_chapter_id = chapter_id,
    published_grade_level = grade_level,
    published_sort_order = sort_order
WHERE published_version > 0;

ALTER TABLE lessons
    ADD CONSTRAINT lessons_published_placement_required CHECK (
        status <> 'PUBLISHED' OR (
            published_chapter_id IS NOT NULL
            AND published_grade_level IS NOT NULL
            AND published_sort_order IS NOT NULL
        )
    );

CREATE INDEX idx_lessons_published_placement
    ON lessons (published_grade_level, published_chapter_id, published_sort_order)
    WHERE status = 'PUBLISHED';
