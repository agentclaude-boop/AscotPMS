import type { ReactNode } from 'react';
import { t } from '@/lib/i18n';
import { can } from '@/lib/permissions/require';
import type { UserActor } from '@/lib/service/context';
import { formatDay } from '@/lib/time';
import { logoutAction } from '@/modules/users/ui/actions';
import { NAV_GROUPS } from './navigation';
import { NavLink } from './nav-link';

interface AppShellProps {
  actor: UserActor;
  hotelName: string;
  hotelDate: string | null;
  children: ReactNode;
}

/** Feste Spalten: Navigation 224 px, Inhalt bis 1200 px. */
export function AppShell({ actor, hotelName, hotelDate, children }: AppShellProps) {
  const groups = NAV_GROUPS.map((group) => ({
    ...group,
    items: actor.mustChangePassword ? [] : group.items.filter((item) => !item.permission || can(actor, item.permission)),
  })).filter((group) => group.items.length > 0);

  return (
    <div className="grid min-h-screen grid-cols-[224px_minmax(0,1fr)]">
      <aside className="no-print border-r border-border bg-surface px-3 py-4">
        <div className="px-3 pb-4">
          <p className="text-base font-semibold text-foreground">{t('app.name')}</p>
          <p className="text-xs text-muted">{hotelName}</p>
        </div>
        <nav aria-label={t('nav.label')} className="flex flex-col gap-4">
          {groups.map((group) => (
            <div key={group.label}>
              <p className="px-3 pb-1 text-xs font-semibold uppercase tracking-wide text-muted">{t(group.label)}</p>
              <div className="flex flex-col gap-0.5">
                {group.items.map((item) => (
                  <NavLink key={item.href} href={item.href} label={t(item.label)} />
                ))}
              </div>
            </div>
          ))}
        </nav>
      </aside>
      <div className="flex min-w-0 flex-col">
        <header className="no-print flex h-14 items-center justify-between border-b border-border bg-white px-6">
          <p className="text-sm">
            <span className="text-muted">{t('shell.hotelDate')}</span>{' '}
            <span className="font-semibold" data-testid="hotel-date">
              {hotelDate ? formatDay(hotelDate) : '–'}
            </span>
          </p>
          <div className="flex items-center gap-4 text-sm">
            <a href="/account" className="text-foreground hover:underline" data-testid="current-user">
              {actor.displayName}
              <span className="text-muted">
                {' · '}
                {actor.roleName}
              </span>
            </a>
            <form action={logoutAction}>
              <button
                type="submit"
                className="h-8 rounded-md border border-border bg-white px-3 text-sm font-medium hover:bg-surface"
              >
                {t('shell.logout')}
              </button>
            </form>
          </div>
        </header>
        <main className="w-full max-w-[1200px] px-6 py-6">{children}</main>
      </div>
    </div>
  );
}
