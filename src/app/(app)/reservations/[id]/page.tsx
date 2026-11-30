import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ActionForm, FormField } from '@/components/ui/action-form';
import { DayText } from '@/components/ui/date-text';
import { Checkbox, Input, Select } from '@/components/ui/input';
import { Money } from '@/components/ui/money';
import { PageHeader, Panel } from '@/components/ui/page-header';
import { Textarea } from '@/components/ui/textarea';
import { NotFoundError } from '@/lib/errors';
import { hasMessage, t, tDynamic } from '@/lib/i18n';
import { centsToInput } from '@/lib/money';
import { can } from '@/lib/permissions/require';
import { formatDateTime, formatDay } from '@/lib/time';
import { addDaysTo } from '@/lib/time/days';
import { guestDisplayName, listCompanies } from '@/modules/guests';
import { listPricelists } from '@/modules/pricelists';
import {
  getReservationView,
  proposeCancellation,
  proposeNoShow,
  RESERVATION_SOURCES,
  reservationHistory,
} from '@/modules/reservations';
import {
  addStayAction,
  cancelAction,
  cancelStayAction,
  confirmAction,
  noShowAction,
  recalculateAction,
  setNightPricesAction,
  setOptionAction,
  updateReservationAction,
  updateStayAction,
} from '@/modules/reservations/ui/actions';
import { StatusBadge } from '@/modules/reservations/ui/status-badge';
import { listCategories, listRooms } from '@/modules/rooms';
import { getHotelDate } from '@/modules/settings';
import { requirePageUser, withService } from '@/server/context';

const EDITABLE = ['inquiry', 'option', 'confirmed'];

export default async function ReservationPage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requirePageUser();
  const { id } = await params;
  const data = await withService((ctx) => {
    const view = getReservationView(ctx, id);
    return {
      view,
      history: reservationHistory(ctx, id),
      rooms: listRooms(ctx).filter((r) => r.active),
      categories: listCategories(ctx).filter((c) => c.active),
      companies: listCompanies(ctx),
      pricelists: listPricelists(ctx).filter((p) => p.active),
      hotelDate: getHotelDate(ctx),
      cancelProposal: EDITABLE.includes(view.reservation.status) ? proposeCancellation(ctx, id) : null,
      noShowFee: view.reservation.status === 'confirmed' ? proposeNoShow(ctx, id) : null,
    };
  }).catch((e) => {
    if (e instanceof NotFoundError || (e instanceof Error && e.message === 'not found')) notFound();
    throw e;
  });
  const { view, history, rooms, categories, companies, pricelists, hotelDate, cancelProposal, noShowFee } = data;
  const r = view.reservation;
  const canWrite = can(actor, 'reservations.write');
  const editable = canWrite && EDITABLE.includes(r.status);
  const activeStays = view.stays.filter((s) => s.status !== 'cancelled' && s.status !== 'no_show');
  const g = view.guest;

  return (
    <>
      <PageHeader
        title={`${view.code} · ${guestDisplayName(g)}`}
        description={t('reservations.detail.summary', { arrival: formatDay(r.arrival), departure: formatDay(r.departure), rooms: activeStays.length, kind: tDynamic(`reservationKinds.${r.kind}`) })}
        actions={
          <div className="flex items-center gap-3">
            <StatusBadge status={r.status} />
            <Link href="/plan" className="text-sm hover:underline">
              {t('reservations.detail.toPlan')}
            </Link>
          </div>
        }
      />
      <div className="grid grid-cols-[300px_minmax(0,1fr)_320px] gap-6">
        {/* Links: Gast, Firma, Kopf */}
        <div className="flex flex-col gap-4">
          <Panel title={t('reservations.fields.guest')}>
            <p className="font-medium">{[g.salutation, g.firstName, g.lastName].filter(Boolean).join(' ')}</p>
            <p className="text-muted">{[g.street, [g.zip, g.city].filter(Boolean).join(' '), g.country].filter(Boolean).join(', ')}</p>
            {g.email ? <p>{g.email}</p> : null}
            {g.phone ? <p>{g.phone}</p> : null}
            <p className="mt-2 text-xs text-muted">{t('reservations.detail.nationality', { nationality: g.nationality, language: g.language.toUpperCase() })}</p>
            {g.blocked ? <p className="mt-2 rounded bg-danger-soft px-2 py-1 text-xs text-danger">{t('reservations.warnings.guestBlocked', { reason: g.blockedReason || '–' })}</p> : null}
          </Panel>
          {editable ? (
            <Panel title={t('reservations.detail.booking')}>
              <ActionForm action={updateReservationAction.bind(null, id)} submitLabel={t('common.save')}>
                <FormField name="companyId" id="h-company" label={t('reservations.fields.company')}>
                  <Select id="h-company" name="companyId" defaultValue={r.companyId ?? ''}>
                    <option value="">{t('common.none')}</option>
                    {companies.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </Select>
                </FormField>
                <FormField name="pricelistId" id="h-pricelist" label={t('reservations.fields.pricelist')} hint={t('reservations.detail.pricelistHint')}>
                  <Select id="h-pricelist" name="pricelistId" defaultValue={r.pricelistId ?? ''}>
                    <option value="">{t('reservations.automatic')}</option>
                    {pricelists.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </Select>
                </FormField>
                <FormField name="source" id="h-source" label={t('reservations.fields.source')}>
                  <Select id="h-source" name="source" defaultValue={r.source}>
                    {RESERVATION_SOURCES.map((s) => (
                      <option key={s} value={s}>
                        {tDynamic(`reservationSource.${s}`)}
                      </option>
                    ))}
                  </Select>
                </FormField>
                <FormField name="externalRef" id="h-ext" label={t('reservations.fields.externalRef')}>
                  <Input id="h-ext" name="externalRef" defaultValue={r.externalRef} />
                </FormField>
                <div className="grid grid-cols-2 gap-3">
                  <FormField name="depositCents" id="h-deposit" label={t('reservations.fields.deposit')}>
                    <Input id="h-deposit" name="deposit" defaultValue={r.depositCents ? centsToInput(r.depositCents) : ''} inputMode="decimal" />
                  </FormField>
                  <FormField name="depositDue" id="h-due" label={t('reservations.fields.depositDue')}>
                    <Input id="h-due" name="depositDue" type="date" defaultValue={r.depositDue ?? ''} />
                  </FormField>
                </div>
                <FormField name="notes" id="h-notes" label={t('reservations.fields.notes')}>
                  <Textarea id="h-notes" name="notes" defaultValue={r.notes} />
                </FormField>
                <FormField name="specialRequests" id="h-wishes" label={t('reservations.fields.specialRequests')}>
                  <Textarea id="h-wishes" name="specialRequests" defaultValue={r.specialRequests} />
                </FormField>
              </ActionForm>
            </Panel>
          ) : (
            <Panel title={t('reservations.detail.booking')}>
              <dl className="grid grid-cols-[110px_1fr] gap-y-1">
                <dt className="text-muted">{t('reservations.fields.company')}</dt>
                <dd>{view.company?.name ?? '–'}</dd>
                <dt className="text-muted">{t('reservations.fields.source')}</dt>
                <dd>{tDynamic(`reservationSource.${r.source}`)}</dd>
                <dt className="text-muted">{t('reservations.fields.notes')}</dt>
                <dd>{r.notes || '–'}</dd>
              </dl>
            </Panel>
          )}
        </div>

        {/* Mitte: Aufenthalte und Preise */}
        <div className="flex flex-col gap-4">
          {view.stays.map((s, index) => {
            const stayEditable = editable && EDITABLE.includes(s.status);
            return (
              <Panel key={s.id} title={t('reservations.detail.stayTitle', { n: index + 1, room: s.roomNumber ?? t('reservations.unassigned'), category: s.categoryCode })}>
                {s.status === 'cancelled' ? <p className="mb-2 text-sm text-danger">{t('reservations.detail.stayCancelled')}</p> : null}
                {stayEditable ? (
                  <ActionForm action={updateStayAction.bind(null, id, s.id)} submitLabel={t('reservations.detail.saveStay')} testId={`stay-form-${index}`}>
                    <div className="grid grid-cols-3 gap-3">
                      <FormField name="arrival" id={`s${index}-arrival`} label={t('reservations.fields.arrival')}>
                        <Input id={`s${index}-arrival`} name="arrival" type="date" defaultValue={s.arrival} />
                      </FormField>
                      <FormField name="departure" id={`s${index}-departure`} label={t('reservations.fields.departure')}>
                        <Input id={`s${index}-departure`} name="departure" type="date" defaultValue={s.departure} />
                      </FormField>
                      <FormField name="categoryId" id={`s${index}-cat`} label={t('reservations.fields.category')}>
                        <Select id={`s${index}-cat`} name="categoryId" defaultValue={s.categoryId}>
                          {categories.map((c) => (
                            <option key={c.id} value={c.id}>
                              {`${c.code} · ${c.name}`}
                            </option>
                          ))}
                        </Select>
                      </FormField>
                      <FormField name="roomId" id={`s${index}-room`} label={t('reservations.fields.room')}>
                        <Select id={`s${index}-room`} name="roomId" defaultValue={s.roomId ?? ''}>
                          <option value="">{t('reservations.unassigned')}</option>
                          {rooms.map((room) => (
                            <option key={room.id} value={room.id}>
                              {room.number}
                            </option>
                          ))}
                        </Select>
                      </FormField>
                      <FormField name="adults" id={`s${index}-adults`} label={t('reservations.fields.adults')}>
                        <Input id={`s${index}-adults`} name="adults" type="number" min={1} max={10} defaultValue={s.adults} />
                      </FormField>
                      <FormField name="children" id={`s${index}-children`} label={t('reservations.fields.children')}>
                        <Input id={`s${index}-children`} name="children" type="number" min={0} max={10} defaultValue={s.children} />
                      </FormField>
                      <FormField name="breakfastCount" id={`s${index}-bf`} label={t('reservations.fields.breakfastCount')}>
                        <div className="flex items-center gap-2">
                          <Checkbox name="breakfast" defaultChecked={s.breakfastCount > 0} aria-label={t('reservations.fields.breakfast')} />
                          <Input id={`s${index}-bf`} name="breakfastCount" type="number" min={0} defaultValue={s.breakfastCount || s.adults} />
                        </div>
                      </FormField>
                      <FormField name="notes" id={`s${index}-notes`} label={t('reservations.fields.stayNotes')}>
                        <Input id={`s${index}-notes`} name="notes" defaultValue={s.notes} />
                      </FormField>
                    </div>
                  </ActionForm>
                ) : (
                  <p className="text-sm">
                    <DayText day={s.arrival} />
                    {' – '}
                    <DayText day={s.departure} />
                    {` · ${t('reservations.detail.persons', { adults: s.adults, children: s.children })} · ${t('reservations.detail.breakfast', { count: s.breakfastCount })}`}
                  </p>
                )}
                <div className="mt-4 border-t border-border pt-3">
                  <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">{t('reservations.detail.nights')}</h4>
                  {stayEditable ? (
                    <ActionForm action={setNightPricesAction.bind(null, id, s.id, s.nights.map((n) => n.date))} submitLabel={t('reservations.detail.savePrices')} variant="secondary" testId={`prices-form-${index}`}>
                      <table className="w-full text-sm">
                        <tbody>
                          {s.nights.map((n) => (
                            <tr key={n.date} className="border-b border-border last:border-0">
                              <td className="w-[110px] py-1 tabular-nums">{formatDay(n.date)}</td>
                              <td className="py-1 text-xs text-muted">{n.source === 'manual' ? t('reservations.manual') : (n.pricelistName ?? t('reservations.noPrice'))}</td>
                              <td className="w-[120px] py-1">
                                <input type="hidden" name={`orig-${n.date}`} value={centsToInput(n.priceCents)} />
                                <Input name={`price-${n.date}`} defaultValue={centsToInput(n.priceCents)} aria-label={t('reservations.dialog.priceFor', { date: formatDay(n.date) })} className="h-8 text-right tabular-nums" inputMode="decimal" />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </ActionForm>
                  ) : (
                    <table className="w-full text-sm">
                      <tbody>
                        {s.nights.map((n) => (
                          <tr key={n.date} className="border-b border-border last:border-0">
                            <td className="py-1 tabular-nums">{formatDay(n.date)}</td>
                            <td className="py-1 text-right">
                              <Money cents={n.priceCents} />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                  <p className="mt-2 flex justify-between text-sm font-semibold">
                    <span>{t('reservations.detail.stayTotal')}</span>
                    <Money cents={s.totalCents} />
                  </p>
                </div>
                {stayEditable && activeStays.length > 1 ? (
                  <div className="mt-3">
                    <ActionForm action={cancelStayAction.bind(null, id, s.id)} submitLabel={t('reservations.detail.cancelStay')} variant="danger" confirmMessage={t('reservations.detail.cancelStayConfirm')} />
                  </div>
                ) : null}
              </Panel>
            );
          })}
          {editable ? (
            <Panel title={t('reservations.detail.addStay')}>
              <ActionForm action={addStayAction.bind(null, id)} submitLabel={t('reservations.detail.addStay')} resetOnSuccess>
                <div className="grid grid-cols-3 gap-3">
                  <FormField name="arrival" id="add-arrival" label={t('reservations.fields.arrival')}>
                    <Input id="add-arrival" name="arrival" type="date" defaultValue={r.arrival < hotelDate ? hotelDate : r.arrival} />
                  </FormField>
                  <FormField name="departure" id="add-departure" label={t('reservations.fields.departure')}>
                    <Input id="add-departure" name="departure" type="date" defaultValue={r.departure > hotelDate ? r.departure : addDaysTo(hotelDate, 1)} />
                  </FormField>
                  <FormField name="categoryId" id="add-cat" label={t('reservations.fields.category')}>
                    <Select id="add-cat" name="categoryId">
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {`${c.code} · ${c.name}`}
                        </option>
                      ))}
                    </Select>
                  </FormField>
                  <FormField name="roomId" id="add-room" label={t('reservations.fields.room')}>
                    <Select id="add-room" name="roomId">
                      <option value="">{t('reservations.unassigned')}</option>
                      {rooms.map((room) => (
                        <option key={room.id} value={room.id}>
                          {room.number}
                        </option>
                      ))}
                    </Select>
                  </FormField>
                  <FormField name="adults" id="add-adults" label={t('reservations.fields.adults')}>
                    <Input id="add-adults" name="adults" type="number" min={1} defaultValue={2} />
                  </FormField>
                  <FormField name="children" id="add-children" label={t('reservations.fields.children')}>
                    <Input id="add-children" name="children" type="number" min={0} defaultValue={0} />
                  </FormField>
                  <label className="flex items-end gap-2 pb-2 text-sm">
                    <Checkbox name="breakfast" defaultChecked />
                    {t('reservations.fields.breakfast')}
                  </label>
                </div>
              </ActionForm>
            </Panel>
          ) : null}
        </div>

        {/* Rechts: Status, Summe, Bedingungen, Verlauf */}
        <div className="flex flex-col gap-4">
          <Panel title={t('reservations.detail.status')}>
            <div className="mb-3 flex items-center justify-between">
              <StatusBadge status={r.status} />
              <span className="text-base font-semibold" data-testid="reservation-total">
                <Money cents={view.totalCents} />
              </span>
            </div>
            {r.status === 'option' ? <p className="mb-2 text-sm">{t('reservations.detail.optionUntil', { day: r.optionExpires ? formatDay(r.optionExpires) : '–' })}</p> : null}
            {r.status === 'cancelled' ? (
              <p role="status" className="mb-2 rounded-md bg-danger-soft px-3 py-2 text-sm text-danger" data-testid="cancelled-info">
                {t('reservations.detail.cancelledInfo', { at: r.cancelledAt ? formatDateTime(r.cancelledAt) : '–', reason: r.cancelReason, fee: centsToInput(r.cancellationFeeCents ?? 0) })}
              </p>
            ) : null}
            {r.status === 'no_show' ? <p className="mb-2 text-sm">{t('reservations.detail.noShowInfo', { fee: centsToInput(r.noshowFeeCents ?? 0) })}</p> : null}
            {canWrite ? (
              <div className="flex flex-col gap-3">
                {r.status === 'inquiry' || r.status === 'option' ? <ActionForm action={confirmAction.bind(null, id)} submitLabel={t('reservations.actions.confirm')} /> : null}
                {r.status === 'inquiry' || r.status === 'option' ? (
                  <ActionForm action={setOptionAction.bind(null, id)} submitLabel={r.status === 'option' ? t('reservations.actions.extendOption') : t('reservations.actions.setOption')} variant="secondary" inline>
                    <Input name="optionExpires" type="date" defaultValue={r.optionExpires ?? addDaysTo(hotelDate, 7)} aria-label={t('reservations.fields.optionExpires')} className="w-[160px]" />
                  </ActionForm>
                ) : null}
                {r.status === 'confirmed' && noShowFee !== null && hotelDate >= r.arrival ? (
                  <ActionForm action={noShowAction.bind(null, id)} submitLabel={t('reservations.actions.noShow')} variant="danger" confirmMessage={t('reservations.actions.noShowConfirm')} inline>
                    <FormField name="fee" id="ns-fee" label={t('reservations.fields.fee')}>
                      <Input id="ns-fee" name="fee" defaultValue={centsToInput(noShowFee)} className="w-[110px]" inputMode="decimal" />
                    </FormField>
                  </ActionForm>
                ) : null}
                {cancelProposal ? (
                  <details className="rounded-md border border-border p-3" data-testid="cancel-box">
                    <summary className="cursor-pointer text-sm font-medium text-danger">{t('reservations.actions.cancel')}</summary>
                    <div className="mt-3">
                      <p className="mb-2 text-xs text-muted">
                        {t('reservations.detail.cancelProposal', { days: cancelProposal.daysBeforeArrival, fee: centsToInput(cancelProposal.feeCents) })}
                      </p>
                      <ActionForm action={cancelAction.bind(null, id)} submitLabel={t('reservations.actions.cancelNow')} variant="danger" confirmMessage={t('reservations.actions.cancelConfirm')}>
                        <FormField name="reason" id="c-reason" label={t('reservations.fields.cancelReason')}>
                          <Input id="c-reason" name="reason" required />
                        </FormField>
                        <FormField name="feeCents" id="c-fee" label={t('reservations.fields.fee')} hint={t('reservations.detail.feeHint')}>
                          <Input id="c-fee" name="fee" defaultValue={centsToInput(cancelProposal.feeCents)} inputMode="decimal" />
                        </FormField>
                      </ActionForm>
                    </div>
                  </details>
                ) : null}
                {editable ? (
                  <ActionForm action={recalculateAction.bind(null, id)} submitLabel={t('reservations.actions.recalculate')} variant="ghost" confirmMessage={t('reservations.actions.recalculateConfirm')} />
                ) : null}
              </div>
            ) : null}
          </Panel>
          <Panel title={t('reservations.detail.terms')}>
            {view.snapshot.pricelistName ? (
              <>
                <p className="text-xs text-muted">{t('reservations.detail.termsFrom', { name: view.snapshot.pricelistName })}</p>
                <p className="mt-1 whitespace-pre-line">{view.snapshot.text || t('reservations.detail.noTermsText')}</p>
              </>
            ) : (
              <p className="text-muted">{t('reservations.detail.noTerms')}</p>
            )}
          </Panel>
          <Panel title={t('reservations.detail.history')}>
            <ol className="flex flex-col gap-2 text-xs" data-testid="history">
              {history.map((h) => (
                <li key={h.id}>
                  <span className="tabular-nums text-muted">{formatDateTime(h.at)}</span>
                  <span className="block">
                    {hasMessage(`audit.actions.${h.action}`) ? tDynamic(`audit.actions.${h.action}`) : h.action}
                    {' · '}
                    {h.userName ?? t('audit.system')}
                  </span>
                </li>
              ))}
            </ol>
          </Panel>
        </div>
      </div>
    </>
  );
}
