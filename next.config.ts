import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Native Module (SQLite, Argon2) und Windows-Dienst-Werkzeuge nicht bündeln.
  serverExternalPackages: ['better-sqlite3', '@node-rs/argon2', 'node-cron'],
  poweredByHeader: false,
  devIndicators: false,
  typedRoutes: true,
};

export default nextConfig;
