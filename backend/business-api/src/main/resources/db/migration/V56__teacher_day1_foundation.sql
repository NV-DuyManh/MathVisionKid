-- Teacher Web Day 1 foundation: account security, first-login password change, classroom archival flag, and dashboard query index.
-- Reuses existing users, teachers, and classrooms tables.

ALTER TABLE users
    ADD COLUMN IF NOT EXISTS must_change_password BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS failed_login_attempts INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS locked_until TIMESTAMP WITH TIME ZONE NULL;

ALTER TABLE classrooms
    ADD COLUMN IF NOT EXISTS archived BOOLEAN NOT NULL DEFAULT FALSE;

CREATE INDEX IF NOT EXISTS idx_submissions_assignment_created
    ON submissions (assignment_id, created_at);
CREATE INDEX IF NOT EXISTS idx_classrooms_teacher_archived
    ON classrooms (teacher_id, archived);
CREATE INDEX IF NOT EXISTS idx_assignments_classroom_status
    ON assignments (class_id, status);
