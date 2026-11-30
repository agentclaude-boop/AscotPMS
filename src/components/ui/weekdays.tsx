import { t } from '@/lib/i18n';
import { Checkbox } from './input';

const KEYS = ['mo', 'tu', 'we', 'th', 'fr', 'sa', 'su'] as const;

/** Wochentage als Häkchen; Wert ist das Bit (Mo = 1 … So = 64). */
export function WeekdayPicker({ name = 'weekdays', value = 127, idPrefix }: { name?: string; value?: number; idPrefix: string }) {
  return (
    <fieldset className="flex flex-col gap-1">
      <legend className="text-sm font-medium">{t('weekdays.label')}</legend>
      <div className="flex gap-3 pt-1">
        {KEYS.map((key, i) => (
          <label key={key} htmlFor={`${idPrefix}-${key}`} className="flex items-center gap-1 text-sm">
            <Checkbox id={`${idPrefix}-${key}`} name={name} value={1 << i} defaultChecked={(value & (1 << i)) !== 0} />
            {t(`weekdays.short.${key}`)}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function weekdayText(mask: number): string {
  if (mask === 127) return t('weekdays.all');
  return KEYS.filter((_, i) => (mask & (1 << i)) !== 0)
    .map((k) => t(`weekdays.short.${k}`))
    .join(', ');
}
