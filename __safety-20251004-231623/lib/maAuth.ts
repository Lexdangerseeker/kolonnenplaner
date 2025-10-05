// src/lib/maAuth.ts
import type { NextApiRequest, NextApiResponse } from "next";
import crypto from "crypto";

const COOKIE_NAME = "ma_sess";

function envBool(name: string, fallback?: boolean) {
  const v = String(process.env[name] ?? "").trim().toLowerCase();
  if (v === "1" || v === "true" || v === "yes") return true;
  if (v === "0" || v === "false" || v === "no") return false;
  return fallback as any;
}

export type MaSession = {
  /** Mitarbeiter-ID (mitarbeiter.id) */
  sub: string;
  /** Nachname für Anzeige/Zwecke */
  nachname: string;
  /** (Optional) Gerätekennung pro Tag */
  device?: string;
  /** Issued-at (Sekunden) */
  iat: number;
  /** Expiry (Sekunden) */
  exp: number;
};

const SECRET = (process.env.MA_AUTH_SECRET || "dev-secret").trim();

/** URL-safe Base64 encoden */
function b64url(input: Buffer | string) {
  const s =
    typeof input === "string"
      ? Buffer.from(input).toString("base64")
      : input.toString("base64");
  return s.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

/** URL-safe Base64 decoden */
function fromB64url(s: string) {
  // base64url -> base64
  s = s.replace(/-/g, "+").replace(/_/g, "/");
  // padding auffüllen
  const pad = s.length % 4;
  if (pad) s += "=".repeat(4 - pad);
  return Buffer.from(s, "base64").toString("utf8");
}

function hmac(data: string) {
  return b64url(crypto.createHmac("sha256", SECRET).update(data).digest());
}

/**
 * Signiert eine Session (leichtgewichtiges, HMAC-gesichertes Token).
 * @param data sub, nachname, optional device
 * @param ttlSeconds Gültigkeit in Sekunden
 */
export function sign(
  data: { sub: string; nachname: string; device?: string },
  ttlSeconds: number
): string {
  const now = Math.floor(Date.now() / 1000);
  const payload: MaSession = {
    sub: String(data.sub),
    nachname: String(data.nachname),
    device: data.device ? String(data.device) : undefined,
    iat: now,
    exp: now + Math.max(60, Math.floor(ttlSeconds)),
  };
  const json = JSON.stringify(payload);
  const body = b64url(json);
  const sig = hmac(body);
  return `${body}.${sig}`;
}

/** Prüft Token, verifiziert Signatur & Ablauf. Gibt MaSession oder null. */
export function verify(token?: string): MaSession | null {
  try {
    if (!token) return null;
    const [body, sig] = token.split(".");
    if (!body || !sig) return null;
    const expect = hmac(body);

    // gleiche Länge sicherstellen (timingSafeEqual-Anforderung)
    const bufSig = Buffer.from(sig);
    const bufExp = Buffer.from(expect);
    if (bufSig.length !== bufExp.length) return null;

    if (!crypto.timingSafeEqual(bufSig, bufExp)) return null;

    const payload = JSON.parse(fromB64url(body)) as MaSession;
    if (!payload?.sub || !payload?.exp) return null;

    const now = Math.floor(Date.now() / 1000);
    if (payload.exp < now) return null;

    return payload;
  } catch {
    return null;
  }
}

/** Holt Cookie aus Request (roh). */
export function getCookie(req: NextApiRequest, name: string): string | undefined {
  const raw = req.headers.cookie || "";
  const m = raw.match(
    new RegExp(`(?:^|;\\s*)${name.replace(/[-/\\^$*+?.()|[\]{}]/g, "\\$&")}=([^;]+)`)
  );
  return m ? decodeURIComponent(m[1]) : undefined;
}

/** Setzt ein Cookie (HttpOnly, SameSite=Lax). `Secure` via Env steuerbar. */
export function setCookie(
  res: NextApiResponse,
  name: string,
  value: string,
  maxAgeSeconds: number
) {
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${Math.max(0, Math.floor(maxAgeSeconds))}`,
  ];

  // NEU: über ENV konfigurierbar (fallback: prod = true, dev = false)
  const secure = envBool("MA_COOKIE_SECURE", process.env.NODE_ENV === "production");
  if (secure) parts.push("Secure");

  // Mehrere Set-Cookie Header korrekt mergen
  const prev = res.getHeader("Set-Cookie");
  const nextVal = parts.join("; ");
  if (Array.isArray(prev)) {
    res.setHeader("Set-Cookie", [...prev, nextVal]);
  } else if (typeof prev === "string") {
    res.setHeader("Set-Cookie", [prev, nextVal]);
  } else {
    res.setHeader("Set-Cookie", nextVal);
  }
}

/** Sek. bis Tagesende in Europe/Berlin (für Tages-Login). */
export function secondsUntilEndOfDayBerlin(): number {
  const now = new Date();
  const berlinNow = new Date(
    now.toLocaleString("en-US", { timeZone: "Europe/Berlin" })
  );
  const end = new Date(berlinNow);
  end.setHours(23, 59, 59, 999);
  const diffMs = end.getTime() - berlinNow.getTime();
  return Math.max(60, Math.floor(diffMs / 1000));
}

/** Simple zufällige ID z.B. für Device-Kürzel */
export function randomId(len = 12): string {
  return crypto.randomBytes(len).toString("hex");
}

/** --- Session-Wrapper (für bestehende Importe) --- */
export function setSession(
  res: NextApiResponse,
  data: { sub: string; nachname: string; device?: string },
  ttlSeconds: number
): string {
  const token = sign(data, ttlSeconds);
  setCookie(res, COOKIE_NAME, token, ttlSeconds);
  return token;
}

export function clearSession(res: NextApiResponse) {
  // Max-Age=0 => Cookie löschen
  setCookie(res, COOKIE_NAME, "", 0);
}

export function getSession(req: NextApiRequest) {
  const token = getCookie(req, COOKIE_NAME);
  return verify(token);
}
