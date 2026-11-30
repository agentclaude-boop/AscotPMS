// pnpm db:migrate – wendet ausstehende Migrationen an; vorher wird gesichert, wenn Daten vorhanden sind.
import { dataPaths } from '@/lib/config';
import { getDb } from '@/server/db';

const db = getDb();
console.log(`Datenbank auf aktuellem Stand: ${dataPaths().dbFile}`);
db.$client.close();
