import { NextRequest, NextResponse } from 'next/server';
import { getAuthUser } from '@/server/auth';
import {
  computeRemainingSeconds,
  getAllowedCapabilities,
  sessionRepository,
} from '@/server/repositories/session.repository';
import { AIPolicyMode } from '@/types/ide';

const ALLOWED_POLICIES: AIPolicyMode[] = ['learning', 'guided', 'strict'];

export async function GET() {
  const user = await getAuthUser();
  if (!user) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }

  const sessions = await sessionRepository.listByUser(user.id);
  return NextResponse.json({
    sessions: sessions.map((s) => ({
      ...s,
      remainingSeconds: computeRemainingSeconds(s),
      capabilities: getAllowedCapabilities(s.policyMode),
    })),
  });
}

export async function POST(req: NextRequest) {
  const user = await getAuthUser();
  if (!user) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }

  let body: { problemSlug?: string; policyMode?: string; durationMinutes?: number };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const problemSlug = (body.problemSlug || '').trim().slice(0, 120);
  if (!problemSlug) {
    return NextResponse.json({ error: 'problemSlug is required.' }, { status: 400 });
  }

  const policyMode: AIPolicyMode = ALLOWED_POLICIES.includes(body.policyMode as AIPolicyMode)
    ? (body.policyMode as AIPolicyMode)
    : 'guided';

  const durationMinutes = Math.min(240, Math.max(5, Number(body.durationMinutes || 45)));

  const session = await sessionRepository.create({
    userId: user.id,
    problemSlug,
    policyMode,
    durationMinutes,
  });

  return NextResponse.json(
    {
      session: {
        ...session,
        remainingSeconds: computeRemainingSeconds(session),
        capabilities: getAllowedCapabilities(session.policyMode),
      },
    },
    { status: 201 }
  );
}
