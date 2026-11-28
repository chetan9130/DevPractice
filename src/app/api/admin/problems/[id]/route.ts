import { NextRequest, NextResponse } from 'next/server';
import { requireAdminUser } from '@/server/auth';
import { problemUpdateSchema } from '@/lib/validation/problem';
import { problemService } from '@/server/services/problem.service';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdminUser();
  if (auth.status === 401) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }
  if (auth.status === 403) {
    return NextResponse.json({ error: 'Forbidden: admin role required.' }, { status: 403 });
  }

  try {
    const { id } = await context.params;
    const body = await req.json();
    const parsed = problemUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: parsed.error.issues[0]?.message || 'Validation failed.',
          fieldErrors: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const updated = await problemService.updateAdminProblem(id, parsed.data);
    return NextResponse.json({ problem: updated });
  } catch (err: any) {
    const msg = err?.message || 'Failed to update problem.';
    const status = msg.includes('not found') ? 404 : msg.includes('required before publishing') ? 400 : 500;
    return NextResponse.json({ error: msg }, { status });
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdminUser();
  if (auth.status === 401) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }
  if (auth.status === 403) {
    return NextResponse.json({ error: 'Forbidden: admin role required.' }, { status: 403 });
  }

  try {
    const { id } = await context.params;
    await problemService.deleteAdminProblem(id);
    return NextResponse.json({ deleted: true });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Failed to delete problem.' }, { status: 500 });
  }
}
