'use client';

import { useActionState } from 'react';
import { IDLE } from '@/components/ui/action-state';
import { Field } from '@/components/ui/field';
import { FormStatus } from '@/components/ui/form-status';
import { Input } from '@/components/ui/input';
import { SubmitButton } from '@/components/ui/submit-button';
import { t } from '@/lib/i18n';
import { loginAction } from './actions';

export function LoginForm() {
  const [state, action] = useActionState(loginAction, IDLE);
  return (
    <form action={action} className="flex flex-col gap-4">
      <Field id="login" label={t('login.login')}>
        <Input id="login" name="login" autoComplete="username" autoFocus required />
      </Field>
      <Field id="password" label={t('login.password')}>
        <Input id="password" name="password" type="password" autoComplete="current-password" required />
      </Field>
      <FormStatus state={state} />
      <SubmitButton pendingLabel={t('login.pending')}>{t('login.submit')}</SubmitButton>
    </form>
  );
}
