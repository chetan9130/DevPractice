-- Phase 0 & 1: Immutable Challenge Versions & Protected Author Artifacts (Blueprint Sections 5, 8, 10)

CREATE TABLE IF NOT EXISTS public.challenge_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  problem_id UUID NOT NULL REFERENCES public.problems(id) ON DELETE CASCADE,
  version INTEGER NOT NULL CHECK (version >= 1),
  manifest JSONB NOT NULL,
  detected_stack JSONB NOT NULL DEFAULT '[]'::jsonb,
  starter_files JSONB NOT NULL DEFAULT '[]'::jsonb,
  public_tests JSONB NOT NULL DEFAULT '[]'::jsonb,
  private_tests JSONB NOT NULL DEFAULT '[]'::jsonb,
  reference_patch TEXT,
  source_type TEXT NOT NULL DEFAULT 'manual' CHECK (source_type IN ('manual', 'zip', 'github')),
  source_ref TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (problem_id, version)
);

CREATE INDEX IF NOT EXISTS idx_challenge_versions_problem_active
  ON public.challenge_versions (problem_id, is_active, version DESC);

-- Strictly restrict challenge_versions (contains private_tests & reference_patch) to admins only
ALTER TABLE public.challenge_versions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins can manage challenge versions" ON public.challenge_versions;
CREATE POLICY "Admins can manage challenge versions"
  ON public.challenge_versions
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
