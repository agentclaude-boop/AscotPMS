'use client';

import { useActionState } from 'react';
import { IDLE, type ActionState } from '@/components/ui/action-state';
import { Field } from '@/components/ui/field';
import { FormStatus } from '@/components/ui/form-status';
import { Input, Select } from '@/components/ui/input';
import { SubmitButton } from '@/components/ui/submit-button';
import { t } from '@/lib/i18n';
import { createUserAction } from './actions';

export interface RoleOption {
  id: string;
  name: string;
}

type FormAction = (state: ActionState, formData: FormData) => Promise<ActionState>;

export function CreateUserForm({ roles }: { roles: RoleOption[] }) {
  const [state, action] = useActionState(createUserAction, IDLE);
  const err = state.fieldErrors ?? {};
  return (
    <form action={action} className="grid grid-cols-[repeat(4,minmax(0,1fr))_auto] items-start gap-4" data-testid="create-user-form">
      <Field id="new-displayName" label={t('users.fields.displayName')} error={err.displayName}>
        <Input id="new-displayName" name="displayName" required aria-invalid={!!err.displayName} />
      </Field>
      <Field id="new-login" label={t('users.fields.login')} error={err.login} hint={t('users.loginHint')}>
        <Input id="new-login" name="login" required autoComplete="off" aria-invalid={!!err.login} />
      </Field>
      <Field id="new-roleId" label={t('users.fields.role')}>
        <Select id="new-roleId" name="roleId" required defaultValue={roles.find((r) => r.name === 'Rezeption')?.id}>
          {roles.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </Select>
      </Field>
      <Field id="new-password" label={t('users.fields.startPassword')} error={err.password} hint={t('users.startPasswordHint')}>
        <Input id="new-password" name="password" type="text" required autoComplete="new-password" aria-invalid={!!err.password} />
      </Field>
      <div className="pt-6">
        <SubmitButton pendingLabel={t('common.saving')}>{t('users.create')}</SubmitButton>
      </div>
      <FormStatus state={state} className="col-span-5" />
    </form>
  );
}

export function EditUserForm({ action: boundAction, roles, user }: { action: FormAction; roles: RoleOption[]; user: { displayName: string; roleId: string } }) {
  const [state, action] = useActionState(boundAction, IDLE);
  const err = state.fieldErrors ?? {};
  return (
    <form action={action} className="flex max-w-md flex-col gap-4">
      <Field id="displayName" label={t('users.fields.displayName')} error={err.displayName}>
        <Input id="displayName" name="displayName" defaultValue={user.displayName} required />
      </Field>
      <Field id="roleId" label={t('users.fields.role')}>
        <Select id="roleId" name="roleId" defaultValue={user.roleId}>
          {roles.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </Select>
      </Field>
      <FormStatus state={state} />
      <div>
        <SubmitButton pendingLabel={t('common.saving')}>{t('common.save')}</SubmitButton>
      </div>
    </form>
  );
}

export function ResetPasswordForm({ action: boundAction }: { action: FormAction }) {
  const [state, action] = useActionState(boundAction, IDLE);
  const err = state.fieldErrors ?? {};
  return (
    <form action={action} className="flex max-w-md flex-col gap-4">
      <Field id="reset-password" label={t('users.fields.newStartPassword')} error={err.password} hint={t('users.resetHint')}>
        <Input id="reset-password" name="password" type="text" required autoComplete="new-password" />
      </Field>
      <FormStatus state={state} />
      <div>
        <SubmitButton variant="secondary" confirmMessage={t('users.resetConfirm')}>
          {t('users.resetPassword')}
        </SubmitButton>
      </div>
    </form>
  );
}

export function UserActiveForm({ action: boundAction, active }: { action: (state: ActionState) => Promise<ActionState>; active: boolean }) {
  const [state, action] = useActionState(boundAction, IDLE);
  return (
    <form action={action} className="flex max-w-md flex-col gap-3">
      <FormStatus state={state} />
      <div>
        {active ? (
          <SubmitButton variant="danger" confirmMessage={t('users.deactivateConfirm')}>
            {t('users.deactivate')}
          </SubmitButton>
        ) : (
          <SubmitButton variant="secondary">{t('users.activate')}</SubmitButton>
        )}
      </div>
    </form>
  );
}
