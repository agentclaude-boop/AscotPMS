import { PageHeader, Section } from '@/components/ui/page-header';
import { Badge } from '@/components/ui/badge';
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/table';
import { t } from '@/lib/i18n';
import { listCategories, listRooms } from '@/modules/rooms';
import { requirePageUser, withService } from '@/server/context';

export default async function RoomsPage() {
  await requirePageUser();
  const { rooms, categories } = await withService((ctx) => ({ rooms: listRooms(ctx), categories: listCategories(ctx) }));
  const dash = '–';
  return (
    <>
      <PageHeader title={t('rooms.title')} description={t('rooms.description', { count: rooms.length })} />
      <div className="grid grid-cols-[minmax(0,1fr)_360px] gap-6">
        <Section title={t('rooms.rooms')} description={t('rooms.missingHint')}>
          <Table data-testid="rooms-table">
            <THead>
              <TR>
                <TH className="w-[100px]">{t('rooms.fields.number')}</TH>
                <TH className="w-[100px]">{t('rooms.fields.floor')}</TH>
                <TH className="num w-[80px]">{t('rooms.fields.beds')}</TH>
                <TH className="w-[120px]">{t('rooms.fields.extraBed')}</TH>
                <TH>{t('rooms.fields.status')}</TH>
              </TR>
            </THead>
            <TBody>
              {rooms.map((r) => (
                <TR key={r.id}>
                  <TD className="font-semibold tabular-nums">{r.number}</TD>
                  <TD>{r.floor ?? dash}</TD>
                  <TD className="num">{r.beds ?? dash}</TD>
                  <TD>{r.extraBedPossible === null ? dash : r.extraBedPossible ? t('common.yes') : t('common.no')}</TD>
                  <TD>{r.active ? <Badge tone="success">{t('rooms.active')}</Badge> : <Badge>{t('rooms.inactive')}</Badge>}</TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </Section>
        <Section title={t('rooms.categories')} description={t('rooms.categoriesHint')}>
          <Table>
            <THead>
              <TR>
                <TH className="w-[80px]">{t('rooms.fields.code')}</TH>
                <TH>{t('rooms.fields.name')}</TH>
                <TH className="num w-[90px]">{t('rooms.fields.occupancy')}</TH>
              </TR>
            </THead>
            <TBody>
              {categories.map((c) => (
                <TR key={c.id}>
                  <TD className="font-mono text-xs">{c.code}</TD>
                  <TD>{c.name}</TD>
                  <TD className="num">{c.defaultOccupancy}</TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </Section>
      </div>
    </>
  );
}
