-- Curriculum topics: planned topics per class+subject for the school year
CREATE TABLE IF NOT EXISTS public.curriculum_topics (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  class_id UUID NOT NULL,
  subject_id UUID NOT NULL,
  school_year TEXT NOT NULL DEFAULT '2025/2026',
  order_no INTEGER NOT NULL DEFAULT 1,
  title TEXT NOT NULL,
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_curriculum_topics_class_subject
  ON public.curriculum_topics (class_id, subject_id, order_no);

ALTER TABLE public.curriculum_topics ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Read curriculum topics" ON public.curriculum_topics;
CREATE POLICY "Read curriculum topics" ON public.curriculum_topics
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "Admins manage curriculum topics" ON public.curriculum_topics;
CREATE POLICY "Admins manage curriculum topics" ON public.curriculum_topics
  FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

DROP TRIGGER IF EXISTS trg_curriculum_topics_updated_at ON public.curriculum_topics;
CREATE TRIGGER trg_curriculum_topics_updated_at
  BEFORE UPDATE ON public.curriculum_topics
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Link lessons to a curriculum topic (optional — teacher may also use free text)
ALTER TABLE public.lessons
  ADD COLUMN IF NOT EXISTS topic_id UUID;

CREATE INDEX IF NOT EXISTS idx_lessons_topic_id ON public.lessons (topic_id);