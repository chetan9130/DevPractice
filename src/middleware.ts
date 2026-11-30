import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import { Database } from '@/types/database.types';

const PROTECTED_ROUTES = [
  '/dashboard',
  '/onboarding',
  '/problems',
  '/practice',
  '/projects',
  '/assessments',
  '/submissions',
  '/leaderboard',
  '/admin',
];

const PROTECTED_API_ROUTES = [
  '/api/execute',
  '/api/run',
  '/api/submit',
  '/api/submissions',
  '/api/ai',
  '/api/admin',
  '/api/profile',
  '/api/leaderboard',
  '/api/sessions',
];

function applySecurityHeaders(response: NextResponse, request: NextRequest): NextResponse {
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('X-Frame-Options', 'DENY');
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  response.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  if (request.nextUrl.protocol === 'https:') {
    response.headers.set(
      'Strict-Transport-Security',
      'max-age=63072000; includeSubDomains; preload'
    );
  }
  return response;
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  let response = NextResponse.next({ request });
  let isAuthenticated = false;

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (supabaseUrl && supabaseAnonKey) {
    const supabase = createServerClient<Database>(supabaseUrl, supabaseAnonKey, {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          );
        },
      },
    });

    const { data } = await supabase.auth.getUser();
    if (data.user) {
      isAuthenticated = true;
    }
  }

  const isProtectedRoute = PROTECTED_ROUTES.some((route) => pathname.startsWith(route));
  if (isProtectedRoute && !isAuthenticated) {
    const loginUrl = new URL('/login', request.url);
    const safeRedirect =
      pathname.startsWith('/') && !pathname.startsWith('//') ? pathname : '/dashboard';
    loginUrl.searchParams.set('redirect', safeRedirect);
    return applySecurityHeaders(NextResponse.redirect(loginUrl), request);
  }

  const isProtectedApi = PROTECTED_API_ROUTES.some((route) => pathname.startsWith(route));
  if (isProtectedApi && !isAuthenticated) {
    return applySecurityHeaders(
      NextResponse.json({ error: 'Authentication required.' }, { status: 401 }),
      request
    );
  }

  return applySecurityHeaders(response, request);
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|vs/|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)',
  ],
};
