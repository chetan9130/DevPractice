import { createSupabaseServerClient } from '@/lib/supabase/server';
import { env } from '@/config/env';
import { TestResult } from '@/types/ide';
import { Database, Json } from '@/types/database.types';

export interface SubmissionRecord {
  id: string;
  userId: string;
  problemId: string;
  language?: string;
  files?: unknown;
  status: 'pending' | 'passed' | 'failed' | 'error';
  score: number;
  executionTimeMs?: number | null;
  testResults: TestResult[];
  createdAt: string;
}

type SubmissionRow = Database['public']['Tables']['submissions']['Row'];

function mapRowToRecord(row: SubmissionRow): SubmissionRecord {
  return {
    id: row.id,
    userId: row.user_id,
    problemId: row.problem_id,
    language: row.language,
    files: row.files,
    status: row.status,
    score: row.score,
    executionTimeMs: row.execution_time_ms,
    testResults: Array.isArray(row.test_results)
      ? (row.test_results as unknown as TestResult[])
      : [],
    createdAt: row.created_at,
  };
}

// In-memory fallback store when Supabase env vars are not configured
const submissionsStore = new Map<string, SubmissionRecord>();

export const submissionRepository = {
  async save(record: SubmissionRecord): Promise<SubmissionRecord> {
    if (env.supabaseUrl && env.supabaseAnonKey) {
      try {
        const supabase = await createSupabaseServerClient();
        const { data, error } = await supabase
          .from('submissions')
          .insert({
            user_id: record.userId,
            problem_id: record.problemId,
            language: record.language ?? 'javascript',
            files: (record.files ?? []) as Json,
            status: record.status,
            score: record.score,
            execution_time_ms: record.executionTimeMs ?? null,
            test_results: record.testResults as unknown as Json,
          })
          .select('*')
          .single();

        if (!error && data) {
          return mapRowToRecord(data);
        }
      } catch {
        // Fall through to in-memory store
      }
    }

    submissionsStore.set(record.id, record);
    return record;
  },

  async findById(id: string): Promise<SubmissionRecord | null> {
    if (env.supabaseUrl && env.supabaseAnonKey) {
      try {
        const supabase = await createSupabaseServerClient();
        const { data, error } = await supabase
          .from('submissions')
          .select('*')
          .eq('id', id)
          .maybeSingle();

        if (!error && data) {
          return mapRowToRecord(data);
        }
      } catch {
        // Fall through to in-memory store
      }
    }

    return submissionsStore.get(id) ?? null;
  },

  async findByUser(userId: string): Promise<SubmissionRecord[]> {
    if (env.supabaseUrl && env.supabaseAnonKey) {
      try {
        const supabase = await createSupabaseServerClient();
        const { data, error } = await supabase
          .from('submissions')
          .select('*')
          .eq('user_id', userId)
          .order('created_at', { ascending: false });

        if (!error && data) {
          return data.map(mapRowToRecord);
        }
      } catch {
        // Fall through to in-memory store
      }
    }

    return Array.from(submissionsStore.values()).filter((s) => s.userId === userId);
  },
};
