'use server';

import { revalidatePath } from 'next/cache';
import { dataPaths } from '@/lib/config';
import { formObject, handleAction, type ActionState } from '@/server/actions';
import { currentActor, requestIp, withService } from '@/server/context';
import { getDb } from '@/server/db';
import { APP_VERSION } from '@/server/version';
import { NotAuthenticatedError } from '@/lib/errors';
import { runBackup, updateBackupConfig, updateCompanyProfile } from '../index';
import { COMPANY_FIELDS } from './fields';

export async function updateCompanyAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const state = await handleAction(() => withService((ctx) => updateCompanyProfile(ctx, formObject(formData, COMPANY_FIELDS))), 'common.saved');
  revalidatePath('/', 'layout');
  return state;
}

export async function updateBackupConfigAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const state = await handleAction(
    () => withService((ctx) => updateBackupConfig(ctx, formObject(formData, ['time', 'retentionDays', 'secondaryPath']))),
    'common.saved',
  );
  revalidatePath('/settings/backup');
  return state;
}

export async function runBackupAction(_prev: ActionState): Promise<ActionState> {
  let failed: string | null = null;
  const state = await handleAction(async () => {
    const actor = await currentActor();
    if (!actor) throw new NotAuthenticatedError();
    const paths = dataPaths();
    const runs = runBackup(getDb(), {
      actor,
      kind: 'manual',
      primaryDir: paths.backups,
      archiveDir: paths.archive,
      appVersion: APP_VERSION,
      ip: await requestIp(),
    });
    failed = runs.find((r) => r.status === 'failed')?.error ?? null;
  }, 'backup.done');
  revalidatePath('/settings/backup');
  revalidatePath('/health');
  if (state.status === 'success' && failed) {
    return { status: 'error', message: `${state.message ?? ''} ${failed}`.trim(), at: Date.now() };
  }
  return state;
}
