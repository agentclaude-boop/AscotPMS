import Link from 'next/link';
import { AccessDenied } from '@/components/layout/access-denied';
import { Badge } from '@/components/ui/badge';
import { PageHeader, Section } from '@/components/ui/page-header';
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/table';
import { t } from '@/lib/i18n';
import { can } from '@/lib/permissions/require';
import { formatDateTime } from '@/lib/time';
import { listRoles, listUsers } from '@/modules/users';
import { CreateUserForm } from '@/modules/users/ui/user-forms';
import { requirePageUser, withService } from '@/server/context';

export default async function UsersPage() {
  const actor = await requirePageUser();
  if (!can(actor, 'users.admin')) return <AccessDenied permission="users.admin" />;
  const { users, roles } = await withService((ctx) => ({ users: listUsers(ctx), roles: listRoles(ctx) }));
  return (
    <>
      <PageHeader title={t('users.title')} description={t('users.description')} />
      <Section title={t('users.newUser')}>
        <CreateUserForm roles={roles.map((r) => ({ id: r.id, name: r.name }))} />
      </Section>
      <Section title={t('users.list')}>
        <Table data-testid="users-table">
          <THead>
            <TR>
              <TH className="w-[240px]">{t('users.fields.displayName')}</TH>
              <TH className="w-[160px]">{t('users.fields.login')}</TH>
              <TH className="w-[200px]">{t('users.fields.role')}</TH>
              <TH className="w-[140px]">{t('users.fields.status')}</TH>
              <TH>{t('users.fields.lastLogin')}</TH>
              <TH className="w-[100px]" />
            </TR>
          </THead>
          <TBody>
            {users.map((u) => (
              <TR key={u.id}>
                <TD>{u.displayName}</TD>
                <TD className="font-mono text-xs">{u.login}</TD>
                <TD>{u.roleName}</TD>
                <TD>
                  {u.active ? <Badge tone="success">{t('users.active')}</Badge> : <Badge>{t('users.inactive')}</Badge>}
                  {u.mustChangePassword ? <span className="ml-2 text-xs text-muted">{t('users.mustChange')}</span> : null}
                </TD>
                <TD className="tabular-nums">{u.lastLoginAt ? formatDateTime(u.lastLoginAt) : '–'}</TD>
                <TD className="text-right">
                  <Link href={`/settings/users/${u.id}`} className="text-sm hover:underline">
                    {t('common.edit')}
                  </Link>
                </TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </Section>
    </>
  );
}
