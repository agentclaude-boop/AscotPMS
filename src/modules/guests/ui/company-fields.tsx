import { FormField } from '@/components/ui/action-form';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { t, tDynamic } from '@/lib/i18n';
import type { CompanyRow } from '../index';

export function CompanyFields({ company, idPrefix }: { company?: CompanyRow; idPrefix: string }) {
  const id = (n: string) => `${idPrefix}-${n}`;
  const field = (name: keyof CompanyRow & string, className?: string) => (
    <FormField name={name} id={id(name)} label={tDynamic(`companies.fields.${name}`)} className={className}>
      <Input id={id(name)} name={name} defaultValue={(company?.[name] as string | undefined) ?? (name === 'country' ? 'DE' : '')} required={name === 'name'} />
    </FormField>
  );
  return (
    <div className="grid grid-cols-4 gap-4">
      {field('name', 'col-span-2')}
      {field('customerNumber')}
      {field('vatId')}
      {field('street', 'col-span-2')}
      {field('zip')}
      {field('city')}
      {field('country')}
      {field('billingEmail', 'col-span-2')}
      {field('costCenter')}
      {field('paymentTerms', 'col-span-4')}
      <FormField name="notes" id={id('notes')} label={t('companies.fields.notes')} className="col-span-4">
        <Textarea id={id('notes')} name="notes" defaultValue={company?.notes ?? ''} />
      </FormField>
    </div>
  );
}
