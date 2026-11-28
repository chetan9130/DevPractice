import { NextRequest, NextResponse } from 'next/server';
import { getAuthUser } from '@/server/auth';
import { validateExecutionPayload } from '@/lib/validation/execution';
import { problemRepository } from '@/server/repositories/problem.repository';
import { createSubmission } from '@/server/services/submission.service';

export async function POST(req: NextRequest) {
  const user = await getAuthUser();
  if (!user) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }

  const rawBody = await req.json();
  const parsed = validateExecutionPayload(rawBody);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  const problemSlug = typeof rawBody.problemSlug === 'string' ? rawBody.problemSlug : '';
  const problemId = typeof rawBody.problemId === 'string' ? rawBody.problemId : problemSlug || 'unknown';

  const dbTests = problemSlug
    ? await problemRepository.findAllTestCasesForGrading(problemSlug)
    : [];

  const testCases = dbTests.length > 0 ? dbTests : (parsed.data.testCases ?? []);

  const result = await createSubmission({
    userId: user.id,
    problemId,
    language: parsed.data.language,
    code: parsed.data.code,
    files: parsed.data.files,
    testCases,
  });

  return NextResponse.json(result);
}
