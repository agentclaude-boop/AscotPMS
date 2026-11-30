import { and, asc, eq, ne } from 'drizzle-orm';
import { z } from 'zod';
import { recordAudit } from '@/lib/audit';
import type { Tx } from '@/lib/db/client';
import { newId } from '@/lib/db/columns';
import { NotFoundError, ValidationError } from '@/lib/errors';
import { parseEuro, parsePercent } from '@/lib/money';
import { requireAuthenticated, requirePermission } from '@/lib/permissions/require';
import type { ServiceContext } from '@/lib/service/context';
import { parseInput } from '@/lib/validation';
import { ARTICLES_PERMISSIONS } from './permissions';
import { ARTICLE_CATEGORIES, articles, POSTING_RULES, TAX_CODES, type ArticleRow } from './schema';

const actorId = (ctx: ServiceContext) => (ctx.actor.kind === 'user' ? ctx.actor.userId : null);

export function listArticles(ctx: ServiceContext): ArticleRow[] {
  requireAuthenticated(ctx);
  return ctx.tx.select().from(articles).orderBy(asc(articles.sortOrder), asc(articles.name)).all();
}

export function getArticle(ctx: ServiceContext, id: string): ArticleRow {
  requireAuthenticated(ctx);
  return getArticleRow(ctx.tx, id);
}

function getArticleRow(tx: Tx, id: string): ArticleRow {
  const row = tx.select().from(articles).where(eq(articles.id, id)).get();
  if (!row) throw new NotFoundError('article');
  return row;
}

export function articleByCategory(tx: Tx, category: ArticleRow['category']): ArticleRow | undefined {
  return tx.select().from(articles).where(and(eq(articles.category, category), eq(articles.active, true))).orderBy(asc(articles.sortOrder)).get();
}

const bool = z.union([z.boolean(), z.enum(['on', 'true', 'false', '']).transform((v) => v === 'on' || v === 'true')]);

const articleSchema = z
  .object({
    code: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9_-]{1,16}$/),
    name: z.string().trim().min(1).max(80),
    category: z.enum(ARTICLE_CATEGORIES),
    price: z.union([z.literal(''), z.string(), z.number(), z.null()]).optional(),
    taxCode: z.enum(TAX_CODES),
    splitTaxCode: z.union([z.literal(''), z.null(), z.enum(TAX_CODES)]).optional().transform((v) => v || null),
    splitPercent: z.union([z.literal(''), z.null(), z.string(), z.number()]).optional(),
    invoiceText: z.string().trim().max(200).default(''),
    postingRule: z.enum(POSTING_RULES),
    freePrice: bool.default(false),
    active: bool.default(true),
    sortOrder: z.coerce.number().int().min(0).max(9999),
  })
  .transform((v, issue) => {
    let priceCents: number | null = null;
    if (v.price !== '' && v.price !== null && v.price !== undefined) {
      priceCents = typeof v.price === 'number' ? v.price : parseEuro(v.price);
      if (priceCents === null || priceCents < 0) issue.addIssue({ code: 'custom', path: ['price'], message: 'price' });
    }
    let splitBp: number | null = null;
    if (v.splitTaxCode) {
      splitBp = typeof v.splitPercent === 'number' ? v.splitPercent : v.splitPercent ? parsePercent(v.splitPercent) : null;
      if (splitBp === null || splitBp <= 0 || splitBp >= 10_000) issue.addIssue({ code: 'custom', path: ['splitPercent'], message: 'split' });
      if (v.splitTaxCode === v.taxCode) issue.addIssue({ code: 'custom', path: ['splitTaxCode'], message: 'same' });
    }
    const { price: _price, splitPercent: _split, ...rest } = v;
    return { ...rest, priceCents, splitBp };
  });

const messages = {
  code: 'errors.articleCode',
  name: 'errors.required',
  price: 'errors.amount',
  splitPercent: 'errors.splitPercent',
  splitTaxCode: 'errors.splitSameTax',
  sortOrder: 'errors.invalidValue',
} as const;

function snapshot(a: ArticleRow) {
  const { id: _id, createdAt: _c, updatedAt: _u, createdBy: _cb, updatedBy: _ub, ...rest } = a;
  return rest;
}

function assertCodeFree(tx: Tx, code: string, exceptId?: string): void {
  const conditions = [eq(articles.code, code)];
  if (exceptId) conditions.push(ne(articles.id, exceptId));
  if (tx.select({ id: articles.id }).from(articles).where(and(...conditions)).get()) throw new ValidationError({ code: 'errors.articleCodeTaken' });
}

export function createArticle(ctx: ServiceContext, input: Record<string, unknown>): ArticleRow {
  requirePermission(ctx, ARTICLES_PERMISSIONS.write);
  const data = parseInput(articleSchema, input, messages);
  assertCodeFree(ctx.tx, data.code);
  const nowIso = ctx.now().toISOString();
  const row: ArticleRow = { id: newId(), ...data, createdAt: nowIso, updatedAt: nowIso, createdBy: actorId(ctx), updatedBy: actorId(ctx) };
  ctx.tx.insert(articles).values(row).run();
  recordAudit(ctx, { entityType: 'article', entityId: row.id, action: 'create', after: snapshot(row) });
  ctx.events.emit('article.changed', { articleId: row.id });
  return row;
}

/** Artikel werden nicht gelöscht, nur deaktiviert (Buchungen verweisen darauf). */
export function updateArticle(ctx: ServiceContext, id: string, input: Record<string, unknown>): ArticleRow {
  requirePermission(ctx, ARTICLES_PERMISSIONS.write);
  const before = getArticleRow(ctx.tx, id);
  const data = parseInput(articleSchema, input, messages);
  assertCodeFree(ctx.tx, data.code, id);
  ctx.tx.update(articles).set({ ...data, updatedAt: ctx.now().toISOString(), updatedBy: actorId(ctx) }).where(eq(articles.id, id)).run();
  const after = getArticleRow(ctx.tx, id);
  if (JSON.stringify(snapshot(before)) !== JSON.stringify(snapshot(after))) {
    recordAudit(ctx, { entityType: 'article', entityId: id, action: 'update', before: snapshot(before), after: snapshot(after) });
    ctx.events.emit('article.changed', { articleId: id });
  }
  return after;
}

/** Aktive Artikel ohne Preis, die einen festen Preis brauchen (Cockpit-Aufgabe). */
export function articlesWithoutPrice(tx: Tx): ArticleRow[] {
  return tx
    .select()
    .from(articles)
    .where(eq(articles.active, true))
    .all()
    .filter((a) => a.priceCents === null && !a.freePrice && a.category !== 'lodging');
}
