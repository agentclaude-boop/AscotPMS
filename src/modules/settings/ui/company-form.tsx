'use client';

import { useActionState } from 'react';
import { IDLE } from '@/components/ui/action-state';
import { Field } from '@/components/ui/field';
import { FormStatus } from '@/components/ui/form-status';
import { Input } from '@/components/ui/input';
import { SubmitButton } from '@/components/ui/submit-button';
import { t, tDynamic } from '@/lib/i18n';
import type { CompanyProfile } from '../index';
import { updateCompanyAction } from './actions';
import { COMPANY_GROUPS } from './fields';

export function CompanyForm({ profile, missing }: { profile: CompanyProfile; missing: string[] }) {
  const [state, action] = useActionState(updateCompanyAction, IDLE);
  const err = state.fieldErrors ?? {};
  return (
    <form action={action} className="flex flex-col gap-6" data-testid="company-form">
      {COMPANY_GROUPS.map((group) => (
        <fieldset key={group.key} className="rounded-md border border-border bg-white p-4">
          <legend className="px-1 text-sm font-semibold">{tDynamic(`company.groups.${group.key}`)}</legend>
          <div className="grid grid-cols-2 gap-4">
            {group.fields.map((field) => (
              <Field
                key={field}
                id={field}
                label={tDynamic(`company.fields.${field}`)}
                error={err[field]}
                hint={missing.includes(field) ? t('company.missingHint') : undefined}
              >
                <Input id={field} name={field} defaultValue={profile[field]} aria-invalid={!!err[field]} />
              </Field>
            ))}
          </div>
        </fieldset>
      ))}
      <FormStatus state={state} />
      <div>
        <SubmitButton pendingLabel={t('common.saving')}>{t('common.save')}</SubmitButton>
      </div>
    </form>
  );
}
