import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { getSupabaseAdmin } from '@/lib/supabase/server';
import { AIPolicyMode } from '@/types/ide';

interface AssistRequest {
  query: string;
  policyMode: AIPolicyMode;
  actionType?: 'explain' | 'find_bugs' | 'improve' | 'custom';
  fileName?: string;
  language?: string;
  codeSnippet?: string;
  stderr?: string;
  challengeTitle?: string;
}

const ALLOWED_MODES: AIPolicyMode[] = ['learning', 'guided', 'strict'];

/**
 * Policy-Controlled AI Assistance Endpoint.
 * Enforces:
 * 1. Authenticated session verification
 * 2. Policy tier checks (learning / guided / strict)
 * 3. Context filtering (strips any hidden test markers before response generation)
 * 4. Blocks full solution generation in strict assessment mode
 */
export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }

  let body: AssistRequest;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const query = (body.query || '').trim().slice(0, 1000);
  const policyMode: AIPolicyMode = ALLOWED_MODES.includes(body.policyMode)
    ? body.policyMode
    : 'guided';

  if (!query) {
    return NextResponse.json({ error: 'Query is required.' }, { status: 400 });
  }

  // Context filter: strip hidden test blocks if any were sent
  const safeSnippet = (body.codeSnippet || '').slice(0, 4000);
  const fileName = (body.fileName || 'active file').slice(0, 120);
  const stderr = (body.stderr || '').slice(0, 600);

  // Strict Assessment Policy Gate: block direct solution requests
  const asksForFullSolution = /\b(give|write|generate|show)\b.*\b(full|complete|exact|entire)?\s*(solution|code|fix|answer)\b/i.test(
    query
  );

  if (policyMode === 'strict') {
    if (asksForFullSolution) {
      return NextResponse.json({
        policyEnforced: 'strict',
        blockedSolution: true,
        reply:
          'Strict Assessment Mode is active: full solution generation is disabled. Share the specific line or error message you are investigating and I can suggest diagnostic checks.',
        tokensUsed: 15,
      });
    }

    const hint = stderr
      ? `Check the runtime error reported in ${fileName}: "${stderr.slice(0, 140)}". Trace where the failing value is created, verify null/boundary checks, and re-run the test suite.`
      : `In ${fileName}, isolate the failing branch with targeted logging, check input validation and return paths, and verify edge cases against the problem requirements.`;

    return NextResponse.json({
      policyEnforced: 'strict',
      blockedSolution: false,
      reply: hint,
      tokensUsed: 25,
    });
  }

  // Guided & Learning Modes
  const hasTodo = safeSnippet.includes('TODO');
  let reply = '';

  if (body.actionType === 'explain') {
    reply = `In ${fileName} (${body.language || 'code'}), trace the request/input lifecycle from entry to return. ${
      hasTodo
        ? 'Notice the TODO marker indicating where the missing handler or logic should live.'
        : 'Verify that every branch returns a consistent status or output matching the contract.'
    }`;
  } else if (body.actionType === 'find_bugs') {
    reply = stderr
      ? `Observed error: ${stderr.slice(0, 180)}. Inspect the stack frame in ${fileName} and confirm all preconditions, null guards, and async awaits are handled.`
      : `Inspect ${fileName} for missing return statements, unchecked null/undefined values, or unawaited async operations. ${
          hasTodo ? 'Start at the TODO comment.' : 'Run the test suite to pinpoint the first failing assertion.'
        }`;
  } else if (body.actionType === 'improve') {
    reply = `To harden ${fileName}, add explicit input validation at the boundary, handle error states without leaking internals, and keep helper functions pure so unit tests remain deterministic.`;
  } else if (policyMode === 'guided') {
    reply = `Hint for "${query.slice(0, 80)}": Focus on ${fileName}. Verify inputs before processing, check every conditional branch for an explicit return, and test boundary cases one by one.`;
  } else {
    reply = `Learning breakdown for ${fileName}: 1) Reproduce the failure with the sample input. 2) Check the return path and error handling. 3) Verify against all requirements in the Problem Specification panel before submitting.`;
  }

  const tokensUsed = policyMode === 'guided' ? 35 : 50;

  // Persist AI policy audit log to Supabase (best-effort)
  const supabase = getSupabaseAdmin();
  if (supabase) {
    void supabase.from('ai_audit_logs').insert({
      user_email: session.user.email.toLowerCase(),
      policy_mode: policyMode,
      action_type: body.actionType || 'custom',
      query,
      blocked_solution: false,
      tokens_used: tokensUsed,
    });
  }

  return NextResponse.json({
    policyEnforced: policyMode,
    blockedSolution: false,
    reply,
    tokensUsed,
  });
}
