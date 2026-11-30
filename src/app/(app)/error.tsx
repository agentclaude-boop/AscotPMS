'use client';

import { Button } from '@/components/ui/button';
import { t } from '@/lib/i18n';

export default function AppError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div role="alert" className="rounded-md border border-border bg-surface p-6">
      <h1 className="text-base font-semibold">{t('errorPage.title')}</h1>
      <p className="mt-2 text-sm text-muted">{t('errorPage.text')}</p>
      <Button variant="secondary" className="mt-4" onClick={() => reset()}>
        {t('errorPage.retry')}
      </Button>
    </div>
  );
}
