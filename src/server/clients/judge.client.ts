import { env } from '@/config/env';
import { SupportedLanguage } from '@/types/ide';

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

export interface JudgeExecutionOutput {
  stdout: string;
  stderr: string;
  exitCode: number;
  executionTimeMs: number;
}

/**
 * Isolated execution via Piston container engine.
 * Never executes target code in the Next.js Node.js host process.
 */
export async function executeInIsolatedRunner(
  language: SupportedLanguage,
  code: string,
  stdin: string = '',
  files?: Array<{ name: string; content: string }>
): Promise<JudgeExecutionOutput> {
  const cfg = LANGUAGE_CONFIG[language] || LANGUAGE_CONFIG.javascript;
  const startTime = Date.now();

  const runnerFiles =
    files && files.length > 0
      ? files.map((f) => ({ name: f.name, content: f.content }))
      : [{ name: cfg.defaultFileName, content: code }];

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 6000);

  try {
    const response = await fetch(env.pistonApiUrl, {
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

    const stderr = (compile.stderr || '') + (run.stderr || '');
    const stdout = run.stdout || compile.stdout || '';
    const exitCode = run.code !== undefined ? run.code : compile.code || 0;

    return {
      stdout: stdout.trim(),
      stderr: stderr.trim(),
      exitCode,
      executionTimeMs: duration,
    };
  } catch (err: any) {
    clearTimeout(timeoutId);
    const duration = Date.now() - startTime;

    if (err?.name === 'AbortError') {
      return {
        stdout: '',
        stderr: 'Execution timed out (Limit: 5000ms exceeded). Process killed.',
        exitCode: 124,
        executionTimeMs: 5000,
      };
    }

    return {
      stdout: '',
      stderr:
        'Code execution service is temporarily unavailable. Your code was NOT executed. Please try again in a few moments.',
      exitCode: 1,
      executionTimeMs: Math.max(duration, 50),
    };
  }
}
