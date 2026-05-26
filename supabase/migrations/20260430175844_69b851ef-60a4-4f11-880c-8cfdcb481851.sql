-- Idempotent FK addition via DO blocks
DO $$
DECLARE r record;
  fks text[][] := ARRAY[
    ['grades','student_id','profiles','id','CASCADE'],
    ['grades','teacher_id','profiles','id','CASCADE'],
    ['grades','subject_id','subjects','id','CASCADE'],
    ['grades','lesson_id','lessons','id','SET NULL'],
    ['absences','student_id','profiles','id','CASCADE'],
    ['absences','teacher_id','profiles','id','SET NULL'],
    ['absences','subject_id','subjects','id','SET NULL'],
    ['absences','lesson_id','lessons','id','SET NULL'],
    ['remarks','student_id','profiles','id','CASCADE'],
    ['remarks','teacher_id','profiles','id','CASCADE'],
    ['remarks','subject_id','subjects','id','SET NULL'],
    ['remarks','lesson_id','lessons','id','SET NULL'],
    ['students','user_id','profiles','id','CASCADE'],
    ['students','parent_id','profiles','id','SET NULL'],
    ['students','class_id','classes','id','SET NULL'],
    ['schedule','class_id','classes','id','CASCADE'],
    ['schedule','subject_id','subjects','id','CASCADE'],
    ['schedule','teacher_id','profiles','id','CASCADE'],
    ['lessons','teacher_id','profiles','id','CASCADE'],
    ['lessons','class_id','classes','id','CASCADE'],
    ['lessons','subject_id','subjects','id','CASCADE'],
    ['lessons','schedule_id','schedule','id','SET NULL'],
    ['homework','teacher_id','profiles','id','CASCADE'],
    ['homework','class_id','classes','id','CASCADE'],
    ['homework','subject_id','subjects','id','CASCADE'],
    ['homework_submissions','homework_id','homework','id','CASCADE'],
    ['homework_submissions','student_id','profiles','id','CASCADE'],
    ['messages','sender_id','profiles','id','CASCADE'],
    ['messages','recipient_id','profiles','id','CASCADE'],
    ['teacher_subjects','teacher_id','profiles','id','CASCADE'],
    ['teacher_subjects','class_id','classes','id','CASCADE'],
    ['teacher_subjects','subject_id','subjects','id','CASCADE'],
    ['classes','homeroom_teacher_id','profiles','id','SET NULL']
  ];
  fk text[];
  cname text;
BEGIN
  FOREACH fk SLICE 1 IN ARRAY fks LOOP
    cname := fk[1] || '_' || fk[2] || '_fkey';
    IF NOT EXISTS (
      SELECT 1 FROM information_schema.table_constraints
      WHERE table_schema='public' AND table_name=fk[1] AND constraint_name=cname AND constraint_type='FOREIGN KEY'
    ) THEN
      EXECUTE format('ALTER TABLE public.%I ADD CONSTRAINT %I FOREIGN KEY (%I) REFERENCES public.%I(%I) ON DELETE %s',
        fk[1], cname, fk[2], fk[3], fk[4], fk[5]);
    END IF;
  END LOOP;
END $$;

-- Auto-create students at signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _role app_role;
BEGIN
  INSERT INTO public.profiles (id, email, first_name, last_name)
  VALUES (NEW.id, NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'first_name', ''),
    COALESCE(NEW.raw_user_meta_data->>'last_name', ''));
  _role := COALESCE((NEW.raw_user_meta_data->>'role')::app_role, 'student');
  INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, _role);
  IF _role = 'student' THEN
    INSERT INTO public.students (user_id) VALUES (NEW.id) ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END; $$;

-- Backfill students
CREATE UNIQUE INDEX IF NOT EXISTS students_user_id_uniq ON public.students(user_id);
INSERT INTO public.students (user_id)
SELECT ur.user_id FROM public.user_roles ur
LEFT JOIN public.students s ON s.user_id = ur.user_id
WHERE ur.role = 'student' AND s.id IS NULL
ON CONFLICT DO NOTHING;

-- Indices
CREATE INDEX IF NOT EXISTS idx_grades_student   ON public.grades(student_id);
CREATE INDEX IF NOT EXISTS idx_grades_lesson    ON public.grades(lesson_id);
CREATE INDEX IF NOT EXISTS idx_absences_student ON public.absences(student_id);
CREATE INDEX IF NOT EXISTS idx_lessons_teacher_date ON public.lessons(teacher_id, date);
CREATE INDEX IF NOT EXISTS idx_schedule_teacher ON public.schedule(teacher_id);
CREATE INDEX IF NOT EXISTS idx_schedule_class   ON public.schedule(class_id);