import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { PageHeader, Panel } from '@/components/ui/page-header';
import { t } from '@/lib/i18n';
import { can } from '@/lib/permissions/require';
import { formatDateTime, formatDay } from '@/lib/time';
import { listCategories, listRooms } from '@/modules/rooms';
import { getCompanyProfile, getHotelDate, missingCompanyFields } from '@/modules/settings';
import { requirePageUser, withService } from '@/server/context';
import { getHealth } from '@/server/health';

export default async function CockpitPage() {
  const actor = await requirePageUser();
  const data = await withService((ctx) => ({
    hotelDate: getHotelDate(ctx),
    rooms: listRooms(ctx).filter((r) => r.active).length,
    categories: listCategories(ctx).length,
    missing: missingCompanyFields(getCompanyProfile(ctx)),
  }));
  const health = getHealth();

  const tasks: { text: string; href?: string; tone: 'warning' | 'danger' }[] = [];
  if (health.backupOverdue) tasks.push({ text: t('cockpit.tasks.backupOverdue'), href: can(actor, 'settings.write') ? '/settings/backup' : undefined, tone: 'danger' });
  if (health.lastBackupRun?.status === 'failed') tasks.push({ text: t('cockpit.tasks.backupFailed'), href: can(actor, 'settings.write') ? '/settings/backup' : undefined, tone: 'danger' });
  if (data.missing.length) tasks.push({ text: t('cockpit.tasks.companyIncomplete', { count: data.missing.length }), href: can(actor, 'settings.write') ? '/settings/company' : undefined, tone: 'warning' });

  return (
    <>
      <PageHeader title={t('cockpit.title')} description={t('cockpit.description', { date: formatDay(data.hotelDate) })} />
      <div className="grid grid-cols-3 gap-4">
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
        </Panel>
        <Panel title={t('cockpit.system.title')}>
          <dl className="grid grid-cols-[140px_1fr] gap-y-1">
            <dt className="text-muted">{t('cockpit.system.database')}</dt>
            <dd>{health.database.ok ? t('health.ok') : t('health.error')}</dd>
            <dt className="text-muted">{t('cockpit.system.lastBackup')}</dt>
            <dd>{health.lastBackup ? formatDateTime(health.lastBackup.startedAt) : t('health.never')}</dd>
            <dt className="text-muted">{t('cockpit.system.tse')}</dt>
            <dd>{t('health.notConfigured')}</dd>
          </dl>
          <Link href="/health" className="mt-3 inline-block text-sm hover:underline">
            {t('cockpit.system.details')}
          </Link>
        </Panel>
        <Panel title={t('cockpit.house.title')}>
          <dl className="grid grid-cols-[140px_1fr] gap-y-1">
            <dt className="text-muted">{t('cockpit.house.rooms')}</dt>
            <dd data-testid="room-count">{data.rooms}</dd>
            <dt className="text-muted">{t('cockpit.house.categories')}</dt>
            <dd>{data.categories}</dd>
          </dl>
          <p className="mt-3 text-xs text-muted">{t('cockpit.house.later')}</p>
        </Panel>
      </div>
    </>
  );
}
