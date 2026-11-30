import { NextRequest, NextResponse } from 'next/server';
import { getAuthUser } from '@/server/auth';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';

const ALLOWED_GOALS = new Set(['debugging', 'fullstack', 'interview']);
const ALLOWED_LEVELS = new Set(['beginner', 'intermediate', 'advanced']);
const ALLOWED_LANGS = new Set(['javascript', 'python', 'java', 'cpp']);

export async function GET() {
  const user = await getAuthUser();
  if (!user) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }

  try {
    const admin = createSupabaseAdminClient();
    const { data: existing, error: readErr } = await admin
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .maybeSingle();

    if (!readErr && existing) {
      return NextResponse.json({ profile: existing });
    }

    const email = user.email ?? '';
    const name =
      (user.user_metadata?.name as string | undefined) ||
      (user.user_metadata?.full_name as string | undefined) ||
      email.split('@')[0] ||
      'Learner';

    const { data: created, error: insertErr } = await admin
      .from('profiles')
      .upsert(
        {
          id: user.id,
          email,
          name,
          role: 'learner',
        },
        { onConflict: 'id' }
      )
      .select('*')
      .single();

    if (insertErr) {
      return NextResponse.json({ error: insertErr.message }, { status: 500 });
    }

    return NextResponse.json({ profile: created });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load profile.' },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const user = await getAuthUser();
  if (!user) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }

  let body: {
    goal?: string;
    experienceLevel?: string;
    preferredLanguage?: string;
    onboarded?: boolean;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  if (body.goal && !ALLOWED_GOALS.has(body.goal)) {
    return NextResponse.json({ error: 'Invalid goal.' }, { status: 400 });
  }
  if (body.experienceLevel && !ALLOWED_LEVELS.has(body.experienceLevel)) {
    return NextResponse.json({ error: 'Invalid experience level.' }, { status: 400 });
  }
  if (body.preferredLanguage && !ALLOWED_LANGS.has(body.preferredLanguage)) {
    return NextResponse.json({ error: 'Invalid preferred language.' }, { status: 400 });
  }

  try {
    const admin = createSupabaseAdminClient();
    const email = user.email ?? '';
    const name =
      (user.user_metadata?.name as string | undefined) ||
      (user.user_metadata?.full_name as string | undefined) ||
      email.split('@')[0] ||
      'Learner';

    const { data: existingProfile } = await admin
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .maybeSingle();

    const { data, error } = await admin
      .from('profiles')
      .upsert(
        {
          id: user.id,
          email,
          name,
          role: existingProfile?.role || 'learner',
          goal: body.goal ?? null,
          experience_level: body.experienceLevel ?? null,
          preferred_language: body.preferredLanguage ?? null,
          onboarded: body.onboarded ?? true,
        },
        { onConflict: 'id' }
      )
      .select('*')
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ profile: data });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to update profile.' },
      { status: 500 }
    );
  }
}
