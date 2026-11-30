import { FormField } from '@/components/ui/action-form';
import { Checkbox, Input, Select } from '@/components/ui/input';
import { t, tDynamic } from '@/lib/i18n';
import { centsToInput } from '@/lib/money';
import { ARTICLE_CATEGORIES, POSTING_RULES, type ArticleRow } from '../index';

const TAX = ['reduced', 'standard', 'zero'] as const;

/** Felder eines Artikels (Anlegen und Bearbeiten). */
export function ArticleFields({ article, idPrefix }: { article?: ArticleRow; idPrefix: string }) {
  const id = (n: string) => `${idPrefix}-${n}`;
  return (
    <div className="grid grid-cols-4 gap-4">
      <FormField name="code" id={id('code')} label={t('articles.fields.code')}>
        <Input id={id('code')} name="code" defaultValue={article?.code} className="font-mono" required />
      </FormField>
      <FormField name="name" id={id('name')} label={t('articles.fields.name')} className="col-span-2">
        <Input id={id('name')} name="name" defaultValue={article?.name} required />
      </FormField>
      <FormField name="category" id={id('category')} label={t('articles.fields.category')}>
        <Select id={id('category')} name="category" defaultValue={article?.category ?? 'other'}>
          {ARTICLE_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {tDynamic(`articleCategories.${c}`)}
            </option>
          ))}
        </Select>
      </FormField>
      <FormField name="price" id={id('price')} label={t('articles.fields.price')} hint={t('articles.priceHint')}>
        <Input id={id('price')} name="price" defaultValue={centsToInput(article?.priceCents)} inputMode="decimal" />
      </FormField>
      <FormField name="taxCode" id={id('taxCode')} label={t('articles.fields.taxCode')}>
        <Select id={id('taxCode')} name="taxCode" defaultValue={article?.taxCode ?? 'standard'}>
          {TAX.map((c) => (
            <option key={c} value={c}>
              {tDynamic(`taxCodes.${c}`)}
            </option>
          ))}
        </Select>
      </FormField>
      <FormField name="splitTaxCode" id={id('splitTaxCode')} label={t('articles.fields.splitTaxCode')}>
        <Select id={id('splitTaxCode')} name="splitTaxCode" defaultValue={article?.splitTaxCode ?? ''}>
          <option value="">{t('articles.noSplit')}</option>
          {TAX.map((c) => (
            <option key={c} value={c}>
              {tDynamic(`taxCodes.${c}`)}
            </option>
          ))}
        </Select>
      </FormField>
      <FormField name="splitPercent" id={id('splitPercent')} label={t('articles.fields.splitPercent')}>
        <Input id={id('splitPercent')} name="splitPercent" defaultValue={article?.splitBp ? String(article.splitBp / 100).replace('.', ',') : ''} />
      </FormField>
      <FormField name="postingRule" id={id('postingRule')} label={t('articles.fields.postingRule')}>
        <Select id={id('postingRule')} name="postingRule" defaultValue={article?.postingRule ?? 'manual'}>
          {POSTING_RULES.map((r) => (
            <option key={r} value={r}>
              {tDynamic(`postingRules.${r}`)}
            </option>
          ))}
        </Select>
      </FormField>
      <FormField name="invoiceText" id={id('invoiceText')} label={t('articles.fields.invoiceText')} hint={t('articles.invoiceTextHint')} className="col-span-2">
        <Input id={id('invoiceText')} name="invoiceText" defaultValue={article?.invoiceText} />
      </FormField>
      <FormField name="sortOrder" id={id('sortOrder')} label={t('articles.fields.sortOrder')}>
        <Input id={id('sortOrder')} name="sortOrder" type="number" min={0} defaultValue={article?.sortOrder ?? 500} />
      </FormField>
      <div className="flex flex-col justify-end gap-2 pb-2 text-sm">
        <label className="flex items-center gap-2">
          <Checkbox name="freePrice" defaultChecked={article?.freePrice} />
          {t('articles.fields.freePrice')}
        </label>
        {article ? (
          <label className="flex items-center gap-2">
            <Checkbox name="active" defaultChecked={article.active} />
            {t('articles.fields.active')}
          </label>
        ) : null}
      </div>
    </div>
  );
}
