import Link from 'next/link';
import { ActionForm } from '@/components/ui/action-form';
import { Badge } from '@/components/ui/badge';
import { Money } from '@/components/ui/money';
import { PageHeader, Section } from '@/components/ui/page-header';
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/table';
import { t, tDynamic } from '@/lib/i18n';
import { formatBp } from '@/lib/money';
import { can } from '@/lib/permissions/require';
import { listArticles } from '@/modules/articles';
import { createArticleAction } from '@/modules/articles/ui/actions';
import { ArticleFields } from '@/modules/articles/ui/article-fields';
import { requirePageUser, withService } from '@/server/context';

export default async function ArticlesPage() {
  const actor = await requirePageUser();
  const canWrite = can(actor, 'pricelists.write');
  const articles = await withService((ctx) => listArticles(ctx));
  return (
    <>
      <PageHeader title={t('articles.title')} description={t('articles.description')} />
      <Section title={t('articles.list')}>
        <Table data-testid="articles">
          <THead>
            <TR>
              <TH className="w-[110px]">{t('articles.fields.code')}</TH>
              <TH>{t('articles.fields.name')}</TH>
              <TH className="w-[130px]">{t('articles.fields.category')}</TH>
              <TH className="num w-[110px]">{t('articles.fields.price')}</TH>
              <TH className="w-[200px]">{t('articles.fields.taxCode')}</TH>
              <TH className="w-[170px]">{t('articles.fields.postingRule')}</TH>
              <TH className="w-[90px]">{t('articles.fields.status')}</TH>
              {canWrite ? <TH className="w-[90px]" /> : null}
            </TR>
          </THead>
          <TBody>
            {articles.map((a) => (
              <TR key={a.id}>
                <TD className="font-mono text-xs">{a.code}</TD>
                <TD>
                  {a.name}
                  {a.invoiceText ? <span className="block text-xs text-muted">{a.invoiceText}</span> : null}
                </TD>
                <TD>{tDynamic(`articleCategories.${a.category}`)}</TD>
                <TD className="num">
                  {a.category === 'lodging' ? <span className="text-muted">{t('articles.fromPricelist')}</span> : a.freePrice ? <span className="text-muted">{t('articles.free')}</span> : <Money cents={a.priceCents} missing={t('articles.priceMissing')} />}
                </TD>
                <TD>
                  {tDynamic(`taxCodes.${a.taxCode}`)}
                  {a.splitTaxCode && a.splitBp ? <span className="block text-xs text-muted">{t('articles.splitText', { share: formatBp(a.splitBp), code: tDynamic(`taxCodes.${a.splitTaxCode}`) })}</span> : null}
                </TD>
                <TD>{tDynamic(`postingRules.${a.postingRule}`)}</TD>
                <TD>{a.active ? <Badge tone="success">{t('rooms.active')}</Badge> : <Badge>{t('rooms.inactive')}</Badge>}</TD>
                {canWrite ? (
                  <TD className="text-right">
                    <Link href={`/settings/articles/${a.id}`} className="text-sm hover:underline">
                      {t('common.edit')}
                    </Link>
                  </TD>
                ) : null}
              </TR>
            ))}
          </TBody>
        </Table>
      </Section>
      {canWrite ? (
        <Section title={t('articles.newArticle')}>
          <ActionForm action={createArticleAction} submitLabel={t('articles.create')} resetOnSuccess>
            <ArticleFields idPrefix="new" />
          </ActionForm>
        </Section>
      ) : null}
    </>
  );
}
