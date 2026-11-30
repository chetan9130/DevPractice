-- Server-enforced Assessment Sessions & Immutable AI Policies (Blueprint Sections 6, 12, 13)

CREATE TABLE IF NOT EXISTS public.assessment_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  problem_slug TEXT NOT NULL,
  policy_mode TEXT NOT NULL CHECK (policy_mode IN ('learning', 'guided', 'strict')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'submitted', 'expired', 'ended')),
  duration_minutes INTEGER NOT NULL DEFAULT 45 CHECK (duration_minutes > 0 AND duration_minutes <= 240),
  ai_requests_used INTEGER NOT NULL DEFAULT 0,
  ai_request_limit INTEGER NOT NULL DEFAULT 20,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL,
  ended_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_assessment_sessions_user ON public.assessment_sessions(user_id, started_at DESC);

ALTER TABLE public.assessment_sessions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own assessment sessions" ON public.assessment_sessions;
CREATE POLICY "Users can view own assessment sessions"
  ON public.assessment_sessions FOR SELECT
  USING (auth.uid() = user_id);
