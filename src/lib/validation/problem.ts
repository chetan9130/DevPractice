import { z } from 'zod';

export const PROBLEM_CATEGORIES = [
  'web-development',
  'full-stack',
  'ai',
  'machine-learning',
] as const;

export const PROBLEM_CATEGORY_LABELS: Record<(typeof PROBLEM_CATEGORIES)[number], string> = {
  'web-development': 'Web Development',
  'full-stack': 'Full Stack',
  ai: 'AI',
  'machine-learning': 'Machine Learning',
};

export const PROBLEM_DIFFICULTIES = ['Easy', 'Medium', 'Hard'] as const;

export const PROBLEM_MODES = ['debugging', 'rescue', 'feature', 'interview'] as const;

export const SUPPORTED_LANGUAGES = [
  'javascript',
  'typescript',
  'python',
  'java',
  'c',
  'cpp',
] as const;

export const starterFileSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1, 'File name is required'),
  path: z.string().min(1, 'File path is required'),
  content: z.string(),
  language: z.enum([
    'javascript',
    'typescript',
    'python',
    'java',
    'c',
    'cpp',
    'json',
    'markdown',
    'plaintext',
  ]),
});

export const testCaseSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1, 'Test name is required'),
  input: z.string(),
  expectedOutput: z.string().min(1, 'Expected output is required'),
  isHidden: z.boolean().default(false),
  description: z.string().optional(),
});

export const problemInputSchema = z
  .object({
    slug: z
      .string()
      .min(2, 'Slug must be at least 2 characters')
      .regex(/^[a-z0-9-]+$/, 'Slug must contain lowercase letters, numbers, and hyphens only'),
    title: z.string().min(3, 'Title must be at least 3 characters').max(140),
    description: z.string().min(10, 'Description must be at least 10 characters'),
    instructions: z.string().default(''),
    language: z.enum(SUPPORTED_LANGUAGES).default('javascript'),
    difficulty: z.enum(PROBLEM_DIFFICULTIES).default('Easy'),
    category: z.enum(PROBLEM_CATEGORIES).default('web-development'),
    mode: z.enum(PROBLEM_MODES).default('debugging'),
    tags: z.array(z.string().trim().min(1)).default([]),
    initialFiles: z.array(starterFileSchema).default([]),
    testCases: z.array(testCaseSchema).default([]),
    aiEnabled: z.boolean().default(true),
    isPublished: z.boolean().default(false),
  })
  .superRefine((data, ctx) => {
    if (data.isPublished) {
      if (data.initialFiles.length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['initialFiles'],
          message: 'At least one starter file is required before publishing.',
        });
      }
      if (data.testCases.length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['testCases'],
          message: 'At least one test case is required before publishing.',
        });
      }
    }
  });

export const problemUpdateSchema = z.object({
  slug: z
    .string()
    .min(2)
    .regex(/^[a-z0-9-]+$/)
    .optional(),
  title: z.string().min(3).max(140).optional(),
  description: z.string().min(10).optional(),
  instructions: z.string().optional(),
  language: z.enum(SUPPORTED_LANGUAGES).optional(),
  difficulty: z.enum(PROBLEM_DIFFICULTIES).optional(),
  category: z.enum(PROBLEM_CATEGORIES).optional(),
  mode: z.enum(PROBLEM_MODES).optional(),
  tags: z.array(z.string().trim().min(1)).optional(),
  initialFiles: z.array(starterFileSchema).optional(),
  testCases: z.array(testCaseSchema).optional(),
  aiEnabled: z.boolean().optional(),
  isPublished: z.boolean().optional(),
});

export type ProblemInput = z.infer<typeof problemInputSchema>;
export type ProblemUpdateInput = z.infer<typeof problemUpdateSchema>;

export const problemListFilterSchema = z.object({
  category: z.enum([...PROBLEM_CATEGORIES, 'all']).default('web-development'),
  difficulty: z.enum([...PROBLEM_DIFFICULTIES, 'all']).default('all'),
  language: z.enum([...SUPPORTED_LANGUAGES, 'all']).default('all'),
  search: z.string().trim().default(''),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
});

export type ProblemListFilter = z.infer<typeof problemListFilterSchema>;
