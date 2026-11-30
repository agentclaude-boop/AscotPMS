import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { PageHeader, Panel } from '@/components/ui/page-header';
import { t } from '@/lib/i18n';
import { can } from '@/lib/permissions/require';
import { formatDateTime, formatDay } from '@/lib/time';
import { articlesWithoutPrice } from '@/modules/articles';
import { hasActivePricelist } from '@/modules/pricelists';
import { arrivalsOn, categoryMirror, departuresOn, expiredOptions, inhouseCount, type DayListItem } from '@/modules/reservations';
import { getCompanyProfile, getHotelDate, missingCompanyFields, reservationCodeFormatter } from '@/modules/settings';
import { requirePageUser, withService } from '@/server/context';
import { getHealth } from '@/server/health';

function DayList({ items, empty, testId }: { items: DayListItem[]; empty: string; testId: string }) {
  if (!items.length) return <p className="text-muted">{empty}</p>;
  return (
    <ul className="flex flex-col gap-1" data-testid={testId}>
      {items.map((i) => (
        <li key={i.stayId} className="flex items-baseline justify-between gap-2">
          <Link href={`/reservations/${i.reservationId}`} className="truncate hover:underline">
            <span className="mr-2 inline-block w-[36px] font-semibold tabular-nums">{i.roomNumber ?? '–'}</span>
            {i.guestName}
          </Link>
          <span className="shrink-0 text-xs text-muted">{`${i.categoryCode} · ${i.code}`}</span>
        </li>
      ))}
    </ul>
  );
}

export default async function CockpitPage() {
  const actor = await requirePageUser();
  const data = await withService((ctx) => {
    const hotelDate = getHotelDate(ctx);
    const format = reservationCodeFormatter(ctx.tx);
    return {
      hotelDate,
      arrivals: arrivalsOn(ctx, hotelDate),
      departures: departuresOn(ctx, hotelDate),
      inhouse: inhouseCount(ctx.tx),
      mirror: categoryMirror(ctx, hotelDate, 1),
      expired: expiredOptions(ctx.tx).map((r) => ({ id: r.id, code: format(r.kind, r.number), until: r.optionExpires })),
      noPricelist: !hasActivePricelist(ctx.tx),
      noPrice: articlesWithoutPrice(ctx.tx).map((a) => a.name),
      missing: missingCompanyFields(getCompanyProfile(ctx)),
    };
  });
  const health = getHealth();
  const usage = data.mirror.usage[0]!;

  const tasks: { text: string; href?: string; tone: 'warning' | 'danger' }[] = [];
  if (health.backupOverdue) tasks.push({ text: t('cockpit.tasks.backupOverdue'), href: can(actor, 'settings.write') ? '/settings/backup' : undefined, tone: 'danger' });
  if (health.lastBackupRun?.status === 'failed') tasks.push({ text: t('cockpit.tasks.backupFailed'), href: can(actor, 'settings.write') ? '/settings/backup' : undefined, tone: 'danger' });
  for (const o of data.expired) tasks.push({ text: t('cockpit.tasks.optionExpired', { code: o.code, day: o.until ? formatDay(o.until) : '–' }), href: `/reservations/${o.id}`, tone: 'warning' });
  if (data.noPricelist) tasks.push({ text: t('cockpit.tasks.noPricelist'), href: '/pricelists', tone: 'warning' });
  if (data.noPrice.length) tasks.push({ text: t('cockpit.tasks.articlesWithoutPrice', { names: data.noPrice.join(', ') }), href: can(actor, 'pricelists.write') ? '/settings/articles' : undefined, tone: 'warning' });
  if (data.missing.length) tasks.push({ text: t('cockpit.tasks.companyIncomplete', { count: data.missing.length }), href: can(actor, 'settings.write') ? '/settings/company' : undefined, tone: 'warning' });

  return (
    <>
      <PageHeader
        title={t('cockpit.title')}
        description={t('cockpit.description', { date: formatDay(data.hotelDate) })}
        actions={
          can(actor, 'reservations.write') ? (
            <div className="flex gap-2">
              <Link href="/plan?new=1" className={buttonVariants({ variant: 'primary' })}>
                {t('reservations.new')}
              </Link>
              <Link href="/plan" className={buttonVariants({ variant: 'secondary' })}>
                {t('nav.plan')}
              </Link>
            </div>
          ) : null
        }
      />
      <div className="mb-4 grid grid-cols-4 gap-4">
        <Panel title={t('cockpit.today.arrivals')}>
          <p className="text-2xl font-semibold tabular-nums" data-testid="arrivals-count">
            {data.arrivals.length}
          </p>
        </Panel>
        <Panel title={t('cockpit.today.departures')}>
          <p className="text-2xl font-semibold tabular-nums" data-testid="departures-count">
            {data.departures.length}
          </p>
        </Panel>
        <Panel title={t('cockpit.today.inhouse')}>
          <p className="text-2xl font-semibold tabular-nums">{data.inhouse}</p>
          <p className="text-xs text-muted">{t('cockpit.today.inhouseHint')}</p>
        </Panel>
        <Panel title={t('cockpit.today.free')}>
          <p className="text-2xl font-semibold tabular-nums" data-testid="free-tonight">
            {usage.free}
          </p>
          <p className="text-xs text-muted">{data.mirror.categories.map((c) => `${c.code} ${c.booked[0]}`).join(' · ')}</p>
        </Panel>
      </div>
      <div className="grid grid-cols-3 gap-4">
        <Panel title={t('cockpit.today.arrivalsList')}>
          <DayList items={data.arrivals} empty={t('cockpit.today.noArrivals')} testId="arrivals" />
        </Panel>
        <Panel title={t('cockpit.today.departuresList')}>
          <DayList items={data.departures} empty={t('cockpit.today.noDepartures')} testId="departures" />
        </Panel>
        <Panel title={t('cockpit.tasks.title')}>
          {tasks.length === 0 ? (
            <p className="text-muted">{t('cockpit.tasks.none')}</p>
          ) : (
            <ul className="flex flex-col gap-2" data-testid="cockpit-tasks">
              {tasks.map((task) => (
                <li key={task.text} className="flex items-start gap-2">
                  <Badge tone={task.tone}>{task.tone === 'danger' ? t('cockpit.tasks.urgent') : t('cockpit.tasks.open')}</Badge>
                  {task.href ? (
                    <Link href={task.href} className="hover:underline">
                      {task.text}
                    </Link>
                  ) : (
                    <span>{task.text}</span>
                  )}
                </li>
              ))}
            </ul>
          )}
          <dl className="mt-4 grid grid-cols-[120px_1fr] gap-y-1 border-t border-border pt-3 text-xs">
            <dt className="text-muted">{t('cockpit.system.lastBackup')}</dt>
            <dd>{health.lastBackup ? formatDateTime(health.lastBackup.startedAt) : t('health.never')}</dd>
            <dt className="text-muted">{t('cockpit.system.tse')}</dt>
            <dd>{t('health.notConfigured')}</dd>
          </dl>
        </Panel>
      </div>
    </>
  );
}
