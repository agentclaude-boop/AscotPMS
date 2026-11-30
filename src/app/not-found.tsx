import Link from 'next/link';
import { t } from '@/lib/i18n';

export default function NotFound() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-surface px-4">
      <div className="max-w-md rounded-md border border-border bg-white p-8">
        <h1 className="text-base font-semibold">{t('notFound.title')}</h1>
        <p className="mt-2 text-sm text-muted">{t('notFound.text')}</p>
        <Link href="/" className="mt-4 inline-block text-sm hover:underline">
          {t('notFound.back')}
        </Link>
      </div>
    </main>
  );
}
