import { NextRequest, NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { env } from '@/config/env';

/**
 * Supabase OAuth callback route handler.
 * Exchanges the auth code for a Supabase session cookie, ensures a profiles row exists,
 * and redirects safely to a relative path.
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get('code');
  const rawNext = searchParams.get('next') ?? '/dashboard';
  const next = rawNext.startsWith('/') && !rawNext.startsWith('//') ? rawNext : '/dashboard';

  if (code && env.supabaseUrl && env.supabaseAnonKey) {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) {
      return NextResponse.redirect(`${origin}/login?error=oauth_callback_failed`);
    }

    if (data.user) {
      const email = data.user.email ?? '';
      const name =
        (data.user.user_metadata?.name as string | undefined) ||
        (data.user.user_metadata?.full_name as string | undefined) ||
        email.split('@')[0] ||
        'Student';

      await supabase.from('profiles').upsert(
        {
          id: data.user.id,
          email,
          name,
          role: 'student',
        },
        { onConflict: 'id', ignoreDuplicates: true }
      );
    }
  }

  return NextResponse.redirect(`${origin}${next}`);
}
