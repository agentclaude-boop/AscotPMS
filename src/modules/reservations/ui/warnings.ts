import { t } from '@/lib/i18n';
import { formatDay } from '@/lib/time';
import type { ReservationWarning } from '../index';

/** Hinweise als deutscher Text. */
export function warningText(w: ReservationWarning): string {
  switch (w.kind) {
    case 'oos':
      return t('reservations.warnings.oos', { room: w.room, reason: w.reason, from: formatDay(w.from), to: formatDay(w.to) });
    case 'no_price':
      return t('reservations.warnings.noPrice', { dates: w.dates.map(formatDay).join(', ') });
    case 'guest_blocked':
      return t('reservations.warnings.guestBlocked', { reason: w.reason || '–' });
  }
}
