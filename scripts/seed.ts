// pnpm db:seed [-- --test-users] [-- --initial-admin]
// Wendet ausstehende Migrationen an (mit Sicherung davor) und legt fehlende Grunddaten an.
import { getDb } from '@/server/db';
import { seedDemo } from '@/server/demo';
import { seedInitialAdmin, seedTestUserAccounts } from '@/server/seed';
import { TEST_PASSWORD, TEST_USERS } from '@/modules/users';
import { dataPaths } from '@/lib/config';

const args = process.argv.slice(2);
const db = getDb(); // Migrationen und Grunddaten
console.log(`Datenbank bereit: ${dataPaths().dbFile}`);

if (args.includes('--test-users')) {
  const created = seedTestUserAccounts(db);
  console.log(`Testbenutzer: ${created} neu angelegt. Passwort für alle: ${TEST_PASSWORD}`);
  for (const u of TEST_USERS) console.log(`  ${u.login.padEnd(12)} ${u.displayName}`);
}

if (args.includes('--demo')) {
  console.log(seedDemo(db) ? 'Demo-Daten angelegt (Beispielpreise, Beispiel-Firma, Gäste).' : 'Demo-Daten waren schon vorhanden.');
}

if (args.includes('--initial-admin')) {
  const admin = seedInitialAdmin(db);
  if (admin) {
    console.log('\n================================================================');
    console.log(`  Erst-Admin angelegt. Login: ${admin.login}   Startpasswort: ${admin.password}`);
    console.log('  Jetzt notieren; es wird nicht noch einmal angezeigt.');
    console.log('================================================================\n');
  } else {
    console.log('Es gibt bereits Benutzer; kein Erst-Admin angelegt.');
  }
}
db.$client.close();
