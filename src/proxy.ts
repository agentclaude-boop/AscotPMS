import { NextResponse, type NextRequest } from 'next/server';

const SESSION_COOKIE = 'ascot_session';

/**
 * Schneller Vorab-Check: ohne Sitzungs-Cookie zur Anmeldung. Die eigentliche Prüfung
 * (Sitzung gültig, Rechte) passiert serverseitig in Seiten und Services.
 */
export function proxy(request: NextRequest) {
  if (!request.cookies.has(SESSION_COOKIE)) {
    return NextResponse.redirect(new URL('/login', request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!login|api/health|_next/static|_next/image|favicon.ico).*)'],
};
