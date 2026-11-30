'use server';

import { revalidatePath } from 'next/cache';
import { formFlag, formObject, handleAction, type ActionState } from '@/server/actions';
import { withService } from '@/server/context';
import { createArticle, updateArticle } from '../index';

const FIELDS = ['code', 'name', 'category', 'price', 'taxCode', 'splitTaxCode', 'splitPercent', 'invoiceText', 'postingRule', 'sortOrder'] as const;

export async function createArticleAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const state = await handleAction(() => withService((ctx) => createArticle(ctx, { ...formObject(formData, FIELDS), freePrice: formFlag(formData, 'freePrice'), active: true })), 'common.created');
  revalidatePath('/settings/articles');
  return state;
}

export async function updateArticleAction(id: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  const state = await handleAction(
    () => withService((ctx) => updateArticle(ctx, id, { ...formObject(formData, FIELDS), freePrice: formFlag(formData, 'freePrice'), active: formFlag(formData, 'active') })),
    'common.saved',
  );
  revalidatePath('/settings/articles');
  return state;
}
