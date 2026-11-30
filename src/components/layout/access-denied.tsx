import { t, tDynamic } from '@/lib/i18n';
import type { Permission } from '@/lib/permissions/codes';

export function AccessDenied({ permission }: { permission: Permission }) {
  return (
    <div role="alert" className="rounded-md border border-border bg-surface p-6">
      <h1 className="text-base font-semibold">{t('accessDenied.title')}</h1>
      <p className="mt-2 text-sm text-muted">
        {t('accessDenied.text', { permission: tDynamic(`permissions.codes.${permission.replace(/\./g, '_')}`) })}
      </p>
    </div>
  );
}
