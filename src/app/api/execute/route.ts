import { NextRequest, NextResponse } from 'next/server';
import { getAuthUser } from '@/server/auth';
import { validateExecutionPayload } from '@/lib/validation/execution';
import { runCodeAndTests } from '@/server/services/submission.service';

const rateLimitMap = new Map<string, { count: number; resetAt: number }>();
const RATE_LIMIT_MAX = 30;
const RATE_LIMIT_WINDOW_MS = 60_000;

function checkRateLimit(key: string): boolean {
  const now = Date.now();
  const entry = rateLimitMap.get(key);
  if (!entry || now > entry.resetAt) {
    rateLimitMap.set(key, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return true;
  }
  entry.count++;
  return entry.count <= RATE_LIMIT_MAX;
}

export async function POST(req: NextRequest) {
  try {
    const user = await getAuthUser();
    if (!user) {
      return NextResponse.json(
        { error: 'Authentication required. Please sign in to execute code.' },
        { status: 401 }
      );
    }

    if (!checkRateLimit(user.id)) {
      return NextResponse.json(
        { error: 'Rate limit exceeded. Please wait before submitting again.' },
        { status: 429 }
      );
    }

    const parsed = validateExecutionPayload(await req.json());
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const result = await runCodeAndTests(parsed.data);
    return NextResponse.json(result);
  } catch (error: any) {
    return NextResponse.json(
      {
        stdout: '',
        stderr: error?.message || 'Server error during execution dispatch.',
        exitCode: 1,
        executionTimeMs: 0,
      },
      { status: 500 }
    );
  }
}
