// middleware.ts
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

function parseBasicAuth(auth: string | null) {
  if (!auth) return null;
  const [scheme, b64] = auth.split(' ');
  if (scheme !== 'Basic' || !b64) return null;
  try {
    const [u, p] = atob(b64).split(':');
    return { u, p };
  } catch {
    return null;
  }
}

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // Öffentlich: MA-Seite + MA-APIs
  if (pathname === '/einsaetzeMA' || pathname.startsWith('/api/ma/')) {
    return NextResponse.next();
  }

  // Alles andere: Basic Auth
  const USER = process.env.BASIC_AUTH_USER || '';
  const PASS = process.env.BASIC_AUTH_PASS || '';
  if (!USER || !PASS) return NextResponse.next();

  const creds = parseBasicAuth(req.headers.get('authorization'));
  if (!creds || creds.u !== USER || creds.p !== PASS) {
    return new NextResponse('Unauthorized', {
      status: 401,
      headers: { 'WWW-Authenticate': 'Basic realm="Kolonnenplan Admin"' },
    });
  }
  return NextResponse.next();
}

export const config = {
  matcher: [
    '/((?!_next|favicon.ico|public).*)',
  ],
};
