'use client';

import { useEffect, useMemo, useRef, useState, useTransition } from 'react';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Checkbox, Input, Select } from '@/components/ui/input';
import { Money } from '@/components/ui/money';
import { Textarea } from '@/components/ui/textarea';
import { t, tDynamic } from '@/lib/i18n';
import { centsToInput, formatCents, parseEuro } from '@/lib/money';
import { formatDay } from '@/lib/time';
import { addDaysTo, daysBetween } from '@/lib/time/days';
import type { GuestHit } from '@/modules/guests';
import { createReservationAction, previewPricesAction, searchGuestsAction, type CommandResult, type PricePreview } from './actions';

export interface DialogOptions {
  rooms: { id: string; number: string; active: boolean }[];
  categories: { id: string; code: string; name: string; defaultOccupancy: number }[];
  pricelists: { id: string; name: string }[];
  companies: { id: string; name: string }[];
  hotelDate: string;
}

export interface DialogInitial {
  roomId: string | null;
  arrival: string;
  departure: string;
}

const SOURCES = ['phone', 'email', 'direct', 'walk_in', 'booking_com', 'hrs', 'offer', 'other'] as const;

function splitName(query: string): { firstName: string; lastName: string } {
  const parts = query.trim().split(/\s+/);
  if (parts.length < 2) return { firstName: '', lastName: parts[0] ?? '' };
  return { firstName: parts.slice(0, -1).join(' '), lastName: parts.at(-1)! };
}

/** Schnellanlage einer Reservierung (SPEC 6.3) als modaler Dialog; Esc schließt. */
export function ReservationDialog({ open, initial, options, onClose, onCreated }: { open: boolean; initial: DialogInitial; options: DialogOptions; onClose: () => void; onCreated: (result: Extract<CommandResult, { ok: true }>) => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [pending, startTransition] = useTransition();

  const defaultCategory = options.categories.find((c) => c.code === 'DZ') ?? options.categories[0];
  const [roomId, setRoomId] = useState<string | null>(initial.roomId);
  const [arrival, setArrival] = useState(initial.arrival);
  const [departure, setDeparture] = useState(initial.departure);
  const [categoryId, setCategoryId] = useState(defaultCategory?.id ?? '');
  const [adults, setAdults] = useState(defaultCategory?.defaultOccupancy ?? 1);
  const [children, setChildren] = useState(0);
  const [breakfast, setBreakfast] = useState(true);
  const [breakfastCount, setBreakfastCount] = useState(defaultCategory?.defaultOccupancy ?? 1);
  const [source, setSource] = useState<(typeof SOURCES)[number]>('phone');
  const [status, setStatus] = useState<'confirmed' | 'option' | 'inquiry'>('confirmed');
  const [optionExpires, setOptionExpires] = useState(addDaysTo(options.hotelDate, 7));
  const [companyId, setCompanyId] = useState('');
  const [pricelistId, setPricelistId] = useState('');
  const [notes, setNotes] = useState('');
  const [externalRef, setExternalRef] = useState('');

  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<GuestHit[]>([]);
  const [guest, setGuest] = useState<GuestHit | null>(null);
  const [newGuest, setNewGuest] = useState<{ salutation: string; firstName: string; lastName: string; email: string; phone: string; country: string; nationality: string; language: string } | null>(null);

  const [preview, setPreview] = useState<PricePreview | null>(null);
  const [overrides, setOverrides] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  // Dialog öffnen/schließen und Werte vorbelegen
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      setRoomId(initial.roomId);
      setArrival(initial.arrival);
      setDeparture(initial.departure);
      setGuest(null);
      setNewGuest(null);
      setQuery('');
      setHits([]);
      setOverrides({});
      setError(null);
      setFieldErrors({});
      setNotes('');
      setExternalRef('');
      dialog.showModal();
      setTimeout(() => document.getElementById('dlg-guest-search')?.focus(), 0);
    } else if (!open && dialog.open) dialog.close();
  }, [open, initial]);

  // Gastsuche beim Tippen
  const searching = !guest && !newGuest && query.trim().length >= 2;
  useEffect(() => {
    if (!searching) return;
    const timer = setTimeout(() => {
      void searchGuestsAction(query).then(setHits);
    }, 200);
    return () => clearTimeout(timer);
  }, [query, searching]);
  const visibleHits = searching ? hits : [];

  // Preise je Nacht
  const nightsCount = arrival && departure ? daysBetween(arrival, departure) : 0;
  const previewable = !!categoryId && nightsCount > 0 && nightsCount <= 365;
  useEffect(() => {
    if (!previewable) return;
    let cancelled = false;
    // Ohne gewählte Firma gilt die Firma des Gastes (wie beim Speichern).
    void previewPricesAction({ categoryId, companyId: companyId || guest?.companyId || null, pricelistId: pricelistId || null, arrival, departure, roomId }).then((p) => {
      if (!cancelled) setPreview(p);
    });
    return () => {
      cancelled = true;
    };
  }, [categoryId, companyId, guest, pricelistId, arrival, departure, roomId, previewable]);
  const shownPreview = previewable ? preview : null;

  const effectivePrices = useMemo(
    () =>
      (shownPreview?.nights ?? []).map((n) => {
        const raw = overrides[n.date];
        return { date: n.date, priceCents: raw === undefined ? n.priceCents : raw.trim() === '' ? null : parseEuro(raw), overridden: raw !== undefined };
      }),
    [shownPreview, overrides],
  );
  const total = effectivePrices.reduce((s, p) => s + (p.priceCents ?? 0), 0);

  function chooseCategory(id: string) {
    setCategoryId(id);
    const occ = options.categories.find((c) => c.id === id)?.defaultOccupancy ?? 1;
    setAdults(occ);
    setBreakfastCount(occ + children);
  }

  function startNewGuest() {
    const { firstName, lastName } = splitName(query);
    setNewGuest({ salutation: '', firstName, lastName, email: '', phone: '', country: 'DE', nationality: 'DE', language: 'de' });
    setHits([]);
  }

  function submit() {
    setError(null);
    setFieldErrors({});
    const invalid = effectivePrices.find((p) => p.overridden && p.priceCents === null && overrides[p.date]?.trim() !== '');
    if (invalid) {
      setError(t('errors.amount'));
      return;
    }
    startTransition(async () => {
      const result = await createReservationAction({
        guestId: guest?.id ?? null,
        newGuest: newGuest ?? undefined,
        companyId: companyId || (guest ? undefined : null),
        pricelistId: pricelistId || null,
        source,
        status,
        optionExpires: status === 'option' ? optionExpires : null,
        notes,
        externalRef,
        stays: [
          {
            roomId,
            categoryId,
            arrival,
            departure,
            adults,
            children,
            breakfastCount: breakfast ? breakfastCount : 0,
            prices: effectivePrices.filter((p) => p.overridden).map((p) => ({ date: p.date, priceCents: p.priceCents })),
          },
        ],
      });
      if (result.ok) onCreated(result);
      else {
        setError(result.message);
        setFieldErrors(result.fieldErrors ?? {});
      }
    });
  }

  const roomOptions = options.rooms.filter((r) => r.active);

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      onCancel={onClose}
      aria-labelledby="dlg-title"
      className="m-auto w-[1040px] max-w-[calc(100vw-32px)] rounded-md border border-border bg-white p-0 text-foreground shadow-lg backdrop:bg-black/30"
      data-testid="reservation-dialog"
    >
      <form
        method="dialog"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        className="flex flex-col"
      >
        <header className="flex items-center justify-between border-b border-border px-6 py-3">
          <h2 id="dlg-title" className="text-base font-semibold">
            {t('reservations.dialog.title')}
          </h2>
          <Button variant="ghost" size="sm" onClick={onClose} aria-label={t('common.close')}>
            {'×'}
          </Button>
        </header>

        <div className="grid grid-cols-[minmax(0,1fr)_320px] gap-6 px-6 py-4">
          <div className="flex flex-col gap-4">
            {/* Gast */}
            <section className="flex flex-col gap-2">
              <h3 className="text-sm font-semibold">{t('reservations.dialog.guest')}</h3>
              {guest ? (
                <div className="flex items-center justify-between rounded-md border border-border bg-surface px-3 py-2 text-sm" data-testid="selected-guest">
                  <span>
                    <span className="font-medium">{guest.name}</span>
                    <span className="text-muted">{[guest.city, guest.companyName].filter(Boolean).length ? ` · ${[guest.city, guest.companyName].filter(Boolean).join(' · ')}` : ''}</span>
                  </span>
                  <Button variant="ghost" size="sm" onClick={() => setGuest(null)}>
                    {t('reservations.dialog.changeGuest')}
                  </Button>
                </div>
              ) : newGuest ? (
                <div className="grid grid-cols-4 gap-3 rounded-md border border-border p-3">
                  <Field id="ng-salutation" label={t('guests.fields.salutation')}>
                    <Select id="ng-salutation" value={newGuest.salutation} onChange={(e) => setNewGuest({ ...newGuest, salutation: e.target.value })}>
                      <option value="">{'–'}</option>
                      <option value="Frau">{t('guests.salutations.Frau')}</option>
                      <option value="Herr">{t('guests.salutations.Herr')}</option>
                      <option value="divers">{t('guests.salutations.divers')}</option>
                    </Select>
                  </Field>
                  <Field id="ng-first" label={t('guests.fields.firstName')}>
                    <Input id="ng-first" value={newGuest.firstName} onChange={(e) => setNewGuest({ ...newGuest, firstName: e.target.value })} />
                  </Field>
                  <Field id="ng-last" label={t('guests.fields.lastName')} error={fieldErrors.lastName} className="col-span-2">
                    <Input id="ng-last" value={newGuest.lastName} onChange={(e) => setNewGuest({ ...newGuest, lastName: e.target.value })} required />
                  </Field>
                  <Field id="ng-email" label={t('guests.fields.email')} error={fieldErrors.email} className="col-span-2">
                    <Input id="ng-email" type="email" value={newGuest.email} onChange={(e) => setNewGuest({ ...newGuest, email: e.target.value })} />
                  </Field>
                  <Field id="ng-phone" label={t('guests.fields.phone')} className="col-span-2">
                    <Input id="ng-phone" value={newGuest.phone} onChange={(e) => setNewGuest({ ...newGuest, phone: e.target.value })} />
                  </Field>
                  <Field id="ng-country" label={t('guests.fields.country')} error={fieldErrors.country}>
                    <Input id="ng-country" value={newGuest.country} maxLength={2} className="uppercase" onChange={(e) => setNewGuest({ ...newGuest, country: e.target.value.toUpperCase() })} />
                  </Field>
                  <Field id="ng-nationality" label={t('guests.fields.nationality')} error={fieldErrors.nationality}>
                    <Input id="ng-nationality" value={newGuest.nationality} maxLength={2} className="uppercase" onChange={(e) => setNewGuest({ ...newGuest, nationality: e.target.value.toUpperCase() })} />
                  </Field>
                  <Field id="ng-language" label={t('guests.fields.language')}>
                    <Select id="ng-language" value={newGuest.language} onChange={(e) => setNewGuest({ ...newGuest, language: e.target.value })}>
                      <option value="de">{t('guests.languages.de')}</option>
                      <option value="en">{t('guests.languages.en')}</option>
                    </Select>
                  </Field>
                  <div className="flex items-end">
                    <Button variant="ghost" size="sm" onClick={() => setNewGuest(null)}>
                      {t('reservations.dialog.searchInstead')}
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="relative">
                  <Input
                    id="dlg-guest-search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={t('reservations.dialog.guestSearch')}
                    aria-label={t('reservations.dialog.guestSearch')}
                    autoComplete="off"
                    aria-invalid={!!fieldErrors.guestId}
                  />
                  {fieldErrors.guestId ? <p className="mt-1 text-xs text-danger">{fieldErrors.guestId}</p> : null}
                  <ul className="mt-1 flex flex-col rounded-md border border-border empty:hidden" data-testid="guest-hits">
                    {visibleHits.map((h) => (
                      <li key={h.id}>
                        <button type="button" className="flex w-full items-baseline justify-between gap-3 px-3 py-1.5 text-left text-sm hover:bg-surface" onClick={() => setGuest(h)}>
                          <span>
                            <span className="font-medium">{h.name}</span>
                            {h.blocked ? <span className="ml-2 text-xs text-danger">{t('reservations.dialog.blocked')}</span> : null}
                          </span>
                          <span className="text-xs text-muted">{[h.city, h.email, h.companyName].filter(Boolean).join(' · ')}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                  <Button variant="secondary" size="sm" className="mt-2" onClick={startNewGuest} data-testid="new-guest">
                    {query.trim() ? t('reservations.dialog.createGuestNamed', { name: query.trim() }) : t('reservations.dialog.createGuest')}
                  </Button>
                </div>
              )}
            </section>

            {/* Zimmer und Zeitraum */}
            <section className="grid grid-cols-[150px_150px_minmax(0,1fr)_120px] gap-3">
              <Field id="dlg-arrival" label={t('reservations.fields.arrival')} error={fieldErrors.arrival}>
                <Input id="dlg-arrival" type="date" value={arrival} min={options.hotelDate} onChange={(e) => setArrival(e.target.value)} required />
              </Field>
              <Field id="dlg-departure" label={t('reservations.fields.departure')} error={fieldErrors.departure}>
                <Input id="dlg-departure" type="date" value={departure} min={arrival} onChange={(e) => setDeparture(e.target.value)} required />
              </Field>
              <Field id="dlg-category" label={t('reservations.fields.category')}>
                <Select id="dlg-category" value={categoryId} onChange={(e) => chooseCategory(e.target.value)}>
                  {options.categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {`${c.code} · ${c.name}`}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field id="dlg-room" label={t('reservations.fields.room')}>
                <Select id="dlg-room" value={roomId ?? ''} onChange={(e) => setRoomId(e.target.value || null)}>
                  <option value="">{t('reservations.unassigned')}</option>
                  {roomOptions.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.number}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field id="dlg-adults" label={t('reservations.fields.adults')} error={fieldErrors.adults}>
                <Input id="dlg-adults" type="number" min={1} max={10} value={adults} onChange={(e) => setAdults(Number(e.target.value))} />
              </Field>
              <Field id="dlg-children" label={t('reservations.fields.children')}>
                <Input id="dlg-children" type="number" min={0} max={10} value={children} onChange={(e) => setChildren(Number(e.target.value))} />
              </Field>
              <div className="col-span-2 flex items-end gap-3 pb-2 text-sm">
                <label className="flex items-center gap-2">
                  <Checkbox checked={breakfast} onChange={(e) => setBreakfast(e.target.checked)} />
                  {t('reservations.fields.breakfast')}
                </label>
                {breakfast ? (
                  <label className="flex items-center gap-2">
                    <Input type="number" min={0} max={adults + children} value={breakfastCount} onChange={(e) => setBreakfastCount(Number(e.target.value))} className="w-[64px]" aria-label={t('reservations.fields.breakfastCount')} />
                    {t('reservations.fields.persons')}
                  </label>
                ) : null}
              </div>
            </section>

            {/* Buchung */}
            <section className="grid grid-cols-[150px_150px_minmax(0,1fr)_minmax(0,1fr)] gap-3">
              <Field id="dlg-status" label={t('reservations.fields.status')}>
                <Select id="dlg-status" value={status} onChange={(e) => setStatus(e.target.value as typeof status)}>
                  <option value="confirmed">{t('reservationStatus.confirmed')}</option>
                  <option value="option">{t('reservationStatus.option')}</option>
                  <option value="inquiry">{t('reservationStatus.inquiry')}</option>
                </Select>
              </Field>
              {status === 'option' ? (
                <Field id="dlg-option" label={t('reservations.fields.optionExpires')} error={fieldErrors.optionExpires}>
                  <Input id="dlg-option" type="date" value={optionExpires} min={options.hotelDate} onChange={(e) => setOptionExpires(e.target.value)} />
                </Field>
              ) : null}
              <Field id="dlg-source" label={t('reservations.fields.source')}>
                <Select id="dlg-source" value={source} onChange={(e) => setSource(e.target.value as typeof source)}>
                  {SOURCES.map((s) => (
                    <option key={s} value={s}>
                      {tDynamic(`reservationSource.${s}`)}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field id="dlg-company" label={t('reservations.fields.company')}>
                <Select id="dlg-company" value={companyId} onChange={(e) => setCompanyId(e.target.value)}>
                  <option value="">{guest?.companyName ? t('reservations.dialog.guestCompany', { name: guest.companyName }) : t('common.none')}</option>
                  {options.companies.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field id="dlg-pricelist" label={t('reservations.fields.pricelist')}>
                <Select id="dlg-pricelist" value={pricelistId} onChange={(e) => setPricelistId(e.target.value)}>
                  <option value="">{t('reservations.automatic')}</option>
                  {options.pricelists.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </Select>
              </Field>
              {source === 'booking_com' || source === 'hrs' ? (
                <Field id="dlg-ext" label={t('reservations.fields.externalRef')}>
                  <Input id="dlg-ext" value={externalRef} onChange={(e) => setExternalRef(e.target.value)} />
                </Field>
              ) : null}
              <Field id="dlg-notes" label={t('reservations.fields.notes')} className="col-span-4">
                <Textarea id="dlg-notes" value={notes} onChange={(e) => setNotes(e.target.value)} className="min-h-[48px]" />
              </Field>
            </section>
          </div>

          {/* Preise je Nacht */}
          <aside className="flex flex-col gap-2 border-l border-border pl-6">
            <h3 className="text-sm font-semibold">{t('reservations.dialog.prices', { nights: Math.max(0, nightsCount) })}</h3>
            {shownPreview && shownPreview.nights.length ? (
              <div className="max-h-[360px] overflow-y-auto">
                <table className="w-full text-sm" data-testid="price-preview">
                  <tbody>
                    {shownPreview.nights.map((n) => (
                      <tr key={n.date} className="border-b border-border last:border-0">
                        <td className="py-1 pr-2 tabular-nums">{formatDay(n.date)}</td>
                        <td className="py-1 pr-2 text-xs text-muted">{overrides[n.date] !== undefined ? t('reservations.manual') : (n.pricelistName ?? t('reservations.noPrice'))}</td>
                        <td className="w-[96px] py-1">
                          <Input
                            aria-label={t('reservations.dialog.priceFor', { date: formatDay(n.date) })}
                            value={overrides[n.date] ?? centsToInput(n.priceCents)}
                            onChange={(e) => setOverrides({ ...overrides, [n.date]: e.target.value })}
                            className="h-8 text-right tabular-nums"
                            inputMode="decimal"
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-sm text-muted">{t('reservations.dialog.noNights')}</p>
            )}
            <p className="flex justify-between border-t border-border pt-2 text-sm font-semibold">
              <span>{t('common.total')}</span>
              <span data-testid="price-total">
                <Money cents={total} />
              </span>
            </p>
            {shownPreview?.nights.some((n) => n.priceCents === null) ? <p className="text-xs text-warning">{t('reservations.dialog.missingPrices')}</p> : null}
            {shownPreview?.warnings.map((w) => (
              <p key={w} className="text-xs text-warning">
                {w}
              </p>
            ))}
            <p className="text-xs text-muted">{t('reservations.dialog.breakfastHint')}</p>
          </aside>
        </div>

        <footer className="flex items-center justify-between gap-4 border-t border-border px-6 py-3">
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
          <div className="flex gap-2">
            <Button variant="secondary" onClick={onClose}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" disabled={pending || !categoryId} aria-busy={pending} data-testid="create-reservation">
              {pending ? t('common.saving') : t('reservations.dialog.submit', { total: formatCents(total) })}
            </Button>
          </div>
        </footer>
      </form>
    </dialog>
  );
}
