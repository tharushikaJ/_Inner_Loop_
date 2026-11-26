ALTER TABLE meetings
    DROP COLUMN IF EXISTS meeting_type,
    DROP COLUMN IF EXISTS status;

DROP TABLE IF EXISTS meeting_projects;
