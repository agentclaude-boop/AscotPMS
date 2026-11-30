import Link from 'next/link';
import { buttonVariants } from '@/components/ui/button';
import { DayText } from '@/components/ui/date-text';
import { Input, Label, Select } from '@/components/ui/input';
import { Money } from '@/components/ui/money';
import { PageHeader } from '@/components/ui/page-header';
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/table';
import { t, tDynamic } from '@/lib/i18n';
import { can } from '@/lib/permissions/require';
import { isDay } from '@/lib/time/days';
import { listReservations, RESERVATION_SOURCES, RESERVATION_STATUSES, type ReservationSource, type ReservationStatus } from '@/modules/reservations';
import { StatusBadge } from '@/modules/reservations/ui/status-badge';
import { requirePageUser, withService } from '@/server/context';

type SP = Promise<Record<string, string | undefined>>;

export default async function ReservationsPage({ searchParams }: { searchParams: SP }) {
  const actor = await requirePageUser();
  const sp = await searchParams;
  const filter = {
    q: sp.q ?? '',
    status: (RESERVATION_STATUSES as readonly string[]).includes(sp.status ?? '') ? (sp.status as ReservationStatus) : '',
    source: (RESERVATION_SOURCES as readonly string[]).includes(sp.source ?? '') ? (sp.source as ReservationSource) : '',
    from: isDay(sp.from) ? sp.from : '',
    to: isDay(sp.to) ? sp.to : '',
  } as const;
  const rows = await withService((ctx) => listReservations(ctx, filter));
  return (
    <>
      <PageHeader
        title={t('reservations.title')}
        description={t('reservations.description')}
        actions={
          can(actor, 'reservations.write') ? (
            <Link href="/plan?new=1" className={buttonVariants({ variant: 'primary' })}>
              {t('reservations.new')}
            </Link>
          ) : null
        }
      />
      <form method="get" className="mb-4 grid grid-cols-[280px_170px_170px_150px_150px_auto] items-end gap-3">
        <div className="flex flex-col gap-1">
          <Label htmlFor="q">{t('common.search')}</Label>
          <Input id="q" name="q" defaultValue={filter.q} placeholder={t('reservations.searchHint')} />
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor="status">{t('reservations.fields.status')}</Label>
          <Select id="status" name="status" defaultValue={filter.status}>
            <option value="">{t('audit.filter.all')}</option>
            {RESERVATION_STATUSES.map((s) => (
              <option key={s} value={s}>
                {tDynamic(`reservationStatus.${s}`)}
              </option>
            ))}
          </Select>
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor="source">{t('reservations.fields.source')}</Label>
          <Select id="source" name="source" defaultValue={filter.source}>
            <option value="">{t('audit.filter.all')}</option>
            {RESERVATION_SOURCES.map((s) => (
              <option key={s} value={s}>
                {tDynamic(`reservationSource.${s}`)}
              </option>
            ))}
          </Select>
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor="from">{t('audit.filter.from')}</Label>
          <Input id="from" name="from" type="date" defaultValue={filter.from} />
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor="to">{t('audit.filter.to')}</Label>
          <Input id="to" name="to" type="date" defaultValue={filter.to} />
        </div>
        <div className="flex gap-2">
          <button type="submit" className={buttonVariants({ variant: 'secondary' })}>
            {t('audit.filter.apply')}
          </button>
          <Link href="/reservations" className={buttonVariants({ variant: 'ghost' })}>
            {t('audit.filter.reset')}
          </Link>
        </div>
      </form>
      <Table data-testid="reservations">
        <THead>
          <TR>
            <TH className="w-[90px]">{t('reservations.fields.number')}</TH>
            <TH>{t('reservations.fields.guest')}</TH>
            <TH className="w-[110px]">{t('reservations.fields.arrival')}</TH>
            <TH className="w-[110px]">{t('reservations.fields.departure')}</TH>
            <TH className="num w-[70px]">{t('reservations.fields.nights')}</TH>
            <TH className="w-[120px]">{t('reservations.fields.rooms')}</TH>
            <TH className="w-[120px]">{t('reservations.fields.status')}</TH>
            <TH className="w-[110px]">{t('reservations.fields.source')}</TH>
            <TH className="num w-[110px]">{t('common.total')}</TH>
          </TR>
        </THead>
        <TBody>
          {rows.length === 0 ? (
            <TR>
              <TD colSpan={9} className="text-muted">
                {t('reservations.empty')}
              </TD>
            </TR>
          ) : (
            rows.map((r) => (
              <TR key={r.id}>
                <TD className="font-mono text-xs font-semibold">
                  <Link href={`/reservations/${r.id}`} className="hover:underline">
                    {r.code}
                  </Link>
                </TD>
                <TD>
                  <Link href={`/reservations/${r.id}`} className="hover:underline">
                    {r.guestName}
                  </Link>
                  {r.companyName ? <span className="block text-xs text-muted">{r.companyName}</span> : null}
                </TD>
                <TD>
                  <DayText day={r.arrival} />
                </TD>
                <TD>
                  <DayText day={r.departure} />
                </TD>
                <TD className="num">{r.nights}</TD>
                <TD>
                  {r.rooms.join(', ')}
                  {r.unassigned ? <span className="text-muted">{`${r.rooms.length ? ' + ' : ''}${t('reservations.unassignedCount', { count: r.unassigned })}`}</span> : null}
                </TD>
                <TD>
                  <StatusBadge status={r.status} />
                </TD>
                <TD>{tDynamic(`reservationSource.${r.source}`)}</TD>
                <TD className="num">
                  <Money cents={r.totalCents} />
                </TD>
              </TR>
            ))
          )}
        </TBody>
      </Table>
    </>
  );
}
