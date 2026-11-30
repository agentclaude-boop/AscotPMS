import { FormField } from '@/components/ui/action-form';
import { Checkbox, Input, Select } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { t, tDynamic } from '@/lib/i18n';
import { FEE_RULES, PRICELIST_KINDS, type PricelistRow } from '../index';

const pct = (bp: number | null | undefined) => (bp ? String(bp / 100).replace('.', ',') : '');

/** Kopf einer Preisliste: Art, Gültigkeit, Priorität, Storno- und No-Show-Regeln. */
export function HeadFields({ list, companies, idPrefix }: { list?: PricelistRow; companies: { id: string; name: string }[]; idPrefix: string }) {
  const id = (n: string) => `${idPrefix}-${n}`;
  return (
    <div className="grid grid-cols-4 gap-4">
      <FormField name="name" id={id('name')} label={t('pricelists.fields.name')} className="col-span-2">
        <Input id={id('name')} name="name" defaultValue={list?.name} required />
      </FormField>
      <FormField name="kind" id={id('kind')} label={t('pricelists.fields.kind')}>
        <Select id={id('kind')} name="kind" defaultValue={list?.kind ?? 'standard'}>
          {PRICELIST_KINDS.map((k) => (
            <option key={k} value={k}>
              {tDynamic(`pricelistKinds.${k}`)}
            </option>
          ))}
        </Select>
      </FormField>
      <FormField name="companyId" id={id('companyId')} label={t('pricelists.fields.company')} hint={t('pricelists.companyHint')}>
        <Select id={id('companyId')} name="companyId" defaultValue={list?.companyId ?? ''}>
          <option value="">{t('pricelists.noCompany')}</option>
          {companies.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Select>
      </FormField>
      <FormField name="validFrom" id={id('validFrom')} label={t('pricelists.fields.validFrom')}>
        <Input id={id('validFrom')} name="validFrom" type="date" defaultValue={list?.validFrom} required />
      </FormField>
      <FormField name="validTo" id={id('validTo')} label={t('pricelists.fields.validTo')} hint={t('pricelists.validToHint')}>
        <Input id={id('validTo')} name="validTo" type="date" defaultValue={list?.validTo ?? ''} />
      </FormField>
      <FormField name="priority" id={id('priority')} label={t('pricelists.fields.priority')} hint={t('pricelists.priorityHint')}>
        <Input id={id('priority')} name="priority" type="number" min={0} max={1000} defaultValue={list?.priority ?? 10} />
      </FormField>
      <div className="flex items-end pb-2 text-sm">
        {list ? (
          <label className="flex items-center gap-2">
            <Checkbox name="active" defaultChecked={list.active} />
            {t('pricelists.fields.active')}
          </label>
        ) : null}
      </div>
      <FormField name="freeCancelDays" id={id('freeCancelDays')} label={t('pricelists.fields.freeCancelDays')} hint={t('pricelists.freeCancelHint')}>
        <Input id={id('freeCancelDays')} name="freeCancelDays" type="number" min={0} defaultValue={list?.freeCancelDays ?? ''} />
      </FormField>
      <FormField name="lateCancelRule" id={id('lateCancelRule')} label={t('pricelists.fields.lateCancelRule')}>
        <Select id={id('lateCancelRule')} name="lateCancelRule" defaultValue={list?.lateCancelRule ?? 'none'}>
          {FEE_RULES.map((r) => (
            <option key={r} value={r}>
              {tDynamic(`feeRules.${r}`)}
            </option>
          ))}
        </Select>
      </FormField>
      <FormField name="lateCancelPercent" id={id('lateCancelPercent')} label={t('pricelists.fields.percent')}>
        <Input id={id('lateCancelPercent')} name="lateCancelPercent" defaultValue={pct(list?.lateCancelBp)} />
      </FormField>
      <div />
      <FormField name="noshowRule" id={id('noshowRule')} label={t('pricelists.fields.noshowRule')}>
        <Select id={id('noshowRule')} name="noshowRule" defaultValue={list?.noshowRule ?? 'none'}>
          {FEE_RULES.map((r) => (
            <option key={r} value={r}>
              {tDynamic(`feeRules.${r}`)}
            </option>
          ))}
        </Select>
      </FormField>
      <FormField name="noshowPercent" id={id('noshowPercent')} label={t('pricelists.fields.percent')}>
        <Input id={id('noshowPercent')} name="noshowPercent" defaultValue={pct(list?.noshowBp)} />
      </FormField>
      <FormField name="cancellationTerms" id={id('cancellationTerms')} label={t('pricelists.fields.cancellationTerms')} hint={t('pricelists.termsHint')} className="col-span-4">
        <Textarea id={id('cancellationTerms')} name="cancellationTerms" defaultValue={list?.cancellationTerms ?? ''} />
      </FormField>
    </div>
  );
}
