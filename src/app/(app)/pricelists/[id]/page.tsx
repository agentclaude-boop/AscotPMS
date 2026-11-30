import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ActionForm, FormField } from '@/components/ui/action-form';
import { buttonVariants } from '@/components/ui/button';
import { cn } from '@/components/ui/cn';
import { DayText } from '@/components/ui/date-text';
import { Checkbox, Input, Select } from '@/components/ui/input';
import { Money } from '@/components/ui/money';
import { PageHeader, Section } from '@/components/ui/page-header';
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/table';
import { WeekdayPicker, weekdayText } from '@/components/ui/weekdays';
import { NotFoundError } from '@/lib/errors';
import { t } from '@/lib/i18n';
import { centsToInput } from '@/lib/money';
import { can } from '@/lib/permissions/require';
import { localDate } from '@/lib/time';
import { weekdayIndex } from '@/lib/time/days';
import { listCompanies } from '@/modules/guests';
import { calendarPrices, getPricelist } from '@/modules/pricelists';
import { addPeriodAction, copyPricelistAction, deletePeriodAction, setPricesAction, updatePricelistAction } from '@/modules/pricelists/ui/actions';
import { HeadFields } from '@/modules/pricelists/ui/head-fields';
import { listCategories } from '@/modules/rooms';
import { requirePageUser, withService } from '@/server/context';

type SearchParams = Promise<{ cat?: string; month?: string }>;

export default async function PricelistPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SearchParams }) {
  const actor = await requirePageUser();
  const canWrite = can(actor, 'pricelists.write');
  const { id } = await params;
  const sp = await searchParams;
  const month = /^\d{4}-\d{2}$/.test(sp.month ?? '') ? sp.month! : localDate(new Date()).slice(0, 7);
  const data = await withService((ctx) => {
    const list = getPricelist(ctx, id);
    const categories = listCategories(ctx).filter((c) => c.active);
    const calCat = categories.find((c) => c.id === sp.cat) ?? categories[0];
    return { list, categories, companies: listCompanies(ctx), calCat, calendar: calCat ? calendarPrices(ctx, id, calCat.id, month) : [] };
  }).catch((e) => {
    if (e instanceof NotFoundError) notFound();
    throw e;
  });
  const { list, categories, companies, calCat, calendar } = data;
  const catName = new Map(categories.map((c) => [c.id, `${c.code} · ${c.name}`]));
  const shiftMonth = (delta: number) => {
    const [y, m] = month.split('-').map(Number) as [number, number];
    const d = new Date(Date.UTC(y, m - 1 + delta, 1));
    return d.toISOString().slice(0, 7);
  };
  const lead = calendar.length ? weekdayIndex(calendar[0]!.date) : 0;
  return (
    <>
      <PageHeader
        title={list.name}
        actions={
          <Link href="/pricelists" className="text-sm hover:underline">
            {t('pricelists.back')}
          </Link>
        }
      />
      {canWrite ? (
        <Section title={t('pricelists.head')}>
          <ActionForm action={updatePricelistAction.bind(null, list.id)} submitLabel={t('common.save')}>
            <HeadFields list={list} companies={companies} idPrefix="head" />
          </ActionForm>
        </Section>
      ) : null}

      <Section title={t('pricelists.periods')} description={t('pricelists.periodsHint')}>
        <Table data-testid="periods">
          <THead>
            <TR>
              <TH className="w-[220px]">{t('pricelists.fields.category')}</TH>
              <TH className="w-[230px]">{t('pricelists.fields.period')}</TH>
              <TH>{t('weekdays.label')}</TH>
              <TH className="num w-[120px]">{t('pricelists.fields.price')}</TH>
              <TH className="num w-[110px]">{t('pricelists.fields.minStay')}</TH>
              {canWrite ? <TH className="w-[110px]" /> : null}
            </TR>
          </THead>
          <TBody>
            {list.periods.length === 0 ? (
              <TR>
                <TD colSpan={6} className="text-muted">
                  {t('pricelists.noPeriods')}
                </TD>
              </TR>
            ) : (
              list.periods.map((p) => (
                <TR key={p.id}>
                  <TD>{catName.get(p.categoryId) ?? p.categoryId}</TD>
                  <TD>
                    <DayText day={p.from} />
                    {' – '}
                    <DayText day={p.to} />
                  </TD>
                  <TD>{weekdayText(p.weekdays)}</TD>
                  <TD className="num">
                    <Money cents={p.priceCents} />
                  </TD>
                  <TD className="num">{p.minStay ?? '–'}</TD>
                  {canWrite ? (
                    <TD>
                      <ActionForm action={deletePeriodAction.bind(null, list.id, p.id)} submitLabel={t('common.delete')} variant="ghost" confirmMessage={t('pricelists.deleteConfirm')} />
                    </TD>
                  ) : null}
                </TR>
              ))
            )}
          </TBody>
        </Table>
      </Section>

      {canWrite ? (
        <div className="grid grid-cols-2 gap-6">
          <Section title={t('pricelists.addPeriod')}>
            <ActionForm action={addPeriodAction.bind(null, list.id)} submitLabel={t('pricelists.addPeriod')} testId="add-period">
              <div className="grid grid-cols-2 gap-3">
                <FormField name="categoryId" id="p-cat" label={t('pricelists.fields.category')}>
                  <Select id="p-cat" name="categoryId">
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {catName.get(c.id)}
                      </option>
                    ))}
                  </Select>
                </FormField>
                <FormField name="price" id="p-price" label={t('pricelists.fields.price')}>
                  <Input id="p-price" name="price" inputMode="decimal" required />
                </FormField>
                <FormField name="from" id="p-from" label={t('pricelists.fields.from')}>
                  <Input id="p-from" name="from" type="date" defaultValue={list.validFrom} required />
                </FormField>
                <FormField name="to" id="p-to" label={t('pricelists.fields.to')}>
                  <Input id="p-to" name="to" type="date" defaultValue={list.validTo ?? ''} required />
                </FormField>
                <FormField name="minStay" id="p-min" label={t('pricelists.fields.minStay')}>
                  <Input id="p-min" name="minStay" type="number" min={1} />
                </FormField>
              </div>
              <FormField name="weekdays" id="p-wd" label="">
                <WeekdayPicker idPrefix="p-wd" />
              </FormField>
            </ActionForm>
          </Section>
          <Section title={t('pricelists.bulk')} description={t('pricelists.bulkHint')}>
            <ActionForm action={setPricesAction.bind(null, list.id)} submitLabel={t('pricelists.bulkApply')} confirmMessage={t('pricelists.bulkConfirm')} testId="bulk">
              <div className="grid grid-cols-2 gap-3">
                <FormField name="from" id="b-from" label={t('pricelists.fields.from')}>
                  <Input id="b-from" name="from" type="date" required />
                </FormField>
                <FormField name="to" id="b-to" label={t('pricelists.fields.to')}>
                  <Input id="b-to" name="to" type="date" required />
                </FormField>
                <FormField name="price" id="b-price" label={t('pricelists.fields.price')}>
                  <Input id="b-price" name="price" inputMode="decimal" required />
                </FormField>
                <FormField name="minStay" id="b-min" label={t('pricelists.fields.minStay')}>
                  <Input id="b-min" name="minStay" type="number" min={1} />
                </FormField>
              </div>
              <FormField name="categoryIds" id="b-cats" label={t('pricelists.categories')}>
                <div className="flex flex-wrap gap-3 text-sm">
                  {categories.map((c) => (
                    <label key={c.id} className="flex items-center gap-1">
                      <Checkbox name="categoryIds" value={c.id} />
                      {c.code}
                    </label>
                  ))}
                </div>
              </FormField>
              <WeekdayPicker idPrefix="b-wd" />
            </ActionForm>
          </Section>
        </div>
      ) : null}

      <Section title={t('pricelists.calendar')} description={t('pricelists.calendarHint')}>
        <form method="get" className="mb-3 flex items-end gap-3">
          <Select name="cat" defaultValue={calCat?.id} aria-label={t('pricelists.fields.category')} className="w-[240px]">
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {catName.get(c.id)}
              </option>
            ))}
          </Select>
          <Input name="month" type="month" defaultValue={month} aria-label={t('pricelists.month')} className="w-[180px]" />
          <button type="submit" className={buttonVariants({ variant: 'secondary' })}>
            {t('pricelists.show')}
          </button>
          <a href={`?cat=${calCat?.id ?? ''}&month=${shiftMonth(-1)}`} className={buttonVariants({ variant: 'ghost' })} aria-label={t('pricelists.prevMonth')}>
            {'←'}
          </a>
          <a href={`?cat=${calCat?.id ?? ''}&month=${shiftMonth(1)}`} className={buttonVariants({ variant: 'ghost' })} aria-label={t('pricelists.nextMonth')}>
            {'→'}
          </a>
        </form>
        <div className="grid w-[700px] grid-cols-7 gap-px overflow-hidden rounded-md border border-border bg-border text-sm" data-testid="calendar">
          {(['mo', 'tu', 'we', 'th', 'fr', 'sa', 'su'] as const).map((d) => (
            <div key={d} className="bg-surface px-2 py-1 text-xs font-semibold text-muted">
              {t(`weekdays.short.${d}`)}
            </div>
          ))}
          {Array.from({ length: lead }, (_, i) => (
            <div key={`lead-${i}`} className="bg-white" />
          ))}
          {calendar.map((c) => (
            <div key={c.date} className={cn('h-14 bg-white px-2 py-1', weekdayIndex(c.date) >= 5 && 'bg-zebra')}>
              <div className="text-xs text-muted">{Number(c.date.slice(8))}</div>
              <div className="num">{c.priceCents === null ? <span className="text-muted">{'–'}</span> : centsToInput(c.priceCents)}</div>
            </div>
          ))}
          {Array.from({ length: (7 - ((lead + calendar.length) % 7)) % 7 }, (_, i) => (
            <div key={`trail-${i}`} className="bg-white" />
          ))}
        </div>
      </Section>

      {canWrite ? (
        <Section title={t('pricelists.copy')} description={t('pricelists.copyHint')}>
          <ActionForm action={copyPricelistAction.bind(null, list.id)} submitLabel={t('pricelists.copy')} inline>
            <FormField name="name" id="copy-name" label={t('pricelists.fields.name')}>
              <Input id="copy-name" name="name" defaultValue={t('pricelists.copyName', { name: list.name })} className="w-[320px]" />
            </FormField>
          </ActionForm>
        </Section>
      ) : null}
    </>
  );
}
