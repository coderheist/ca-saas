// ===========================================
// Next.js Middleware
// ===========================================
// Handles authentication, correlation IDs, and firm isolation
// ===========================================

import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { getToken } from 'next-auth/jwt';

/**
 * Generate a correlation ID for request tracing
 */
function generateCorrelationId(): string {
  return `req-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 9)}`;
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  
  // Generate correlation ID for every request
  const correlationId = request.headers.get('x-correlation-id') || generateCorrelationId();
  
  // Create response with correlation ID header
  const response = NextResponse.next();
  response.headers.set('x-correlation-id', correlationId);

  // Public routes - always allowed
  const publicRoutes = ['/', '/auth', '/login', '/signup', '/pricing', '/about', '/contact', '/privacy', '/terms'];
  if (publicRoutes.some(route => pathname === route || pathname.startsWith(route + '/'))) {
    return response;
  }

  // API routes handle their own auth (except we check auth API)
  if (pathname.startsWith('/api/') && !pathname.startsWith('/api/auth')) {
    // Add correlation ID to API responses
    const apiResponse = NextResponse.next();
    apiResponse.headers.set('x-correlation-id', correlationId);
    return apiResponse;
  }

  // Allow auth API routes
  if (pathname.startsWith('/api/auth')) {
    return response;
  }

  // Allow static files
  if (pathname.startsWith('/_next/') || pathname.includes('.')) {
    return response;
  }

  // Check for session token
  const token = await getToken({ 
    req: request, 
    secret: process.env.NEXTAUTH_SECRET 
  });

  // Redirect to login if no token
  if (!token) {
    const signInUrl = new URL('/login', request.url);
    signInUrl.searchParams.set('callbackUrl', pathname);
    return NextResponse.redirect(signInUrl);
  }

  // Check if user needs to create a firm (onboarding)
  // Skip this check for onboarding page itself
  if (pathname !== '/onboarding' && !token.firmId) {
    return NextResponse.redirect(new URL('/onboarding', request.url));
  }

  return response;
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|public/).*)',
  ],
};
