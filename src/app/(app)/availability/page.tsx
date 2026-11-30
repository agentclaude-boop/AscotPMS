import { buttonVariants } from '@/components/ui/button';
import { cn } from '@/components/ui/cn';
import { Input, Select } from '@/components/ui/input';
import { PageHeader } from '@/components/ui/page-header';
import { t, tDynamic } from '@/lib/i18n';
import { addDaysTo, isDay, weekdayIndex } from '@/lib/time/days';
import { holidaysBetween } from '@/lib/time/holidays';
import { categoryMirror } from '@/modules/reservations';
import { readHotelDate } from '@/modules/settings';
import { requirePageUser, withService } from '@/server/context';

const WD = ['mo', 'tu', 'we', 'th', 'fr', 'sa', 'su'] as const;

export default async function AvailabilityPage({ searchParams }: { searchParams: Promise<{ from?: string; days?: string }> }) {
  await requirePageUser();
  const sp = await searchParams;
  const dayCount = sp.days === '31' ? 31 : 14;
  const data = await withService((ctx) => {
    const from = isDay(sp.from) ? sp.from : readHotelDate(ctx.tx);
    return { from, mirror: categoryMirror(ctx, from, dayCount) };
  });
  const { from, mirror } = data;
  const holidays = holidaysBetween(mirror.days[0]!, mirror.days.at(-1)!);
  const head = (d: string) => cn('min-w-[44px] border-l border-border px-1 py-1 text-center', (weekdayIndex(d) >= 5 || holidays[d]) && 'bg-zebra');
  const cellCls = (d: string) => cn('border-l border-border px-1 py-1 text-center tabular-nums', (weekdayIndex(d) >= 5 || holidays[d]) && 'bg-zebra');
  return (
    <>
      <PageHeader title={t('availability.title')} description={t('availability.description')} />
      <form method="get" className="mb-4 flex items-end gap-3">
        <Input name="from" type="date" defaultValue={from} aria-label={t('availability.from')} className="w-[170px]" />
        <Select name="days" defaultValue={String(dayCount)} aria-label={t('availability.days')} className="w-[140px]">
          <option value="14">{t('availability.days14')}</option>
          <option value="31">{t('availability.days31')}</option>
        </Select>
        <button type="submit" className={buttonVariants({ variant: 'secondary' })}>
          {t('pricelists.show')}
        </button>
        <a href={`?from=${addDaysTo(from, -dayCount)}&days=${dayCount}`} className={buttonVariants({ variant: 'ghost' })} aria-label={t('reservations.plan.back')}>
          {'←'}
        </a>
        <a href={`?from=${addDaysTo(from, dayCount)}&days=${dayCount}`} className={buttonVariants({ variant: 'ghost' })} aria-label={t('reservations.plan.forward')}>
          {'→'}
        </a>
      </form>
      <div className="overflow-x-auto rounded-md border border-border bg-white">
        <table className="text-sm" data-testid="mirror">
          <thead className="bg-surface text-xs text-muted">
            <tr>
              <th className="sticky left-0 w-[220px] bg-surface px-3 py-1 text-left">{t('availability.row')}</th>
              {mirror.days.map((d) => (
                <th key={d} className={head(d)} title={holidays[d]}>
                  <span className="block">{t(`weekdays.short.${WD[weekdayIndex(d)]!}`)}</span>
                  <span className="block font-semibold text-foreground">{`${d.slice(8)}.${d.slice(5, 7)}.`}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr className="border-t border-border font-semibold">
              <td className="sticky left-0 bg-white px-3 py-1">{t('availability.free')}</td>
              {mirror.usage.map((u) => (
                <td key={u.date} className={cn(cellCls(u.date), u.free === 0 && 'text-danger', u.free > 0 && u.free <= 3 && 'text-warning')} data-testid={`free-${u.date}`}>
                  {u.free}
                </td>
              ))}
            </tr>
            <tr className="border-t border-border">
              <td className="sticky left-0 bg-white px-3 py-1 text-muted">{t('availability.occupied')}</td>
              {mirror.usage.map((u) => (
                <td key={u.date} className={cellCls(u.date)}>
                  {u.occupied}
                </td>
              ))}
            </tr>
            <tr className="border-t border-border">
              <td className="sticky left-0 bg-white px-3 py-1 text-muted">{t('availability.blocked')}</td>
              {mirror.usage.map((u) => (
                <td key={u.date} className={cellCls(u.date)}>
                  {u.blocked || ''}
                </td>
              ))}
            </tr>
            {mirror.categories.map((c) => (
              <tr key={c.id} className="border-t border-border">
                <td className="sticky left-0 bg-white px-3 py-1">{t('availability.booked', { category: `${c.code} · ${c.name}` })}</td>
                {c.booked.map((n, i) => (
                  <td key={mirror.days[i]} className={cellCls(mirror.days[i]!)}>
                    {n || ''}
                  </td>
                ))}
              </tr>
            ))}
            <tr className="border-t border-border">
              <td className="sticky left-0 bg-white px-3 py-1 text-muted">{t('availability.unassigned')}</td>
              {mirror.unassigned.map((n, i) => (
                <td key={mirror.days[i]} className={cellCls(mirror.days[i]!)}>
                  {n || ''}
                </td>
              ))}
            </tr>
            <tr className="border-t border-border">
              <td className="sticky left-0 bg-white px-3 py-1 text-muted">{t('availability.inquiries')}</td>
              {mirror.inquiries.map((n, i) => (
                <td key={mirror.days[i]} className={cellCls(mirror.days[i]!)}>
                  {n || ''}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-xs text-muted">{tDynamic('availability.hint')}</p>
    </>
  );
}
