-- Replace old hash-based aliases before the account next opens its profile.
WITH legacy AS (
    SELECT student_id, ROW_NUMBER() OVER (ORDER BY public_alias) AS allocation_order
    FROM student_profile_preferences
    WHERE public_alias ~ '^Sao [0-9a-f]{12}$'
), available AS (
    SELECT 'Sao Nhỏ ' || candidate.number AS public_alias,
           ROW_NUMBER() OVER (ORDER BY candidate.number) AS allocation_order
    FROM generate_series(1, (SELECT COUNT(*) FROM student_profile_preferences
                             WHERE EXISTS (SELECT 1 FROM legacy))) AS candidate(number)
    WHERE NOT EXISTS (
        SELECT 1 FROM student_profile_preferences taken
        WHERE taken.public_alias = 'Sao Nhỏ ' || candidate.number
    )
)
UPDATE student_profile_preferences AS preference
SET public_alias = available.public_alias
FROM legacy JOIN available USING (allocation_order)
WHERE preference.student_id = legacy.student_id;
