import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { getSupabaseAdmin } from '@/lib/supabase/server';
import { ExecutionResult, SupportedLanguage, TestCase, TestResult } from '@/types/ide';

// In-memory rate limiter with bounded map size & periodic eviction
const rateLimitMap = new Map<string, { count: number; resetAt: number }>();
const RATE_LIMIT_MAX = 30;
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAP_CAP = 5_000;

function checkRateLimit(key: string): boolean {
  const now = Date.now();
  if (rateLimitMap.size > RATE_LIMIT_MAP_CAP) {
    for (const [k, v] of rateLimitMap) {
      if (now > v.resetAt) rateLimitMap.delete(k);
    }
  }
  const entry = rateLimitMap.get(key);
  if (!entry || now > entry.resetAt) {
    rateLimitMap.set(key, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return true;
  }
  entry.count++;
  return entry.count <= RATE_LIMIT_MAX;
}

// Strict input size limits (enforced across all fields)
const MAX_CODE_LENGTH = 50_000;
const MAX_TOTAL_PAYLOAD_BYTES = 200_000;
const MAX_FILES_COUNT = 10;
const MAX_TEST_CASES = 20;
const MAX_STDIN_LENGTH = 10_000;

interface ExecuteRequestBody {
  challengeId?: string;
  language: SupportedLanguage;
  code: string;
  files?: Array<{ name: string; content: string }>;
  stdin?: string;
  testCases?: TestCase[];
}

const LANGUAGE_CONFIG: Record<
  SupportedLanguage,
  { pistonLang: string; version: string; defaultFileName: string }
> = {
  javascript: { pistonLang: 'javascript', version: '18.15.0', defaultFileName: 'index.js' },
  typescript: { pistonLang: 'typescript', version: '5.0.3', defaultFileName: 'index.ts' },
  python: { pistonLang: 'python', version: '3.10.0', defaultFileName: 'main.py' },
  java: { pistonLang: 'java', version: '15.0.2', defaultFileName: 'Main.java' },
  c: { pistonLang: 'c', version: '10.2.0', defaultFileName: 'main.c' },
  cpp: { pistonLang: 'cpp', version: '10.2.0', defaultFileName: 'main.cpp' },
};

function resolveEndpoint(raw: string | undefined, suffix: string): string | null {
  const configured = raw?.trim();
  if (!configured) return null;
  try {
    const parsed = new URL(configured);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    if (!parsed.pathname.endsWith(suffix)) {
      parsed.pathname = `${parsed.pathname.replace(/\/$/, '')}${suffix}`;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

async function executeInIsolatedRunner(
  language: SupportedLanguage,
  code: string,
  stdin: string = '',
  files?: Array<{ name: string; content: string }>,
  sandboxId?: string
): Promise<{
  stdout: string;
  stderr: string;
  exitCode: number;
  executionTimeMs: number;
  runner: string;
}> {
  const cfg = LANGUAGE_CONFIG[language];
  const startTime = Date.now();

  const cfSandboxEndpoint = resolveEndpoint(process.env.SANDBOX_RUNNER_URL, '/execute');
  const pistonEndpoint = resolveEndpoint(process.env.PISTON_API_URL, '/execute');

  const runnerFiles =
    files && files.length > 0
      ? files.map((f) => ({ name: f.name, content: f.content }))
      : [{ name: cfg.defaultFileName, content: code }];

  // 1. Prefer Cloudflare Sandbox Worker when configured
  if (cfSandboxEndpoint) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 8000);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (process.env.SANDBOX_RUNNER_TOKEN) {
        headers['Authorization'] = `Bearer ${process.env.SANDBOX_RUNNER_TOKEN}`;
      }

      const response = await fetch(cfSandboxEndpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          sandboxId,
          language,
          code,
          files: runnerFiles,
          stdin,
        }),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);
      const duration = Date.now() - startTime;

      if (!response.ok) {
        return {
          stdout: '',
          stderr: `Cloudflare Sandbox runner returned HTTP ${response.status}.`,
          exitCode: 1,
          executionTimeMs: duration,
          runner: 'cloudflare-sandbox',
        };
      }

      const data = await response.json();
      return {
        stdout: (data.stdout || '').trim(),
        stderr: (data.stderr || '').trim(),
        exitCode: data.exitCode ?? 0,
        executionTimeMs: data.executionTimeMs || duration,
        runner: 'cloudflare-sandbox',
      };
    } catch (err: unknown) {
      clearTimeout(timeoutId);
      const duration = Date.now() - startTime;
      if (err instanceof Error && err.name === 'AbortError') {
        return {
          stdout: '',
          stderr: 'Cloudflare Sandbox execution timed out (8000ms limit).',
          exitCode: 124,
          executionTimeMs: 8000,
          runner: 'cloudflare-sandbox',
        };
      }
      return {
        stdout: '',
        stderr: 'Cloudflare Sandbox runner is unreachable. Verify SANDBOX_RUNNER_URL.',
        exitCode: 1,
        executionTimeMs: duration,
        runner: 'cloudflare-sandbox',
      };
    }
  }

  // 2. Fallback to self-hosted Piston if configured
  if (!pistonEndpoint) {
    return {
      stdout: '',
      stderr:
        'No code execution runner configured. Deploy workers/sandbox-runner and set SANDBOX_RUNNER_URL in .env.',
      exitCode: 1,
      executionTimeMs: Date.now() - startTime,
      runner: 'unconfigured',
    };
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 6000);

  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (process.env.PISTON_API_KEY) {
      headers['Authorization'] = `Bearer ${process.env.PISTON_API_KEY}`;
    }

    const response = await fetch(pistonEndpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        language: cfg.pistonLang,
        version: cfg.version,
        files: runnerFiles,
        stdin: stdin || '',
        run_timeout: 4000,
        compile_timeout: 5000,
      }),
      signal: controller.signal,
    });

    clearTimeout(timeoutId);
    const duration = Date.now() - startTime;

    if (response.status === 401 || response.status === 403) {
      return {
        stdout: '',
        stderr:
          `Piston runner rejected credentials (HTTP ${response.status}). ` +
          'Deploy workers/sandbox-runner to Cloudflare Workers and set SANDBOX_RUNNER_URL in .env.',
        exitCode: 1,
        executionTimeMs: duration,
        runner: 'piston',
      };
    }

    if (!response.ok) {
      return {
        stdout: '',
        stderr: `Execution runner returned HTTP ${response.status}. Your code was not executed.`,
        exitCode: 1,
        executionTimeMs: duration,
        runner: 'piston',
      };
    }

    const data = await response.json();
    const run = data.run || {};
    const compile = data.compile || {};

    return {
      stdout: (run.stdout || compile.stdout || '').trim(),
      stderr: `${compile.stderr || ''}${run.stderr || ''}`.trim(),
      exitCode: run.code !== undefined ? run.code : compile.code || 0,
      executionTimeMs: duration,
      runner: 'piston',
    };
  } catch (err: unknown) {
    clearTimeout(timeoutId);
    const duration = Date.now() - startTime;

    if (err instanceof Error && err.name === 'AbortError') {
      return {
        stdout: '',
        stderr: 'Execution timed out (Limit: 5000ms exceeded). Process killed.',
        exitCode: 124,
        executionTimeMs: 5000,
        runner: 'piston',
      };
    }

    return {
      stdout: '',
      stderr: 'Code execution service is temporarily unreachable. Your code was not executed.',
      exitCode: 1,
      executionTimeMs: Math.max(duration, 50),
      runner: 'piston',
    };
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.email) {
      return NextResponse.json(
        { error: 'Authentication required. Please sign in to execute code.' },
        { status: 401 }
      );
    }

    const userKey = session.user.email.toLowerCase();
    if (!checkRateLimit(userKey)) {
      return NextResponse.json(
        { error: 'Rate limit exceeded. Please wait before submitting again.' },
        { status: 429 }
      );
    }

    const rawText = await req.text();
    if (rawText.length > MAX_TOTAL_PAYLOAD_BYTES) {
      return NextResponse.json(
        { error: `Request payload exceeds maximum limit of ${MAX_TOTAL_PAYLOAD_BYTES} bytes.` },
        { status: 413 }
      );
    }

    let body: ExecuteRequestBody;
    try {
      body = JSON.parse(rawText);
    } catch {
      return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
    }

    const { challengeId, language, code, files, stdin = '', testCases } = body;

    if (!language || !(language in LANGUAGE_CONFIG)) {
      return NextResponse.json(
        { error: `Unsupported language. Allowed: ${Object.keys(LANGUAGE_CONFIG).join(', ')}.` },
        { status: 400 }
      );
    }

    if (!code && (!files || files.length === 0)) {
      return NextResponse.json(
        { error: 'Code or file contents must be provided.' },
        { status: 400 }
      );
    }

    if (code && code.length > MAX_CODE_LENGTH) {
      return NextResponse.json(
        { error: `Code exceeds maximum length of ${MAX_CODE_LENGTH} characters.` },
        { status: 400 }
      );
    }

    if (stdin.length > MAX_STDIN_LENGTH) {
      return NextResponse.json(
        { error: `Standard input exceeds maximum length of ${MAX_STDIN_LENGTH} characters.` },
        { status: 400 }
      );
    }

    if (files) {
      if (!Array.isArray(files) || files.length > MAX_FILES_COUNT) {
        return NextResponse.json(
          { error: `Maximum ${MAX_FILES_COUNT} files allowed.` },
          { status: 400 }
        );
      }
      for (const f of files) {
        if (typeof f?.name !== 'string' || typeof f?.content !== 'string') {
          return NextResponse.json({ error: 'Invalid file entry.' }, { status: 400 });
        }
        if (f.content.length > MAX_CODE_LENGTH) {
          return NextResponse.json(
            { error: `File "${f.name}" exceeds maximum length of ${MAX_CODE_LENGTH} characters.` },
            { status: 400 }
          );
        }
      }
    }

    if (testCases && (!Array.isArray(testCases) || testCases.length > MAX_TEST_CASES)) {
      return NextResponse.json(
        { error: `Maximum ${MAX_TEST_CASES} test cases allowed.` },
        { status: 400 }
      );
    }

    const sandboxId = (session.user as { id?: string }).id || userKey.replace(/[^a-z0-9]/g, '');

    // 1. Run main execution
    const execResult = await executeInIsolatedRunner(language, code, stdin, files, sandboxId);

    // 2. If test cases are provided, execute each test case
    let testResults: TestResult[] | undefined = undefined;
    let passedCount = 0;

    if (testCases && testCases.length > 0) {
      testResults = [];
      for (const tc of testCases) {
        const tcStart = Date.now();
        const tcExec = await executeInIsolatedRunner(language, code, tc.input, files, sandboxId);
        const duration = Date.now() - tcStart;

        let passed = false;
        if (tcExec.exitCode === 0) {
          const cleanActual = tcExec.stdout.replace(/\r\n/g, '\n').trim();
          const cleanExpected = tc.expectedOutput.replace(/\r\n/g, '\n').trim();
          passed = cleanActual === cleanExpected;
        }
        if (passed) passedCount++;

        testResults.push({
          testCaseId: tc.id,
          name: tc.name,
          status: passed ? 'passed' : tcExec.exitCode !== 0 ? 'error' : 'failed',
          actualOutput: tcExec.stdout || (tcExec.stderr ? `Error: ${tcExec.stderr}` : 'No output'),
          expectedOutput: tc.expectedOutput,
          executionTimeMs: duration,
          memoryKb: undefined,
          errorMessage:
            tcExec.stderr || (passed ? undefined : 'Output did not match expected criteria.'),
        });
      }
    }

    // 3. Persist submission & challenge progress to Supabase (best-effort)
    const supabase = getSupabaseAdmin();
    if (supabase) {
      const totalTests = testCases?.length || 0;
      const score = totalTests > 0 ? Math.round((passedCount / totalTests) * 100) : execResult.exitCode === 0 ? 100 : 0;

      void supabase.from('submissions').insert({
        user_email: userKey,
        challenge_id: challengeId || null,
        language,
        code: (code || '').slice(0, 20_000),
        exit_code: execResult.exitCode,
        passed_tests: passedCount,
        total_tests: totalTests,
        score,
        execution_time_ms: execResult.executionTimeMs,
        runner: execResult.runner,
      });

      if (challengeId && totalTests > 0) {
        void supabase.from('challenge_progress').upsert(
          {
            user_email: userKey,
            challenge_id: challengeId,
            completed: passedCount === totalTests,
            score,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'user_email,challenge_id' }
        );
      }
    }

    const response: ExecutionResult = {
      stdout: execResult.stdout,
      stderr: execResult.stderr,
      exitCode: execResult.exitCode,
      executionTimeMs: execResult.executionTimeMs,
      memoryKb: undefined,
      runtimeError: execResult.stderr && execResult.exitCode !== 0 ? execResult.stderr : undefined,
      testResults,
    };

    return NextResponse.json(response);
  } catch {
    return NextResponse.json(
      {
        stdout: '',
        stderr: 'Internal server error during execution dispatch.',
        exitCode: 1,
        executionTimeMs: 0,
      },
      { status: 500 }
    );
  }
}
