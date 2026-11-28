import { NextResponse } from 'next/server';

export async function GET() {
  return NextResponse.json(
    {
      google: true,
      github: true,
      microsoft: true,
    },
    {
      headers: {
        'Cache-Control': 'public, max-age=60, s-maxage=60',
      },
    }
  );
}
