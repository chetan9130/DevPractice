import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { getToken } from 'next-auth/jwt';

// Routes that require authentication
const PROTECTED_ROUTES = ['/dashboard', '/onboarding'];

// API routes that require authentication (providers-status is intentionally public: returns non-secret booleans for login UI)
const PROTECTED_API_ROUTES = ['/api/execute', '/api/ai', '/api/user', '/api/progress', '/api/leaderboard'];

function applySecurityHeaders(response: NextResponse, request: NextRequest): NextResponse {
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('X-Frame-Options', 'DENY');
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  response.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');

  // Enforce HSTS when served over HTTPS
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

  // NextAuth routes and public provider status handle their own access
  if (pathname.startsWith('/api/auth/')) {
    return applySecurityHeaders(NextResponse.next(), request);
  }

  const token = await getToken({
    req: request,
    secret: process.env.NEXTAUTH_SECRET,
  });

  // Protect server-rendered pages
  const isProtectedRoute = PROTECTED_ROUTES.some((route) => pathname.startsWith(route));
  if (isProtectedRoute && !token) {
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('redirect', pathname);
    return applySecurityHeaders(NextResponse.redirect(loginUrl), request);
  }

  // Protect API routes at the middleware level
  const isProtectedApi = PROTECTED_API_ROUTES.some((route) => pathname.startsWith(route));
  if (isProtectedApi && !token) {
    return applySecurityHeaders(
      NextResponse.json({ error: 'Authentication required.' }, { status: 401 }),
      request
    );
  }

  return applySecurityHeaders(NextResponse.next(), request);
}

export const config = {
  matcher: [
    // Match all routes except static files and Next.js internals
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)',
  ],
};
