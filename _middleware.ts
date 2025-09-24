// middleware.ts
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

// DEV-Schalter: Admin-Basic-Auth lokal komplett ausschalten, wenn gesetzt
const isDev = process.env.NODE_ENV !== "production";
const adminAuthDisabled =
  isDev && String(process.env.ADMIN_AUTH_DISABLED || "").trim() === "1";

function parseBasicAuth(auth: string | null) {
  if (!auth) return null;
  const [scheme, b64] = auth.split(" ");
  if (scheme !== "Basic" || !b64) return null;
  try {
    const [u, p] = Buffer.from(b64, "base64").toString("utf8").split(":");
    return { u, p };
  } catch {
    return null;
  }
}

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // DEV: Admin-Auth komplett aus, wenn Schalter aktiv
  if (adminAuthDisabled) {
    return NextResponse.next();
  }

  // Öffentlich für Mitarbeitende:
  // - Neue MA-App (/einsaetzeMH)
  // - Arbeitszeiten (/arbeitszeiten)
  // - MA-APIs (/api/ma/*)
  if (
    pathname === "/einsaetzeMH" ||
    pathname === "/arbeitszeiten" ||
    pathname.startsWith("/api/ma/")
  ) {
    return NextResponse.next();
  }

  // Alles andere: Basic Auth (Admin)
  const USER = process.env.BASIC_AUTH_USER || "";
  const PASS = process.env.BASIC_AUTH_PASS || "";

  // Wenn keine Credentials gesetzt sind, nichts schützen
  if (!USER || !PASS) return NextResponse.next();

  const creds = parseBasicAuth(req.headers.get("authorization"));
  if (!creds || creds.u !== USER || creds.p !== PASS) {
    return new NextResponse("Unauthorized", {
      status: 401,
      headers: { "WWW-Authenticate": 'Basic realm="Kolonnenplan Admin"' },
    });
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    // alles außer Next Assets/Favicon
    "/((?!_next|favicon.ico|public).*)",
  ],
};
