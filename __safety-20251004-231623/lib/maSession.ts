// src/lib/maSession.ts
import type { NextApiRequest } from "next";
import { getSupabaseAdmin } from "./supabaseAdmin";

type SessionUser = {
  id: string;
  email?: string | null;
};

type MitarbeiterRow = {
  id: string;
  name: string;
  active: boolean | null;
};

function pickAccessToken(req: NextApiRequest): string | null {
  // 1) Authorization: Bearer <token>
  const auth = req.headers.authorization || "";
  const m = auth.match(/^Bearer\s+(.+)$/i);
  if (m?.[1]) return m[1];

  // 2) Supabase Cookies (je nach Setup)
  //   - "sb-access-token" (häufig)
  //   - "sb:token" oder "supabase-auth-token" (manchmal)
  const c = req.cookies || {};
  return (
    (c["sb-access-token"] as string | undefined) ||
    (c["sb:token"] as string | undefined) ||
    (c["supabase-auth-token"] as string | undefined) ||
    null
  );
}

export async function requireSession(req: NextApiRequest): Promise<{
  user: SessionUser | null;
  ma: MitarbeiterRow | null;
}> {
  const sb = getSupabaseAdmin();

  const accessToken = pickAccessToken(req);
  if (!accessToken) {
    throw Object.assign(new Error("Nicht eingeloggt"), { code: 401 });
  }

  // Supabase-Session validieren
  const { data: userData, error: userErr } = await sb.auth.getUser(accessToken);
  if (userErr || !userData?.user) {
    throw Object.assign(new Error("Session ungültig"), { code: 401 });
  }

  const user: SessionUser = {
    id: userData.user.id,
    email: userData.user.email,
  };

  // Passenden Mitarbeiter suchen (falls gepflegt)
  const sel = await sb
    .from("mitarbeiter")
    .select("id, name, active")
    .eq("user_id", user.id)
    .maybeSingle(); // -> data: row | null

  if (sel.error && sel.error.code !== "PGRST116") {
    // PGRST116 = no rows (variiert je nach Version) – ignorieren wir hier.
    // Andere Fehler melden:
    throw Object.assign(new Error(sel.error.message), { code: 500 });
  }

  const ma = sel.data as MitarbeiterRow | null;

  if (ma && ma.active === false) {
    throw Object.assign(new Error("Mitarbeiter deaktiviert"), { code: 403 });
  }

  // Optional: "last_seen" aktualisieren, wenn Mitarbeiter gefunden
  if (ma?.id) {
    void sb
      .from("mitarbeiter")
      .update({ last_seen: new Date().toISOString() })
      .eq("id", ma.id);
  }

  return { user, ma };
}
