import { createClient } from '@supabase/supabase-js';
import { env } from '@/config/env';
import { Database } from '@/types/database.types';

/**
 * Admin Supabase client using service_role key (server-only, bypasses RLS).
 * Never import this file from client components.
 */
export function createSupabaseAdminClient() {
  if (!env.supabaseUrl || !env.supabaseServiceRoleKey) {
    throw new Error('Supabase URL and SUPABASE_SERVICE_ROLE_KEY are required for admin client.');
  }

  return createClient<Database>(env.supabaseUrl, env.supabaseServiceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
