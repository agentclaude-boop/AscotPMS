import { expect, test, type Page } from '@playwright/test';

const PASSWORD = 'ascot-test';
const CELL = 64; // Zoom „2 Wochen“
const ROW = 32;

async function login(page: Page, user: string) {
  await page.goto('/login');
  await page.getByLabel('Login').fill(user);
  await page.getByLabel('Passwort', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Anmelden' }).click();
  await page.waitForURL((url) => !url.pathname.startsWith('/login'));
}

async function hotelDate(page: Page): Promise<string> {
  const text = (await page.getByTestId('hotel-date').innerText()).trim(); // TT.MM.JJJJ
  const [d, m, y] = text.split('.');
  return `${y}-${m}-${d}`;
}

function addDays(day: string, n: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
}

/** Zieht im Zimmerplan über freie Zellen; Spalte 0 = Tag vor dem Hoteldatum. */
async function selectCells(page: Page, room: string, fromCol: number, toCol: number) {
  const area = page.getByTestId(`row-${room}`).locator(':scope > div').nth(1);
  const box = (await area.boundingBox())!;
  await page.mouse.move(box.x + fromCol * CELL + CELL / 2, box.y + ROW / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + toCol * CELL + CELL / 2, box.y + ROW / 2, { steps: 4 });
  await page.mouse.up();
  await expect(page.getByTestId('reservation-dialog')).toBeVisible();
}

async function newGuestAndSubmit(page: Page, name: string) {
  const dialog = page.getByTestId('reservation-dialog');
  await dialog.getByLabel('Gast suchen: Name, E-Mail, Ort oder Telefon').fill(name);
  await dialog.getByTestId('new-guest').click();
  await expect(dialog.getByLabel('Nachname')).toHaveValue(name.split(' ').at(-1)!);
  await dialog.getByTestId('create-reservation').click();
}

test.describe.configure({ mode: 'serial' });

test.beforeEach(async ({ page }) => {
  page.on('dialog', (d) => void d.accept());
});

test('10 Reservierungen in unter 5 Minuten über den Zimmerplan', async ({ page }) => {
  await login(page, 'rezeption');
  await page.goto('/plan');
  const started = Date.now();
  for (let i = 1; i <= 10; i++) {
    await selectCells(page, String(i), 2, 3); // Hoteldatum + 1, zwei Nächte
    await newGuestAndSubmit(page, `Gast Nummer${i}`);
    await expect(page.getByTestId('plan-message')).toContainText('angelegt');
    await expect(page.getByTestId('reservation-dialog')).toBeHidden();
  }
  expect(Date.now() - started).toBeLessThan(5 * 60_000);
  await expect(page.locator('[data-testid^="stay-E-"]')).toHaveCount(10);
});

test('Doppelbelegung ist unmöglich und wird verständlich gemeldet', async ({ page }) => {
  await login(page, 'rezeption');
  await page.goto('/plan');
  await selectCells(page, '1', 1, 3); // ab dem freien Hoteldatum bis in die belegten Nächte
  await newGuestAndSubmit(page, 'Doppelt Gebucht');
  await expect(page.getByTestId('reservation-dialog').getByRole('alert')).toContainText('schon belegt');
  await page.getByTestId('reservation-dialog').getByRole('button', { name: 'Abbrechen' }).click();
  await expect(page.locator('[data-testid^="stay-E-"]')).toHaveCount(10);
});

test('Messewoche schlägt Standard nur in ihren Nächten', async ({ page }) => {
  await login(page, 'admin');
  const day = await hotelDate(page);
  const fairFrom = addDays(day, 20);
  const fairTo = addDays(day, 22);
  await page.goto('/pricelists');
  const form = page.getByTestId('new-pricelist');
  await form.getByLabel('Name').fill('Messe E2E');
  await form.getByLabel('Art').selectOption('event');
  await form.getByLabel('gültig ab').fill(fairFrom);
  await form.getByLabel('gültig bis').fill(fairTo);
  await form.getByLabel('Priorität').fill('50');
  await form.getByRole('button', { name: 'Preisliste anlegen' }).click();
  await page.waitForURL(/\/pricelists\/.+/);
  const period = page.getByTestId('add-period');
  await period.getByLabel('Kategorie').selectOption({ label: 'DZ · Doppelzimmer' });
  await period.getByLabel('Preis je Nacht').fill('199');
  await period.getByLabel('von').fill(fairFrom);
  await period.getByLabel('bis').fill(fairTo);
  await period.getByRole('button', { name: 'Periode hinzufügen' }).click();
  await expect(page.getByTestId('periods')).toContainText('199,00');

  await page.goto('/plan');
  await page.getByTestId('plan-new').click();
  const dialog = page.getByTestId('reservation-dialog');
  await dialog.getByLabel('Anreise').fill(addDays(day, 19));
  await dialog.getByLabel('Abreise').fill(addDays(day, 23));
  await dialog.getByLabel('Kategorie').selectOption({ label: 'DZ · Doppelzimmer' });
  await dialog.getByLabel('Zimmer').selectOption({ label: '15' });
  const rows = dialog.getByTestId('price-preview').locator('tr');
  await expect(rows).toHaveCount(4);
  await expect(rows.nth(0)).toContainText('Standard (Beispielpreise)');
  for (const i of [1, 2, 3]) {
    await expect(rows.nth(i)).toContainText('Messe E2E');
    await expect(rows.nth(i).locator('input')).toHaveValue('199,00');
  }
  await newGuestAndSubmit(page, 'Messe Besucher');
  await expect(page.getByTestId('plan-message')).toContainText('angelegt');
});

test('Firmenpreis greift über die Firma des Gastes, schon in der Vorschau', async ({ page }) => {
  await login(page, 'rezeption');
  const day = await hotelDate(page);
  await page.goto('/plan');
  await page.getByTestId('plan-new').click();
  const dialog = page.getByTestId('reservation-dialog');
  await dialog.getByLabel('Gast suchen: Name, E-Mail, Ort oder Telefon').fill('Schmitz');
  await dialog.getByTestId('guest-hits').getByRole('button').first().click();
  await dialog.getByLabel('Anreise').fill(addDays(day, 30));
  await dialog.getByLabel('Abreise').fill(addDays(day, 32));
  await dialog.getByLabel('Kategorie').selectOption({ label: 'EZ · Einzelzimmer' });
  const rows = dialog.getByTestId('price-preview').locator('tr');
  await expect(rows).toHaveCount(2);
  for (const i of [0, 1]) {
    await expect(rows.nth(i)).toContainText('Muster GmbH (Beispiel-Firmenpreis)');
    await expect(rows.nth(i).locator('input')).toHaveValue('79,00');
  }
  await dialog.getByRole('button', { name: 'Abbrechen' }).click();
});

test('Verschieben per Maus auf anderes Zimmer und anderen Tag, mit Eintrag im Journal', async ({ page }) => {
  await login(page, 'rezeption');
  await page.goto('/plan');
  const bar = page.locator('[data-testid^="stay-E-"]').filter({ hasText: /Nummer1\b/ }).first();
  const code = (await bar.getAttribute('data-testid'))!.replace('stay-', '');
  const arrival = (await bar.getAttribute('data-arrival'))!;
  const box = (await bar.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  // Zimmer 1 → Zimmer 12 (11 Zeilen tiefer), einen Tag später; bleibt im sichtbaren Bereich.
  await page.mouse.move(box.x + box.width / 2 + CELL, box.y + box.height / 2 + 11 * ROW, { steps: 12 });
  await page.mouse.up();
  await expect(page.getByTestId('plan-message')).toContainText(`${code} geändert`);
  const moved = page.getByTestId(`stay-${code}`);
  await expect(moved).toHaveAttribute('data-arrival', addDays(arrival, 1));
  await expect(page.getByTestId('row-12').getByTestId(`stay-${code}`)).toBeVisible();

  await page.goto('/reservations/journal');
  const entry = page.getByTestId('journal').locator('tbody tr', { hasText: code }).filter({ hasText: 'verschoben' });
  await expect(entry.first()).toBeVisible();
});

test('Rand ziehen verlängert, der Preis der neuen Nächte erscheint', async ({ page }) => {
  await login(page, 'rezeption');
  await page.goto('/plan');
  const bar = page.locator('[data-testid^="stay-E-"]').filter({ hasText: /Nummer1\b/ }).first();
  const code = (await bar.getAttribute('data-testid'))!.replace('stay-', '');
  const departure = (await bar.getAttribute('data-departure'))!;
  const handle = page.getByTestId(`resize-end-${code}`);
  const box = (await handle.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 2 * CELL, box.y + box.height / 2, { steps: 8 });
  await page.mouse.up();
  await expect(page.getByTestId(`stay-${code}`)).toHaveAttribute('data-departure', addDays(departure, 2));
  await page.getByTestId(`stay-${code}`).getByRole('button').click();
  await page.waitForURL(/\/reservations\/.+/);
  await expect(page.getByTestId('prices-form-0').locator('tbody tr')).toHaveCount(4);
});

test('Storno mit Gebührenvorschlag gibt das Zimmer frei', async ({ page }) => {
  await login(page, 'rezeption');
  await page.goto('/reservations?q=Nummer2');
  await page.getByTestId('reservations').locator('tbody tr').first().getByRole('link').first().click();
  await page.waitForURL(/\/reservations\/.+/);
  const box = page.getByTestId('cancel-box');
  await box.locator('summary').click();
  await expect(box).toContainText('Vorschlag nach den Stornobedingungen');
  await box.getByLabel('Stornogrund').fill('Gast hat abgesagt');
  await box.getByRole('button', { name: 'Jetzt stornieren' }).click();
  await expect(page.getByTestId('cancelled-info')).toContainText('Gast hat abgesagt');
  await expect(page.getByTestId('cancelled-info')).toContainText('Die Zimmer sind wieder frei');
  await page.goto('/plan');
  await expect(page.locator('[data-testid^="stay-E-"]').filter({ hasText: 'Nummer2' })).toHaveCount(0);
});

test('Taste N öffnet die Schnellanlage', async ({ page }) => {
  await login(page, 'rezeption');
  await expect(page.getByRole('heading', { name: 'Cockpit' })).toBeVisible();
  await page.keyboard.press('n');
  await expect(page).toHaveURL(/\/plan\?new=1/);
  await expect(page.getByTestId('reservation-dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('reservation-dialog')).toBeHidden();
});

test('Buchhaltung sieht den Zimmerplan, kann aber nichts anlegen oder ändern', async ({ page }) => {
  await login(page, 'buchhaltung');
  await page.goto('/plan');
  await expect(page.getByTestId('room-plan')).toBeVisible();
  await expect(page.getByTestId('plan-new')).toHaveCount(0);
  await expect(page.locator('[data-testid^="resize-end-"]')).toHaveCount(0);
  await page.locator('[data-testid^="stay-E-"]').first().getByRole('button').click();
  await page.waitForURL(/\/reservations\/.+/);
  await expect(page.getByRole('button', { name: 'Zimmer speichern' })).toHaveCount(0);
});

test('Cockpit zeigt Anreisen und freie Zimmer', async ({ page }) => {
  await login(page, 'rezeption');
  await expect(page.getByTestId('free-tonight')).toHaveText(/\d+/);
  await expect(page.getByTestId('arrivals-count')).toHaveText(/\d+/);
});
