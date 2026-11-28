import { NextRequest, NextResponse } from 'next/server';
import { getAuthUser } from '@/server/auth';
import { validateExecutionPayload } from '@/lib/validation/execution';
import { runCodeAndTests } from '@/server/services/submission.service';

export async function POST(req: NextRequest) {
  const user = await getAuthUser();
  if (!user) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }

  const parsed = validateExecutionPayload(await req.json());
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  const sampleTests = parsed.data.testCases?.filter((tc) => !tc.isHidden);
  const result = await runCodeAndTests({ ...parsed.data, testCases: sampleTests });
  return NextResponse.json(result);
}
