import { redirect } from 'next/navigation';
import { t } from '@/lib/i18n';
import { currentActor } from '@/server/context';
import { LoginForm } from '@/modules/users/ui/login-form';

export const dynamic = 'force-dynamic';

export default async function LoginPage() {
  if (await currentActor()) redirect('/');
  return (
    <main className="flex min-h-screen items-center justify-center bg-surface px-4">
      <div className="w-full max-w-sm rounded-md border border-border bg-white p-8">
        <h1 className="text-lg font-semibold">{t('app.name')}</h1>
        <p className="mb-6 text-sm text-muted">{t('login.subtitle')}</p>
        <LoginForm />
      </div>
    </main>
  );
}
