'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/components/ui/cn';

/** Hervorgehoben wird der längste passende Eintrag (z. B. Journal statt Reservierungen). */
export function NavGroups({ groups, label }: { groups: { label: string; items: { href: string; label: string }[] }[]; label: string }) {
  const pathname = usePathname();
  const matches = (href: string) => (href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`));
  const active = groups
    .flatMap((g) => g.items)
    .filter((i) => matches(i.href))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;
  return (
    <nav aria-label={label} className="flex flex-col gap-4">
      {groups.map((group) => (
        <div key={group.label}>
          <p className="px-3 pb-1 text-xs font-semibold uppercase tracking-wide text-muted">{group.label}</p>
          <div className="flex flex-col gap-0.5">
            {group.items.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                aria-current={item.href === active ? 'page' : undefined}
                className={cn('block rounded-md px-3 py-1.5 text-sm text-foreground hover:bg-white', item.href === active && 'bg-white font-medium shadow-[inset_2px_0_0_var(--color-accent)]')}
              >
                {item.label}
              </Link>
            ))}
          </div>
        </div>
      ))}
    </nav>
  );
}
