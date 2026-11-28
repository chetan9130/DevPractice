import { z } from 'zod';
import { SUPPORTED_LANGUAGES } from '@/lib/validation/problem';
import { SupportedLanguage, TestCase } from '@/types/ide';

export const MAX_CODE_LENGTH = 50_000;
export const MAX_FILES_COUNT = 10;
export const MAX_TEST_CASES = 20;

const executionFileSchema = z.object({
  name: z.string().min(1),
  content: z.string(),
});

const executionTestCaseSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  input: z.string(),
  expectedOutput: z.string(),
  isHidden: z.boolean().optional(),
  description: z.string().optional(),
});

export const executionPayloadSchema = z
  .object({
    language: z.enum(SUPPORTED_LANGUAGES),
    code: z.string().max(MAX_CODE_LENGTH, `Code exceeds maximum length of ${MAX_CODE_LENGTH} characters.`).default(''),
    files: z.array(executionFileSchema).max(MAX_FILES_COUNT, `Maximum ${MAX_FILES_COUNT} files allowed.`).optional(),
    stdin: z.string().default(''),
    testCases: z.array(executionTestCaseSchema).max(MAX_TEST_CASES, `Maximum ${MAX_TEST_CASES} test cases allowed.`).optional(),
  })
  .refine((d) => Boolean(d.code) || (d.files && d.files.length > 0), {
    message: 'Code or file contents must be provided.',
  });

export interface ExecutionPayload {
  language: SupportedLanguage;
  code: string;
  files?: Array<{ name: string; content: string }>;
  stdin?: string;
  testCases?: TestCase[];
}

export function validateExecutionPayload(
  body: unknown
): { ok: true; data: ExecutionPayload } | { ok: false; error: string } {
  const result = executionPayloadSchema.safeParse(body);
  if (!result.success) {
    return { ok: false, error: result.error.issues[0]?.message || 'Invalid execution payload.' };
  }
  return { ok: true, data: result.data };
}
