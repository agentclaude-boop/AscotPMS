import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { Input, Label, Select } from '@/components/ui/input';
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/table';
import { changedKeys } from '@/lib/audit';
import { hasMessage, t, tDynamic } from '@/lib/i18n';
import { formatDateTime } from '@/lib/time';
import type { AuditEntryView, AuditFilterOptions } from '../index';

export interface AuditQuery {
  from: string;
  to: string;
  user: string;
  entity: string;
  action: string;
  page: number;
}

const entityLabel = (type: string) => (hasMessage(`audit.entities.${type}`) ? tDynamic(`audit.entities.${type}`) : type);
const actionLabel = (action: string) => (hasMessage(`audit.actions.${action}`) ? tDynamic(`audit.actions.${action}`) : action);

function display(value: unknown): string {
  if (value === undefined) return '–';
  if (value === null || value === '') return '–';
  if (typeof value === 'string') return value;
  return JSON.stringify(value);
}

export function AuditFilterForm({ query, options }: { query: AuditQuery; options: AuditFilterOptions }) {
  return (
    <form method="get" className="mb-4 grid grid-cols-[150px_150px_180px_180px_180px_auto] items-end gap-3" data-testid="audit-filter">
      <div className="flex flex-col gap-1">
        <Label htmlFor="from">{t('audit.filter.from')}</Label>
        <Input id="from" name="from" type="date" defaultValue={query.from} />
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor="to">{t('audit.filter.to')}</Label>
        <Input id="to" name="to" type="date" defaultValue={query.to} />
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor="user">{t('audit.filter.user')}</Label>
        <Select id="user" name="user" defaultValue={query.user}>
          <option value="">{t('audit.filter.all')}</option>
          <option value="system">{t('audit.system')}</option>
          {options.users.map((u) => (
            <option key={u.id} value={u.id}>
              {u.name}
            </option>
          ))}
        </Select>
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor="entity">{t('audit.filter.entity')}</Label>
        <Select id="entity" name="entity" defaultValue={query.entity}>
          <option value="">{t('audit.filter.all')}</option>
          {options.entityTypes.map((e) => (
            <option key={e} value={e}>
              {entityLabel(e)}
            </option>
          ))}
        </Select>
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor="action">{t('audit.filter.action')}</Label>
        <Select id="action" name="action" defaultValue={query.action}>
          <option value="">{t('audit.filter.all')}</option>
          {options.actions.map((a) => (
            <option key={a} value={a}>
              {actionLabel(a)}
            </option>
          ))}
        </Select>
      </div>
      <div className="flex gap-2">
        <button type="submit" className={buttonVariants({ variant: 'primary' })}>
          {t('audit.filter.apply')}
        </button>
        <a href="/audit" className={buttonVariants({ variant: 'ghost' })}>
          {t('audit.filter.reset')}
        </a>
      </div>
    </form>
  );
}

function DiffTable({ before, after }: { before: unknown; after: unknown }) {
  const b = (before && typeof before === 'object' ? before : {}) as Record<string, unknown>;
  const a = (after && typeof after === 'object' ? after : {}) as Record<string, unknown>;
  const changed = new Set(changedKeys(before, after));
  const keys = [...new Set([...Object.keys(b), ...Object.keys(a)])];
  if (keys.length === 0) return <p className="text-xs text-muted">{t('audit.noDetails')}</p>;
  return (
    <table className="w-full text-xs" data-testid="audit-diff">
      <thead>
        <tr className="text-left text-muted">
          <th className="w-[200px] py-1 pr-3 font-semibold">{t('audit.field')}</th>
          <th className="py-1 pr-3 font-semibold">{t('audit.before')}</th>
          <th className="py-1 font-semibold">{t('audit.after')}</th>
        </tr>
      </thead>
      <tbody>
        {keys.map((key) => (
          <tr key={key} className={changed.has(key) ? 'bg-warning-soft' : undefined}>
            <td className="py-1 pr-3 font-mono">{key}</td>
            <td className="break-all py-1 pr-3">{before === null ? '–' : display(b[key])}</td>
            <td className="break-all py-1">{after === null ? '–' : display(a[key])}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function AuditTable({ entries }: { entries: AuditEntryView[] }) {
  if (entries.length === 0) return <p className="text-sm text-muted">{t('audit.empty')}</p>;
  return (
    <Table data-testid="audit-table">
      <THead>
        <TR>
          <TH className="w-[170px]">{t('audit.columns.at')}</TH>
          <TH className="w-[180px]">{t('audit.columns.user')}</TH>
          <TH className="w-[160px]">{t('audit.columns.entity')}</TH>
          <TH className="w-[140px]">{t('audit.columns.action')}</TH>
          <TH>{t('audit.columns.details')}</TH>
        </TR>
      </THead>
      <TBody>
        {entries.map((entry) => {
          const changed = changedKeys(entry.before, entry.after);
          return (
            <TR key={entry.id} className="align-top">
              <TD className="whitespace-nowrap tabular-nums">{formatDateTime(entry.at)}</TD>
              <TD>{entry.userName ?? <span className="text-muted">{t('audit.system')}</span>}</TD>
              <TD>
                <span>{entityLabel(entry.entityType)}</span>
                <span className="block truncate font-mono text-xs text-muted" title={entry.entityId}>
                  {entry.entityId}
                </span>
              </TD>
              <TD>
                <Badge tone={entry.action.includes('failed') ? 'danger' : 'neutral'}>{actionLabel(entry.action)}</Badge>
              </TD>
              <TD>
                <details>
                  <summary className="cursor-pointer text-sm">
                    {entry.before !== null && changed.length ? t('audit.changedFields', { fields: changed.join(', ') }) : t('audit.showDetails')}
                  </summary>
                  <div className="mt-2">
                    <DiffTable before={entry.before} after={entry.after} />
                    {entry.ip ? <p className="mt-1 text-xs text-muted">{t('audit.ip', { ip: entry.ip })}</p> : null}
                  </div>
                </details>
              </TD>
            </TR>
          );
        })}
      </TBody>
    </Table>
  );
}
