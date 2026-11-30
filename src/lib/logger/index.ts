import fs from 'node:fs';
import path from 'node:path';

/** Einfache Logdatei mit Rotation nach Größe: app.log, app.1.log … app.5.log */
const MAX_BYTES = 5 * 1024 * 1024;
const KEEP = 5;

let logDir: string | null = null;

export function configureLogger(dir: string): void {
  fs.mkdirSync(dir, { recursive: true });
  logDir = dir;
}

function rotate(file: string): void {
  try {
    if (!fs.existsSync(file) || fs.statSync(file).size < MAX_BYTES) return;
    for (let i = KEEP - 1; i >= 1; i--) {
      const from = file.replace(/\.log$/, `.${i}.log`);
      if (fs.existsSync(from)) fs.renameSync(from, file.replace(/\.log$/, `.${i + 1}.log`));
    }
    fs.renameSync(file, file.replace(/\.log$/, '.1.log'));
  } catch {
    // Logging darf den Betrieb nie stören.
  }
}

type Level = 'info' | 'warn' | 'error';

function write(level: Level, message: string, detail?: unknown): void {
  const line = JSON.stringify({
    at: new Date().toISOString(),
    level,
    message,
    detail: detail instanceof Error ? { name: detail.name, message: detail.message, stack: detail.stack } : detail,
  });
  (level === 'error' ? console.error : console.log)(line);
  if (!logDir) return;
  const file = path.join(logDir, 'app.log');
  rotate(file);
  try {
    fs.appendFileSync(file, line + '\n', 'utf8');
  } catch {
    // siehe oben
  }
}

export const logger = {
  info: (message: string, detail?: unknown) => write('info', message, detail),
  warn: (message: string, detail?: unknown) => write('warn', message, detail),
  error: (message: string, detail?: unknown) => write('error', message, detail),
};
