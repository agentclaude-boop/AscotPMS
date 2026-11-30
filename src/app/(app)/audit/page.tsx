import { AccessDenied } from '@/components/layout/access-denied';
import { buttonVariants } from '@/components/ui/button';
import { PageHeader } from '@/components/ui/page-header';
import { t } from '@/lib/i18n';
import { can } from '@/lib/permissions/require';
import { addDays, zonedDayStartUtc } from '@/lib/time';
import { auditFilterOptions, listAuditEntries } from '@/modules/users';
import { AuditFilterForm, AuditTable, type AuditQuery } from '@/modules/users/ui/audit-view';
import { requirePageUser, withService } from '@/server/context';

const PAGE_SIZE = 100;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function single(value: string | string[] | undefined): string {
  return typeof value === 'string' ? value : '';
}

export default async function AuditPage({ searchParams }: { searchParams: SearchParams }) {
  const actor = await requirePageUser();
  if (!can(actor, 'audit.read')) return <AccessDenied permission="audit.read" />;
  const sp = await searchParams;
  const query: AuditQuery = {
    from: DAY.test(single(sp.from)) ? single(sp.from) : '',
    to: DAY.test(single(sp.to)) ? single(sp.to) : '',
    user: single(sp.user),
    entity: single(sp.entity),
    action: single(sp.action),
    page: Math.max(1, Number(single(sp.page)) || 1),
  };
  const { entries, options } = await withService((ctx) => ({
    entries: listAuditEntries(ctx, {
      fromIso: query.from ? zonedDayStartUtc(query.from).toISOString() : undefined,
      toIso: query.to ? zonedDayStartUtc(addDays(query.to, 1)).toISOString() : undefined,
      userId: query.user && query.user !== 'system' ? query.user : undefined,
      systemOnly: query.user === 'system',
      entityType: query.entity || undefined,
      action: query.action || undefined,
      limit: PAGE_SIZE + 1,
      offset: (query.page - 1) * PAGE_SIZE,
    }),
    options: auditFilterOptions(ctx),
  }));
  const hasMore = entries.length > PAGE_SIZE;
  const pageLink = (page: number) => {
    const params = new URLSearchParams();
    for (const key of ['from', 'to', 'user', 'entity', 'action'] as const) if (query[key]) params.set(key, query[key]);
    params.set('page', String(page));
    return `/audit?${params.toString()}`;
  };
  return (
    <>
      <PageHeader title={t('audit.title')} description={t('audit.description')} />
      <AuditFilterForm query={query} options={options} />
      <AuditTable entries={entries.slice(0, PAGE_SIZE)} />
      <div className="mt-4 flex items-center gap-3 text-sm">
        {query.page > 1 ? (
          <a href={pageLink(query.page - 1)} className={buttonVariants({ variant: 'secondary', size: 'sm' })}>
            {t('audit.newer')}
          </a>
        ) : null}
        <span className="text-muted">{t('audit.page', { page: query.page })}</span>
        {hasMore ? (
          <a href={pageLink(query.page + 1)} className={buttonVariants({ variant: 'secondary', size: 'sm' })}>
            {t('audit.older')}
          </a>
        ) : null}
      </div>
    </>
  );
}
