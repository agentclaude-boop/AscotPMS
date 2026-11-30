import { defineConfig, devices } from '@playwright/test';

const PORT = 3100;

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  timeout: 60_000,
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    locale: 'de-DE',
    timezoneId: 'Europe/Berlin',
    trace: 'off',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } }],
  webServer: {
    // Frischer Datenordner mit Grunddaten und Testbenutzern, dann Produktionsserver.
    command: 'node scripts/e2e-prepare.mjs && node scripts/service/run.mjs',
    url: `http://127.0.0.1:${PORT}/api/health`,
    reuseExistingServer: false,
    timeout: 120_000,
    env: { ASCOT_DATA_DIR: '.e2e-data', ASCOT_PORT: String(PORT), ASCOT_DISABLE_JOBS: '1' },
  },
});
