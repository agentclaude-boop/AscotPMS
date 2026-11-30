import Link from 'next/link';
import { buttonVariants } from '@/components/ui/button';
import { Input, Label, Select } from '@/components/ui/input';
import { PageHeader } from '@/components/ui/page-header';
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/table';
import { changedKeys } from '@/lib/audit';
import { hasMessage, t, tDynamic } from '@/lib/i18n';
import { formatDateTime } from '@/lib/time';
import { addDaysTo, isDay } from '@/lib/time/days';
import { zonedDayStartUtc } from '@/lib/time';
import { bookingJournal, RESERVATION_SOURCES, type ReservationSource } from '@/modules/reservations';
import { userDisplayNames } from '@/modules/users';
import { requirePageUser, withService } from '@/server/context';

type SP = Promise<Record<string, string | undefined>>;

export default async function JournalPage({ searchParams }: { searchParams: SP }) {
  await requirePageUser();
  const sp = await searchParams;
  const from = isDay(sp.from) ? sp.from : '';
  const to = isDay(sp.to) ? sp.to : '';
  const source = (RESERVATION_SOURCES as readonly string[]).includes(sp.source ?? '') ? (sp.source as ReservationSource) : '';
  const user = sp.user ?? '';
  const { entries, users } = await withService((ctx) => ({
    entries: bookingJournal(ctx, {
      fromIso: from ? zonedDayStartUtc(from).toISOString() : undefined,
      toIso: to ? zonedDayStartUtc(addDaysTo(to, 1)).toISOString() : undefined,
      userId: user || undefined,
      source,
      limit: 500,
    }),
    users: [...userDisplayNames(ctx.tx).entries()].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name)),
  }));
  const names = new Map(users.map((u) => [u.id, u.name]));
  return (
    <>
      <PageHeader
        title={t('journal.title')}
        description={t('journal.description')}
        actions={
          <span className="no-print text-xs text-muted">{t('journal.printHint')}</span>
        }
      />
      <form method="get" className="no-print mb-4 grid grid-cols-[160px_160px_220px_200px_auto] items-end gap-3">
        <div className="flex flex-col gap-1">
          <Label htmlFor="from">{t('audit.filter.from')}</Label>
          <Input id="from" name="from" type="date" defaultValue={from} />
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor="to">{t('audit.filter.to')}</Label>
          <Input id="to" name="to" type="date" defaultValue={to} />
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor="user">{t('audit.filter.user')}</Label>
          <Select id="user" name="user" defaultValue={user}>
            <option value="">{t('audit.filter.all')}</option>
            {users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          </Select>
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor="source">{t('reservations.fields.source')}</Label>
          <Select id="source" name="source" defaultValue={source}>
            <option value="">{t('audit.filter.all')}</option>
            {RESERVATION_SOURCES.map((s) => (
              <option key={s} value={s}>
                {tDynamic(`reservationSource.${s}`)}
              </option>
            ))}
          </Select>
        </div>
        <div className="flex gap-2">
          <button type="submit" className={buttonVariants({ variant: 'secondary' })}>
            {t('audit.filter.apply')}
          </button>
          <Link href="/reservations/journal" className={buttonVariants({ variant: 'ghost' })}>
            {t('audit.filter.reset')}
          </Link>
        </div>
      </form>
      <Table data-testid="journal">
        <THead>
          <TR>
            <TH className="w-[170px]">{t('audit.columns.at')}</TH>
            <TH className="w-[90px]">{t('reservations.fields.number')}</TH>
            <TH className="w-[200px]">{t('reservations.fields.guest')}</TH>
            <TH className="w-[170px]">{t('audit.columns.action')}</TH>
            <TH>{t('journal.changes')}</TH>
            <TH className="w-[160px]">{t('audit.columns.user')}</TH>
          </TR>
        </THead>
        <TBody>
          {entries.length === 0 ? (
            <TR>
              <TD colSpan={6} className="text-muted">
                {t('audit.empty')}
              </TD>
            </TR>
          ) : (
            entries.map((e) => (
              <TR key={e.id}>
                <TD className="whitespace-nowrap tabular-nums">{formatDateTime(e.at)}</TD>
                <TD className="font-mono text-xs">{e.code ?? '–'}</TD>
                <TD>{e.guestName ?? '–'}</TD>
                <TD>{hasMessage(`audit.actions.${e.action}`) ? tDynamic(`audit.actions.${e.action}`) : e.action}</TD>
                <TD className="text-xs text-muted">{e.before === null ? t('journal.new') : changedKeys(e.before, e.after).join(', ')}</TD>
                <TD>{e.userId ? (names.get(e.userId) ?? '–') : t('audit.system')}</TD>
              </TR>
            ))
          )}
        </TBody>
      </Table>
      <p className="no-print mt-3 text-xs text-muted">
        <Link href="/audit" className="hover:underline">
          {t('journal.toAudit')}
        </Link>
      </p>
    </>
  );
}
