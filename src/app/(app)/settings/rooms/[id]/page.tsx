import Link from 'next/link';
import { notFound } from 'next/navigation';
import { AccessDenied } from '@/components/layout/access-denied';
import { ActionForm, FormField } from '@/components/ui/action-form';
import { Checkbox, Input, Select } from '@/components/ui/input';
import { PageHeader } from '@/components/ui/page-header';
import { NotFoundError } from '@/lib/errors';
import { t } from '@/lib/i18n';
import { can } from '@/lib/permissions/require';
import { getRoom } from '@/modules/rooms';
import { updateRoomAction } from '@/modules/rooms/ui/actions';
import { requirePageUser, withService } from '@/server/context';

export default async function RoomEditPage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requirePageUser();
  if (!can(actor, 'rooms.write')) return <AccessDenied permission="rooms.write" />;
  const { id } = await params;
  const room = await withService((ctx) => getRoom(ctx, id)).catch((e) => {
    if (e instanceof NotFoundError) notFound();
    throw e;
  });
  return (
    <>
      <PageHeader
        title={t('rooms.editTitle', { number: room.number })}
        actions={
          <Link href="/settings/rooms" className="text-sm hover:underline">
            {t('rooms.back')}
          </Link>
        }
      />
      <ActionForm action={updateRoomAction.bind(null, room.id)} submitLabel={t('common.save')} className="max-w-xl">
        <div className="grid grid-cols-2 gap-4">
          <FormField name="floor" label={t('rooms.fields.floor')}>
            <Input id="floor" name="floor" defaultValue={room.floor ?? ''} />
          </FormField>
          <FormField name="beds" label={t('rooms.fields.beds')}>
            <Input id="beds" name="beds" type="number" min={1} max={10} defaultValue={room.beds ?? ''} />
          </FormField>
          <FormField name="extraBedPossible" label={t('rooms.fields.extraBed')}>
            <Select id="extraBedPossible" name="extraBedPossible" defaultValue={room.extraBedPossible === null ? '' : room.extraBedPossible ? 'yes' : 'no'}>
              <option value="">{t('rooms.unknown')}</option>
              <option value="yes">{t('common.yes')}</option>
              <option value="no">{t('common.no')}</option>
            </Select>
          </FormField>
          <FormField name="sortOrder" label={t('rooms.fields.sortOrder')}>
            <Input id="sortOrder" name="sortOrder" type="number" min={0} defaultValue={room.sortOrder} />
          </FormField>
          <FormField name="features" label={t('rooms.fields.features')} hint={t('rooms.featuresHint')} className="col-span-2">
            <Input id="features" name="features" defaultValue={room.features.join(', ')} />
          </FormField>
          <label className="col-span-2 flex items-center gap-2 text-sm">
            <Checkbox name="active" defaultChecked={room.active} />
            {t('rooms.activeLabel')}
          </label>
        </div>
      </ActionForm>
    </>
  );
}
