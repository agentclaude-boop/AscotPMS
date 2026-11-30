import { AccessDenied } from '@/components/layout/access-denied';
import { Badge } from '@/components/ui/badge';
import { PageHeader, Section } from '@/components/ui/page-header';
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/table';
import { t, tDynamic } from '@/lib/i18n';
import { can } from '@/lib/permissions/require';
import { formatDateTime } from '@/lib/time';
import { getBackupConfig, listBackupRuns } from '@/modules/settings';
import { BackupConfigForm, RunBackupForm } from '@/modules/settings/ui/backup-forms';
import { formatBytes } from '@/components/ui/format';
import { requirePageUser, withService } from '@/server/context';
import { dataPaths } from '@/lib/config';

export default async function BackupPage() {
  const actor = await requirePageUser();
  if (!can(actor, 'settings.write')) return <AccessDenied permission="settings.write" />;
  const { config, runs } = await withService((ctx) => ({ config: getBackupConfig(ctx), runs: listBackupRuns(ctx, 60) }));
  return (
    <>
      <PageHeader title={t('backup.title')} description={t('backup.description', { dir: dataPaths().backups })} />
      <Section title={t('backup.now')} description={t('backup.nowDescription')}>
        <RunBackupForm />
      </Section>
      <Section title={t('backup.settings')}>
        <BackupConfigForm config={config} />
      </Section>
      <Section title={t('backup.history')}>
        {runs.length === 0 ? (
          <p className="text-sm text-muted">{t('backup.noRuns')}</p>
        ) : (
          <Table data-testid="backup-runs">
            <THead>
              <TR>
                <TH className="w-[170px]">{t('backup.columns.at')}</TH>
                <TH className="w-[130px]">{t('backup.columns.kind')}</TH>
                <TH className="w-[110px]">{t('backup.columns.target')}</TH>
                <TH className="w-[90px]">{t('backup.columns.status')}</TH>
                <TH className="num w-[90px]">{t('backup.columns.size')}</TH>
                <TH>{t('backup.columns.file')}</TH>
              </TR>
            </THead>
            <TBody>
              {runs.map((r) => (
                <TR key={r.id}>
                  <TD className="tabular-nums">{formatDateTime(r.startedAt)}</TD>
                  <TD>{tDynamic(`backup.kinds.${r.kind}`)}</TD>
                  <TD>{tDynamic(`backup.targets.${r.target}`)}</TD>
                  <TD>{r.status === 'ok' ? <Badge tone="success">{t('backup.ok')}</Badge> : <Badge tone="danger">{t('backup.failed')}</Badge>}</TD>
                  <TD className="num">{r.sizeBytes ? formatBytes(r.sizeBytes) : '–'}</TD>
                  <TD className="break-all font-mono text-xs">
                    {r.status === 'ok' ? r.filePath : r.error}
                    {r.sha256 ? <span className="block text-muted">{t('backup.checksum', { sha: r.sha256.slice(0, 16) })}</span> : null}
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        )}
      </Section>
    </>
  );
}
