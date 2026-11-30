import Link from 'next/link';
import { notFound } from 'next/navigation';
import { AccessDenied } from '@/components/layout/access-denied';
import { PageHeader, Section } from '@/components/ui/page-header';
import { NotFoundError } from '@/lib/errors';
import { t } from '@/lib/i18n';
import { can } from '@/lib/permissions/require';
import { getUser, listRoles } from '@/modules/users';
import { resetPasswordAction, setUserActiveAction, updateUserAction } from '@/modules/users/ui/actions';
import { EditUserForm, ResetPasswordForm, UserActiveForm } from '@/modules/users/ui/user-forms';
import { requirePageUser, withService } from '@/server/context';

export default async function UserDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requirePageUser();
  if (!can(actor, 'users.admin')) return <AccessDenied permission="users.admin" />;
  const { id } = await params;
  let data;
  try {
    data = await withService((ctx) => ({ user: getUser(ctx, id), roles: listRoles(ctx) }));
  } catch (error) {
    if (error instanceof NotFoundError) notFound();
    throw error;
  }
  const { user, roles } = data;
  return (
    <>
      <PageHeader
        title={user.displayName}
        description={t('users.detailDescription', { login: user.login, role: user.roleName })}
        actions={
          <Link href="/settings/users" className="text-sm hover:underline">
            {t('users.back')}
          </Link>
        }
      />
      <Section title={t('users.editSection')}>
        <EditUserForm action={updateUserAction.bind(null, user.id)} roles={roles.map((r) => ({ id: r.id, name: r.name }))} user={user} />
      </Section>
      <Section title={t('users.resetPassword')} description={t('users.resetDescription')}>
        <ResetPasswordForm action={resetPasswordAction.bind(null, user.id)} />
      </Section>
      <Section title={user.active ? t('users.deactivate') : t('users.activate')} description={t('users.activeDescription')}>
        <UserActiveForm action={setUserActiveAction.bind(null, user.id, !user.active)} active={user.active} />
      </Section>
    </>
  );
}
