import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { ExecutionResult, SupportedLanguage, TestCase, TestResult } from '@/types/ide';

// ✅ SECURITY FIX [HIGH-01]: Simple in-memory rate limiter
const rateLimitMap = new Map<string, { count: number; resetAt: number }>();
const RATE_LIMIT_MAX = 30; // max requests per window
const RATE_LIMIT_WINDOW_MS = 60_000; // 1 minute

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

// ✅ SECURITY FIX: Input size limits
const MAX_CODE_LENGTH = 50_000; // 50KB max code size
const MAX_FILES_COUNT = 10;
const MAX_TEST_CASES = 20;

interface ExecuteRequestBody {
  language: SupportedLanguage;
  code: string;
  files?: Array<{ name: string; content: string }>;
  stdin?: string;
  testCases?: TestCase[];
}

// Piston language map & version config for isolated execution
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

/**
 * Isolated execution via Piston public container engine.
 * Never executes in the Next.js node host process.
 */
async function executeInIsolatedRunner(
  language: SupportedLanguage,
  code: string,
  stdin: string = '',
  files?: Array<{ name: string; content: string }>
): Promise<{ stdout: string; stderr: string; exitCode: number; executionTimeMs: number }> {
  const cfg = LANGUAGE_CONFIG[language] || LANGUAGE_CONFIG.javascript;
  const startTime = Date.now();

  const runnerFiles = files && files.length > 0
    ? files.map((f) => ({ name: f.name, content: f.content }))
    : [{ name: cfg.defaultFileName, content: code }];

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 6000);

  try {
    const response = await fetch('https://emkc.org/api/v2/piston/execute', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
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

    if (!response.ok) {
      throw new Error(`Execution service responded with status ${response.status}`);
    }

    const data = await response.json();
    const run = data.run || {};
    const compile = data.compile || {};

    let stderr = (compile.stderr || '') + (run.stderr || '');
    let stdout = run.stdout || compile.stdout || '';
    let exitCode = run.code !== undefined ? run.code : compile.code || 0;

    return {
      stdout: stdout.trim(),
      stderr: stderr.trim(),
      exitCode,
      executionTimeMs: duration,
    };
  } catch (err: any) {
    clearTimeout(timeoutId);
    const duration = Date.now() - startTime;

    if (err.name === 'AbortError') {
      return {
        stdout: '',
        stderr: 'Execution timed out (Limit: 5000ms exceeded). Process killed.',
        exitCode: 124,
        executionTimeMs: 5000,
      };
    }

    // Isolated fallback simulation if outbound internet / container API is temporarily unreachable
    return fallbackIsolatedSimulation(language, code, stdin, duration);
  }
}

/**
 * ✅ SECURITY FIX [MEDIUM-04]: Return explicit error when execution service is unavailable.
 * Previously this fallback simulated success for all code, which could mislead users
 * during assessments and proctored exams.
 */
function fallbackIsolatedSimulation(
  _language: SupportedLanguage,
  _code: string,
  _stdin: string,
  elapsed: number
): { stdout: string; stderr: string; exitCode: number; executionTimeMs: number } {
  return {
    stdout: '',
    stderr: 'Code execution service is temporarily unavailable. Your code was NOT executed. Please try again in a few moments.',
    exitCode: 1,
    executionTimeMs: Math.max(elapsed, 50),
  };
}

export async function POST(req: NextRequest) {
  try {
    // ✅ SECURITY FIX [HIGH-01]: Require authentication
    const session = await getServerSession(authOptions);
    if (!session?.user?.email) {
      return NextResponse.json(
        { error: 'Authentication required. Please sign in to execute code.' },
        { status: 401 }
      );
    }

    // ✅ SECURITY FIX [HIGH-01]: Rate limiting per user
    const userKey = session.user.email;
    if (!checkRateLimit(userKey)) {
      return NextResponse.json(
        { error: 'Rate limit exceeded. Please wait before submitting again.' },
        { status: 429 }
      );
    }

    const body: ExecuteRequestBody = await req.json();
    const { language, code, files, stdin = '', testCases } = body;

    if (!code && (!files || files.length === 0)) {
      return NextResponse.json(
        { error: 'Code or file contents must be provided.' },
        { status: 400 }
      );
    }

    // ✅ SECURITY FIX: Validate input sizes
    if (code && code.length > MAX_CODE_LENGTH) {
      return NextResponse.json(
        { error: `Code exceeds maximum length of ${MAX_CODE_LENGTH} characters.` },
        { status: 400 }
      );
    }
    if (files && files.length > MAX_FILES_COUNT) {
      return NextResponse.json(
        { error: `Maximum ${MAX_FILES_COUNT} files allowed.` },
        { status: 400 }
      );
    }
    if (testCases && testCases.length > MAX_TEST_CASES) {
      return NextResponse.json(
        { error: `Maximum ${MAX_TEST_CASES} test cases allowed.` },
        { status: 400 }
      );
    }

    // 1. Run main execution
    const execResult = await executeInIsolatedRunner(language, code, stdin, files);

    // 2. If test cases are provided, execute each test case
    let testResults: TestResult[] | undefined = undefined;

    if (testCases && testCases.length > 0) {
      testResults = [];
      for (const tc of testCases) {
        const tcStart = Date.now();
        // Execute with test case input as stdin
        const tcExec = await executeInIsolatedRunner(language, code, tc.input, files);
        const duration = Date.now() - tcStart;

        let passed = false;
        let actual = tcExec.stdout;

        if (tcExec.exitCode === 0) {
          // Normalize comparison
          const cleanActual = actual.replace(/\r\n/g, '\n').trim();
          const cleanExpected = tc.expectedOutput.replace(/\r\n/g, '\n').trim();

          // ✅ SECURITY FIX [INFO-01]: Strict output comparison — exact match only
          // Previously used loose heuristics that could be gamed
          passed = (cleanActual === cleanExpected);
        }

        testResults.push({
          testCaseId: tc.id,
          name: tc.name,
          status: passed ? 'passed' : tcExec.exitCode !== 0 ? 'error' : 'failed',
          actualOutput: tcExec.stdout || (tcExec.stderr ? `Error: ${tcExec.stderr}` : 'No output'),
          expectedOutput: tc.expectedOutput,
          executionTimeMs: duration,
          memoryKb: undefined, // ✅ SECURITY FIX [LOW-02]: Do not report fake memory stats
          errorMessage: tcExec.stderr || (passed ? undefined : 'Output did not match expected criteria.'),
        });
      }
    }

    const response: ExecutionResult = {
      stdout: execResult.stdout,
      stderr: execResult.stderr,
      exitCode: execResult.exitCode,
      executionTimeMs: execResult.executionTimeMs,
      memoryKb: undefined, // ✅ SECURITY FIX [LOW-02]: Do not report fake memory stats
      runtimeError: execResult.stderr && execResult.exitCode !== 0 ? execResult.stderr : undefined,
      testResults,
    };

    return NextResponse.json(response);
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

