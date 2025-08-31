// src/lib/maJwt.ts
import crypto from "crypto";

function b64url(input: Buffer | string) {
  const b = Buffer.isBuffer(input) ? input : Buffer.from(String(input));
  return b.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}
function b64urlJson(obj: any) {
  return b64url(Buffer.from(JSON.stringify(obj), "utf8"));
}

function getSecret(): string {
  const s = process.env.MA_JWT_SECRET || process.env.ADMIN_EINSAETZE_PASS;
  if (!s) throw new Error("MA_JWT_SECRET oder ADMIN_EINSAETZE_PASS fehlt");
  return s;
}

export function signJWT(payload: Record<string, any>, expSeconds = 60 * 60 * 12) {
  const header = { alg: "HS256", typ: "JWT" };
  const now = Math.floor(Date.now() / 1000);
  const body = { iat: now, exp: now + expSeconds, ...payload };

  const part1 = b64urlJson(header);
  const part2 = b64urlJson(body);
  const data = `${part1}.${part2}`;
  const sig = crypto.createHmac("sha256", getSecret()).update(data).digest();
  const part3 = b64url(sig);
  return `${data}.${part3}`;
}

export function verifyJWT<T = any>(token: string): T | null {
  const [p1, p2, p3] = token.split(".");
  if (!p1 || !p2 || !p3) return null;
  const data = `${p1}.${p2}`;
  const expected = b64url(crypto.createHmac("sha256", getSecret()).update(data).digest());
  if (expected !== p3) return null;
  try {
    const payload = JSON.parse(Buffer.from(p2.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8"));
    if (payload.exp && Math.floor(Date.now() / 1000) > payload.exp) return null;
    return payload as T;
  } catch {
    return null;
  }
}
