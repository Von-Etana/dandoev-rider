// ============================================================
// Next.js Edge Middleware
// - Security headers on all responses
// - Request ID injection
// ============================================================
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

export function proxy(request: NextRequest) {
  const origin = request.headers.get('origin') || '';
  const isLocalOrigin = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin);
  if (request.nextUrl.pathname.startsWith('/api/') && request.method === 'OPTIONS' && isLocalOrigin) {
    return new NextResponse(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': origin,
        'Access-Control-Allow-Methods': 'GET,POST,PATCH,PUT,DELETE,OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization, Idempotency-Key, X-Request-Id',
        'Access-Control-Allow-Credentials': 'true',
      },
    });
  }

  if (request.nextUrl.pathname === '/') {
    const dest = process.env.NODE_ENV === 'development' && process.env.RIDE_PREVIEW === 'true' ? '/ride-admin' : '/admin';
    return NextResponse.redirect(new URL(dest, request.url));
  }
  const requestId = request.headers.get('x-request-id') || crypto.randomUUID();

  const response = NextResponse.next({
    request: {
      headers: new Headers({
        ...Object.fromEntries(request.headers),
        'x-request-id': requestId,
      }),
    },
  });

  // ---- Route Guarding ----
  const { pathname } = request.nextUrl;
  const protectedRoutes = ['/admin', '/ride-admin', '/fleet'];
  
  const isProtected = protectedRoutes.some(route => pathname.startsWith(route));
  const token = request.cookies.get('token')?.value;
  const refreshToken = request.cookies.get('refreshToken')?.value;

  const ridePreview = process.env.NODE_ENV === 'development' && process.env.RIDE_PREVIEW === 'true' && (pathname.startsWith('/ride-admin') || pathname.startsWith('/fleet'));
  if (isProtected && !ridePreview && !token && !refreshToken) {
    // Redirect to signin with return URL
    const url = new URL('/auth/signin', request.url);
    url.searchParams.set('redirect', pathname);
    return NextResponse.redirect(url);
  }

  // ---- Security Headers ----
  if (request.nextUrl.pathname.startsWith('/api/') && isLocalOrigin) {
    response.headers.set('Access-Control-Allow-Origin', origin);
    response.headers.set('Access-Control-Allow-Methods', 'GET,POST,PATCH,PUT,DELETE,OPTIONS');
    response.headers.set('Access-Control-Allow-Headers', 'Content-Type, Authorization, Idempotency-Key, X-Request-Id');
    response.headers.set('Access-Control-Allow-Credentials', 'true');
  }
  response.headers.set('X-Request-ID', requestId);
  response.headers.set('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload');
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('X-Frame-Options', 'DENY');
  response.headers.set('X-XSS-Protection', '1; mode=block');
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  response.headers.set(
    'Content-Security-Policy',
    "default-src 'self'; " +
      // Google Maps (admin Fleet Map) loads scripts, styles, fonts and data from Google.
      "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://maps.googleapis.com https://maps.gstatic.com; " +
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; " +
      "img-src 'self' data: blob: https:; " +
      "font-src 'self' data: https://fonts.gstatic.com; " +
      "media-src 'self' blob: mediastream:; " +
      "frame-src 'self' https://prove.mono.co https://connect.mono.co; " +
      "connect-src 'self' https://api.paystack.co https://api.withmono.com https://maps.googleapis.com https://*.googleapis.com https://*.gstatic.com; " +
      "worker-src 'self' blob:"
  );
  response.headers.set(
    'Permissions-Policy',
    'camera=(self), microphone=(), geolocation=(self), payment=(self)'
  );

  return response;
}

export const config = {
  matcher: [
    // Match all API routes and pages, skip static files and Next.js internals
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)',
  ],
};
