-- Seed buggy problems for local development and testing
INSERT INTO public.problems (slug, title, description, language, difficulty, mode, is_published)
VALUES
  (
    'jwt-auth-challenge',
    'Broken JWT Verification Middleware',
    'Fix the JWT token verification bug causing valid users to receive 401 Unauthorized responses.',
    'javascript',
    'Medium',
    'debugging',
    TRUE
  ),
  (
    'python-race-condition',
    'Flash Sale Inventory Race Condition',
    'Resolve concurrent checkout overselling using atomic locking in Python.',
    'python',
    'Hard',
    'debugging',
    TRUE
  )
ON CONFLICT (slug) DO NOTHING;
