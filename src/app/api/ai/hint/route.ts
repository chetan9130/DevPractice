import { NextRequest, NextResponse } from 'next/server';
import { getAuthUser } from '@/server/auth';
import { requestAIHint } from '@/server/clients/ai.client';
import { AIPolicyMode } from '@/types/ide';

export async function POST(req: NextRequest) {
  const user = await getAuthUser();
  if (!user) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }

  const body = await req.json();
  const policyMode: AIPolicyMode =
    body.policyMode === 'strict' || body.policyMode === 'learning' ? body.policyMode : 'guided';

  const response = await requestAIHint({
    problemSlug: typeof body.problemSlug === 'string' ? body.problemSlug : 'unknown',
    code: typeof body.code === 'string' ? body.code : '',
    policyMode,
    question: typeof body.question === 'string' ? body.question : undefined,
  });

  return NextResponse.json(response);
}
