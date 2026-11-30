import { Badge } from '@/components/ui/badge';
import { formatBytes } from '@/components/ui/format';
import { PageHeader } from '@/components/ui/page-header';
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/table';
import { t } from '@/lib/i18n';
import { formatDateTime } from '@/lib/time';
import { requirePageUser } from '@/server/context';
import { getHealth } from '@/server/health';

function Status({ ok, warn }: { ok: boolean; warn?: boolean }) {
  if (!ok) return <Badge tone="danger">{t('health.error')}</Badge>;
  if (warn) return <Badge tone="warning">{t('health.warning')}</Badge>;
  return <Badge tone="success">{t('health.ok')}</Badge>;
}

export default async function HealthPage() {
  await requirePageUser();
  const h = getHealth();
  const lowDisk = h.disk ? h.disk.freeBytes < 5 * 1024 ** 3 : false;
  const rows = [
    { key: 'database', label: t('health.rows.database'), status: <Status ok={h.database.ok} />, detail: h.database.error ?? t('health.databaseOk') },
    {
      key: 'disk',
      label: t('health.rows.disk'),
      status: <Status ok={!!h.disk} warn={lowDisk} />,
      detail: h.disk ? t('health.diskDetail', { free: formatBytes(h.disk.freeBytes), total: formatBytes(h.disk.totalBytes) }) : t('health.unknown'),
    },
    {
      key: 'backup',
      label: t('health.rows.backup'),
      status: <Status ok={!h.backupOverdue && h.lastBackupRun?.status !== 'failed'} />,
      detail: h.lastBackup
        ? t('health.backupDetail', { at: formatDateTime(h.lastBackup.startedAt), file: h.lastBackup.filePath ?? '' })
        : t('health.never'),
    },
    { key: 'tse', label: t('health.rows.tse'), status: <Badge>{t('health.notConfigured')}</Badge>, detail: t('health.tseLater') },
    { key: 'email', label: t('health.rows.email'), status: <Badge>{t('health.notConfigured')}</Badge>, detail: t('health.emailLater') },
    { key: 'version', label: t('health.rows.version'), status: null, detail: h.version },
    { key: 'dataDir', label: t('health.rows.dataDir'), status: null, detail: h.dataDir },
  ];
  return (
    <>
      <PageHeader title={t('health.title')} description={t('health.description', { at: formatDateTime(h.checkedAt) })} />
      <Table data-testid="health-table">
        <THead>
          <TR>
            <TH className="w-[220px]">{t('health.columns.check')}</TH>
            <TH className="w-[140px]">{t('health.columns.status')}</TH>
            <TH>{t('health.columns.detail')}</TH>
          </TR>
        </THead>
        <TBody>
          {rows.map((r) => (
            <TR key={r.key} data-testid={`health-${r.key}`}>
              <TD className="font-medium">{r.label}</TD>
              <TD>{r.status}</TD>
              <TD className="break-all">{r.detail}</TD>
            </TR>
          ))}
        </TBody>
      </Table>
    </>
  );
}
