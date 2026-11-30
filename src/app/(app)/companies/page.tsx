import Link from 'next/link';
import { ActionForm } from '@/components/ui/action-form';
import { buttonVariants } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PageHeader, Section } from '@/components/ui/page-header';
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/table';
import { t } from '@/lib/i18n';
import { can } from '@/lib/permissions/require';
import { listCompanies } from '@/modules/guests';
import { createCompanyAction } from '@/modules/guests/ui/actions';
import { CompanyFields } from '@/modules/guests/ui/company-fields';
import { requirePageUser, withService } from '@/server/context';

export default async function CompaniesPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const actor = await requirePageUser();
  const { q = '' } = await searchParams;
  const companies = await withService((ctx) => listCompanies(ctx, q));
  const canWrite = can(actor, 'reservations.write');
  return (
    <>
      <PageHeader title={t('companies.title')} description={t('companies.description')} />
      <form method="get" className="mb-4 flex gap-2">
        <Input name="q" defaultValue={q} placeholder={t('companies.search')} aria-label={t('companies.search')} className="w-[320px]" />
        <button type="submit" className={buttonVariants({ variant: 'secondary' })}>
          {t('common.search')}
        </button>
      </form>
      <Table data-testid="companies">
        <THead>
          <TR>
            <TH>{t('companies.fields.name')}</TH>
            <TH className="w-[200px]">{t('companies.fields.city')}</TH>
            <TH className="w-[160px]">{t('companies.fields.vatId')}</TH>
            <TH className="w-[140px]">{t('companies.fields.customerNumber')}</TH>
          </TR>
        </THead>
        <TBody>
          {companies.length === 0 ? (
            <TR>
              <TD colSpan={4} className="text-muted">
                {t('companies.empty')}
              </TD>
            </TR>
          ) : (
            companies.map((c) => (
              <TR key={c.id}>
                <TD>
                  <Link href={`/companies/${c.id}`} className="hover:underline">
                    {c.name}
                  </Link>
                </TD>
                <TD>{[c.zip, c.city].filter(Boolean).join(' ')}</TD>
                <TD className="font-mono text-xs">{c.vatId}</TD>
                <TD>{c.customerNumber}</TD>
              </TR>
            ))
          )}
        </TBody>
      </Table>
      {canWrite ? (
        <Section title={t('companies.newCompany')}>
          <div className="mt-2">
            <ActionForm action={createCompanyAction} submitLabel={t('companies.create')} resetOnSuccess>
              <CompanyFields idPrefix="new" />
            </ActionForm>
          </div>
        </Section>
      ) : null}
    </>
  );
}
