DROP POLICY IF EXISTS "Teachers update absences" ON public.absences;
CREATE POLICY "Teachers update absences" ON public.absences
FOR UPDATE TO authenticated
USING (
  teacher_id = auth.uid()
  OR has_role(auth.uid(), 'admin'::app_role)
  OR EXISTS (
    SELECT 1 FROM public.students s
    JOIN public.classes c ON c.id = s.class_id
    WHERE s.user_id = absences.student_id AND c.homeroom_teacher_id = auth.uid()
  )
);