-- ============================================
-- 1. FOREIGN KEYS (idempotent)
-- ============================================
DO $$
BEGIN
  -- students
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'students_user_id_fkey') THEN
    ALTER TABLE public.students ADD CONSTRAINT students_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'students_parent_id_fkey') THEN
    ALTER TABLE public.students ADD CONSTRAINT students_parent_id_fkey FOREIGN KEY (parent_id) REFERENCES public.profiles(id) ON DELETE SET NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'students_class_id_fkey') THEN
    ALTER TABLE public.students ADD CONSTRAINT students_class_id_fkey FOREIGN KEY (class_id) REFERENCES public.classes(id) ON DELETE SET NULL;
  END IF;

  -- classes
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'classes_homeroom_teacher_id_fkey') THEN
    ALTER TABLE public.classes ADD CONSTRAINT classes_homeroom_teacher_id_fkey FOREIGN KEY (homeroom_teacher_id) REFERENCES public.profiles(id) ON DELETE SET NULL;
  END IF;

  -- teacher_subjects
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'teacher_subjects_teacher_id_fkey') THEN
    ALTER TABLE public.teacher_subjects ADD CONSTRAINT teacher_subjects_teacher_id_fkey FOREIGN KEY (teacher_id) REFERENCES public.profiles(id) ON DELETE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'teacher_subjects_subject_id_fkey') THEN
    ALTER TABLE public.teacher_subjects ADD CONSTRAINT teacher_subjects_subject_id_fkey FOREIGN KEY (subject_id) REFERENCES public.subjects(id) ON DELETE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'teacher_subjects_class_id_fkey') THEN
    ALTER TABLE public.teacher_subjects ADD CONSTRAINT teacher_subjects_class_id_fkey FOREIGN KEY (class_id) REFERENCES public.classes(id) ON DELETE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'teacher_subjects_unique') THEN
    ALTER TABLE public.teacher_subjects ADD CONSTRAINT teacher_subjects_unique UNIQUE (teacher_id, subject_id, class_id);
  END IF;

  -- grades
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'grades_student_id_fkey') THEN
    ALTER TABLE public.grades ADD CONSTRAINT grades_student_id_fkey FOREIGN KEY (student_id) REFERENCES public.profiles(id) ON DELETE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'grades_teacher_id_fkey') THEN
    ALTER TABLE public.grades ADD CONSTRAINT grades_teacher_id_fkey FOREIGN KEY (teacher_id) REFERENCES public.profiles(id) ON DELETE SET NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'grades_subject_id_fkey') THEN
    ALTER TABLE public.grades ADD CONSTRAINT grades_subject_id_fkey FOREIGN KEY (subject_id) REFERENCES public.subjects(id) ON DELETE CASCADE;
  END IF;

  -- absences
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'absences_student_id_fkey') THEN
    ALTER TABLE public.absences ADD CONSTRAINT absences_student_id_fkey FOREIGN KEY (student_id) REFERENCES public.profiles(id) ON DELETE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'absences_teacher_id_fkey') THEN
    ALTER TABLE public.absences ADD CONSTRAINT absences_teacher_id_fkey FOREIGN KEY (teacher_id) REFERENCES public.profiles(id) ON DELETE SET NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'absences_subject_id_fkey') THEN
    ALTER TABLE public.absences ADD CONSTRAINT absences_subject_id_fkey FOREIGN KEY (subject_id) REFERENCES public.subjects(id) ON DELETE SET NULL;
  END IF;

  -- homework
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'homework_teacher_id_fkey') THEN
    ALTER TABLE public.homework ADD CONSTRAINT homework_teacher_id_fkey FOREIGN KEY (teacher_id) REFERENCES public.profiles(id) ON DELETE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'homework_subject_id_fkey') THEN
    ALTER TABLE public.homework ADD CONSTRAINT homework_subject_id_fkey FOREIGN KEY (subject_id) REFERENCES public.subjects(id) ON DELETE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'homework_class_id_fkey') THEN
    ALTER TABLE public.homework ADD CONSTRAINT homework_class_id_fkey FOREIGN KEY (class_id) REFERENCES public.classes(id) ON DELETE CASCADE;
  END IF;

  -- homework_submissions
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'homework_submissions_homework_id_fkey') THEN
    ALTER TABLE public.homework_submissions ADD CONSTRAINT homework_submissions_homework_id_fkey FOREIGN KEY (homework_id) REFERENCES public.homework(id) ON DELETE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'homework_submissions_student_id_fkey') THEN
    ALTER TABLE public.homework_submissions ADD CONSTRAINT homework_submissions_student_id_fkey FOREIGN KEY (student_id) REFERENCES public.profiles(id) ON DELETE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'homework_submissions_unique') THEN
    ALTER TABLE public.homework_submissions ADD CONSTRAINT homework_submissions_unique UNIQUE (homework_id, student_id);
  END IF;

  -- schedule
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'schedule_class_id_fkey') THEN
    ALTER TABLE public.schedule ADD CONSTRAINT schedule_class_id_fkey FOREIGN KEY (class_id) REFERENCES public.classes(id) ON DELETE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'schedule_subject_id_fkey') THEN
    ALTER TABLE public.schedule ADD CONSTRAINT schedule_subject_id_fkey FOREIGN KEY (subject_id) REFERENCES public.subjects(id) ON DELETE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'schedule_teacher_id_fkey') THEN
    ALTER TABLE public.schedule ADD CONSTRAINT schedule_teacher_id_fkey FOREIGN KEY (teacher_id) REFERENCES public.profiles(id) ON DELETE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'schedule_unique') THEN
    ALTER TABLE public.schedule ADD CONSTRAINT schedule_unique UNIQUE (class_id, day_of_week, period);
  END IF;

  -- messages
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'messages_sender_id_fkey') THEN
    ALTER TABLE public.messages ADD CONSTRAINT messages_sender_id_fkey FOREIGN KEY (sender_id) REFERENCES public.profiles(id) ON DELETE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'messages_recipient_id_fkey') THEN
    ALTER TABLE public.messages ADD CONSTRAINT messages_recipient_id_fkey FOREIGN KEY (recipient_id) REFERENCES public.profiles(id) ON DELETE CASCADE;
  END IF;
END $$;

-- ============================================
-- 2. LESSONS
-- ============================================
CREATE TABLE IF NOT EXISTS public.lessons (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  teacher_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  class_id UUID NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  subject_id UUID NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
  schedule_id UUID REFERENCES public.schedule(id) ON DELETE SET NULL,
  date DATE NOT NULL DEFAULT CURRENT_DATE,
  period INTEGER NOT NULL,
  topic TEXT NOT NULL,
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'held',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (class_id, subject_id, date, period)
);
ALTER TABLE public.lessons ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Read lessons" ON public.lessons;
CREATE POLICY "Read lessons" ON public.lessons FOR SELECT TO authenticated
USING (
  teacher_id = auth.uid()
  OR has_role(auth.uid(), 'admin'::app_role)
  OR EXISTS (SELECT 1 FROM public.students s WHERE s.user_id = auth.uid() AND s.class_id = lessons.class_id)
  OR EXISTS (SELECT 1 FROM public.students s WHERE s.parent_id = auth.uid() AND s.class_id = lessons.class_id)
);

DROP POLICY IF EXISTS "Teachers insert own lessons" ON public.lessons;
CREATE POLICY "Teachers insert own lessons" ON public.lessons FOR INSERT TO authenticated
WITH CHECK (teacher_id = auth.uid() AND (has_role(auth.uid(), 'teacher'::app_role) OR has_role(auth.uid(), 'admin'::app_role)));

DROP POLICY IF EXISTS "Teachers update own lessons" ON public.lessons;
CREATE POLICY "Teachers update own lessons" ON public.lessons FOR UPDATE TO authenticated
USING (teacher_id = auth.uid() OR has_role(auth.uid(), 'admin'::app_role));

DROP POLICY IF EXISTS "Teachers delete own lessons" ON public.lessons;
CREATE POLICY "Teachers delete own lessons" ON public.lessons FOR DELETE TO authenticated
USING (teacher_id = auth.uid() OR has_role(auth.uid(), 'admin'::app_role));

DROP TRIGGER IF EXISTS lessons_updated_at ON public.lessons;
CREATE TRIGGER lessons_updated_at BEFORE UPDATE ON public.lessons
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================
-- 3. REMARKS
-- ============================================
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'remark_type') THEN
    CREATE TYPE public.remark_type AS ENUM ('praise', 'warning');
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.remarks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  teacher_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  subject_id UUID REFERENCES public.subjects(id) ON DELETE SET NULL,
  lesson_id UUID REFERENCES public.lessons(id) ON DELETE SET NULL,
  remark_type public.remark_type NOT NULL DEFAULT 'praise',
  text TEXT NOT NULL,
  date DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.remarks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Read remarks" ON public.remarks;
CREATE POLICY "Read remarks" ON public.remarks FOR SELECT TO authenticated
USING (
  student_id = auth.uid()
  OR is_parent_of(auth.uid(), student_id)
  OR teacher_id = auth.uid()
  OR teacher_teaches_student(auth.uid(), student_id)
  OR has_role(auth.uid(), 'admin'::app_role)
);

DROP POLICY IF EXISTS "Teachers insert remarks" ON public.remarks;
CREATE POLICY "Teachers insert remarks" ON public.remarks FOR INSERT TO authenticated
WITH CHECK (teacher_id = auth.uid() AND (has_role(auth.uid(), 'teacher'::app_role) OR has_role(auth.uid(), 'admin'::app_role)));

DROP POLICY IF EXISTS "Teachers update own remarks" ON public.remarks;
CREATE POLICY "Teachers update own remarks" ON public.remarks FOR UPDATE TO authenticated
USING (teacher_id = auth.uid() OR has_role(auth.uid(), 'admin'::app_role));

DROP POLICY IF EXISTS "Teachers delete own remarks" ON public.remarks;
CREATE POLICY "Teachers delete own remarks" ON public.remarks FOR DELETE TO authenticated
USING (teacher_id = auth.uid() OR has_role(auth.uid(), 'admin'::app_role));

-- ============================================
-- 4. TERMS
-- ============================================
CREATE TABLE IF NOT EXISTS public.terms (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  school_year TEXT NOT NULL DEFAULT '2025/2026',
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.terms ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Everyone reads terms" ON public.terms;
CREATE POLICY "Everyone reads terms" ON public.terms FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "Admins manage terms" ON public.terms;
CREATE POLICY "Admins manage terms" ON public.terms FOR ALL TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role)) WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

-- ============================================
-- 5. HOLIDAYS
-- ============================================
CREATE TABLE IF NOT EXISTS public.holidays (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.holidays ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Everyone reads holidays" ON public.holidays;
CREATE POLICY "Everyone reads holidays" ON public.holidays FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "Admins manage holidays" ON public.holidays;
CREATE POLICY "Admins manage holidays" ON public.holidays FOR ALL TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role)) WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

-- ============================================
-- 6. lesson_id към grades & absences
-- ============================================
ALTER TABLE public.grades ADD COLUMN IF NOT EXISTS lesson_id UUID REFERENCES public.lessons(id) ON DELETE SET NULL;
ALTER TABLE public.absences ADD COLUMN IF NOT EXISTS lesson_id UUID REFERENCES public.lessons(id) ON DELETE SET NULL;

-- ============================================
-- 7. Индекси
-- ============================================
CREATE INDEX IF NOT EXISTS idx_grades_student ON public.grades(student_id);
CREATE INDEX IF NOT EXISTS idx_grades_subject ON public.grades(subject_id);
CREATE INDEX IF NOT EXISTS idx_absences_student ON public.absences(student_id);
CREATE INDEX IF NOT EXISTS idx_remarks_student ON public.remarks(student_id);
CREATE INDEX IF NOT EXISTS idx_lessons_teacher_date ON public.lessons(teacher_id, date);
CREATE INDEX IF NOT EXISTS idx_schedule_class ON public.schedule(class_id);
CREATE INDEX IF NOT EXISTS idx_students_class ON public.students(class_id);
CREATE INDEX IF NOT EXISTS idx_students_parent ON public.students(parent_id);
CREATE INDEX IF NOT EXISTS idx_messages_recipient ON public.messages(recipient_id);
CREATE INDEX IF NOT EXISTS idx_teacher_subjects_teacher ON public.teacher_subjects(teacher_id);