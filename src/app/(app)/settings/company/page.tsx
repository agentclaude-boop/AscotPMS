import { AccessDenied } from '@/components/layout/access-denied';
import { PageHeader } from '@/components/ui/page-header';
import { t } from '@/lib/i18n';
import { can } from '@/lib/permissions/require';
import { getCompanyProfile, missingCompanyFields } from '@/modules/settings';
import { CompanyForm } from '@/modules/settings/ui/company-form';
import { requirePageUser, withService } from '@/server/context';

export default async function CompanyPage() {
  const actor = await requirePageUser();
  if (!can(actor, 'settings.write')) return <AccessDenied permission="settings.write" />;
  const profile = await withService((ctx) => getCompanyProfile(ctx));
  return (
    <>
      <PageHeader title={t('company.title')} description={t('company.description')} />
      <p className="mb-6 max-w-3xl text-sm text-muted">{t('company.logoHint')}</p>
      <CompanyForm profile={profile} missing={missingCompanyFields(profile)} />
    </>
  );
}
