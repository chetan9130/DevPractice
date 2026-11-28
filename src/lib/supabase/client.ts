import { createBrowserClient } from '@supabase/ssr';
import { env } from '@/config/env';
import { Database } from '@/types/database.types';

/**
 * Browser-side Supabase client.
 */
export function createSupabaseBrowserClient() {
  return createBrowserClient<Database>(env.supabaseUrl, env.supabaseAnonKey);
}

export function isSupabaseConfigured(): boolean {
  return Boolean(env.supabaseUrl && env.supabaseAnonKey);
}
