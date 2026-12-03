import { unzipSync, strFromU8 } from 'fflate';
import {
  ChallengeManifest,
  ChallengeManifestSchema,
  normalizeDifficulty,
  normalizeMode,
  parseChallengeManifestYaml,
} from '@/lib/validation/challenge-manifest';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { IDEFile, SupportedLanguage, TestCase } from '@/types/ide';
import { Json } from '@/types/database.types';

// Strict archive safety limits (Blueprint Section 11: zip-bomb & traversal protection)
const MAX_ZIP_BYTES = 15 * 1024 * 1024; // 15 MB compressed
const MAX_UNCOMPRESSED_BYTES = 20 * 1024 * 1024; // 20 MB total extracted
const MAX_FILE_COUNT = 150;
const MAX_SINGLE_FILE_BYTES = 512 * 1024; // 512 KB per text source file

const IGNORED_SEGMENTS = new Set([
  'node_modules',
  '.git',
  '.next',
  'dist',
  'build',
  '__pycache__',
  '.venv',
  'venv',
  'target',
  '.DS_Store',
  '__MACOSX',
]);

const TEXT_EXTENSIONS = new Set([
  'js', 'jsx', 'ts', 'tsx', 'mjs', 'cjs',
  'py', 'java', 'c', 'h', 'cpp', 'hpp', 'go', 'rs',
  'json', 'yaml', 'yml', 'toml', 'md', 'txt', 'env',
  'html', 'css', 'scss', 'sql', 'sh', 'patch', 'dockerfile',
]);

export interface ExtractedChallengePackage {
  manifest: ChallengeManifest;
  detectedStack: string[];
  starterFiles: IDEFile[];
  publicTests: TestCase[];
  privateTests: TestCase[];
  referencePatch: string | null;
  problemMarkdown: string | null;
  requirementsMarkdown: string | null;
  hints: string[];
  skippedFilesCount: number;
}

function sanitizeArchivePath(rawPath: string): string | null {
  const normalized = rawPath.replace(/\\/g, '/').replace(/^\/+/, '');
  if (!normalized || normalized.endsWith('/')) return null;
  if (normalized.includes('\0') || normalized.includes('..') || /^[a-zA-Z]:/.test(normalized)) {
    return null;
  }
  const segments = normalized.split('/').filter(Boolean);
  if (segments.some((seg) => IGNORED_SEGMENTS.has(seg))) {
    return null;
  }
  return segments.join('/');
}

function stripCommonRootPrefix(paths: string[]): string {
  if (paths.length === 0) return '';
  const firstSlash = paths[0].indexOf('/');
  if (firstSlash === -1) return '';
  const candidate = paths[0].slice(0, firstSlash + 1);
  if (paths.every((p) => p.startsWith(candidate))) {
    return candidate;
  }
  return '';
}

function inferEditorLanguage(fileName: string): IDEFile['language'] {
  const ext = fileName.split('.').pop()?.toLowerCase() || '';
  if (ext === 'ts' || ext === 'tsx') return 'typescript';
  if (ext === 'js' || ext === 'jsx' || ext === 'mjs' || ext === 'cjs') return 'javascript';
  if (ext === 'py') return 'python';
  if (ext === 'java') return 'java';
  if (ext === 'c' || ext === 'h') return 'c';
  if (ext === 'cpp' || ext === 'hpp') return 'cpp';
  if (ext === 'json') return 'json';
  if (ext === 'md') return 'markdown';
  return 'plaintext';
}

function isAllowedTextFile(filePath: string): boolean {
  const base = filePath.split('/').pop()?.toLowerCase() || '';
  if (base === 'dockerfile' || base === 'makefile' || base === '.env.example') return true;
  const ext = base.includes('.') ? base.split('.').pop() || '' : '';
  return TEXT_EXTENSIONS.has(ext);
}

function detectStackFromFiles(files: Array<{ path: string; content: string }>): {
  stack: string[];
  primaryLanguage: SupportedLanguage;
  environment: string;
} {
  const stack = new Set<string>();
  let primaryLanguage: SupportedLanguage = 'javascript';
  let environment = 'node-20';

  const pkgFile = files.find((f) => f.path.endsWith('package.json'));
  if (pkgFile) {
    stack.add('Node.js');
    try {
      const pkg = JSON.parse(pkgFile.content);
      const deps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };
      if (deps.next) stack.add('Next.js');
      if (deps.react) stack.add('React');
      if (deps.express) stack.add('Express');
      if (deps.typescript) {
        stack.add('TypeScript');
        primaryLanguage = 'typescript';
      }
      if (deps.mongoose || deps.mongodb) stack.add('MongoDB');
      if (deps.pg || deps.prisma || deps['@supabase/supabase-js']) stack.add('PostgreSQL');
      if (deps.redis || deps.ioredis) stack.add('Redis');
      if (deps.vitest) stack.add('Vitest');
      if (deps.jest) stack.add('Jest');
      if (deps.playwright || deps['@playwright/test']) stack.add('Playwright');
    } catch {
      // ignore malformed package.json
    }
  }

  const reqFile = files.find((f) => f.path.endsWith('requirements.txt') || f.path.endsWith('pyproject.toml'));
  if (reqFile || files.some((f) => f.path.endsWith('.py'))) {
    stack.add('Python');
    if (!pkgFile) {
      primaryLanguage = 'python';
      environment = 'python-3.11';
    }
    const content = reqFile?.content.toLowerCase() || '';
    if (content.includes('fastapi')) stack.add('FastAPI');
    if (content.includes('django')) stack.add('Django');
    if (content.includes('flask')) stack.add('Flask');
    if (content.includes('pytest')) stack.add('pytest');
  }

  if (files.some((f) => f.path.endsWith('pom.xml') || f.path.endsWith('.java'))) {
    stack.add('Java');
    if (!pkgFile && !reqFile) {
      primaryLanguage = 'java';
      environment = 'java-17';
    }
  }

  if (files.some((f) => f.path.toLowerCase().includes('dockerfile') || f.path.endsWith('docker-compose.yml'))) {
    stack.add('Docker');
  }

  if (stack.size === 0) {
    stack.add('Node.js');
  }

  return { stack: Array.from(stack), primaryLanguage, environment };
}

function parseJsonTestCases(content: string, isHidden: boolean): TestCase[] {
  try {
    const parsed = JSON.parse(content);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((t) => t && typeof t.name === 'string' && typeof t.expectedOutput === 'string')
      .map((t, idx) => ({
        id: typeof t.id === 'string' ? t.id : `${isHidden ? 'hidden' : 'pub'}-${idx + 1}`,
        name: t.name,
        input: typeof t.input === 'string' ? t.input : '',
        expectedOutput: t.expectedOutput,
        isHidden,
        description: typeof t.description === 'string' ? t.description : undefined,
      }));
  } catch {
    return [];
  }
}

export function extractChallengeFromZipBuffer(
  zipBytes: Uint8Array,
  fallbackSlug: string
): { ok: true; data: ExtractedChallengePackage } | { ok: false; error: string } {
  if (zipBytes.byteLength === 0) {
    return { ok: false, error: 'Archive is empty.' };
  }
  if (zipBytes.byteLength > MAX_ZIP_BYTES) {
    return { ok: false, error: `ZIP archive exceeds maximum limit of ${MAX_ZIP_BYTES / (1024 * 1024)}MB.` };
  }

  let rawEntries: Record<string, Uint8Array>;
  try {
    rawEntries = unzipSync(zipBytes);
  } catch {
    return { ok: false, error: 'Invalid or corrupted ZIP archive.' };
  }

  const validPaths: Array<{ rawKey: string; cleanPath: string; bytes: Uint8Array }> = [];
  let totalUncompressed = 0;
  let skippedFilesCount = 0;

  for (const [rawKey, bytes] of Object.entries(rawEntries)) {
    const cleanPath = sanitizeArchivePath(rawKey);
    if (!cleanPath) {
      skippedFilesCount++;
      continue;
    }
    if (!isAllowedTextFile(cleanPath)) {
      skippedFilesCount++;
      continue;
    }
    if (bytes.byteLength > MAX_SINGLE_FILE_BYTES) {
      skippedFilesCount++;
      continue;
    }
    totalUncompressed += bytes.byteLength;
    if (totalUncompressed > MAX_UNCOMPRESSED_BYTES) {
      return { ok: false, error: 'Archive uncompressed size exceeds 20MB safety limit.' };
    }
    validPaths.push({ rawKey, cleanPath, bytes });
    if (validPaths.length > MAX_FILE_COUNT) {
      return { ok: false, error: `Archive exceeds maximum of ${MAX_FILE_COUNT} source files.` };
    }
  }

  if (validPaths.length === 0) {
    return { ok: false, error: 'No supported source files found in archive.' };
  }

  const rootPrefix = stripCommonRootPrefix(validPaths.map((e) => e.cleanPath));
  const normalizedEntries = validPaths.map((e) => ({
    path: rootPrefix ? e.cleanPath.slice(rootPrefix.length) : e.cleanPath,
    content: strFromU8(e.bytes),
  }));

  // Separate protected author-private/ artifacts from student-visible files
  let manifestYaml: string | null = null;
  let problemMarkdown: string | null = null;
  let requirementsMarkdown: string | null = null;
  let hints: string[] = [];
  let referencePatch: string | null = null;
  const publicTests: TestCase[] = [];
  const privateTests: TestCase[] = [];
  const starterEntries: Array<{ path: string; content: string }> = [];

  for (const entry of normalizedEntries) {
    const lower = entry.path.toLowerCase();

    if (lower === 'challenge.yaml' || lower === 'challenge.yml') {
      manifestYaml = entry.content;
      continue;
    }
    if (lower.startsWith('author-private/')) {
      if (lower.endsWith('.patch') || lower.endsWith('.diff')) {
        referencePatch = entry.content;
      } else if (lower.endsWith('.json')) {
        privateTests.push(...parseJsonTestCases(entry.content, true));
      }
      // Never include author-private/ files in starterFiles
      continue;
    }
    if (lower === 'specification/problem.md') {
      problemMarkdown = entry.content;
      continue;
    }
    if (lower === 'specification/requirements.md') {
      requirementsMarkdown = entry.content;
      continue;
    }
    if (lower === 'specification/hints.json') {
      try {
        const parsedHints = JSON.parse(entry.content);
        if (Array.isArray(parsedHints)) {
          hints = parsedHints.filter((h) => typeof h === 'string').slice(0, 10);
        }
      } catch {
        // ignore invalid hints.json
      }
      continue;
    }
    if (lower.startsWith('tests-public/') && lower.endsWith('.json')) {
      publicTests.push(...parseJsonTestCases(entry.content, false));
      continue;
    }

    const displayPath = entry.path.startsWith('starter/')
      ? entry.path.slice('starter/'.length)
      : entry.path;

    starterEntries.push({ path: displayPath, content: entry.content });
  }

  const detected = detectStackFromFiles(starterEntries);

  let manifest: ChallengeManifest;
  if (manifestYaml) {
    const parsed = parseChallengeManifestYaml(manifestYaml);
    if (!parsed.ok) {
      return { ok: false, error: parsed.error };
    }
    manifest = parsed.manifest;
  } else {
    const safeSlug =
      fallbackSlug
        .toLowerCase()
        .replace(/[^a-z0-9-_]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 60) || `challenge-${Date.now()}`;

    manifest = ChallengeManifestSchema.parse({
      id: safeSlug,
      version: 1,
      title: safeSlug
        .split(/[-_]+/)
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join(' '),
      type: 'debugging',
      difficulty: 'Medium',
      language: detected.primaryLanguage,
      category: detected.stack.includes('Python') && detected.stack.includes('FastAPI') ? 'ai' : 'full-stack',
      tags: detected.stack.slice(0, 6),
      runtime: { environment: detected.environment },
      assessment: {
        public_tests: publicTests.length,
        hidden_tests: privateTests.length,
        passing_score: 70,
        evaluation_mode: 'script',
        ai_policy: 'guided',
      },
    });
  }

  const starterFiles: IDEFile[] = starterEntries.slice(0, 40).map((e, idx) => ({
    id: `imported-file-${idx + 1}`,
    name: e.path.split('/').pop() || e.path,
    path: e.path,
    language: inferEditorLanguage(e.path),
    content: e.content,
  }));

  return {
    ok: true,
    data: {
      manifest,
      detectedStack: detected.stack,
      starterFiles,
      publicTests,
      privateTests,
      referencePatch,
      problemMarkdown,
      requirementsMarkdown,
      hints,
      skippedFilesCount,
    },
  };
}

/**
 * SSRF-safe GitHub repository zipball downloader.
 * Strictly allows only https://github.com/<owner>/<repo> URLs.
 */
export async function fetchGitHubRepoZip(
  githubUrl: string,
  branch: string = 'main'
): Promise<{ ok: true; bytes: Uint8Array; slug: string; normalizedUrl: string } | { ok: false; error: string }> {
  let parsed: URL;
  try {
    parsed = new URL(githubUrl.trim());
  } catch {
    return { ok: false, error: 'Invalid GitHub URL.' };
  }

  if (parsed.protocol !== 'https:' || parsed.hostname !== 'github.com') {
    return { ok: false, error: 'Only public https://github.com/<owner>/<repo> URLs are allowed.' };
  }

  const parts = parsed.pathname
    .replace(/\.git$/, '')
    .split('/')
    .filter(Boolean);

  if (parts.length < 2) {
    return { ok: false, error: 'GitHub URL must include owner and repository name.' };
  }

  const owner = parts[0];
  const repo = parts[1];
  if (!/^[a-zA-Z0-9_.-]+$/.test(owner) || !/^[a-zA-Z0-9_.-]+$/.test(repo)) {
    return { ok: false, error: 'Invalid GitHub owner or repository name.' };
  }

  const safeBranch = branch.trim().replace(/[^a-zA-Z0-9._/-]/g, '') || 'main';
  const archiveUrl = `https://api.github.com/repos/${owner}/${repo}/zipball/${encodeURIComponent(safeBranch)}`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15_000);

  try {
    const res = await fetch(archiveUrl, {
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': 'DevPractice-Challenge-Importer/1.0',
      },
      signal: controller.signal,
    });
    clearTimeout(timeout);

    if (!res.ok) {
      return {
        ok: false,
        error: `GitHub returned HTTP ${res.status}. Verify the repository is public and branch "${safeBranch}" exists.`,
      };
    }

    const buf = new Uint8Array(await res.arrayBuffer());
    if (buf.byteLength > MAX_ZIP_BYTES) {
      return { ok: false, error: 'GitHub repository archive exceeds 15MB limit.' };
    }

    return {
      ok: true,
      bytes: buf,
      slug: repo.toLowerCase(),
      normalizedUrl: `https://github.com/${owner}/${repo}`,
    };
  } catch (err: unknown) {
    clearTimeout(timeout);
    if (err instanceof Error && err.name === 'AbortError') {
      return { ok: false, error: 'Timed out while downloading GitHub repository archive.' };
    }
    return { ok: false, error: 'Failed to download GitHub repository archive.' };
  }
}

export async function persistImportedChallenge(params: {
  pkg: ExtractedChallengePackage;
  sourceType: 'zip' | 'github';
  sourceRef: string;
  adminUserId: string;
  publish: boolean;
}) {
  const admin = createSupabaseAdminClient();
  const { manifest, starterFiles, publicTests, privateTests, detectedStack } = params.pkg;

  const title = manifest.title || manifest.id;
  const description =
    params.pkg.problemMarkdown?.slice(0, 4000) ||
    manifest.description ||
    `Imported ${detectedStack.join(', ')} challenge (${starterFiles.length} files).`;

  const { data: existingProblem } = await admin
    .from('problems')
    .select('id')
    .eq('slug', manifest.id)
    .maybeSingle();

  let problemId: string;

  if (existingProblem) {
    const { data: updated, error } = await admin
      .from('problems')
      .update({
        title,
        description,
        language: manifest.language,
        difficulty: normalizeDifficulty(manifest.difficulty),
        mode: normalizeMode(manifest.type),
        initial_files: starterFiles as unknown as Json,
        sample_tests: publicTests as unknown as Json,
        hidden_tests: privateTests as unknown as Json,
        is_published: params.publish,
      })
      .eq('id', existingProblem.id)
      .select('id')
      .single();

    if (error || !updated) {
      throw new Error(error?.message || 'Failed to update problem record.');
    }
    problemId = updated.id;
  } else {
    const { data: created, error } = await admin
      .from('problems')
      .insert({
        slug: manifest.id,
        title,
        description,
        language: manifest.language,
        difficulty: normalizeDifficulty(manifest.difficulty),
        mode: normalizeMode(manifest.type),
        initial_files: starterFiles as unknown as Json,
        sample_tests: publicTests as unknown as Json,
        hidden_tests: privateTests as unknown as Json,
        is_published: params.publish,
      })
      .select('id')
      .single();

    if (error || !created) {
      throw new Error(error?.message || 'Failed to create problem record.');
    }
    problemId = created.id;
  }

  // Record immutable challenge_versions entry (best-effort if migration 0005 not yet applied)
  let versionNumber = manifest.version;
  let versionPersisted = false;

  try {
    const rawAdmin = admin as unknown as { from: (t: string) => any };
    const { data: latest } = await rawAdmin
      .from('challenge_versions')
      .select('version')
      .eq('problem_id', problemId)
      .order('version', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (latest && typeof latest.version === 'number') {
      versionNumber = Math.max(manifest.version, latest.version + 1);
      await rawAdmin
        .from('challenge_versions')
        .update({ is_active: false })
        .eq('problem_id', problemId);
    }

    const { error: verErr } = await rawAdmin.from('challenge_versions').insert({
      problem_id: problemId,
      version: versionNumber,
      manifest,
      detected_stack: detectedStack,
      starter_files: starterFiles,
      public_tests: publicTests,
      private_tests: privateTests,
      reference_patch: params.pkg.referencePatch,
      source_type: params.sourceType,
      source_ref: params.sourceRef,
      is_active: true,
      created_by: params.adminUserId,
    });

    if (!verErr) {
      versionPersisted = true;
    }
  } catch {
    // Migration 0005 not yet applied — problem row is still saved
  }

  return {
    problemId,
    slug: manifest.id,
    title,
    version: versionNumber,
    versionPersisted,
    detectedStack,
    starterFileCount: starterFiles.length,
    publicTestCount: publicTests.length,
    privateTestCount: privateTests.length,
    hasReferencePatch: Boolean(params.pkg.referencePatch),
    skippedFilesCount: params.pkg.skippedFilesCount,
    published: params.publish,
  };
}
