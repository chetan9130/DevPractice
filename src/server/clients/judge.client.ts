import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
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
  infraError?: boolean;
}

/**
 * Local development-only runner fallback (strictly disabled in production).
 * Executes in a disposable temp directory with a stripped environment and 4s timeout.
 */
async function executeInLocalDevFallback(
  language: SupportedLanguage,
  runnerFiles: Array<{ name: string; content: string }>,
  stdin: string
): Promise<JudgeExecutionOutput> {
  const startTime = Date.now();
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'devpractice-run-'));

  try {
    let entryRel = runnerFiles[0]?.name || LANGUAGE_CONFIG[language].defaultFileName;
    for (const f of runnerFiles) {
      const safeName = path.basename(f.name).replace(/[^a-zA-Z0-9._-]/g, '_');
      if (!safeName) continue;
      await fs.writeFile(path.join(tempDir, safeName), f.content, 'utf8');
      if (f === runnerFiles[0]) entryRel = safeName;
    }

    const entryPath = path.join(tempDir, entryRel);
    let cmd = 'node';
    let args = [entryPath];

    if (language === 'python') {
      cmd = 'python';
      args = [entryPath];
    } else if (language === 'typescript') {
      cmd = 'node';
      args = ['--experimental-strip-types', entryPath];
    } else if (language !== 'javascript') {
      return {
        stdout: '',
        stderr: `Local dev runner supports JavaScript/TypeScript/Python. Deploy workers/sandbox-runner and set SANDBOX_RUNNER_URL for ${language}.`,
        exitCode: 1,
        executionTimeMs: Date.now() - startTime,
      };
    }

    return await new Promise<JudgeExecutionOutput>((resolve) => {
      const child = spawn(cmd, args, {
        cwd: tempDir,
        env: { PATH: process.env.PATH || '', NODE_ENV: 'development' },
        stdio: ['pipe', 'pipe', 'pipe'],
      });

      let stdout = '';
      let stderr = '';
      let timedOut = false;

      const timer = setTimeout(() => {
        timedOut = true;
        child.kill('SIGKILL');
      }, 4000);

      child.stdout.on('data', (chunk: Buffer) => {
        if (stdout.length < 32_768) stdout += chunk.toString('utf8');
      });
      child.stderr.on('data', (chunk: Buffer) => {
        if (stderr.length < 32_768) stderr += chunk.toString('utf8');
      });

      if (stdin) {
        child.stdin.write(stdin);
      }
      child.stdin.end();

      child.on('error', (err) => {
        clearTimeout(timer);
        resolve({
          stdout: '',
          stderr: `Local runner could not start "${cmd}": ${err.message}`,
          exitCode: 1,
          executionTimeMs: Date.now() - startTime,
        });
      });

      child.on('close', (code) => {
        clearTimeout(timer);
        resolve({
          stdout: stdout.trim(),
          stderr: timedOut
            ? 'Execution timed out (Limit: 4000ms exceeded). Process killed.'
            : stderr.trim(),
          exitCode: timedOut ? 124 : code ?? 0,
          executionTimeMs: Date.now() - startTime,
        });
      });
    });
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true }).catch(() => {});
  }
}

/**
 * Isolated execution via Cloudflare Sandbox Worker (preferred) or Piston container engine.
 * In production, NEVER executes target code in the Next.js host process.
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
  const timeoutId = setTimeout(() => controller.abort(), 8000);

  try {
    // 1. Prefer Cloudflare Sandbox Worker when SANDBOX_RUNNER_URL is configured
    if (env.sandboxRunnerUrl) {
      const endpoint = env.sandboxRunnerUrl.endsWith('/execute')
        ? env.sandboxRunnerUrl
        : `${env.sandboxRunnerUrl.replace(/\/$/, '')}/execute`;
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (env.sandboxRunnerToken) {
        headers['Authorization'] = `Bearer ${env.sandboxRunnerToken}`;
      }

      const response = await fetch(endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          language,
          code,
          files: runnerFiles,
          stdin: stdin || '',
        }),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);
      const duration = Date.now() - startTime;

      if (!response.ok) {
        throw new Error(`Sandbox runner responded with status ${response.status}`);
      }

      const data = await response.json();
      return {
        stdout: (data.stdout || '').trim(),
        stderr: (data.stderr || '').trim(),
        exitCode: data.exitCode ?? 0,
        executionTimeMs: data.executionTimeMs || duration,
      };
    }

    // 2. Try configured Piston endpoint (if not the dead unauthenticated public emkc.org)
    if (env.pistonApiUrl && !env.pistonApiUrl.includes('emkc.org')) {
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

      return {
        stdout: (run.stdout || compile.stdout || '').trim(),
        stderr: `${compile.stderr || ''}${run.stderr || ''}`.trim(),
        exitCode: run.code !== undefined ? run.code : compile.code || 0,
        executionTimeMs: duration,
      };
    }

    clearTimeout(timeoutId);

    // 3. In local development only, run in a disposable temp dir with stripped env
    if (env.nodeEnv === 'development') {
      return await executeInLocalDevFallback(language, runnerFiles, stdin);
    }

    return {
      stdout: '',
      stderr:
        'Code execution sandbox is not configured. Deploy workers/sandbox-runner and set SANDBOX_RUNNER_URL.',
      exitCode: 1,
      executionTimeMs: Date.now() - startTime,
      infraError: true,
    };
  } catch (err: unknown) {
    clearTimeout(timeoutId);
    const duration = Date.now() - startTime;

    if (err instanceof Error && err.name === 'AbortError') {
      return {
        stdout: '',
        stderr: 'Execution timed out (Limit: 8000ms exceeded). Process killed.',
        exitCode: 124,
        executionTimeMs: 8000,
      };
    }

    return {
      stdout: '',
      stderr:
        'Code execution service is temporarily unavailable. Your code was NOT executed. Please try again in a few moments.',
      exitCode: 1,
      executionTimeMs: Math.max(duration, 50),
      infraError: true,
    };
  }
}
