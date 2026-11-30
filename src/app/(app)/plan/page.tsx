import { PageHeader } from '@/components/ui/page-header';
import { t } from '@/lib/i18n';
import { can } from '@/lib/permissions/require';
import { addDaysTo } from '@/lib/time/days';
import { listCompanies } from '@/modules/guests';
import { listPricelists } from '@/modules/pricelists';
import { planData } from '@/modules/reservations';
import { RoomPlan } from '@/modules/reservations/ui/room-plan';
import { readHotelDate } from '@/modules/settings';
import { requirePageUser, withService } from '@/server/context';

export default async function PlanPage({ searchParams }: { searchParams: Promise<{ new?: string }> }) {
  const actor = await requirePageUser();
  const sp = await searchParams;
  const data = await withService((ctx) => {
    const hotelDate = readHotelDate(ctx.tx);
    const from = addDaysTo(hotelDate, -1);
    const initial = planData(ctx, from, addDaysTo(from, 13));
    return {
      initial,
      options: {
        rooms: initial.rooms,
        categories: initial.categories,
        pricelists: listPricelists(ctx)
          .filter((p) => p.active)
          .map((p) => ({ id: p.id, name: p.name })),
        companies: listCompanies(ctx).map((c) => ({ id: c.id, name: c.name })),
        hotelDate,
      },
    };
  });
  return (
    <>
      <PageHeader title={t('reservations.plan.title')} description={t('reservations.plan.description')} />
      <RoomPlan initial={data.initial} options={data.options} canWrite={can(actor, 'reservations.write')} openNew={sp.new === '1'} />
    </>
  );
}
