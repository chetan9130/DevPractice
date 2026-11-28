import { NextResponse } from 'next/server';
import { getAuthUser } from '@/server/auth';

export async function GET() {
  const user = await getAuthUser();
  if (!user) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }

  return NextResponse.json({
    google: true,
    github: true,
    microsoft: true,
  });
}
