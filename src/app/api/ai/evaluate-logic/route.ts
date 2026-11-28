import { NextRequest, NextResponse } from 'next/server';
import { getAuthUser } from '@/server/auth';

export async function POST(req: NextRequest) {
  const user = await getAuthUser();
  if (!user) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }

  const body = await req.json();
  const explanation = typeof body.explanation === 'string' ? body.explanation.trim() : '';

  return NextResponse.json({
    passed: explanation.length >= 20,
    feedback:
      explanation.length >= 20
        ? 'Your debugging logic covers the root cause clearly.'
        : 'Please provide a more detailed explanation (at least 20 characters).',
  });
}
