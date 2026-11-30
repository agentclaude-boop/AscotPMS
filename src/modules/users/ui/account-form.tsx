'use client';

import { useActionState } from 'react';
import { IDLE } from '@/components/ui/action-state';
import { Field } from '@/components/ui/field';
import { FormStatus } from '@/components/ui/form-status';
import { Input } from '@/components/ui/input';
import { SubmitButton } from '@/components/ui/submit-button';
import { t } from '@/lib/i18n';
import { changeOwnPasswordAction } from './actions';

export function ChangePasswordForm() {
  const [state, action] = useActionState(changeOwnPasswordAction, IDLE);
  const err = state.fieldErrors ?? {};
  return (
    <form action={action} className="flex max-w-md flex-col gap-4">
      <Field id="currentPassword" label={t('account.currentPassword')} error={err.currentPassword}>
        <Input id="currentPassword" name="currentPassword" type="password" autoComplete="current-password" required />
      </Field>
      <Field id="newPassword" label={t('account.newPassword')} error={err.newPassword} hint={t('account.passwordHint')}>
        <Input id="newPassword" name="newPassword" type="password" autoComplete="new-password" required />
      </Field>
      <Field id="repeatPassword" label={t('account.repeatPassword')} error={err.repeatPassword}>
        <Input id="repeatPassword" name="repeatPassword" type="password" autoComplete="new-password" required />
      </Field>
      <FormStatus state={state} />
      <div>
        <SubmitButton pendingLabel={t('common.saving')}>{t('account.changePassword')}</SubmitButton>
      </div>
    </form>
  );
}
