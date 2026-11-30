import crypto from 'node:crypto';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { env } from '@/config/env';
import { AIPolicyMode } from '@/types/ide';

export type SessionStatus = 'active' | 'submitted' | 'expired' | 'ended';

export interface AssessmentSessionRecord {
  id: string;
  userId: string;
  problemSlug: string;
  policyMode: AIPolicyMode;
  status: SessionStatus;
  durationMinutes: number;
  aiRequestsUsed: number;
  aiRequestLimit: number;
  startedAt: string;
  expiresAt: string;
  endedAt: string | null;
}

const memorySessions = new Map<string, AssessmentSessionRecord>();

function mapRow(row: Record<string, unknown>): AssessmentSessionRecord {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    problemSlug: String(row.problem_slug),
    policyMode: (row.policy_mode as AIPolicyMode) || 'guided',
    status: (row.status as SessionStatus) || 'active',
    durationMinutes: Number(row.duration_minutes || 45),
    aiRequestsUsed: Number(row.ai_requests_used || 0),
    aiRequestLimit: Number(row.ai_request_limit || 20),
    startedAt: String(row.started_at),
    expiresAt: String(row.expires_at),
    endedAt: row.ended_at ? String(row.ended_at) : null,
  };
}

export function getAllowedCapabilities(policyMode: AIPolicyMode) {
  return {
    explainErrors: true,
    progressiveHints: true,
    directCodePatch: policyMode !== 'strict',
    fullSolution: policyMode === 'learning',
    revealHiddenTests: false,
  };
}

export function computeRemainingSeconds(session: AssessmentSessionRecord): number {
  if (session.status !== 'active') return 0;
  const diffMs = new Date(session.expiresAt).getTime() - Date.now();
  return Math.max(0, Math.floor(diffMs / 1000));
}

export const sessionRepository = {
  async create(params: {
    userId: string;
    problemSlug: string;
    policyMode: AIPolicyMode;
    durationMinutes: number;
    aiRequestLimit?: number;
  }): Promise<AssessmentSessionRecord> {
    const startedAt = new Date();
    const expiresAt = new Date(startedAt.getTime() + params.durationMinutes * 60_000);
    const aiRequestLimit =
      params.aiRequestLimit ?? (params.policyMode === 'strict' ? 5 : params.policyMode === 'guided' ? 15 : 30);

    const fallback: AssessmentSessionRecord = {
      id: crypto.randomUUID(),
      userId: params.userId,
      problemSlug: params.problemSlug,
      policyMode: params.policyMode,
      status: 'active',
      durationMinutes: params.durationMinutes,
      aiRequestsUsed: 0,
      aiRequestLimit,
      startedAt: startedAt.toISOString(),
      expiresAt: expiresAt.toISOString(),
      endedAt: null,
    };

    if (env.supabaseUrl && env.supabaseServiceRoleKey) {
      try {
        const admin = createSupabaseAdminClient() as unknown as {
          from: (t: string) => any;
        };
        const { data, error } = await admin
          .from('assessment_sessions')
          .insert({
            id: fallback.id,
            user_id: fallback.userId,
            problem_slug: fallback.problemSlug,
            policy_mode: fallback.policyMode,
            status: fallback.status,
            duration_minutes: fallback.durationMinutes,
            ai_requests_used: 0,
            ai_request_limit: fallback.aiRequestLimit,
            started_at: fallback.startedAt,
            expires_at: fallback.expiresAt,
          })
          .select('*')
          .single();

        if (!error && data) {
          const mapped = mapRow(data);
          memorySessions.set(mapped.id, mapped);
          return mapped;
        }
      } catch {
        // Fallback to in-memory store if migration 0004 not yet applied
      }
    }

    memorySessions.set(fallback.id, fallback);
    return fallback;
  },

  async findByIdForUser(id: string, userId: string): Promise<AssessmentSessionRecord | null> {
    if (env.supabaseUrl && env.supabaseServiceRoleKey) {
      try {
        const admin = createSupabaseAdminClient() as unknown as {
          from: (t: string) => any;
        };
        const { data, error } = await admin
          .from('assessment_sessions')
          .select('*')
          .eq('id', id)
          .eq('user_id', userId)
          .maybeSingle();

        if (!error && data) {
          const mapped = mapRow(data);
          memorySessions.set(mapped.id, mapped);
          return mapped;
        }
      } catch {
        // Fallback to in-memory
      }
    }

    const mem = memorySessions.get(id);
    return mem && mem.userId === userId ? mem : null;
  },

  async listByUser(userId: string): Promise<AssessmentSessionRecord[]> {
    if (env.supabaseUrl && env.supabaseServiceRoleKey) {
      try {
        const admin = createSupabaseAdminClient() as unknown as {
          from: (t: string) => any;
        };
        const { data, error } = await admin
          .from('assessment_sessions')
          .select('*')
          .eq('user_id', userId)
          .order('started_at', { ascending: false })
          .limit(20);

        if (!error && Array.isArray(data)) {
          return data.map(mapRow);
        }
      } catch {
        // Fallback to in-memory
      }
    }

    return Array.from(memorySessions.values())
      .filter((s) => s.userId === userId)
      .sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  },

  async incrementAiUsage(id: string, userId: string): Promise<AssessmentSessionRecord | null> {
    const session = await this.findByIdForUser(id, userId);
    if (!session) return null;

    const updated: AssessmentSessionRecord = {
      ...session,
      aiRequestsUsed: session.aiRequestsUsed + 1,
    };
    memorySessions.set(id, updated);

    if (env.supabaseUrl && env.supabaseServiceRoleKey) {
      try {
        const admin = createSupabaseAdminClient() as unknown as {
          from: (t: string) => any;
        };
        await admin
          .from('assessment_sessions')
          .update({ ai_requests_used: updated.aiRequestsUsed })
          .eq('id', id)
          .eq('user_id', userId);
      } catch {
        // Ignore if migration not yet applied
      }
    }

    return updated;
  },

  async endSession(
    id: string,
    userId: string,
    finalStatus: 'submitted' | 'expired' | 'ended' = 'ended'
  ): Promise<AssessmentSessionRecord | null> {
    const session = await this.findByIdForUser(id, userId);
    if (!session) return null;

    const endedAt = new Date().toISOString();
    const updated: AssessmentSessionRecord = {
      ...session,
      status: finalStatus,
      endedAt,
    };
    memorySessions.set(id, updated);

    if (env.supabaseUrl && env.supabaseServiceRoleKey) {
      try {
        const admin = createSupabaseAdminClient() as unknown as {
          from: (t: string) => any;
        };
        await admin
          .from('assessment_sessions')
          .update({ status: finalStatus, ended_at: endedAt })
          .eq('id', id)
          .eq('user_id', userId);
      } catch {
        // Ignore if migration not yet applied
      }
    }

    return updated;
  },
};
