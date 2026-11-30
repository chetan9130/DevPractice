/**
 * Validated runtime environment configuration.
 * Centralizes server & public env access with safe defaults where permitted.
 */
export const env = {
  nodeEnv: process.env.NODE_ENV ?? 'development',
  sandboxRunnerUrl: process.env.SANDBOX_RUNNER_URL ?? '',
  sandboxRunnerToken: process.env.SANDBOX_RUNNER_TOKEN ?? '',
  pistonApiUrl: process.env.PISTON_API_URL ?? 'https://emkc.org/api/v2/piston/execute',
  aiServiceUrl: process.env.AI_SERVICE_URL ?? 'http://localhost:8000',
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL ?? '',
  supabaseAnonKey:
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    '',
  supabaseServiceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY ?? '',
} as const;
