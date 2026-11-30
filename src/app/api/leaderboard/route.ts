import { NextResponse } from 'next/server';
import { getAuthUser } from '@/server/auth';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';

export async function GET() {
  const user = await getAuthUser();
  if (!user) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }

  try {
    const admin = createSupabaseAdminClient();
    const [profilesRes, subsRes] = await Promise.all([
      admin.from('profiles').select('id, name, goal').limit(100),
      admin.from('submissions').select('user_id, problem_id, status, score').eq('status', 'passed'),
    ]);

    if (profilesRes.error || !profilesRes.data) {
      return NextResponse.json({ entries: [] });
    }

    const statsByUser = new Map<string, { solvedProblems: Set<string>; points: number }>();
    for (const row of subsRes.data || []) {
      const cur = statsByUser.get(row.user_id) || { solvedProblems: new Set<string>(), points: 0 };
      if (!cur.solvedProblems.has(row.problem_id)) {
        cur.solvedProblems.add(row.problem_id);
        cur.points += Number(row.score || 100);
      }
      statsByUser.set(row.user_id, cur);
    }

    const entries = profilesRes.data
      .map((p) => {
        const st = statsByUser.get(p.id);
        return {
          name: p.name,
          track: p.goal || 'general',
          solved: st ? st.solvedProblems.size : 0,
          points: st ? st.points : 0,
          isUser: p.id === user.id,
        };
      })
      .sort((a, b) => b.points - a.points || b.solved - a.solved)
      .map((entry, idx) => ({
        rank: idx + 1,
        ...entry,
      }));

    return NextResponse.json({ entries });
  } catch {
    return NextResponse.json({ entries: [] });
  }
}
