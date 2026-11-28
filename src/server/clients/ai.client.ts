import { env } from '@/config/env';
import { AIPolicyMode } from '@/types/ide';

export interface AIHintResponse {
  hint: string;
  policyMode: AIPolicyMode;
}

export async function requestAIHint(params: {
  problemSlug: string;
  code: string;
  policyMode: AIPolicyMode;
  question?: string;
}): Promise<AIHintResponse> {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(`${env.aiServiceUrl}/hint`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        problem_slug: params.problemSlug,
        code: params.code,
        policy_mode: params.policyMode,
        user_question: params.question,
      }),
      signal: controller.signal,
    });
    clearTimeout(timeout);

    if (res.ok) {
      const data = await res.json();
      return { hint: data.hint, policyMode: params.policyMode };
    }
  } catch {
    // Fallback to deterministic policy guidance when local AI service is offline
  }

  if (params.policyMode === 'strict') {
    return {
      hint: '[Strict Assessment Policy] Direct code solutions are disabled. Inspect your error handling and edge-case return paths.',
      policyMode: params.policyMode,
    };
  }

  return {
    hint: `Check the main control flow and boundary conditions for \`${params.problemSlug}\`.`,
    policyMode: params.policyMode,
  };
}
