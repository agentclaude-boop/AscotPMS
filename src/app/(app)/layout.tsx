import type { ReactNode } from 'react';
import { redirect } from 'next/navigation';
import { AppShell } from '@/components/layout/app-shell';
import { runService, systemActor } from '@/lib/service/context';
import { getCompanyProfile, getHotelDate } from '@/modules/settings';
import { currentActor } from '@/server/context';
import { getDb } from '@/server/db';

export const dynamic = 'force-dynamic';

export default async function AppLayout({ children }: { children: ReactNode }) {
  const actor = await currentActor();
  if (!actor) redirect('/login');
  // Kopfzeile (Hotelname, Hoteldatum) auch bei Einmal-Passwort: reiner Lesezugriff des Systems.
  const { hotelName, hotelDate } = runService(getDb(), { actor: systemActor('layout') }, (ctx) => ({
    hotelName: getCompanyProfile(ctx).hotelName,
    hotelDate: getHotelDate(ctx),
  }));
  return (
    <AppShell actor={actor} hotelName={hotelName} hotelDate={hotelDate}>
      {children}
    </AppShell>
  );
}
