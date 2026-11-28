import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { getSupabaseAdmin } from '@/lib/supabase/server';

const ALLOWED_GOALS = ['debugging', 'fullstack', 'interview'];
const ALLOWED_LEVELS = ['beginner', 'intermediate', 'advanced'];
const ALLOWED_LANGS = ['javascript', 'python', 'java', 'cpp'];

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return NextResponse.json({ persisted: false, profile: null });
  }

  const email = session.user.email.toLowerCase();
  const { data, error } = await supabase
    .from('profiles')
    .select(
      'id, email, name, avatar_url, role, provider, onboarded, goal, experience_level, preferred_language, token_balance, created_at'
    )
    .eq('email', email)
    .maybeSingle();

  if (error) {
    return NextResponse.json({ persisted: false, profile: null });
  }

  return NextResponse.json({ persisted: true, profile: data });
}

export async function PATCH(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }

  let body: {
    goal?: string;
    experienceLevel?: string;
    preferredLanguage?: string;
    onboarded?: boolean;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  if (body.goal && !ALLOWED_GOALS.includes(body.goal)) {
    return NextResponse.json({ error: 'Invalid goal.' }, { status: 400 });
  }
  if (body.experienceLevel && !ALLOWED_LEVELS.includes(body.experienceLevel)) {
    return NextResponse.json({ error: 'Invalid experience level.' }, { status: 400 });
  }
  if (body.preferredLanguage && !ALLOWED_LANGS.includes(body.preferredLanguage)) {
    return NextResponse.json({ error: 'Invalid preferred language.' }, { status: 400 });
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return NextResponse.json({ persisted: false, updated: true });
  }

  const email = session.user.email.toLowerCase();
  const userId = (session.user as { id?: string }).id || `usr_${Date.now()}`;

  const { error } = await supabase.from('profiles').upsert(
    {
      id: userId,
      email,
      name: session.user.name || email.split('@')[0],
      onboarded: body.onboarded ?? true,
      goal: body.goal ?? null,
      experience_level: body.experienceLevel ?? null,
      preferred_language: body.preferredLanguage ?? null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'email' }
  );

  if (error) {
    return NextResponse.json({ persisted: false, updated: true });
  }

  return NextResponse.json({ persisted: true, updated: true });
}
