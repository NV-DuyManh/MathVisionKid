ALTER TABLE student_profile_preferences
    ADD COLUMN use_default_avatar BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE student_profile_preferences
    ADD CONSTRAINT student_default_avatar_is_private
        CHECK (NOT use_default_avatar OR leaderboard_avatar IS NULL);
