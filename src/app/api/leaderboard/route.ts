import { NextResponse } from 'next/server';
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
    return NextResponse.json({ entries: [] });
  }

  const [profilesRes, progressRes] = await Promise.all([
    supabase.from('profiles').select('email, name, goal, token_balance').limit(100),
    supabase.from('challenge_progress').select('user_email, completed, score').eq('completed', true),
  ]);

  if (profilesRes.error || !profilesRes.data) {
    return NextResponse.json({ entries: [] });
  }

  const solvedByEmail = new Map<string, { solved: number; points: number }>();
  for (const row of progressRes.data || []) {
    const cur = solvedByEmail.get(row.user_email) || { solved: 0, points: 0 };
    cur.solved += 1;
    cur.points += Number(row.score || 0);
    solvedByEmail.set(row.user_email, cur);
  }

  const currentEmail = session.user.email.toLowerCase();

  const entries = profilesRes.data
    .map((p) => {
      const stats = solvedByEmail.get(p.email) || { solved: 0, points: 0 };
      return {
        name: p.name,
        track: p.goal || 'general',
        solved: stats.solved,
        points: stats.points,
        isUser: p.email.toLowerCase() === currentEmail,
      };
    })
    .sort((a, b) => b.points - a.points || b.solved - a.solved)
    .map((entry, idx) => ({
      rank: idx + 1,
      ...entry,
    }));

  return NextResponse.json({ entries });
}
