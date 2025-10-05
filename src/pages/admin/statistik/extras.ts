// src/pages/admin/statistik/extras.ts
import type { GetServerSideProps } from "next";

/**
 * Erzwingt SSR, damit Next die Seite nicht statisch prerendert.
 * Alle Header/Status-Ã„nderungen bitte hier im ctx.res machen (nicht im Komponenten-Body).
 * Optional kannst du hier auch deine bestehende API-Route aufrufen und als Props zurÃ¼ckgeben.
 */
export const getServerSideProps: GetServerSideProps = async (ctx) => {
  // Beispiel fÃ¼r Header/Status (falls benÃ¶tigt):
  // ctx.res.statusCode = 200;
  // ctx.res.setHeader("Cache-Control", "no-store");

  // Optional: Daten von der bestehenden API holen (Logik bleibt zentral in der API):
  // const host = ctx.req.headers.host!;
  // const proto = process.env.NEXT_PUBLIC_SITE_URL?.startsWith("https") ? "https" : "http";
  // const r = await fetch(`${proto}://${host}/api/admin/statistik/extras?from=${ctx.query.from ?? ""}&to=${ctx.query.to ?? ""}`);
  // if (!r.ok) return { notFound: true };
  // const data = await r.json();
  // return { props: { items: data.items ?? [] } };

  // Minimal: nur SSR erzwingen, keine inhaltliche Ã„nderung
  return { props: {} };
};

export default function ExtrasPage(/* props: { items?: any[] } */) {
  // Hier kommt deine bestehende UI hin. Wichtig: KEIN res.* im Komponenten-Body benutzen.
  return null;
}

