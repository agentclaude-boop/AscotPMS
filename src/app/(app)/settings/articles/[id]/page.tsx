import Link from 'next/link';
import { notFound } from 'next/navigation';
import { AccessDenied } from '@/components/layout/access-denied';
import { ActionForm } from '@/components/ui/action-form';
import { PageHeader } from '@/components/ui/page-header';
import { NotFoundError } from '@/lib/errors';
import { t } from '@/lib/i18n';
import { can } from '@/lib/permissions/require';
import { getArticle } from '@/modules/articles';
import { updateArticleAction } from '@/modules/articles/ui/actions';
import { ArticleFields } from '@/modules/articles/ui/article-fields';
import { requirePageUser, withService } from '@/server/context';

export default async function ArticleEditPage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requirePageUser();
  if (!can(actor, 'pricelists.write')) return <AccessDenied permission="pricelists.write" />;
  const { id } = await params;
  const article = await withService((ctx) => getArticle(ctx, id)).catch((e) => {
    if (e instanceof NotFoundError) notFound();
    throw e;
  });
  return (
    <>
      <PageHeader
        title={article.name}
        actions={
          <Link href="/settings/articles" className="text-sm hover:underline">
            {t('articles.back')}
          </Link>
        }
      />
      <ActionForm action={updateArticleAction.bind(null, article.id)} submitLabel={t('common.save')}>
        <ArticleFields article={article} idPrefix="edit" />
      </ActionForm>
    </>
  );
}
