'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || !!target.closest('dialog[open]');
}

/**
 * Tastaturkürzel (SPEC 8): N neue Reservierung, / Suche. I, O, R, T folgen mit M4/M5.
 * Esc schließt Dialoge (natives <dialog>).
 */
export function Shortcuts({ canReserve }: { canReserve: boolean }) {
  const router = useRouter();
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.ctrlKey || event.metaKey || event.altKey || isTyping(event.target)) return;
      if (event.key === '/') {
        event.preventDefault();
        document.getElementById('global-search')?.focus();
      } else if ((event.key === 'n' || event.key === 'N') && canReserve) {
        event.preventDefault();
        router.push('/plan?new=1');
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [router, canReserve]);
  return null;
}
