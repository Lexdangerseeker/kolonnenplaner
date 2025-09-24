// next.config.ts
import type { NextConfig } from 'next';

const allowedDevOrigins = ['192.168.40.44']; // Unbedingt beibehalten!

/**
 * Hinweis:
 * Diese Hilfsfunktion ist NUR als Referenz gedacht.
 * next.config.ts wird von Next/Vercel beim Build ausgewertet und steht zur Laufzeit
 * in App/Middleware nicht als importierbares Modul zur Verfügung.
 * => Für CORS-Logik die Allowlist bitte in der Middleware separat definieren.
 */
function getAllowedOrigins() {
  const dev = process.env.NODE_ENV !== 'production';
  const base = new Set<string>(allowedDevOrigins);

  // Lokale Entwicklung
  if (dev) {
    ['localhost', '127.0.0.1'].forEach(h => base.add(h));
  } else {
    // Vercel: eigene Domain + Preview-URLs
    if (process.env.NEXT_PUBLIC_SITE_URL) {
      try {
        base.add(new URL(process.env.NEXT_PUBLIC_SITE_URL).host);
      } catch {}
    }
    // *.vercel.app (Preview/Prod)
    base.add('vercel.app'); // Wildcard-Fallback (prüfe per endsWith('.vercel.app'))
  }
  return Array.from(base);
}

const nextConfig: NextConfig = {
  // TEMPORÄR: lässt Type- und ESLint-Fehler den Build nicht abbrechen
  typescript: { ignoreBuildErrors: true },
  eslint: { ignoreDuringBuilds: true },

  // Optional sinnvoll für Vercel/Node:
  // output: 'standalone',

  images: {
    remotePatterns: [
      { protocol: 'https', hostname: '**.vercel.app' },
      // füge hier deine echten Bild-Hosts hinzu (z. B. CDN, Supabase, S3, …)
      // { protocol: 'https', hostname: '**.supabase.co' },
    ],
  },
};

export default nextConfig;
