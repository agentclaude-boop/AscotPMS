'use server';

import { revalidatePath } from 'next/cache';
import { dataPaths } from '@/lib/config';
import { formObject, formText, handleAction, type ActionState } from '@/server/actions';
import { currentActor, requestIp, withService } from '@/server/context';
import { getDb } from '@/server/db';
import { APP_VERSION } from '@/server/version';
import { NotAuthenticatedError } from '@/lib/errors';
import { parsePercent } from '@/lib/money';
import { addTaxRate, runBackup, updateBackupConfig, updateCompanyProfile, updateNumberRange, updateReservationLetters } from '../index';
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

export async function addTaxRateAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const state = await handleAction(
    () =>
      withService((ctx) =>
        addTaxRate(ctx, {
          code: formText(formData, 'code'),
          percentBp: parsePercent(formText(formData, 'percent')) ?? -1,
          validFrom: formText(formData, 'validFrom'),
          label: formText(formData, 'label'),
        }),
      ),
    'common.saved',
  );
  revalidatePath('/settings/tax-rates');
  return state;
}

export async function updateNumberRangeAction(key: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  const state = await handleAction(() => withService((ctx) => updateNumberRange(ctx, key, formObject(formData, ['format', 'nextNumber']))), 'common.saved');
  revalidatePath('/settings/number-ranges');
  return state;
}

export async function updateLettersAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const state = await handleAction(() => withService((ctx) => updateReservationLetters(ctx, formObject(formData, ['single', 'multi', 'group']))), 'common.saved');
  revalidatePath('/settings/number-ranges');
  return state;
}
