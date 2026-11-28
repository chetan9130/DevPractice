import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { getToken } from 'next-auth/jwt';

/**
 * ✅ SECURITY FIX [MEDIUM-03]: Server-side middleware for route protection.
 *
 * Previously, all auth checks were client-side only (localStorage).
 * This middleware enforces server-side session validation for protected routes
 * and API endpoints, using NextAuth JWT tokens.
 */

// Routes that require authentication
const PROTECTED_ROUTES = ['/dashboard', '/onboarding'];

// API routes that require authentication (beyond their own checks)
const PROTECTED_API_ROUTES = ['/api/execute', '/api/auth/providers-status'];

// Public routes that should NOT redirect if authenticated
const AUTH_ROUTES = ['/login', '/signup'];

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Skip NextAuth API routes — they handle their own auth
  if (pathname.startsWith('/api/auth/') && !pathname.startsWith('/api/auth/providers-status')) {
    return NextResponse.next();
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
    return NextResponse.redirect(loginUrl);
  }

  // Protect API routes at the middleware level
  const isProtectedApi = PROTECTED_API_ROUTES.some((route) => pathname.startsWith(route));
  if (isProtectedApi && !token) {
    return NextResponse.json(
      { error: 'Authentication required.' },
      { status: 401 }
    );
  }

  // Add security headers to all responses
  const response = NextResponse.next();
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('X-Frame-Options', 'DENY');
  response.headers.set('X-XSS-Protection', '1; mode=block');
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  response.headers.set(
    'Permissions-Policy',
    'camera=(), microphone=(), geolocation=()'
  );

  return response;
}

export const config = {
  matcher: [
    // Match all routes except static files and Next.js internals
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)',
  ],
};
