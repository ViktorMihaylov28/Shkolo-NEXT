
-- ============ ENUMS ============
CREATE TYPE public.app_role AS ENUM ('admin', 'teacher', 'parent', 'student');
CREATE TYPE public.grade_type AS ENUM ('control', 'exam', 'homework', 'oral', 'project');
CREATE TYPE public.absence_type AS ENUM ('excused', 'unexcused', 'late');
CREATE TYPE public.submission_status AS ENUM ('pending', 'submitted', 'graded');

-- ============ PROFILES ============
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  first_name TEXT NOT NULL DEFAULT '',
  last_name TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL,
  avatar_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- ============ USER ROLES ============
CREATE TABLE public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role app_role NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

-- Security definer function for role checks (avoids RLS recursion)
CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role app_role)
RETURNS BOOLEAN
LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
$$;

CREATE OR REPLACE FUNCTION public.get_user_roles(_user_id UUID)
RETURNS SETOF app_role
LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT role FROM public.user_roles WHERE user_id = _user_id
$$;

-- ============ CLASSES ============
CREATE TABLE public.classes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  school_year TEXT NOT NULL DEFAULT '2025/2026',
  homeroom_teacher_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.classes ENABLE ROW LEVEL SECURITY;

-- ============ SUBJECTS ============
CREATE TABLE public.subjects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  code TEXT,
  color TEXT NOT NULL DEFAULT '#3b82f6',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.subjects ENABLE ROW LEVEL SECURITY;

-- ============ STUDENTS ============
CREATE TABLE public.students (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  class_id UUID REFERENCES public.classes(id) ON DELETE SET NULL,
  parent_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  student_number TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.students ENABLE ROW LEVEL SECURITY;
CREATE INDEX idx_students_class ON public.students(class_id);
CREATE INDEX idx_students_parent ON public.students(parent_id);

-- ============ TEACHER SUBJECTS ============
CREATE TABLE public.teacher_subjects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  teacher_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  subject_id UUID NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
  class_id UUID NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  UNIQUE (teacher_id, subject_id, class_id)
);
ALTER TABLE public.teacher_subjects ENABLE ROW LEVEL SECURITY;

-- Helper: is this teacher assigned to teach this student?
CREATE OR REPLACE FUNCTION public.teacher_teaches_student(_teacher UUID, _student UUID)
RETURNS BOOLEAN LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.teacher_subjects ts
    JOIN public.students s ON s.class_id = ts.class_id
    WHERE ts.teacher_id = _teacher AND s.user_id = _student
  )
$$;

-- Helper: is this user a parent of the student?
CREATE OR REPLACE FUNCTION public.is_parent_of(_parent UUID, _student UUID)
RETURNS BOOLEAN LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.students WHERE user_id = _student AND parent_id = _parent)
$$;

-- ============ GRADES ============
CREATE TABLE public.grades (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  subject_id UUID NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
  teacher_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  value NUMERIC(3,2) NOT NULL CHECK (value >= 2 AND value <= 6),
  grade_type grade_type NOT NULL DEFAULT 'oral',
  note TEXT,
  date DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.grades ENABLE ROW LEVEL SECURITY;
CREATE INDEX idx_grades_student ON public.grades(student_id);
CREATE INDEX idx_grades_subject ON public.grades(subject_id);

-- ============ ABSENCES ============
CREATE TABLE public.absences (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  subject_id UUID REFERENCES public.subjects(id) ON DELETE SET NULL,
  teacher_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  absence_type absence_type NOT NULL DEFAULT 'unexcused',
  date DATE NOT NULL DEFAULT CURRENT_DATE,
  period INTEGER,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.absences ENABLE ROW LEVEL SECURITY;
CREATE INDEX idx_absences_student ON public.absences(student_id);

-- ============ HOMEWORK ============
CREATE TABLE public.homework (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  description TEXT,
  class_id UUID NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  subject_id UUID NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
  teacher_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  due_date TIMESTAMPTZ NOT NULL,
  attachment_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.homework ENABLE ROW LEVEL SECURITY;

-- ============ HOMEWORK SUBMISSIONS ============
CREATE TABLE public.homework_submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  homework_id UUID NOT NULL REFERENCES public.homework(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  status submission_status NOT NULL DEFAULT 'pending',
  submitted_at TIMESTAMPTZ,
  attachment_url TEXT,
  grade NUMERIC(3,2),
  UNIQUE (homework_id, student_id)
);
ALTER TABLE public.homework_submissions ENABLE ROW LEVEL SECURITY;

-- ============ SCHEDULE ============
CREATE TABLE public.schedule (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id UUID NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  subject_id UUID NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
  teacher_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  day_of_week INTEGER NOT NULL CHECK (day_of_week BETWEEN 1 AND 7),
  period INTEGER NOT NULL CHECK (period BETWEEN 1 AND 10),
  room TEXT,
  start_time TIME,
  end_time TIME
);
ALTER TABLE public.schedule ENABLE ROW LEVEL SECURITY;

-- ============ MESSAGES ============
CREATE TABLE public.messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sender_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  recipient_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  subject TEXT,
  body TEXT NOT NULL,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
CREATE INDEX idx_messages_recipient ON public.messages(recipient_id);
CREATE INDEX idx_messages_sender ON public.messages(sender_id);

-- ============ TRIGGERS ============
-- Auto profile + default role on signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles (id, email, first_name, last_name)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'first_name', ''),
    COALESCE(NEW.raw_user_meta_data->>'last_name', '')
  );
  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, COALESCE((NEW.raw_user_meta_data->>'role')::app_role, 'student'));
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- updated_at trigger for profiles
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;

CREATE TRIGGER profiles_updated_at BEFORE UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============ RLS POLICIES ============

-- PROFILES: everyone authenticated can read basic profiles (needed for messaging/listings); only owner or admin updates
CREATE POLICY "Authenticated read profiles" ON public.profiles FOR SELECT TO authenticated USING (true);
CREATE POLICY "Users update own profile" ON public.profiles FOR UPDATE TO authenticated USING (auth.uid() = id);
CREATE POLICY "Admins update any profile" ON public.profiles FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'admin'));

-- USER_ROLES: user reads own; admins manage all
CREATE POLICY "Read own roles" ON public.user_roles FOR SELECT TO authenticated USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins manage roles" ON public.user_roles FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- CLASSES: everyone authenticated reads; admins manage
CREATE POLICY "Read classes" ON public.classes FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admins manage classes" ON public.classes FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- SUBJECTS: everyone reads; admins manage
CREATE POLICY "Read subjects" ON public.subjects FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admins manage subjects" ON public.subjects FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- STUDENTS: student sees self; parent sees children; teachers see students they teach; admins all
CREATE POLICY "Students read own record" ON public.students FOR SELECT TO authenticated USING (
  user_id = auth.uid()
  OR parent_id = auth.uid()
  OR public.has_role(auth.uid(), 'admin')
  OR public.has_role(auth.uid(), 'teacher')
);
CREATE POLICY "Admins manage students" ON public.students FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- TEACHER_SUBJECTS
CREATE POLICY "Read teacher subjects" ON public.teacher_subjects FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admins manage teacher subjects" ON public.teacher_subjects FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- GRADES
CREATE POLICY "Students read own grades" ON public.grades FOR SELECT TO authenticated USING (
  student_id = auth.uid()
  OR public.is_parent_of(auth.uid(), student_id)
  OR public.teacher_teaches_student(auth.uid(), student_id)
  OR public.has_role(auth.uid(), 'admin')
);
CREATE POLICY "Teachers insert grades" ON public.grades FOR INSERT TO authenticated WITH CHECK (
  teacher_id = auth.uid() AND (public.has_role(auth.uid(), 'teacher') OR public.has_role(auth.uid(), 'admin'))
);
CREATE POLICY "Teachers update own grades" ON public.grades FOR UPDATE TO authenticated USING (
  teacher_id = auth.uid() OR public.has_role(auth.uid(), 'admin')
);
CREATE POLICY "Teachers delete own grades" ON public.grades FOR DELETE TO authenticated USING (
  teacher_id = auth.uid() OR public.has_role(auth.uid(), 'admin')
);

-- ABSENCES (same pattern)
CREATE POLICY "Read absences" ON public.absences FOR SELECT TO authenticated USING (
  student_id = auth.uid()
  OR public.is_parent_of(auth.uid(), student_id)
  OR public.teacher_teaches_student(auth.uid(), student_id)
  OR public.has_role(auth.uid(), 'admin')
);
CREATE POLICY "Teachers insert absences" ON public.absences FOR INSERT TO authenticated WITH CHECK (
  public.has_role(auth.uid(), 'teacher') OR public.has_role(auth.uid(), 'admin')
);
CREATE POLICY "Teachers update absences" ON public.absences FOR UPDATE TO authenticated USING (
  teacher_id = auth.uid() OR public.has_role(auth.uid(), 'admin')
);
CREATE POLICY "Teachers delete absences" ON public.absences FOR DELETE TO authenticated USING (
  teacher_id = auth.uid() OR public.has_role(auth.uid(), 'admin')
);

-- HOMEWORK
CREATE POLICY "Read homework for class" ON public.homework FOR SELECT TO authenticated USING (
  EXISTS (SELECT 1 FROM public.students s WHERE s.user_id = auth.uid() AND s.class_id = homework.class_id)
  OR EXISTS (SELECT 1 FROM public.students s WHERE s.parent_id = auth.uid() AND s.class_id = homework.class_id)
  OR teacher_id = auth.uid()
  OR public.has_role(auth.uid(), 'admin')
);
CREATE POLICY "Teachers manage homework" ON public.homework FOR ALL TO authenticated USING (
  teacher_id = auth.uid() OR public.has_role(auth.uid(), 'admin')
) WITH CHECK (
  teacher_id = auth.uid() OR public.has_role(auth.uid(), 'admin')
);

-- HOMEWORK SUBMISSIONS
CREATE POLICY "Read submissions" ON public.homework_submissions FOR SELECT TO authenticated USING (
  student_id = auth.uid()
  OR public.is_parent_of(auth.uid(), student_id)
  OR EXISTS (SELECT 1 FROM public.homework h WHERE h.id = homework_id AND h.teacher_id = auth.uid())
  OR public.has_role(auth.uid(), 'admin')
);
CREATE POLICY "Students upsert own submission" ON public.homework_submissions FOR INSERT TO authenticated WITH CHECK (student_id = auth.uid());
CREATE POLICY "Students update own submission" ON public.homework_submissions FOR UPDATE TO authenticated USING (
  student_id = auth.uid()
  OR EXISTS (SELECT 1 FROM public.homework h WHERE h.id = homework_id AND h.teacher_id = auth.uid())
  OR public.has_role(auth.uid(), 'admin')
);

-- SCHEDULE
CREATE POLICY "Read schedule" ON public.schedule FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admins manage schedule" ON public.schedule FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- MESSAGES
CREATE POLICY "Read own messages" ON public.messages FOR SELECT TO authenticated USING (sender_id = auth.uid() OR recipient_id = auth.uid());
CREATE POLICY "Send messages" ON public.messages FOR INSERT TO authenticated WITH CHECK (sender_id = auth.uid());
CREATE POLICY "Update own received messages" ON public.messages FOR UPDATE TO authenticated USING (recipient_id = auth.uid());

-- Realtime for messages
ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;

-- Seed some subjects
INSERT INTO public.subjects (name, code, color) VALUES
  ('Български език и литература', 'BEL', '#3b82f6'),
  ('Математика', 'MAT', '#ef4444'),
  ('История и цивилизации', 'HIS', '#f59e0b'),
  ('География и икономика', 'GEO', '#10b981'),
  ('Биология', 'BIO', '#22c55e'),
  ('Физика и астрономия', 'PHY', '#8b5cf6'),
  ('Химия', 'CHE', '#ec4899'),
  ('Английски език', 'ENG', '#06b6d4'),
  ('Информационни технологии', 'IT', '#6366f1'),
  ('Физическо възпитание', 'PE', '#84cc16');

-- Seed a sample class
INSERT INTO public.classes (name, school_year) VALUES ('8А', '2025/2026'), ('8Б', '2025/2026'), ('9А', '2025/2026');
