-- Таблица за чакащи регистрации на ученици (двустъпково регистриране)
CREATE TABLE IF NOT EXISTS pending_students (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE,
  first_name TEXT NOT NULL,
  middle_name TEXT,
  last_name TEXT NOT NULL,
  phone TEXT,
  gender TEXT,
  birth_date TEXT,
  birth_place TEXT,
  class_id UUID REFERENCES classes(id) ON DELETE SET NULL,
  education_form TEXT DEFAULT 'дневна',
  speciality TEXT,
  parent_name TEXT,
  parent_phone TEXT,
  parent_email TEXT,
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'completed', 'expired')),
  created_at TIMESTAMPTZ DEFAULT now(),
  completed_at TIMESTAMPTZ
);

-- Индекс за бързо търсене по имейл
CREATE INDEX IF NOT EXISTS idx_pending_students_email ON pending_students(email);
CREATE INDEX IF NOT EXISTS idx_pending_students_status ON pending_students(status);
