ALTER TABLE student_game_runs ADD COLUMN resumed_at TIMESTAMP WITH TIME ZONE;
ALTER TABLE student_game_usage_connection ADD COLUMN closed_at TIMESTAMP WITH TIME ZONE;
