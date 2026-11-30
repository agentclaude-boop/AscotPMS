import Link from 'next/link';
import { ActionForm, FormField } from '@/components/ui/action-form';
import { Badge } from '@/components/ui/badge';
import { DayText } from '@/components/ui/date-text';
import { Checkbox, Input, Select } from '@/components/ui/input';
import { PageHeader, Section } from '@/components/ui/page-header';
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/table';
import { t, tDynamic } from '@/lib/i18n';
import { can } from '@/lib/permissions/require';
import { listBlocks, listCategories, listRooms } from '@/modules/rooms';
import { createBlockAction, createCategoryAction, releaseBlockAction, updateCategoryAction } from '@/modules/rooms/ui/actions';
import { requirePageUser, withService } from '@/server/context';

export default async function RoomsPage() {
  const actor = await requirePageUser();
  const canWrite = can(actor, 'rooms.write');
  const { rooms, categories, blocks } = await withService((ctx) => ({ rooms: listRooms(ctx), categories: listCategories(ctx), blocks: listBlocks(ctx) }));
  const roomNo = new Map(rooms.map((r) => [r.id, r.number]));
  const dash = '–';
  return (
    <>
      <PageHeader title={t('rooms.title')} description={t('rooms.description', { count: rooms.filter((r) => r.active).length })} />
      <div className="grid grid-cols-[minmax(0,1fr)_480px] gap-6">
        <Section title={t('rooms.rooms')} description={t('rooms.missingHint')}>
          <Table data-testid="rooms-table">
            <THead>
              <TR>
                <TH className="w-[90px]">{t('rooms.fields.number')}</TH>
                <TH className="w-[80px]">{t('rooms.fields.floor')}</TH>
                <TH className="num w-[70px]">{t('rooms.fields.beds')}</TH>
                <TH className="w-[110px]">{t('rooms.fields.extraBed')}</TH>
                <TH>{t('rooms.fields.features')}</TH>
                <TH className="w-[90px]">{t('rooms.fields.status')}</TH>
                {canWrite ? <TH className="w-[90px]" /> : null}
              </TR>
            </THead>
            <TBody>
              {rooms.map((r) => (
                <TR key={r.id}>
                  <TD className="font-semibold tabular-nums">{r.number}</TD>
                  <TD>{r.floor ?? dash}</TD>
                  <TD className="num">{r.beds ?? dash}</TD>
                  <TD>{r.extraBedPossible === null ? dash : r.extraBedPossible ? t('common.yes') : t('common.no')}</TD>
                  <TD className="text-muted">{r.features.join(', ') || dash}</TD>
                  <TD>{r.active ? <Badge tone="success">{t('rooms.active')}</Badge> : <Badge>{t('rooms.inactive')}</Badge>}</TD>
                  {canWrite ? (
                    <TD className="text-right">
                      <Link href={`/settings/rooms/${r.id}`} className="text-sm hover:underline">
                        {t('common.edit')}
                      </Link>
                    </TD>
                  ) : null}
                </TR>
              ))}
            </TBody>
          </Table>
        </Section>
        <div>
          <Section title={t('rooms.categories')} description={t('rooms.categoriesHint')}>
            <div className="flex flex-col gap-2" data-testid="categories">
              {categories.map((c) =>
                canWrite ? (
                  <ActionForm key={c.id} action={updateCategoryAction.bind(null, c.id)} submitLabel={t('common.save')} variant="secondary" inline className="rounded-md border border-border bg-white p-2">
                    <Input aria-label={t('rooms.fields.code')} name="code" defaultValue={c.code} className="w-[72px] font-mono" />
                    <Input aria-label={t('rooms.fields.name')} name="name" defaultValue={c.name} className="w-[160px]" />
                    <Input aria-label={t('rooms.fields.occupancy')} name="defaultOccupancy" type="number" min={1} max={10} defaultValue={c.defaultOccupancy} className="w-[56px]" />
                    <Input aria-label={t('rooms.fields.sortOrder')} name="sortOrder" type="hidden" defaultValue={c.sortOrder} />
                    <label className="flex items-center gap-1 text-xs">
                      <Checkbox name="active" defaultChecked={c.active} />
                      {t('rooms.active')}
                    </label>
                  </ActionForm>
                ) : (
                  <p key={c.id} className="text-sm">
                    <span className="font-mono">{c.code}</span> {c.name}
                  </p>
                ),
              )}
            </div>
            {canWrite ? (
              <div className="mt-4">
                <ActionForm action={createCategoryAction} submitLabel={t('rooms.addCategory')} inline resetOnSuccess>
                  <FormField name="code" id="new-cat-code" label={t('rooms.fields.code')}>
                    <Input id="new-cat-code" name="code" className="w-[72px] font-mono" required />
                  </FormField>
                  <FormField name="name" id="new-cat-name" label={t('rooms.fields.name')}>
                    <Input id="new-cat-name" name="name" className="w-[160px]" required />
                  </FormField>
                  <FormField name="defaultOccupancy" id="new-cat-occ" label={t('rooms.fields.occupancy')}>
                    <Input id="new-cat-occ" name="defaultOccupancy" type="number" min={1} max={10} defaultValue={2} className="w-[64px]" />
                  </FormField>
                  <input type="hidden" name="sortOrder" value={(categories.length + 1) * 10} />
                </ActionForm>
              </div>
            ) : null}
          </Section>
          <Section title={t('rooms.blocks')} description={t('rooms.blocksHint')}>
            {blocks.length === 0 ? (
              <p className="text-sm text-muted">{t('rooms.noBlocks')}</p>
            ) : (
              <Table data-testid="blocks">
                <THead>
                  <TR>
                    <TH>{t('rooms.fields.number')}</TH>
                    <TH>{t('rooms.blockPeriod')}</TH>
                    <TH>{t('rooms.blockType')}</TH>
                    <TH>{t('rooms.blockReason')}</TH>
                    {canWrite ? <TH /> : null}
                  </TR>
                </THead>
                <TBody>
                  {blocks.map((b) => (
                    <TR key={b.id}>
                      <TD className="font-semibold">{roomNo.get(b.roomId)}</TD>
                      <TD>
                        <DayText day={b.from} />
                        {' – '}
                        <DayText day={b.to} />
                      </TD>
                      <TD>
                        <Badge tone={b.type === 'ooo' ? 'danger' : 'warning'}>{tDynamic(`rooms.blockTypes.${b.type}`)}</Badge>
                      </TD>
                      <TD>{b.reason}</TD>
                      {canWrite ? (
                        <TD>
                          <ActionForm action={releaseBlockAction.bind(null, b.id)} submitLabel={t('rooms.release')} variant="ghost" confirmMessage={t('rooms.releaseConfirm')} />
                        </TD>
                      ) : null}
                    </TR>
                  ))}
                </TBody>
              </Table>
            )}
            {canWrite ? (
              <div className="mt-4">
                <ActionForm action={createBlockAction} submitLabel={t('rooms.addBlock')} resetOnSuccess testId="block-form">
                  <div className="grid grid-cols-3 gap-3">
                    <FormField name="roomId" id="block-room" label={t('rooms.fields.number')}>
                      <Select id="block-room" name="roomId" required>
                        {rooms
                          .filter((r) => r.active)
                          .map((r) => (
                            <option key={r.id} value={r.id}>
                              {r.number}
                            </option>
                          ))}
                      </Select>
                    </FormField>
                    <FormField name="from" id="block-from" label={t('rooms.blockFrom')}>
                      <Input id="block-from" name="from" type="date" required />
                    </FormField>
                    <FormField name="to" id="block-to" label={t('rooms.blockTo')}>
                      <Input id="block-to" name="to" type="date" required />
                    </FormField>
                    <FormField name="type" id="block-type" label={t('rooms.blockType')}>
                      <Select id="block-type" name="type">
                        <option value="ooo">{t('rooms.blockTypes.ooo')}</option>
                        <option value="oos">{t('rooms.blockTypes.oos')}</option>
                      </Select>
                    </FormField>
                    <FormField name="reason" id="block-reason" label={t('rooms.blockReason')} className="col-span-2">
                      <Input id="block-reason" name="reason" required />
                    </FormField>
                  </div>
                </ActionForm>
              </div>
            ) : null}
          </Section>
        </div>
      </div>
    </>
  );
}
