ALTER TABLE student_profile_preferences ALTER COLUMN leaderboard_visible SET DEFAULT TRUE;

-- The previous FALSE default was indistinguishable from opting out. Bring
-- existing students onto the new anonymous default once and invalidate stale settings.
UPDATE student_profile_preferences
SET leaderboard_visible = TRUE, leaderboard_name_hidden = TRUE,
    leaderboard_avatar = NULL, privacy_revision = gen_random_uuid()
WHERE NOT leaderboard_visible AND student_id IN (
    SELECT id FROM users WHERE role = 'STUDENT' AND LOWER(email) NOT LIKE '%@mathvision.local'
);
