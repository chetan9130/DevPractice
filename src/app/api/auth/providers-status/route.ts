import { NextResponse } from 'next/server';

/**
 * Public endpoint returning only non-secret booleans indicating which
 * OAuth providers are configured in the environment.
 * Used by /login and /signup before authentication.
 */
export async function GET() {
  return NextResponse.json(
    {
      google: Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET),
      github: Boolean(process.env.GITHUB_ID && process.env.GITHUB_SECRET),
      microsoft: Boolean(process.env.AZURE_AD_CLIENT_ID && process.env.AZURE_AD_CLIENT_SECRET),
    },
    {
      headers: {
        'Cache-Control': 'public, max-age=60, s-maxage=60',
      },
    }
  );
}
