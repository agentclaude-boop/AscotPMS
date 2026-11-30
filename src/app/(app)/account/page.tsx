import { PageHeader, Section } from '@/components/ui/page-header';
import { t } from '@/lib/i18n';
import { ChangePasswordForm } from '@/modules/users/ui/account-form';
import { requirePageUser } from '@/server/context';

export default async function AccountPage() {
  const actor = await requirePageUser({ allowPasswordChange: true });
  return (
    <>
      <PageHeader title={t('account.title')} description={t('account.description', { name: actor.displayName, login: actor.login, role: actor.roleName })} />
      {actor.mustChangePassword ? (
        <p role="alert" className="mb-6 max-w-xl rounded-md bg-warning-soft px-3 py-2 text-sm text-warning">
          {t('account.mustChange')}
        </p>
      ) : null}
      <Section title={t('account.changePassword')}>
        <ChangePasswordForm />
      </Section>
    </>
  );
}
