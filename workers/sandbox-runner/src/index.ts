import { getSandbox, Sandbox } from '@cloudflare/sandbox';

export { Sandbox };

export interface Env {
  Sandbox: DurableObjectNamespace<Sandbox>;
  SANDBOX_RUNNER_TOKEN?: string;
}

type SupportedLanguage = 'javascript' | 'typescript' | 'python' | 'java' | 'c' | 'cpp';

interface ExecutePayload {
  sandboxId?: string;
  language: SupportedLanguage;
  code: string;
  files?: Array<{ name: string; content: string }>;
  stdin?: string;
}

const DEFAULT_FILENAMES: Record<SupportedLanguage, string> = {
  javascript: 'index.js',
  typescript: 'index.ts',
  python: 'main.py',
  java: 'Main.java',
  c: 'main.c',
  cpp: 'main.cpp',
};

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function sanitizeFileName(raw: string): string | null {
  const cleaned = raw.replace(/\\/g, '/').replace(/^\/+/, '');
  if (!cleaned || cleaned.includes('..') || cleaned.includes('\0')) return null;
  if (!/^[a-zA-Z0-9._/-]+$/.test(cleaned)) return null;
  return cleaned;
}

function buildRunCommand(language: SupportedLanguage, entryFile: string, stdinFile?: string): string[] {
  const redir = stdinFile ? ` < "${stdinFile}"` : '';
  switch (language) {
    case 'javascript':
      return ['/bin/bash', '-lc', `node "${entryFile}"${redir}`];
    case 'typescript':
      return ['/bin/bash', '-lc', `npx --yes tsx "${entryFile}"${redir}`];
    case 'python':
      return ['/bin/bash', '-lc', `python3 "${entryFile}"${redir}`];
    case 'java':
      return ['/bin/bash', '-lc', `javac "${entryFile}" && java Main${redir}`];
    case 'c':
      return ['/bin/bash', '-lc', `gcc "${entryFile}" -o /tmp/a.out && /tmp/a.out${redir}`];
    case 'cpp':
      return ['/bin/bash', '-lc', `g++ -std=c++17 "${entryFile}" -o /tmp/a.out && /tmp/a.out${redir}`];
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === '/health' && request.method === 'GET') {
      return Response.json({ ok: true, service: 'devpractice-sandbox-runner' });
    }

    if (url.pathname !== '/execute' || request.method !== 'POST') {
      return Response.json({ error: 'Not found' }, { status: 404 });
    }

    // Require shared bearer secret in production
    if (env.SANDBOX_RUNNER_TOKEN) {
      const authHeader = request.headers.get('Authorization') || '';
      const expected = `Bearer ${env.SANDBOX_RUNNER_TOKEN}`;
      if (!safeEqual(authHeader, expected)) {
        return Response.json({ error: 'Unauthorized' }, { status: 401 });
      }
    }

    let payload: ExecutePayload;
    try {
      payload = (await request.json()) as ExecutePayload;
    } catch {
      return Response.json({ error: 'Invalid JSON body' }, { status: 400 });
    }

    if (!payload.language || !(payload.language in DEFAULT_FILENAMES)) {
      return Response.json({ error: 'Unsupported language' }, { status: 400 });
    }

    const startTime = Date.now();
    const rawId = (payload.sandboxId || 'anon').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40);
    const sandbox = getSandbox(env.Sandbox, `devpractice-${rawId}`);

    try {
      const filesToWrite =
        payload.files && payload.files.length > 0
          ? payload.files
          : [{ name: DEFAULT_FILENAMES[payload.language], content: payload.code || '' }];

      let entryFile = DEFAULT_FILENAMES[payload.language];

      for (const f of filesToWrite.slice(0, 10)) {
        const safeName = sanitizeFileName(f.name);
        if (!safeName) {
          return Response.json({ error: `Invalid file path: ${f.name}` }, { status: 400 });
        }
        await sandbox.writeFile(`/workspace/${safeName}`, f.content);
        if (f === filesToWrite[0]) {
          entryFile = safeName;
        }
      }

      let stdinFile: string | undefined;
      if (payload.stdin && payload.stdin.length > 0) {
        stdinFile = '/workspace/.stdin.txt';
        await sandbox.writeFile(stdinFile, payload.stdin);
      }

      const argv = buildRunCommand(payload.language, entryFile, stdinFile);
      const proc = await sandbox.exec(argv, {
        cwd: '/workspace',
        timeout: 5000,
      });

      const result = await proc.output({ encoding: 'utf8' });
      const executionTimeMs = Date.now() - startTime;

      console.log(
        JSON.stringify({
          event: 'sandbox_execute',
          language: payload.language,
          exitCode: result.exitCode,
          executionTimeMs,
        })
      );

      return Response.json({
        stdout: (result.stdout || '').trim(),
        stderr: (result.stderr || '').trim(),
        exitCode: result.exitCode ?? 0,
        executionTimeMs,
        runner: 'cloudflare-sandbox',
      });
    } catch (err: unknown) {
      const executionTimeMs = Date.now() - startTime;
      console.error(
        JSON.stringify({
          event: 'sandbox_execute_error',
          language: payload.language,
          message: err instanceof Error ? err.message : 'unknown',
          executionTimeMs,
        })
      );
      return Response.json(
        {
          stdout: '',
          stderr: 'Sandbox execution failed or timed out.',
          exitCode: 1,
          executionTimeMs,
          runner: 'cloudflare-sandbox',
        },
        { status: 500 }
      );
    }
  },
};
