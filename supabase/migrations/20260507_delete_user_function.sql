-- Функция за пълно изтриване на потребител (вкл. от auth.users)
-- Изпълнява се с правата на postgres (SECURITY DEFINER)
CREATE OR REPLACE FUNCTION public.delete_user_full(user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Изтриване на данни за ученик
  DELETE FROM grades WHERE student_id = user_id;
  DELETE FROM absences WHERE student_id = user_id;
  DELETE FROM remarks WHERE student_id = user_id;
  DELETE FROM homework WHERE student_id = user_id;
  DELETE FROM students WHERE user_id = user_id;

  -- Изтриване на данни за учител
  DELETE FROM schedule WHERE teacher_id = user_id;
  DELETE FROM lessons WHERE teacher_id = user_id;

  -- Изтриване на роли и профил
  DELETE FROM user_roles WHERE user_id = user_id;
  DELETE FROM profiles WHERE id = user_id;

  -- Изтриване на auth потребителя
  DELETE FROM auth.users WHERE id = user_id;
END;
$$;
