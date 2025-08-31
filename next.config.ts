// next.config.ts
import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // HIER (Top-Level), NICHT unter "experimental"
  allowedDevOrigins: [
    '192.168.40.44', // deine Handy/LAN-Zugriffe
    // bei Bedarf weitere Hosts eintragen
  ],
};

export default nextConfig;
