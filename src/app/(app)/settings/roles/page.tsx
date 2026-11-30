import { AccessDenied } from '@/components/layout/access-denied';
import { PageHeader } from '@/components/ui/page-header';
import { t } from '@/lib/i18n';
import { PERMISSION_GROUPS } from '@/lib/permissions/codes';
import { can } from '@/lib/permissions/require';
import { listRoles } from '@/modules/users';
import { RoleMatrix } from '@/modules/users/ui/role-matrix';
import { requirePageUser, withService } from '@/server/context';

export default async function RolesPage() {
  const actor = await requirePageUser();
  if (!can(actor, 'users.admin')) return <AccessDenied permission="users.admin" />;
  const roles = await withService((ctx) => listRoles(ctx));
  return (
    <>
      <PageHeader title={t('roles.title')} description={t('roles.description')} />
      <RoleMatrix roles={roles} groups={PERMISSION_GROUPS} />
    </>
  );
}
