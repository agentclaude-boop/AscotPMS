import { expect, test, type Page } from '@playwright/test';

const PASSWORD = 'ascot-test';

async function submitLogin(page: Page, user: string, password: string) {
  await page.goto('/login');
  await page.getByLabel('Login').fill(user);
  await page.getByLabel('Passwort', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Anmelden' }).click();
}

/** Anmelden und warten, bis die Weiterleitung aus der Anmeldeseite heraus erfolgt ist. */
async function login(page: Page, user: string, password = PASSWORD) {
  await submitLogin(page, user, password);
  await page.waitForURL((url) => !url.pathname.startsWith('/login'));
}

async function logout(page: Page) {
  await page.getByRole('button', { name: 'Abmelden' }).click();
  await expect(page).toHaveURL(/\/login$/);
}

test.describe.configure({ mode: 'serial' });

test('ohne Anmeldung geht es zur Anmeldeseite', async ({ page }) => {
  await page.goto('/settings/users');
  await expect(page).toHaveURL(/\/login$/);
});

test('Admin ändert Firmendaten, das Audit zeigt Vorher/Nachher', async ({ page }) => {
  await login(page, 'admin');
  await expect(page.getByRole('heading', { name: 'Cockpit' })).toBeVisible();
  await expect(page.getByTestId('current-user')).toContainText('Test Admin');
  await expect(page.getByTestId('free-tonight')).toHaveText('40');

  await page.getByRole('link', { name: 'Firmendaten', exact: true }).click();
  await page.getByLabel('Telefon').fill('02191 123456');
  await page.getByRole('button', { name: 'Speichern' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Gespeichert.' })).toBeVisible();

  await page.getByRole('link', { name: 'Änderungsprotokoll', exact: true }).click();
  await page.getByLabel('Bereich').selectOption('setting');
  await page.getByLabel('Aktion').selectOption('update');
  await page.getByRole('button', { name: 'Filtern' }).click();
  const row = page.getByTestId('audit-table').locator('tbody tr').first();
  await expect(row).toContainText('Test Admin');
  await expect(row).toContainText('Geändert: phone');
  await row.getByText('Geändert: phone').click();
  const diff = row.getByTestId('audit-diff').locator('tr', { hasText: 'phone' });
  await expect(diff.locator('td').nth(1)).toHaveText('–');
  await expect(diff.locator('td').nth(2)).toHaveText('02191 123456');
});

test('Admin legt einen Benutzer an; dieser muss das Startpasswort ändern', async ({ page }) => {
  await login(page, 'admin');
  await page.goto('/settings/users');
  const form = page.getByTestId('create-user-form');
  await form.getByLabel('Name').fill('Anna Test');
  await form.getByLabel('Login').fill('anna.test');
  await form.getByLabel('Rolle').selectOption({ label: 'Rezeption' });
  await form.getByLabel('Startpasswort').fill('start-2026');
  await form.getByRole('button', { name: 'Anlegen' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Benutzer angelegt' })).toBeVisible();
  await expect(page.getByTestId('users-table')).toContainText('anna.test');
  await logout(page);

  await login(page, 'anna.test', 'start-2026');
  await expect(page).toHaveURL(/\/account$/);
  await expect(page.getByRole('alert').filter({ hasText: 'Startpasswort' })).toBeVisible();
  // Bis zum Wechsel keine Navigation und kein Zugriff auf andere Seiten.
  await page.goto('/');
  await expect(page).toHaveURL(/\/account$/);
  await page.getByLabel('Bisheriges Passwort').fill('start-2026');
  await page.getByLabel('Neues Passwort', { exact: true }).fill('anna-eigenes-1');
  await page.getByLabel('Neues Passwort wiederholen').fill('anna-eigenes-1');
  await page.getByRole('button', { name: 'Passwort ändern' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Passwort geändert' })).toBeVisible();
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Cockpit' })).toBeVisible();
});

test('Rezeption: keine Benutzerverwaltung, auch nicht per Direktaufruf', async ({ page }) => {
  await login(page, 'rezeption');
  const nav = page.getByRole('navigation', { name: 'Hauptnavigation' });
  await expect(nav.getByRole('link', { name: 'Cockpit' })).toBeVisible();
  await expect(nav.getByRole('link', { name: 'Benutzer', exact: true })).toHaveCount(0);
  await expect(nav.getByRole('link', { name: 'Änderungsprotokoll' })).toHaveCount(0);
  await page.goto('/settings/users');
  await expect(page.getByRole('heading', { name: 'Kein Zugriff' })).toBeVisible();
  await expect(page.getByText('Benutzer und Rollen verwalten')).toBeVisible();
  await page.goto('/audit');
  await expect(page.getByRole('heading', { name: 'Kein Zugriff' })).toBeVisible();
});

test('Buchhaltung: Audit lesbar, Einstellungen nicht', async ({ page }) => {
  await login(page, 'buchhaltung');
  await page.goto('/audit');
  await expect(page.getByRole('heading', { name: 'Änderungsprotokoll' })).toBeVisible();
  await page.goto('/settings/company');
  await expect(page.getByRole('heading', { name: 'Kein Zugriff' })).toBeVisible();
});

test('Rechte greifen sofort: Admin gibt der HK-Leitung das Änderungsprotokoll', async ({ page }) => {
  await login(page, 'hk');
  await page.goto('/audit');
  await expect(page.getByRole('heading', { name: 'Kein Zugriff' })).toBeVisible();
  await logout(page);

  await login(page, 'admin');
  await page.goto('/settings/roles');
  await page.getByRole('checkbox', { name: 'Housekeeping-Leitung: Änderungsprotokoll lesen' }).check();
  await page.getByRole('button', { name: 'Rechte speichern' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Rechte gespeichert.' })).toBeVisible();
  await logout(page);

  await login(page, 'hk');
  await page.goto('/audit');
  await expect(page.getByRole('heading', { name: 'Änderungsprotokoll' })).toBeVisible();
  await expect(page.getByTestId('audit-table')).toContainText('Rolle');
});

test('Sicherung von Hand; Systemstatus zeigt sie', async ({ page }) => {
  await login(page, 'admin');
  await page.goto('/settings/backup');
  await page.getByTestId('backup-now').click();
  await expect(page.getByRole('status').filter({ hasText: 'Sicherung erstellt.' })).toBeVisible();
  await expect(page.getByTestId('backup-runs')).toContainText('von Hand');
  await expect(page.getByTestId('backup-runs')).toContainText('erfolgreich');
  await page.goto('/health');
  await expect(page.getByTestId('health-backup')).toContainText('in Ordnung');
  await expect(page.getByTestId('health-database')).toContainText('in Ordnung');
});

test('fünf falsche Passwörter sperren die Anmeldung für eine Minute', async ({ page }) => {
  for (let i = 0; i < 4; i++) {
    await submitLogin(page, 'manager', 'falsch');
    await expect(page.getByRole('alert').filter({ hasText: 'Login oder Passwort ist falsch.' })).toBeVisible();
  }
  await submitLogin(page, 'manager', 'falsch');
  await expect(page.getByRole('alert').filter({ hasText: 'Zu viele Fehlversuche' })).toBeVisible();
  await submitLogin(page, 'manager', PASSWORD);
  await expect(page.getByRole('alert').filter({ hasText: 'Zu viele Fehlversuche' })).toBeVisible();
});
