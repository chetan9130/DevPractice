import { NextRequest, NextResponse } from 'next/server';
import { getAuthUser } from '@/server/auth';
import { validateExecutionPayload } from '@/lib/validation/execution';
import { problemRepository } from '@/server/repositories/problem.repository';
import {
  computeRemainingSeconds,
  sessionRepository,
} from '@/server/repositories/session.repository';
import { createSubmission } from '@/server/services/submission.service';

export async function POST(req: NextRequest) {
  const user = await getAuthUser();
  if (!user) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }

  let rawBody: Record<string, unknown>;
  try {
    rawBody = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const parsed = validateExecutionPayload(rawBody);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  const sessionId = typeof rawBody.sessionId === 'string' ? rawBody.sessionId.trim() : '';
  let problemSlug = typeof rawBody.problemSlug === 'string' ? rawBody.problemSlug : '';

  if (sessionId) {
    const session = await sessionRepository.findByIdForUser(sessionId, user.id);
    if (!session) {
      return NextResponse.json({ error: 'Assessment session not found.' }, { status: 404 });
    }
    if (session.status !== 'active' || computeRemainingSeconds(session) === 0) {
      await sessionRepository.endSession(session.id, user.id, 'expired');
      return NextResponse.json(
        { error: 'Assessment session timer has expired. Submissions are closed.' },
        { status: 403 }
      );
    }
    problemSlug = session.problemSlug;
  }

  const problemId =
    typeof rawBody.problemId === 'string' ? rawBody.problemId : problemSlug || 'unknown';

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

  // Never penalize or close the session on an infrastructure outage
  if (result.infraError) {
    return NextResponse.json(result, { status: 503 });
  }

  if (sessionId) {
    await sessionRepository.endSession(sessionId, user.id, 'submitted');
  }

  return NextResponse.json(result);
}
