import Link from 'next/link';
import { ActionForm } from '@/components/ui/action-form';
import { Badge } from '@/components/ui/badge';
import { DayText } from '@/components/ui/date-text';
import { PageHeader, Section } from '@/components/ui/page-header';
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/table';
import { t, tDynamic } from '@/lib/i18n';
import { can } from '@/lib/permissions/require';
import { listCompanies } from '@/modules/guests';
import { listPricelists } from '@/modules/pricelists';
import { createPricelistAction } from '@/modules/pricelists/ui/actions';
import { HeadFields } from '@/modules/pricelists/ui/head-fields';
import { requirePageUser, withService } from '@/server/context';

export default async function PricelistsPage() {
  const actor = await requirePageUser();
  const { lists, companies } = await withService((ctx) => ({ lists: listPricelists(ctx), companies: listCompanies(ctx) }));
  const companyName = new Map(companies.map((c) => [c.id, c.name]));
  return (
    <>
      <PageHeader title={t('pricelists.title')} description={t('pricelists.description')} />
      <Table data-testid="pricelists">
        <THead>
          <TR>
            <TH>{t('pricelists.fields.name')}</TH>
            <TH className="w-[140px]">{t('pricelists.fields.kind')}</TH>
            <TH className="w-[220px]">{t('pricelists.fields.validity')}</TH>
            <TH className="num w-[90px]">{t('pricelists.fields.priority')}</TH>
            <TH className="w-[100px]">{t('pricelists.fields.status')}</TH>
          </TR>
        </THead>
        <TBody>
          {lists.length === 0 ? (
            <TR>
              <TD colSpan={5} className="text-muted">
                {t('pricelists.empty')}
              </TD>
            </TR>
          ) : (
            lists.map((l) => (
              <TR key={l.id}>
                <TD>
                  <Link href={`/pricelists/${l.id}`} className="hover:underline">
                    {l.name}
                  </Link>
                  {l.companyId ? <span className="block text-xs text-muted">{companyName.get(l.companyId)}</span> : null}
                </TD>
                <TD>{tDynamic(`pricelistKinds.${l.kind}`)}</TD>
                <TD>
                  <DayText day={l.validFrom} />
                  {' – '}
                  {l.validTo ? <DayText day={l.validTo} /> : t('pricelists.open')}
                </TD>
                <TD className="num">{l.priority}</TD>
                <TD>{l.active ? <Badge tone="success">{t('rooms.active')}</Badge> : <Badge>{t('rooms.inactive')}</Badge>}</TD>
              </TR>
            ))
          )}
        </TBody>
      </Table>
      {can(actor, 'pricelists.write') ? (
        <Section title={t('pricelists.newList')}>
          <div className="mt-2">
            <ActionForm action={createPricelistAction} submitLabel={t('pricelists.create')} testId="new-pricelist">
              <HeadFields companies={companies} idPrefix="new" />
            </ActionForm>
          </div>
        </Section>
      ) : null}
    </>
  );
}
