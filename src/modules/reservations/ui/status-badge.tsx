import { Badge } from '@/components/ui/badge';
import { tDynamic } from '@/lib/i18n';
import type { ReservationStatus } from '../index';

const TONE: Record<ReservationStatus, 'neutral' | 'success' | 'warning' | 'danger'> = {
  inquiry: 'neutral',
  option: 'warning',
  confirmed: 'success',
  checked_in: 'success',
  checked_out: 'neutral',
  cancelled: 'danger',
  no_show: 'danger',
};

export function StatusBadge({ status }: { status: ReservationStatus }) {
  return <Badge tone={TONE[status]}>{tDynamic(`reservationStatus.${status}`)}</Badge>;
}
