import { NextRequest, NextResponse } from 'next/server';
import { requireAdminUser } from '@/server/auth';
import { problemInputSchema } from '@/lib/validation/problem';
import { problemService } from '@/server/services/problem.service';

export async function GET() {
  const auth = await requireAdminUser();
  if (auth.status === 401) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }
  if (auth.status === 403) {
    return NextResponse.json({ error: 'Forbidden: admin role required.' }, { status: 403 });
  }

  try {
    const problems = await problemService.listAdminProblems();
    return NextResponse.json({ problems });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Failed to load problems.' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireAdminUser();
  if (auth.status === 401) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }
  if (auth.status === 403) {
    return NextResponse.json({ error: 'Forbidden: admin role required.' }, { status: 403 });
  }

  try {
    const body = await req.json();
    const parsed = problemInputSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: parsed.error.issues[0]?.message || 'Validation failed.',
          fieldErrors: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const created = await problemService.createAdminProblem(parsed.data);
    return NextResponse.json({ problem: created }, { status: 201 });
  } catch (err: any) {
    const msg = err?.message || 'Failed to create problem.';
    const status = msg.toLowerCase().includes('duplicate') || msg.toLowerCase().includes('unique') ? 409 : 500;
    return NextResponse.json({ error: msg }, { status });
  }
}
