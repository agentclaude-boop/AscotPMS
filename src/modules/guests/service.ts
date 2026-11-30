import { and, asc, eq, like, or } from 'drizzle-orm';
import { z } from 'zod';
import { recordAudit } from '@/lib/audit';
import type { Tx } from '@/lib/db/client';
import { newId } from '@/lib/db/columns';
import { NotFoundError } from '@/lib/errors';
import { requireAuthenticated, requirePermission } from '@/lib/permissions/require';
import type { ServiceContext } from '@/lib/service/context';
import { isDay } from '@/lib/time/days';
import { parseInput } from '@/lib/validation';
import { GUESTS_PERMISSIONS } from './permissions';
import { companies, guests, type CompanyRow, type GuestRow } from './schema';

const actorId = (ctx: ServiceContext) => (ctx.actor.kind === 'user' ? ctx.actor.userId : null);

/** Für die Suche: klein, Umlaute und ß aufgelöst, Akzente entfernt. */
export function normalizeSearch(value: string): string {
  return value
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function digits(value: string): string {
  return value.replace(/\D/g, '');
}

export function guestDisplayName(g: Pick<GuestRow, 'salutation' | 'firstName' | 'lastName'>): string {
  return [g.firstName, g.lastName].filter(Boolean).join(' ');
}

/** „Müller, Anna“ für Listen und den Zimmerplan. */
export function guestSortName(g: Pick<GuestRow, 'firstName' | 'lastName'>): string {
  return g.firstName ? `${g.lastName}, ${g.firstName}` : g.lastName;
}

// ---------------------------------------------------------------------------
// Gäste
// ---------------------------------------------------------------------------

const iso2 = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{2}$/);

const guestSchema = z.object({
  salutation: z.enum(['', 'Herr', 'Frau', 'divers']).default(''),
  firstName: z.string().trim().max(80).default(''),
  lastName: z.string().trim().min(1).max(80),
  companyId: z.union([z.literal(''), z.null(), z.string()]).transform((v) => v || null).default(null),
  street: z.string().trim().max(120).default(''),
  zip: z.string().trim().max(12).default(''),
  city: z.string().trim().max(80).default(''),
  country: iso2,
  nationality: iso2,
  birthDate: z.union([z.literal(''), z.null(), z.string().refine(isDay)]).transform((v) => v || null).default(null),
  email: z.union([z.literal(''), z.email().max(120)]).default(''),
  phone: z.string().trim().max(40).default(''),
  language: z.enum(['de', 'en']).default('de'),
  notes: z.string().trim().max(2000).default(''),
  preferences: z.string().trim().max(2000).default(''),
});

const guestMessages = {
  lastName: 'errors.required',
  country: 'errors.countryCode',
  nationality: 'errors.countryCode',
  birthDate: 'errors.day',
  email: 'errors.email',
} as const;

export type GuestInput = z.input<typeof guestSchema>;

function guestSearchText(g: Pick<GuestRow, 'firstName' | 'lastName' | 'email' | 'phone' | 'city'>): string {
  return normalizeSearch(`${g.lastName} ${g.firstName} ${g.firstName} ${g.lastName} ${g.email} ${g.city}`) + ` ${digits(g.phone)}`;
}

function guestSnapshot(g: GuestRow) {
  const { id: _i, createdAt: _c, updatedAt: _u, createdBy: _cb, updatedBy: _ub, searchText: _s, ...rest } = g;
  return rest;
}

export function getGuestUnchecked(tx: Tx, id: string): GuestRow {
  const g = tx.select().from(guests).where(eq(guests.id, id)).get();
  if (!g) throw new NotFoundError('guest');
  return g;
}

export function getGuest(ctx: ServiceContext, id: string): GuestRow {
  requireAuthenticated(ctx);
  return getGuestUnchecked(ctx.tx, id);
}

export interface GuestHit {
  id: string;
  name: string;
  city: string;
  country: string;
  email: string;
  phone: string;
  companyId: string | null;
  companyName: string | null;
  blocked: boolean;
}

/** Suche beim Tippen: Name, E-Mail, Ort oder Telefon. */
export function searchGuests(ctx: ServiceContext, query: string, limit = 10): GuestHit[] {
  requirePermission(ctx, GUESTS_PERMISSIONS.write);
  const q = normalizeSearch(query);
  if (q.length < 2) return [];
  const terms = q.split(' ').filter(Boolean);
  const phone = digits(query);
  const conditions = terms.map((term) => like(guests.searchText, `%${term}%`));
  const where = phone.length >= 4 && terms.length === 1 ? or(and(...conditions), like(guests.searchText, `%${phone}%`)) : and(...conditions);
  return ctx.tx
    .select({ g: guests, companyName: companies.name })
    .from(guests)
    .leftJoin(companies, eq(companies.id, guests.companyId))
    .where(where)
    .orderBy(asc(guests.lastName), asc(guests.firstName))
    .limit(limit)
    .all()
    .map(({ g, companyName }) => ({
      id: g.id,
      name: guestSortName(g),
      city: g.city,
      country: g.country,
      email: g.email,
      phone: g.phone,
      companyId: g.companyId,
      companyName: companyName ?? null,
      blocked: g.blocked,
    }));
}

/**
 * Mögliche Dubletten beim Anlegen: gleicher Name (und ggf. Geburtsdatum), gleiche E-Mail oder
 * gleiches Telefon. M3 baut daraus die volle Dublettenprüfung mit Zusammenführen.
 */
export function findSimilarGuests(tx: Tx, input: { firstName?: string; lastName: string; email?: string; phone?: string }): GuestRow[] {
  const name = normalizeSearch(`${input.lastName} ${input.firstName ?? ''}`);
  return tx
    .select()
    .from(guests)
    .all()
    .filter(
      (g) =>
        normalizeSearch(`${g.lastName} ${g.firstName}`) === name ||
        (input.email && g.email && g.email.toLowerCase() === input.email.toLowerCase()) ||
        (input.phone && digits(input.phone).length >= 6 && digits(g.phone) === digits(input.phone)),
    )
    .slice(0, 5);
}

export function createGuest(ctx: ServiceContext, input: Record<string, unknown>): GuestRow {
  requirePermission(ctx, GUESTS_PERMISSIONS.write);
  const data = parseInput(guestSchema, input, guestMessages);
  if (data.companyId) getCompanyUnchecked(ctx.tx, data.companyId);
  const nowIso = ctx.now().toISOString();
  const row: GuestRow = {
    id: newId(),
    ...data,
    blocked: false,
    blockedReason: '',
    searchText: guestSearchText(data),
    legacyId: null,
    createdAt: nowIso,
    updatedAt: nowIso,
    createdBy: actorId(ctx),
    updatedBy: actorId(ctx),
  };
  ctx.tx.insert(guests).values(row).run();
  recordAudit(ctx, { entityType: 'guest', entityId: row.id, action: 'create', after: guestSnapshot(row) });
  ctx.events.emit('guest.changed', { guestId: row.id });
  return row;
}

export function updateGuest(ctx: ServiceContext, id: string, input: Record<string, unknown>): GuestRow {
  requirePermission(ctx, GUESTS_PERMISSIONS.write);
  const before = getGuestUnchecked(ctx.tx, id);
  const data = parseInput(guestSchema, input, guestMessages);
  if (data.companyId) getCompanyUnchecked(ctx.tx, data.companyId);
  ctx.tx
    .update(guests)
    .set({ ...data, searchText: guestSearchText(data), updatedAt: ctx.now().toISOString(), updatedBy: actorId(ctx) })
    .where(eq(guests.id, id))
    .run();
  const after = getGuestUnchecked(ctx.tx, id);
  if (JSON.stringify(guestSnapshot(before)) !== JSON.stringify(guestSnapshot(after))) {
    recordAudit(ctx, { entityType: 'guest', entityId: id, action: 'update', before: guestSnapshot(before), after: guestSnapshot(after) });
    ctx.events.emit('guest.changed', { guestId: id });
  }
  return after;
}

// ---------------------------------------------------------------------------
// Firmen
// ---------------------------------------------------------------------------

export const DEFAULT_PAYMENT_TERMS = 'Zahlbar sofort nach Erhalt der Rechnung.';

const companySchema = z.object({
  name: z.string().trim().min(1).max(120),
  street: z.string().trim().max(120).default(''),
  zip: z.string().trim().max(12).default(''),
  city: z.string().trim().max(80).default(''),
  country: iso2.default('DE'),
  vatId: z.union([z.literal(''), z.string().trim().toUpperCase().regex(/^[A-Z]{2}[A-Z0-9]{2,13}$/)]).default(''),
  customerNumber: z.string().trim().max(40).default(''),
  billingEmail: z.union([z.literal(''), z.email().max(120)]).default(''),
  costCenter: z.string().trim().max(40).default(''),
  paymentTerms: z
    .string()
    .trim()
    .max(200)
    .transform((v) => v || DEFAULT_PAYMENT_TERMS)
    .default(DEFAULT_PAYMENT_TERMS),
  notes: z.string().trim().max(2000).default(''),
});

const companyMessages = { name: 'errors.required', country: 'errors.countryCode', vatId: 'errors.vatId', billingEmail: 'errors.email' } as const;

function companySnapshot(c: CompanyRow) {
  const { id: _i, createdAt: _c, updatedAt: _u, createdBy: _cb, updatedBy: _ub, searchText: _s, ...rest } = c;
  return rest;
}

export function getCompanyUnchecked(tx: Tx, id: string): CompanyRow {
  const c = tx.select().from(companies).where(eq(companies.id, id)).get();
  if (!c) throw new NotFoundError('company');
  return c;
}

export function getCompany(ctx: ServiceContext, id: string): CompanyRow {
  requireAuthenticated(ctx);
  return getCompanyUnchecked(ctx.tx, id);
}

export function listCompanies(ctx: ServiceContext, query = ''): CompanyRow[] {
  requireAuthenticated(ctx);
  const q = normalizeSearch(query);
  const base = ctx.tx.select().from(companies);
  return (q ? base.where(like(companies.searchText, `%${q}%`)) : base).orderBy(asc(companies.name)).all();
}

export function createCompany(ctx: ServiceContext, input: Record<string, unknown>): CompanyRow {
  requirePermission(ctx, GUESTS_PERMISSIONS.write);
  const data = parseInput(companySchema, input, companyMessages);
  const nowIso = ctx.now().toISOString();
  const row: CompanyRow = { id: newId(), ...data, searchText: normalizeSearch(`${data.name} ${data.city} ${data.customerNumber}`), legacyId: null, createdAt: nowIso, updatedAt: nowIso, createdBy: actorId(ctx), updatedBy: actorId(ctx) };
  ctx.tx.insert(companies).values(row).run();
  recordAudit(ctx, { entityType: 'company', entityId: row.id, action: 'create', after: companySnapshot(row) });
  return row;
}

export function updateCompany(ctx: ServiceContext, id: string, input: Record<string, unknown>): CompanyRow {
  requirePermission(ctx, GUESTS_PERMISSIONS.write);
  const before = getCompanyUnchecked(ctx.tx, id);
  const data = parseInput(companySchema, input, companyMessages);
  ctx.tx
    .update(companies)
    .set({ ...data, searchText: normalizeSearch(`${data.name} ${data.city} ${data.customerNumber}`), updatedAt: ctx.now().toISOString(), updatedBy: actorId(ctx) })
    .where(eq(companies.id, id))
    .run();
  const after = getCompanyUnchecked(ctx.tx, id);
  if (JSON.stringify(companySnapshot(before)) !== JSON.stringify(companySnapshot(after))) {
    recordAudit(ctx, { entityType: 'company', entityId: id, action: 'update', before: companySnapshot(before), after: companySnapshot(after) });
  }
  return after;
}
