-- DevPractice PostgreSQL / Supabase Schema
-- Run this once in your Supabase SQL Editor (https://supabase.com/dashboard -> SQL Editor)

create extension if not exists "pgcrypto";

-- 1. User Profiles & Credentials
create table if not exists public.profiles (
  id text primary key,
  email text unique not null,
  name text not null,
  avatar_url text,
  role text not null default 'learner' check (role in ('learner', 'instructor', 'org_admin')),
  provider text not null default 'email',
  password_salt text,
  password_hash text,
  onboarded boolean not null default false,
  goal text check (goal in ('debugging', 'fullstack', 'interview')),
  experience_level text check (experience_level in ('beginner', 'intermediate', 'advanced')),
  preferred_language text check (preferred_language in ('javascript', 'python', 'java', 'cpp')),
  token_balance integer not null default 15000,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Challenge Progress
create table if not exists public.challenge_progress (
  id uuid primary key default gen_random_uuid(),
  user_email text not null references public.profiles(email) on delete cascade,
  challenge_id text not null,
  completed boolean not null default false,
  score integer not null default 0 check (score >= 0 and score <= 100),
  updated_at timestamptz not null default now(),
  unique (user_email, challenge_id)
);

-- 3. Code Execution Submissions
create table if not exists public.submissions (
  id uuid primary key default gen_random_uuid(),
  user_email text not null references public.profiles(email) on delete cascade,
  challenge_id text,
  language text not null,
  code text not null,
  exit_code integer not null default 0,
  passed_tests integer not null default 0,
  total_tests integer not null default 0,
  score integer not null default 0 check (score >= 0 and score <= 100),
  execution_time_ms integer not null default 0,
  runner text not null default 'cloudflare-sandbox',
  created_at timestamptz not null default now()
);

-- 4. Policy-Controlled AI Audit Logs
create table if not exists public.ai_audit_logs (
  id uuid primary key default gen_random_uuid(),
  user_email text not null references public.profiles(email) on delete cascade,
  policy_mode text not null check (policy_mode in ('learning', 'guided', 'strict')),
  action_type text not null default 'custom',
  query text not null,
  blocked_solution boolean not null default false,
  tokens_used integer not null default 0,
  created_at timestamptz not null default now()
);

-- Indexes
create index if not exists idx_challenge_progress_email on public.challenge_progress(user_email);
create index if not exists idx_submissions_email_created on public.submissions(user_email, created_at desc);
create index if not exists idx_ai_audit_logs_email_created on public.ai_audit_logs(user_email, created_at desc);

-- Enable Row-Level Security (server routes use SUPABASE_SERVICE_ROLE_KEY which bypasses RLS safely after NextAuth session verification)
alter table public.profiles enable row level security;
alter table public.challenge_progress enable row level security;
alter table public.submissions enable row level security;
alter table public.ai_audit_logs enable row level security;
