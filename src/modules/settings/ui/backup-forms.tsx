'use client';

import { useActionState } from 'react';
import { IDLE } from '@/components/ui/action-state';
import { Field } from '@/components/ui/field';
import { FormStatus } from '@/components/ui/form-status';
import { Input } from '@/components/ui/input';
import { SubmitButton } from '@/components/ui/submit-button';
import { t } from '@/lib/i18n';
import type { BackupConfig } from '../index';
import { runBackupAction, updateBackupConfigAction } from './actions';

export function BackupConfigForm({ config }: { config: BackupConfig }) {
  const [state, action] = useActionState(updateBackupConfigAction, IDLE);
  const err = state.fieldErrors ?? {};
  return (
    <form action={action} className="flex flex-col gap-4">
      <div className="grid grid-cols-[160px_160px_minmax(0,1fr)] gap-4">
        <Field id="time" label={t('backup.fields.time')} error={err.time}>
          <Input id="time" name="time" type="time" defaultValue={config.time} required />
        </Field>
        <Field id="retentionDays" label={t('backup.fields.retentionDays')} error={err.retentionDays}>
          <Input id="retentionDays" name="retentionDays" type="number" min={1} max={365} defaultValue={config.retentionDays} required />
        </Field>
        <Field id="secondaryPath" label={t('backup.fields.secondaryPath')} error={err.secondaryPath} hint={t('backup.secondaryHint')}>
          <Input id="secondaryPath" name="secondaryPath" defaultValue={config.secondaryPath} placeholder="E:\AscotPMS-Sicherung" />
        </Field>
      </div>
      <FormStatus state={state} />
      <div>
        <SubmitButton pendingLabel={t('common.saving')}>{t('common.save')}</SubmitButton>
      </div>
    </form>
  );
}

export function RunBackupForm() {
  const [state, action] = useActionState(runBackupAction, IDLE);
  return (
    <form action={action} className="flex items-center gap-4">
      <SubmitButton pendingLabel={t('backup.running')} data-testid="backup-now">
        {t('backup.now')}
      </SubmitButton>
      <FormStatus state={state} />
    </form>
  );
}
