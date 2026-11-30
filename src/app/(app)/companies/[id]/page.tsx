import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ActionForm } from '@/components/ui/action-form';
import { PageHeader, Section } from '@/components/ui/page-header';
import { NotFoundError } from '@/lib/errors';
import { t } from '@/lib/i18n';
import { can } from '@/lib/permissions/require';
import { getCompany } from '@/modules/guests';
import { updateCompanyAction } from '@/modules/guests/ui/actions';
import { CompanyFields } from '@/modules/guests/ui/company-fields';
import { listPricelists } from '@/modules/pricelists';
import { requirePageUser, withService } from '@/server/context';

export default async function CompanyPage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requirePageUser();
  const { id } = await params;
  const data = await withService((ctx) => ({ company: getCompany(ctx, id), lists: listPricelists(ctx).filter((l) => l.companyId === id) })).catch((e) => {
    if (e instanceof NotFoundError) notFound();
    throw e;
  });
  return (
    <>
      <PageHeader
        title={data.company.name}
        actions={
          <Link href="/companies" className="text-sm hover:underline">
            {t('companies.back')}
          </Link>
        }
      />
      {can(actor, 'reservations.write') ? (
        <ActionForm action={updateCompanyAction.bind(null, id)} submitLabel={t('common.save')}>
          <CompanyFields company={data.company} idPrefix="edit" />
        </ActionForm>
      ) : null}
      <Section title={t('companies.pricelists')} description={t('companies.pricelistsHint')}>
        {data.lists.length === 0 ? (
          <p className="text-sm text-muted">{t('companies.noPricelist')}</p>
        ) : (
          <ul className="flex flex-col gap-1 text-sm">
            {data.lists.map((l) => (
              <li key={l.id}>
                <Link href={`/pricelists/${l.id}`} className="hover:underline">
                  {l.name}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </>
  );
}
