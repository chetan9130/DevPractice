import { NextRequest, NextResponse } from 'next/server';
import { getAuthUser } from '@/server/auth';
import { requestAIHint } from '@/server/clients/ai.client';
import {
  computeRemainingSeconds,
  sessionRepository,
} from '@/server/repositories/session.repository';
import { AIPolicyMode } from '@/types/ide';

export async function POST(req: NextRequest) {
  const user = await getAuthUser();
  if (!user) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  let effectivePolicyMode: AIPolicyMode =
    body.policyMode === 'strict' || body.policyMode === 'learning' ? body.policyMode : 'guided';
  let problemSlug = typeof body.problemSlug === 'string' ? body.problemSlug : 'unknown';

  // Server-enforced assessment session policy (cannot be overridden by client payload)
  const sessionId = typeof body.sessionId === 'string' ? body.sessionId.trim() : '';
  let sessionQuotaRemaining: number | undefined;

  if (sessionId) {
    const session = await sessionRepository.findByIdForUser(sessionId, user.id);
    if (!session) {
      return NextResponse.json({ error: 'Assessment session not found.' }, { status: 404 });
    }
    if (session.status !== 'active' || computeRemainingSeconds(session) === 0) {
      await sessionRepository.endSession(session.id, user.id, 'expired');
      return NextResponse.json(
        { error: 'Assessment session has expired. AI assistance is locked.' },
        { status: 403 }
      );
    }
    if (session.aiRequestsUsed >= session.aiRequestLimit) {
      return NextResponse.json(
        { error: `AI request quota reached (${session.aiRequestLimit}/${session.aiRequestLimit}).` },
        { status: 429 }
      );
    }

    effectivePolicyMode = session.policyMode;
    problemSlug = session.problemSlug;
    const updated = await sessionRepository.incrementAiUsage(session.id, user.id);
    sessionQuotaRemaining = updated
      ? Math.max(0, updated.aiRequestLimit - updated.aiRequestsUsed)
      : 0;
  }

  const response = await requestAIHint({
    problemSlug,
    code: typeof body.code === 'string' ? body.code.slice(0, 12_000) : '',
    policyMode: effectivePolicyMode,
    question: typeof body.question === 'string' ? body.question.slice(0, 1000) : undefined,
  });

  return NextResponse.json({
    ...response,
    policyEnforcedServerSide: Boolean(sessionId),
    sessionQuotaRemaining,
  });
}
