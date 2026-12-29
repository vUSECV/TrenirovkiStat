CREATE TABLE workout_history_backups (
    owner_id VARCHAR(100) PRIMARY KEY,
    revision BIGINT NOT NULL CHECK (revision > 0),
    workouts TEXT NOT NULL
);
