import { load as parseYaml, JSON_SCHEMA } from 'js-yaml';
import { z } from 'zod';

const ServiceConfigSchema = z.object({
  command: z.string().min(1).max(200),
  port: z.number().int().min(1024).max(65535),
});

const DatabaseConfigSchema = z.object({
  type: z.enum(['postgresql', 'mongodb', 'redis', 'sqlite', 'none']).default('none'),
});

export const ChallengeManifestSchema = z.object({
  id: z
    .string()
    .min(2)
    .max(80)
    .regex(/^[a-z0-9][a-z0-9-_]*$/, 'Manifest id must be lowercase alphanumeric with hyphens/underscores'),
  version: z.number().int().min(1).default(1),
  title: z.string().min(3).max(160).optional(),
  description: z.string().max(4000).optional(),
  type: z
    .enum([
      'algorithmic',
      'debugging',
      'fullstack-debugging',
      'environment-rescue',
      'feature-implementation',
      'fullstack-assessment',
    ])
    .default('debugging'),
  difficulty: z.enum(['easy', 'intermediate', 'medium', 'hard', 'Easy', 'Medium', 'Hard']).default('Medium'),
  language: z.enum(['javascript', 'typescript', 'python', 'java', 'c', 'cpp']).default('javascript'),
  category: z.enum(['web-development', 'full-stack', 'ai', 'machine-learning']).default('web-development'),
  tags: z.array(z.string().min(1).max(40)).max(12).default([]),
  runtime: z
    .object({
      environment: z.string().min(2).max(80).default('node-20'),
      frontend: ServiceConfigSchema.optional(),
      backend: ServiceConfigSchema.optional(),
      database: DatabaseConfigSchema.optional(),
    })
    .default({ environment: 'node-20' }),
  resources: z
    .object({
      cpu: z.number().min(0.25).max(8).default(1),
      memory_mb: z.number().int().min(128).max(8192).default(1024),
      disk_mb: z.number().int().min(128).max(10240).default(2048),
      timeout_seconds: z.number().int().min(60).max(14400).default(2700),
    })
    .default({ cpu: 1, memory_mb: 1024, disk_mb: 2048, timeout_seconds: 2700 }),
  assessment: z
    .object({
      public_tests: z.number().int().min(0).max(200).default(0),
      hidden_tests: z.number().int().min(0).max(500).default(0),
      passing_score: z.number().int().min(1).max(100).default(70),
      evaluation_mode: z.enum(['unit', 'api', 'api-and-e2e', 'script']).default('script'),
      ai_policy: z.enum(['learning', 'guided', 'strict']).default('guided'),
    })
    .default({
      public_tests: 0,
      hidden_tests: 0,
      passing_score: 70,
      evaluation_mode: 'script',
      ai_policy: 'guided',
    }),
});

export type ChallengeManifest = z.infer<typeof ChallengeManifestSchema>;

export function normalizeDifficulty(raw: ChallengeManifest['difficulty']): 'Easy' | 'Medium' | 'Hard' {
  const lower = raw.toLowerCase();
  if (lower === 'easy') return 'Easy';
  if (lower === 'hard') return 'Hard';
  return 'Medium';
}

export function normalizeMode(
  raw: ChallengeManifest['type']
): 'debugging' | 'rescue' | 'feature' | 'interview' {
  if (raw === 'environment-rescue') return 'rescue';
  if (raw === 'feature-implementation') return 'feature';
  if (raw === 'fullstack-assessment') return 'interview';
  return 'debugging';
}

export function parseChallengeManifestYaml(
  yamlSource: string
): { ok: true; manifest: ChallengeManifest } | { ok: false; error: string } {
  try {
    const parsed = parseYaml(yamlSource, { schema: JSON_SCHEMA });
    const result = ChallengeManifestSchema.safeParse(parsed);
    if (!result.success) {
      const first = result.error.issues[0];
      return {
        ok: false,
        error: `Invalid challenge.yaml (${first?.path.join('.') || 'root'}): ${first?.message || 'schema mismatch'}`,
      };
    }
    return { ok: true, manifest: result.data };
  } catch (err: unknown) {
    return {
      ok: false,
      error: `Failed to parse challenge.yaml: ${err instanceof Error ? err.message : 'invalid YAML'}`,
    };
  }
}
