import { AccessDenied } from '@/components/layout/access-denied';
import { ActionForm, FormField } from '@/components/ui/action-form';
import { DayText } from '@/components/ui/date-text';
import { Input, Select } from '@/components/ui/input';
import { PageHeader, Section } from '@/components/ui/page-header';
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/table';
import { t, tDynamic } from '@/lib/i18n';
import { formatBp } from '@/lib/money';
import { can } from '@/lib/permissions/require';
import { listTaxRates, TAX_CODES } from '@/modules/settings';
import { addTaxRateAction } from '@/modules/settings/ui/actions';
import { requirePageUser, withService } from '@/server/context';

export default async function TaxRatesPage() {
  const actor = await requirePageUser();
  if (!can(actor, 'settings.write')) return <AccessDenied permission="settings.write" />;
  const rates = await withService((ctx) => listTaxRates(ctx));
  return (
    <>
      <PageHeader title={t('taxRates.title')} description={t('taxRates.description')} />
      <Section title={t('taxRates.list')}>
        <Table data-testid="tax-rates">
          <THead>
            <TR>
              <TH className="w-[160px]">{t('taxRates.code')}</TH>
              <TH className="num w-[100px]">{t('taxRates.rate')}</TH>
              <TH className="w-[140px]">{t('taxRates.validFrom')}</TH>
              <TH className="w-[140px]">{t('taxRates.validTo')}</TH>
              <TH>{t('taxRates.label')}</TH>
            </TR>
          </THead>
          <TBody>
            {rates.map((r) => (
              <TR key={r.id}>
                <TD>{tDynamic(`taxCodes.${r.code}`)}</TD>
                <TD className="num">{formatBp(r.percentBp)}</TD>
                <TD>
                  <DayText day={r.validFrom} />
                </TD>
                <TD>{r.validTo ? <DayText day={r.validTo} /> : t('taxRates.open')}</TD>
                <TD>{r.label}</TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </Section>
      <Section title={t('taxRates.newRate')} description={t('taxRates.newRateHint')}>
        <ActionForm action={addTaxRateAction} submitLabel={t('taxRates.add')} inline confirmMessage={t('taxRates.confirm')}>
          <FormField name="code" label={t('taxRates.code')}>
            <Select id="code" name="code" className="w-[180px]">
              {TAX_CODES.map((c) => (
                <option key={c} value={c}>
                  {tDynamic(`taxCodes.${c}`)}
                </option>
              ))}
            </Select>
          </FormField>
          <FormField name="percentBp" id="percent" label={t('taxRates.rate')}>
            <Input id="percent" name="percent" className="w-[100px]" placeholder="16" required />
          </FormField>
          <FormField name="validFrom" label={t('taxRates.validFrom')}>
            <Input id="validFrom" name="validFrom" type="date" required />
          </FormField>
          <FormField name="label" label={t('taxRates.label')}>
            <Input id="label" name="label" className="w-[220px]" required />
          </FormField>
        </ActionForm>
      </Section>
    </>
  );
}
