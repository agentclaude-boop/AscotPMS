import { AccessDenied } from '@/components/layout/access-denied';
import { ActionForm, FormField } from '@/components/ui/action-form';
import { Input } from '@/components/ui/input';
import { PageHeader, Section } from '@/components/ui/page-header';
import { t, tDynamic } from '@/lib/i18n';
import { can } from '@/lib/permissions/require';
import { formatNumber, listNumberRanges, readReservationLetters } from '@/modules/settings';
import { updateLettersAction, updateNumberRangeAction } from '@/modules/settings/ui/actions';
import { requirePageUser, withService } from '@/server/context';

export default async function NumberRangesPage() {
  const actor = await requirePageUser();
  if (!can(actor, 'settings.number_ranges')) return <AccessDenied permission="settings.number_ranges" />;
  const { ranges, letters } = await withService((ctx) => ({ ranges: listNumberRanges(ctx), letters: readReservationLetters(ctx.tx) }));
  const now = new Date();
  return (
    <>
      <PageHeader title={t('numberRanges.title')} description={t('numberRanges.description')} />
      {ranges.map((r) => (
        <Section key={r.id} title={tDynamic(`numberRanges.keys.${r.key}`)} description={t('numberRanges.preview', { single: formatNumber(r.format, r.nextNumber, now, { type: letters.single }), multi: formatNumber(r.format, r.nextNumber, now, { type: letters.multi }) })}>
          <ActionForm action={updateNumberRangeAction.bind(null, r.key)} submitLabel={t('common.save')} inline confirmMessage={t('numberRanges.confirm')}>
            <FormField name="format" id={`format-${r.key}`} label={t('numberRanges.format')} hint={t('numberRanges.formatHint')}>
              <Input id={`format-${r.key}`} name="format" defaultValue={r.format} className="w-[200px] font-mono" />
            </FormField>
            <FormField name="nextNumber" id={`next-${r.key}`} label={t('numberRanges.nextNumber')}>
              <Input id={`next-${r.key}`} name="nextNumber" type="number" min={r.nextNumber} defaultValue={r.nextNumber} className="w-[140px]" />
            </FormField>
          </ActionForm>
        </Section>
      ))}
      <Section title={t('numberRanges.letters')} description={t('numberRanges.lettersHint')}>
        <ActionForm action={updateLettersAction} submitLabel={t('common.save')} inline>
          {(['single', 'multi', 'group'] as const).map((kind) => (
            <FormField key={kind} name={kind} label={tDynamic(`reservationKinds.${kind}`)}>
              <Input id={kind} name={kind} defaultValue={letters[kind]} className="w-[80px] font-mono uppercase" maxLength={3} />
            </FormField>
          ))}
        </ActionForm>
      </Section>
    </>
  );
}
