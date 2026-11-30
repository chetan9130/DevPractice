import { NextRequest, NextResponse } from 'next/server';
import { getAuthUser } from '@/server/auth';
import {
  computeRemainingSeconds,
  getAllowedCapabilities,
  sessionRepository,
} from '@/server/repositories/session.repository';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getAuthUser();
  if (!user) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }

  const { id } = await context.params;
  const session = await sessionRepository.findByIdForUser(id, user.id);
  if (!session) {
    return NextResponse.json({ error: 'Session not found.' }, { status: 404 });
  }

  const remainingSeconds = computeRemainingSeconds(session);
  if (session.status === 'active' && remainingSeconds === 0) {
    const expired = await sessionRepository.endSession(id, user.id, 'expired');
    if (expired) {
      return NextResponse.json({
        session: {
          ...expired,
          remainingSeconds: 0,
          capabilities: getAllowedCapabilities(expired.policyMode),
        },
      });
    }
  }

  return NextResponse.json({
    session: {
      ...session,
      remainingSeconds,
      capabilities: getAllowedCapabilities(session.policyMode),
    },
  });
}

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getAuthUser();
  if (!user) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }

  const { id } = await context.params;
  const ended = await sessionRepository.endSession(id, user.id, 'ended');
  if (!ended) {
    return NextResponse.json({ error: 'Session not found.' }, { status: 404 });
  }

  return NextResponse.json({
    session: {
      ...ended,
      remainingSeconds: 0,
      capabilities: getAllowedCapabilities(ended.policyMode),
    },
  });
}
