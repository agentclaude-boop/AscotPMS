import { NextResponse } from 'next/server';
import { getHealth } from '@/server/health';

export const dynamic = 'force-dynamic';

/** Für die Dienstüberwachung: nur Zustand, keine Pfade oder Daten. */
export function GET() {
  const h = getHealth();
  return NextResponse.json(
    { status: h.ok ? 'ok' : 'error', database: h.database.ok, lastBackupAt: h.lastBackup?.startedAt ?? null, backupOverdue: h.backupOverdue },
    { status: h.ok ? 200 : 503 },
  );
}
