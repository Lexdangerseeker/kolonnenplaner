// src/pages/api/_basicAuth.ts
import type { NextApiRequest, NextApiResponse } from "next";

export function assertBasicAuth(req: NextApiRequest, res: NextApiResponse) {
  const USER = process.env.BASIC_AUTH_USER || "";
  const PASS = process.env.BASIC_AUTH_PASS || "";
  if (!USER || !PASS) {
    res.status(500).end("Admin auth misconfigured");
    return false;
  }

  const hdr = req.headers.authorization || "";
  const [scheme, b64] = hdr.split(" ");
  if (scheme !== "Basic" || !b64) {
    res.setHeader("WWW-Authenticate", 'Basic realm="Kolonnenplan Admin"');
    res.status(401).end("Unauthorized");
    return false;
  }

  try {
    const raw =
      typeof atob === "function"
        ? atob(b64)
        : Buffer.from(b64, "base64").toString("utf-8");
    const idx = raw.indexOf(":");
    const user = idx === -1 ? "" : raw.slice(0, idx);
    const pass = idx === -1 ? "" : raw.slice(idx + 1);

    if (user !== USER || pass !== PASS) {
      res.status(401).end("Unauthorized");
      return false;
    }
    return true;
  } catch {
    res.status(401).end("Unauthorized");
    return false;
  }
}
