'use client';

import { useActionState } from 'react';
import { IDLE } from '@/components/ui/action-state';
import { Checkbox } from '@/components/ui/input';
import { FormStatus } from '@/components/ui/form-status';
import { SubmitButton } from '@/components/ui/submit-button';
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/table';
import { t, tDynamic } from '@/lib/i18n';
import type { Permission } from '@/lib/permissions/codes';
import { updateRolesAction } from './actions';

interface MatrixRole {
  id: string;
  key: string | null;
  name: string;
  permissions: Permission[];
}

const label = (code: string) => tDynamic(`permissions.codes.${code.replace(/\./g, '_')}`);

export function RoleMatrix({ roles, groups }: { roles: MatrixRole[]; groups: { key: string; permissions: Permission[] }[] }) {
  const [state, action] = useActionState(updateRolesAction, IDLE);
  return (
    <form action={action} className="flex flex-col gap-4">
      <Table>
        <THead>
          <TR>
            <TH className="w-[360px]">{t('roles.permission')}</TH>
            {roles.map((r) => (
              <TH key={r.id} className="w-[120px] text-center">
                {r.name}
              </TH>
            ))}
          </TR>
        </THead>
        {groups.map((group) => (
          <TBody key={group.key}>
            <TR className="bg-surface">
              <TD colSpan={roles.length + 1} className="text-xs font-semibold uppercase tracking-wide text-muted">
                {tDynamic(`permissions.groups.${group.key}`)}
              </TD>
            </TR>
            {group.permissions.map((code) => (
              <TR key={code}>
                <TD>
                  <span>{label(code)}</span>
                  <span className="ml-2 font-mono text-xs text-muted">{code}</span>
                </TD>
                {roles.map((role) => {
                  const checked = role.permissions.includes(code);
                  const locked = role.key === 'admin' && code === 'users.admin';
                  return (
                    <TD key={role.id} className="text-center">
                      {locked ? <input type="hidden" name={`role:${role.id}`} value={code} /> : null}
                      <Checkbox
                        name={locked ? undefined : `role:${role.id}`}
                        value={code}
                        defaultChecked={checked}
                        disabled={locked}
                        aria-label={`${role.name}: ${label(code)}`}
                      />
                    </TD>
                  );
                })}
              </TR>
            ))}
          </TBody>
        ))}
      </Table>
      <FormStatus state={state} />
      <div>
        <SubmitButton pendingLabel={t('common.saving')}>{t('roles.save')}</SubmitButton>
      </div>
    </form>
  );
}
