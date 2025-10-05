// src/pages/api/admin/_authMini.ts
import type { NextApiRequest, NextApiResponse } from "next";

function envBool(name: string, fallback = false) {
  const v = String(process.env[name] ?? "").trim().toLowerCase();
  if (["1", "true", "yes", "on"].includes(v)) return true;
  if (["0", "false", "no", "off"].includes(v)) return false;
  return fallback;
}

export function requireAdminBasicAuth(req: NextApiRequest, res: NextApiResponse): boolean {
  const isDev = process.env.NODE_ENV !== "production";
  const devBypass = isDev && envBool("ADMIN_AUTH_DISABLED", false);
  if (devBypass) return true;

  const USER = String(process.env.BASIC_AUTH_USER || "").trim();
  const PASS = String(process.env.BASIC_AUTH_PASS || "").trim();

  if (!USER || !PASS) {
    // Wenn keine Credentials gesetzt sind, blockieren wir sicherheitshalber
    res.setHeader("WWW-Authenticate", 'Basic realm="Admin"');
    res.status(401).json({ error: "Admin Basic Auth nicht konfiguriert." });
    return false;
  }

  const header = String(req.headers.authorization || "");
  if (!header.startsWith("Basic ")) {
    res.setHeader("WWW-Authenticate", 'Basic realm="Admin"');
    res.status(401).end();
    return false;
  }

  try {
    const enc = header.slice(6);
    const [user, pass] = Buffer.from(enc, "base64").toString("utf8").split(":");
    if (user === USER && pass === PASS) return true;
  } catch {
    /* ignore */
  }

  res.setHeader("WWW-Authenticate", 'Basic realm="Admin"');
  res.status(401).end();
  return false;
}
