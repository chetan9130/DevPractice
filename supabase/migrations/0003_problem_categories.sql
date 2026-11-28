-- Step 3: Extend problems for categories, tags, instructions, AI toggle, user_progress, and admin RLS

DO $$ BEGIN
  CREATE TYPE public.problem_category AS ENUM (
    'web-development',
    'full-stack',
    'ai',
    'machine-learning'
  );
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE public.problems
  ADD COLUMN IF NOT EXISTS category public.problem_category NOT NULL DEFAULT 'web-development',
  ADD COLUMN IF NOT EXISTS tags TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS instructions TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS ai_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE INDEX IF NOT EXISTS idx_problems_published_category_difficulty
  ON public.problems (is_published, category, difficulty);

-- Admin RLS policies on problems (instructor, org_admin, platform_admin)
DROP POLICY IF EXISTS "Admins can manage all problems" ON public.problems;
CREATE POLICY "Admins can manage all problems" ON public.problems
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid()
        AND role IN ('instructor', 'org_admin', 'platform_admin')
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid()
        AND role IN ('instructor', 'org_admin', 'platform_admin')
    )
  );

-- Safe student-facing view excluding hidden_tests
CREATE OR REPLACE VIEW public.public_problems AS
SELECT
  id,
  slug,
  title,
  description,
  instructions,
  language,
  difficulty,
  category,
  mode,
  tags,
  initial_files,
  sample_tests,
  ai_enabled,
  is_published,
  created_at,
  updated_at
FROM public.problems
WHERE is_published = TRUE;

-- Track per-user problem status (solved / attempted / unsolved)
CREATE TABLE IF NOT EXISTS public.user_progress (
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  problem_id UUID NOT NULL REFERENCES public.problems(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'unsolved' CHECK (status IN ('solved', 'attempted', 'unsolved')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, problem_id)
);

ALTER TABLE public.user_progress ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own progress" ON public.user_progress;
CREATE POLICY "Users can view own progress" ON public.user_progress
  FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can upsert own progress" ON public.user_progress;
CREATE POLICY "Users can upsert own progress" ON public.user_progress
  FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own progress" ON public.user_progress;
CREATE POLICY "Users can update own progress" ON public.user_progress
  FOR UPDATE USING (auth.uid() = user_id);
