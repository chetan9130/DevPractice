import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { getSupabaseAdmin } from '@/lib/supabase/server';

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return NextResponse.json({ persisted: false, progress: [], submissions: [] });
  }

  const email = session.user.email.toLowerCase();
  const [progressRes, submissionsRes] = await Promise.all([
    supabase
      .from('challenge_progress')
      .select('challenge_id, completed, score, updated_at')
      .eq('user_email', email),
    supabase
      .from('submissions')
      .select('id, challenge_id, language, exit_code, passed_tests, total_tests, score, execution_time_ms, runner, created_at')
      .eq('user_email', email)
      .order('created_at', { ascending: false })
      .limit(25),
  ]);

  return NextResponse.json({
    persisted: !progressRes.error && !submissionsRes.error,
    progress: progressRes.data || [],
    submissions: submissionsRes.data || [],
  });
}

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }

  let body: { challengeId?: string; completed?: boolean; score?: number };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const challengeId = (body.challengeId || '').trim().slice(0, 100);
  if (!challengeId) {
    return NextResponse.json({ error: 'challengeId is required.' }, { status: 400 });
  }

  const score = Math.min(100, Math.max(0, Number(body.score || 0)));
  const completed = Boolean(body.completed);

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return NextResponse.json({ persisted: false, saved: true });
  }

  const email = session.user.email.toLowerCase();
  const { error } = await supabase.from('challenge_progress').upsert(
    {
      user_email: email,
      challenge_id: challengeId,
      completed,
      score,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_email,challenge_id' }
  );

  return NextResponse.json({ persisted: !error, saved: true });
}
