CREATE TABLE IF NOT EXISTS students (
  id SERIAL PRIMARY KEY,
  first_name VARCHAR(100) NOT NULL,
  last_name VARCHAR(100) NOT NULL,
  email VARCHAR(255),
  phone VARCHAR(50),
  language VARCHAR(100) NOT NULL DEFAULT 'English',
  course VARCHAR(150) NOT NULL DEFAULT 'Defensive Driving',
  username VARCHAR(150) NOT NULL UNIQUE,
  password TEXT NOT NULL,
  status VARCHAR(50) NOT NULL DEFAULT 'Active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS students_email_unique
  ON students (LOWER(email))
  WHERE email IS NOT NULL AND email <> '';

CREATE TABLE IF NOT EXISTS classes (
  id SERIAL PRIMARY KEY,
  class_name VARCHAR(255) NOT NULL,
  course_type VARCHAR(150) NOT NULL DEFAULT 'Defensive Driving',
  instructor VARCHAR(255) NOT NULL,
  meeting_link TEXT,
  video_provider VARCHAR(50) NOT NULL DEFAULT 'jitsi',
  room_name VARCHAR(255),
  join_mode VARCHAR(50) NOT NULL DEFAULT 'embedded',
  join_open_time TIMESTAMPTZ,
  start_time TIMESTAMP NOT NULL,
  end_time TIMESTAMP,
  language VARCHAR(100) NOT NULL DEFAULT 'English',
  status VARCHAR(50) NOT NULL DEFAULT 'Scheduled',
  series_id VARCHAR(150),
  series_name VARCHAR(255),
  recurrence_days TEXT,
  series_start_date DATE,
  series_end_date DATE,
  series_start_time TIME,
  series_end_time TIME,
  session_number INTEGER,
  session_count INTEGER
);

ALTER TABLE classes
  ADD COLUMN IF NOT EXISTS video_provider VARCHAR(50) NOT NULL DEFAULT 'jitsi';

ALTER TABLE classes
  ADD COLUMN IF NOT EXISTS room_name VARCHAR(255);

ALTER TABLE classes
  ADD COLUMN IF NOT EXISTS join_mode VARCHAR(50) NOT NULL DEFAULT 'embedded';

ALTER TABLE classes
  ADD COLUMN IF NOT EXISTS join_open_time TIMESTAMPTZ;

ALTER TABLE classes ADD COLUMN IF NOT EXISTS series_id VARCHAR(150);
ALTER TABLE classes ADD COLUMN IF NOT EXISTS series_name VARCHAR(255);
ALTER TABLE classes ADD COLUMN IF NOT EXISTS recurrence_days TEXT;
ALTER TABLE classes ADD COLUMN IF NOT EXISTS series_start_date DATE;
ALTER TABLE classes ADD COLUMN IF NOT EXISTS series_end_date DATE;
ALTER TABLE classes ADD COLUMN IF NOT EXISTS series_start_time TIME;
ALTER TABLE classes ADD COLUMN IF NOT EXISTS series_end_time TIME;
ALTER TABLE classes ADD COLUMN IF NOT EXISTS session_number INTEGER;
ALTER TABLE classes ADD COLUMN IF NOT EXISTS session_count INTEGER;

CREATE INDEX IF NOT EXISTS classes_series_id_idx ON classes (series_id);

CREATE TABLE IF NOT EXISTS student_assignments (
  id SERIAL PRIMARY KEY,
  student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  class_id INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  status VARCHAR(50) NOT NULL DEFAULT 'Not Started',
  completion_date DATE,
  UNIQUE (student_id, class_id)
);

ALTER TABLE student_assignments
  ADD COLUMN IF NOT EXISTS status VARCHAR(50) NOT NULL DEFAULT 'Not Started';

ALTER TABLE student_assignments
  ADD COLUMN IF NOT EXISTS completion_date DATE;

CREATE INDEX IF NOT EXISTS student_assignments_student_id_idx
  ON student_assignments (student_id);

CREATE INDEX IF NOT EXISTS student_assignments_class_id_idx
  ON student_assignments (class_id);

CREATE TABLE IF NOT EXISTS attendance (
  id SERIAL PRIMARY KEY,
  assignment_id INTEGER NOT NULL UNIQUE REFERENCES student_assignments(id) ON DELETE CASCADE,
  student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  class_id INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  check_in_time TIMESTAMPTZ,
  attendance_status VARCHAR(50) NOT NULL DEFAULT 'Not checked in',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (student_id, class_id)
);

CREATE INDEX IF NOT EXISTS attendance_class_id_idx ON attendance (class_id);

CREATE TABLE IF NOT EXISTS staff_accounts (
  id SERIAL PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  email VARCHAR(255) NOT NULL UNIQUE,
  role VARCHAR(50) NOT NULL,
  username VARCHAR(150) NOT NULL UNIQUE,
  password TEXT NOT NULL
);
