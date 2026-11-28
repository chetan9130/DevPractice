import { createSupabaseServerClient } from '@/lib/supabase/server';

export const ADMIN_ROLES = new Set(['instructor', 'org_admin', 'platform_admin']);

export async function getAuthUser() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return null;
  }
  return user;
}

export async function requireAdminUser() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return { status: 401 as const, user: null, role: null };
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .maybeSingle();

  const role = profile?.role ?? 'student';
  if (!ADMIN_ROLES.has(role)) {
    return { status: 403 as const, user, role };
  }

  return { status: 200 as const, user, role };
}
