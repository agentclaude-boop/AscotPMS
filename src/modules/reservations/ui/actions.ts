'use server';

import { revalidatePath } from 'next/cache';
import type { ActionState } from '@/components/ui/action-state';
import { parseEuro } from '@/lib/money';
import { t } from '@/lib/i18n';
import { nightsOf } from '@/lib/time/days';
import { errorState, formFlag, formText, handleAction } from '@/server/actions';
import { withService } from '@/server/context';
import { searchGuests, type GuestHit } from '@/modules/guests';
import { getPricelistUnchecked, resolveNightPrices } from '@/modules/pricelists';
import { oosBlocksFor } from '@/modules/rooms';
import {
  addStay,
  cancelReservation,
  cancelStay,
  confirmReservation,
  createReservation,
  markNoShow,
  moveStay,
  recalculatePrices,
  resizeStay,
  setNightPrices,
  setOption,
  updateReservation,
  updateStay,
  planData,
  type CreateReservationInput,
  type PlanData,
  type ReservationResult,
} from '../index';
import { warningText } from './warnings';

function refresh(id?: string) {
  revalidatePath('/plan');
  revalidatePath('/reservations');
  revalidatePath('/');
  if (id) revalidatePath(`/reservations/${id}`);
}

/** Ergebnis für Dialog und Zimmerplan: Erfolg mit Nummer und Hinweisen oder Fehlertext. */
export type CommandResult =
  | { ok: true; id: string; code: string; message: string; warnings: string[] }
  | { ok: false; message: string; fieldErrors?: Record<string, string> };

function toResult(result: ReservationResult, messageKey: 'reservations.created' | 'reservations.moved' | 'common.saved'): CommandResult {
  return { ok: true, id: result.reservation.id, code: result.code, message: t(messageKey, { code: result.code }), warnings: result.warnings.map(warningText) };
}

function toError(error: unknown): CommandResult {
  const state = errorState(error);
  return { ok: false, message: state.message ?? t('errors.unexpected'), fieldErrors: state.fieldErrors };
}

// ---------------------------------------------------------------------------
// Schnellanlage
// ---------------------------------------------------------------------------

export async function searchGuestsAction(query: string): Promise<GuestHit[]> {
  try {
    return await withService((ctx) => searchGuests(ctx, query, 8));
  } catch {
    return [];
  }
}

export interface PricePreview {
  nights: { date: string; priceCents: number | null; pricelistName: string | null }[];
  totalCents: number;
  warnings: string[];
}

export async function previewPricesAction(input: { categoryId: string; companyId: string | null; pricelistId: string | null; arrival: string; departure: string; roomId: string | null }): Promise<PricePreview> {
  try {
    return await withService((ctx) => {
      const nights = nightsOf(input.arrival, input.departure).slice(0, 365);
      const prices = resolveNightPrices(ctx.tx, { categoryId: input.categoryId, companyId: input.companyId, pricelistId: input.pricelistId, nights });
      const names = new Map<string, string>();
      const name = (id: string | null) => (id ? (names.get(id) ?? names.set(id, getPricelistUnchecked(ctx.tx, id).name).get(id)!) : null);
      const warnings: string[] = [];
      if (input.roomId) {
        for (const b of oosBlocksFor(ctx.tx, input.roomId, nights)) warnings.push(t('reservations.warnings.oosShort', { reason: b.reason }));
      }
      return {
        nights: prices.map((p) => ({ date: p.date, priceCents: p.priceCents, pricelistName: name(p.pricelistId) })),
        totalCents: prices.reduce((n, p) => n + (p.priceCents ?? 0), 0),
        warnings,
      };
    });
  } catch {
    return { nights: [], totalCents: 0, warnings: [] };
  }
}

export async function createReservationAction(input: CreateReservationInput): Promise<CommandResult> {
  try {
    const result = await withService((ctx) => createReservation(ctx, input));
    refresh(result.reservation.id);
    return toResult(result, 'reservations.created');
  } catch (error) {
    return toError(error);
  }
}

// ---------------------------------------------------------------------------
// Zimmerplan: Verschieben und Ziehen am Rand
// ---------------------------------------------------------------------------

export async function moveStayAction(stayId: string, target: { roomId: string | null; arrival: string }): Promise<CommandResult> {
  try {
    const result = await withService((ctx) => moveStay(ctx, stayId, target));
    refresh(result.reservation.id);
    return toResult(result, 'reservations.moved');
  } catch (error) {
    return toError(error);
  }
}

export async function resizeStayAction(stayId: string, range: { arrival: string; departure: string }): Promise<CommandResult> {
  try {
    const result = await withService((ctx) => resizeStay(ctx, stayId, range));
    refresh(result.reservation.id);
    return toResult(result, 'reservations.moved');
  } catch (error) {
    return toError(error);
  }
}

// ---------------------------------------------------------------------------
// Reservierungsmaske
// ---------------------------------------------------------------------------

function withWarnings(state: ActionState, result: ReservationResult): ActionState {
  if (state.status !== 'success' || !result.warnings.length) return state;
  return { ...state, message: [state.message, ...result.warnings.map(warningText)].join(' ') };
}

async function command(id: string, fn: () => Promise<ReservationResult>, successKey: Parameters<typeof handleAction>[1]): Promise<ActionState> {
  let result: ReservationResult | null = null;
  const state = await handleAction(async () => {
    result = await fn();
  }, successKey);
  refresh(id);
  return result ? withWarnings(state, result) : state;
}

export async function updateReservationAction(id: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  return command(
    id,
    () =>
      withService((ctx) =>
        updateReservation(ctx, id, {
          companyId: formText(formData, 'companyId'),
          source: formText(formData, 'source'),
          externalRef: formText(formData, 'externalRef'),
          pricelistId: formText(formData, 'pricelistId'),
          notes: formText(formData, 'notes'),
          specialRequests: formText(formData, 'specialRequests'),
          depositCents: parseEuro(formText(formData, 'deposit')) ?? 0,
          depositDue: formText(formData, 'depositDue'),
        }),
      ),
    'common.saved',
  );
}

export async function updateStayAction(reservationId: string, stayId: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  return command(
    reservationId,
    () =>
      withService((ctx) =>
        updateStay(ctx, stayId, {
          roomId: formText(formData, 'roomId') || null,
          categoryId: formText(formData, 'categoryId'),
          arrival: formText(formData, 'arrival'),
          departure: formText(formData, 'departure'),
          adults: formText(formData, 'adults'),
          children: formText(formData, 'children'),
          breakfastCount: formFlag(formData, 'breakfast') ? formText(formData, 'breakfastCount') : 0,
          notes: formText(formData, 'notes'),
        }),
      ),
    'common.saved',
  );
}

export async function setNightPricesAction(reservationId: string, stayId: string, dates: string[], _prev: ActionState, formData: FormData): Promise<ActionState> {
  const prices: { date: string; priceCents: number | null }[] = [];
  for (const date of dates) {
    const raw = formText(formData, `price-${date}`);
    const original = formText(formData, `orig-${date}`);
    if (raw === original) continue;
    const cents = raw.trim() === '' ? null : parseEuro(raw);
    if (cents === null && raw.trim() !== '') return { status: 'error', message: t('errors.amount'), at: Date.now() };
    prices.push({ date, priceCents: cents });
  }
  if (!prices.length) return { status: 'success', message: t('reservations.noChanges'), at: Date.now() };
  return command(reservationId, () => withService((ctx) => setNightPrices(ctx, stayId, prices)), 'reservations.pricesSaved');
}

export async function recalculateAction(id: string, _prev: ActionState): Promise<ActionState> {
  return command(id, () => withService((ctx) => recalculatePrices(ctx, id)), 'reservations.recalculated');
}

export async function confirmAction(id: string, _prev: ActionState): Promise<ActionState> {
  return command(id, () => withService((ctx) => confirmReservation(ctx, id)), 'reservations.confirmed');
}

export async function setOptionAction(id: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  return command(id, () => withService((ctx) => setOption(ctx, id, formText(formData, 'optionExpires'))), 'reservations.optionSet');
}

export async function cancelAction(id: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  const fee = formText(formData, 'fee');
  const feeCents = fee.trim() === '' ? null : parseEuro(fee);
  if (fee.trim() !== '' && feeCents === null) return { status: 'error', message: t('errors.amount'), at: Date.now() };
  return command(id, () => withService((ctx) => cancelReservation(ctx, id, { reason: formText(formData, 'reason'), feeCents })), 'reservations.cancelled');
}

export async function noShowAction(id: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  const fee = formText(formData, 'fee');
  const feeCents = fee.trim() === '' ? null : parseEuro(fee);
  return command(id, () => withService((ctx) => markNoShow(ctx, id, { feeCents })), 'reservations.noShowDone');
}

export async function addStayAction(id: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  return command(
    id,
    () =>
      withService((ctx) =>
        addStay(ctx, id, {
          roomId: formText(formData, 'roomId') || null,
          categoryId: formText(formData, 'categoryId'),
          arrival: formText(formData, 'arrival'),
          departure: formText(formData, 'departure'),
          adults: formText(formData, 'adults'),
          children: formText(formData, 'children') || 0,
          breakfastCount: formFlag(formData, 'breakfast') ? formText(formData, 'adults') : 0,
        }),
      ),
    'reservations.stayAdded',
  );
}

export async function cancelStayAction(reservationId: string, stayId: string, _prev: ActionState): Promise<ActionState> {
  return command(reservationId, () => withService((ctx) => cancelStay(ctx, stayId)), 'reservations.stayCancelled');
}

// ---------------------------------------------------------------------------
// Zimmerplan: Daten des sichtbaren Zeitraums
// ---------------------------------------------------------------------------

export async function planDataAction(from: string, to: string): Promise<PlanData> {
  return withService((ctx) => planData(ctx, from, to));
}
