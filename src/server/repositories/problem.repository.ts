import { createSupabaseServerClient } from '@/lib/supabase/server';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { env } from '@/config/env';
import { Database, Json } from '@/types/database.types';
import { ProblemInput, ProblemListFilter, ProblemUpdateInput } from '@/lib/validation/problem';
import {
  Challenge,
  IDEFile,
  ProblemCategory,
  ProblemListItem,
  ProblemStatus,
  SupportedLanguage,
  TestCase,
} from '@/types/ide';

type PublicProblemRow = Database['public']['Views']['public_problems']['Row'];
type AdminProblemRow = Database['public']['Tables']['problems']['Row'];

function mapPublicRowToChallenge(row: PublicProblemRow): Challenge {
  const initialFiles = Array.isArray(row.initial_files)
    ? (row.initial_files as unknown as IDEFile[])
    : [];
  const sampleTests = Array.isArray(row.sample_tests)
    ? (row.sample_tests as unknown as TestCase[]).filter((t) => !t.isHidden)
    : [];

  return {
    id: row.slug,
    dbId: row.id,
    title: row.title,
    mode: row.mode,
    category: row.category as ProblemCategory,
    language: row.language as SupportedLanguage,
    difficulty: row.difficulty,
    estimatedTime: '30m',
    description: row.description,
    instructions: row.instructions ? row.instructions.split('\n').filter(Boolean) : [],
    initialFiles,
    testCases: sampleTests,
    solutionHints: [],
    tags: row.tags ?? [],
    aiEnabled: row.ai_enabled,
    isPublished: row.is_published,
    updatedAt: row.updated_at,
  };
}

export interface AdminProblemRecord {
  id: string;
  slug: string;
  title: string;
  description: string;
  instructions: string;
  language: SupportedLanguage;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  category: ProblemCategory;
  mode: 'debugging' | 'rescue' | 'feature' | 'interview';
  tags: string[];
  initialFiles: IDEFile[];
  sampleTests: TestCase[];
  hiddenTests: TestCase[];
  aiEnabled: boolean;
  isPublished: boolean;
  createdAt: string;
  updatedAt: string;
}

function mapAdminRow(row: AdminProblemRow): AdminProblemRecord {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    description: row.description,
    instructions: row.instructions,
    language: row.language as SupportedLanguage,
    difficulty: row.difficulty,
    category: row.category as ProblemCategory,
    mode: row.mode,
    tags: row.tags ?? [],
    initialFiles: Array.isArray(row.initial_files) ? (row.initial_files as unknown as IDEFile[]) : [],
    sampleTests: Array.isArray(row.sample_tests) ? (row.sample_tests as unknown as TestCase[]) : [],
    hiddenTests: Array.isArray(row.hidden_tests) ? (row.hidden_tests as unknown as TestCase[]) : [],
    aiEnabled: row.ai_enabled,
    isPublished: row.is_published,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/**
 * Repository for problem/challenge data access (Supabase only — no hardcoded problems).
 */
export const problemRepository = {
  async findPublishedListings(
    filters: ProblemListFilter,
    userId?: string
  ): Promise<{ items: ProblemListItem[]; total: number }> {
    if (!env.supabaseUrl || !env.supabaseAnonKey) {
      return { items: [], total: 0 };
    }

    const supabase = await createSupabaseServerClient();
    let query = supabase
      .from('public_problems')
      .select('id, slug, title, difficulty, category, tags, language', { count: 'exact' });

    if (filters.category !== 'all') {
      query = query.eq('category', filters.category);
    }
    if (filters.difficulty !== 'all') {
      query = query.eq('difficulty', filters.difficulty);
    }
    if (filters.language !== 'all') {
      query = query.eq('language', filters.language);
    }
    if (filters.search) {
      query = query.ilike('title', `%${filters.search}%`);
    }

    const from = (filters.page - 1) * filters.pageSize;
    const to = from + filters.pageSize - 1;

    const { data, count, error } = await query
      .order('created_at', { ascending: false })
      .range(from, to);

    if (error && error.message.includes('public_problems')) {
      // Fallback when migration 0003_problem_categories.sql has not been applied yet (excludes hidden_tests)
      let baseQuery = supabase
        .from('problems')
        .select('id, slug, title, difficulty, language, created_at', { count: 'exact' })
        .eq('is_published', true);

      if (filters.difficulty !== 'all') {
        baseQuery = baseQuery.eq('difficulty', filters.difficulty);
      }
      if (filters.language !== 'all') {
        baseQuery = baseQuery.eq('language', filters.language);
      }
      if (filters.search) {
        baseQuery = baseQuery.ilike('title', `%${filters.search}%`);
      }

      const fallbackRes = await baseQuery
        .order('created_at', { ascending: false })
        .range(from, to);

      if (fallbackRes.error || !fallbackRes.data) {
        throw new Error(fallbackRes.error?.message || 'Failed to fetch published problems.');
      }

      const items: ProblemListItem[] = fallbackRes.data.map((row) => ({
        id: row.id,
        slug: row.slug,
        title: row.title,
        difficulty: row.difficulty,
        category: 'web-development' as ProblemCategory,
        tags: [],
        language: row.language as SupportedLanguage,
        status: 'unsolved' as ProblemStatus,
      }));

      return { items, total: fallbackRes.count ?? items.length };
    }

    if (error || !data) {
      throw new Error(error?.message || 'Failed to fetch published problems.');
    }

    const progressMap = new Map<string, ProblemStatus>();
    if (userId && data.length > 0) {
      const problemIds = data.map((row) => row.id);
      const { data: progressRows } = await supabase
        .from('user_progress')
        .select('problem_id, status')
        .eq('user_id', userId)
        .in('problem_id', problemIds);

      if (progressRows) {
        for (const p of progressRows) {
          progressMap.set(p.problem_id, p.status);
        }
      }
    }

    const items: ProblemListItem[] = data.map((row) => ({
      id: row.id,
      slug: row.slug,
      title: row.title,
      difficulty: row.difficulty,
      category: row.category as ProblemCategory,
      tags: row.tags ?? [],
      language: row.language as SupportedLanguage,
      status: progressMap.get(row.id) ?? 'unsolved',
    }));

    return { items, total: count ?? items.length };
  },

  async findBySlug(slug: string): Promise<Challenge | null> {
    if (!env.supabaseUrl || !env.supabaseAnonKey) {
      return null;
    }

    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from('public_problems')
      .select('*')
      .eq('slug', slug)
      .maybeSingle();

    if (error && error.message.includes('public_problems')) {
      // Fallback when migration 0003_problem_categories.sql has not been applied yet (excludes hidden_tests)
      const fallback = await supabase
        .from('problems')
        .select('id, slug, title, description, language, difficulty, mode, initial_files, sample_tests, is_published, created_at')
        .eq('slug', slug)
        .eq('is_published', true)
        .maybeSingle();

      if (fallback.error || !fallback.data) {
        return null;
      }

      const r = fallback.data;
      return mapPublicRowToChallenge({
        id: r.id,
        slug: r.slug,
        title: r.title,
        description: r.description,
        instructions: '',
        language: r.language,
        difficulty: r.difficulty,
        category: 'web-development',
        mode: r.mode,
        tags: [],
        initial_files: r.initial_files,
        sample_tests: r.sample_tests,
        ai_enabled: true,
        is_published: r.is_published,
        created_at: r.created_at,
        updated_at: r.created_at,
      });
    }

    if (error || !data) {
      return null;
    }

    return mapPublicRowToChallenge(data);
  },

  async findAllTestCasesForGrading(slug: string): Promise<TestCase[]> {
    if (!env.supabaseUrl || !env.supabaseServiceRoleKey) {
      return [];
    }

    const admin = createSupabaseAdminClient();
    const { data, error } = await admin
      .from('problems')
      .select('sample_tests, hidden_tests')
      .eq('slug', slug)
      .maybeSingle();

    if (error || !data) {
      return [];
    }

    const sample = Array.isArray(data.sample_tests) ? (data.sample_tests as unknown as TestCase[]) : [];
    const hidden = Array.isArray(data.hidden_tests) ? (data.hidden_tests as unknown as TestCase[]) : [];
    return [...sample, ...hidden];
  },

  // --- Admin operations (use service-role client after server role check) ---
  async findAllAdmin(): Promise<AdminProblemRecord[]> {
    const admin = createSupabaseAdminClient();
    const { data, error } = await admin
      .from('problems')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      throw new Error(error.message);
    }
    return (data ?? []).map((row) =>
      mapAdminRow({
        ...row,
        instructions: row.instructions ?? '',
        category: row.category ?? 'web-development',
        tags: row.tags ?? [],
        ai_enabled: row.ai_enabled ?? true,
        updated_at: row.updated_at ?? row.created_at,
      })
    );
  },

  async findByIdAdmin(id: string): Promise<AdminProblemRecord | null> {
    const admin = createSupabaseAdminClient();
    const { data, error } = await admin
      .from('problems')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    if (error) {
      throw new Error(error.message);
    }
    return data ? mapAdminRow(data) : null;
  },

  async createAdmin(input: ProblemInput): Promise<AdminProblemRecord> {
    const admin = createSupabaseAdminClient();
    const sampleTests = input.testCases.filter((t) => !t.isHidden);
    const hiddenTests = input.testCases.filter((t) => t.isHidden);

    const { data, error } = await admin
      .from('problems')
      .insert({
        slug: input.slug,
        title: input.title,
        description: input.description,
        instructions: input.instructions,
        language: input.language,
        difficulty: input.difficulty,
        category: input.category,
        mode: input.mode,
        tags: input.tags,
        initial_files: input.initialFiles as unknown as Json,
        sample_tests: sampleTests as unknown as Json,
        hidden_tests: hiddenTests as unknown as Json,
        ai_enabled: input.aiEnabled,
        is_published: input.isPublished,
      })
      .select('*')
      .single();

    if (error || !data) {
      throw new Error(error?.message || 'Failed to create problem.');
    }
    return mapAdminRow(data);
  },

  async updateAdmin(id: string, input: ProblemUpdateInput): Promise<AdminProblemRecord> {
    const admin = createSupabaseAdminClient();
    const payload: Database['public']['Tables']['problems']['Update'] = {
      updated_at: new Date().toISOString(),
    };

    if (input.slug !== undefined) payload.slug = input.slug;
    if (input.title !== undefined) payload.title = input.title;
    if (input.description !== undefined) payload.description = input.description;
    if (input.instructions !== undefined) payload.instructions = input.instructions;
    if (input.language !== undefined) payload.language = input.language;
    if (input.difficulty !== undefined) payload.difficulty = input.difficulty;
    if (input.category !== undefined) payload.category = input.category;
    if (input.mode !== undefined) payload.mode = input.mode;
    if (input.tags !== undefined) payload.tags = input.tags;
    if (input.initialFiles !== undefined) {
      payload.initial_files = input.initialFiles as unknown as Json;
    }
    if (input.testCases !== undefined) {
      payload.sample_tests = input.testCases.filter((t) => !t.isHidden) as unknown as Json;
      payload.hidden_tests = input.testCases.filter((t) => t.isHidden) as unknown as Json;
    }
    if (input.aiEnabled !== undefined) payload.ai_enabled = input.aiEnabled;
    if (input.isPublished !== undefined) payload.is_published = input.isPublished;

    const { data, error } = await admin
      .from('problems')
      .update(payload)
      .eq('id', id)
      .select('*')
      .single();

    if (error || !data) {
      throw new Error(error?.message || 'Failed to update problem.');
    }
    return mapAdminRow(data);
  },

  async deleteAdmin(id: string): Promise<void> {
    const admin = createSupabaseAdminClient();
    const { error } = await admin.from('problems').delete().eq('id', id);
    if (error) {
      throw new Error(error.message);
    }
  },
};
