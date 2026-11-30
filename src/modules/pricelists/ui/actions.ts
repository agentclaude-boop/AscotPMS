'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { errorState, formFlag, formMask, formObject, formText, handleAction, type ActionState } from '@/server/actions';
import { withService } from '@/server/context';
import { addPeriod, copyPricelist, createPricelist, deletePeriod, setPrices, updatePricelist } from '../index';

const HEAD_FIELDS = ['name', 'kind', 'companyId', 'validFrom', 'validTo', 'priority', 'cancellationTerms', 'freeCancelDays', 'lateCancelRule', 'lateCancelPercent', 'noshowRule', 'noshowPercent'] as const;

export async function createPricelistAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  let id: string;
  try {
    id = (await withService((ctx) => createPricelist(ctx, { ...formObject(formData, HEAD_FIELDS), active: true }))).id;
  } catch (error) {
    return errorState(error);
  }
  revalidatePath('/pricelists');
  redirect(`/pricelists/${id}`);
}

export async function updatePricelistAction(id: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  const state = await handleAction(() => withService((ctx) => updatePricelist(ctx, id, { ...formObject(formData, HEAD_FIELDS), active: formFlag(formData, 'active') })), 'common.saved');
  revalidatePath(`/pricelists/${id}`);
  return state;
}

export async function addPeriodAction(id: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  const state = await handleAction(
    () => withService((ctx) => addPeriod(ctx, id, { ...formObject(formData, ['categoryId', 'from', 'to', 'price', 'minStay']), weekdays: formMask(formData, 'weekdays') })),
    'pricelists.periodAdded',
  );
  revalidatePath(`/pricelists/${id}`);
  return state;
}

export async function deletePeriodAction(listId: string, periodId: string, _prev: ActionState, _formData: FormData): Promise<ActionState> {
  const state = await handleAction(() => withService((ctx) => deletePeriod(ctx, periodId)), 'pricelists.periodDeleted');
  revalidatePath(`/pricelists/${listId}`);
  return state;
}

export async function setPricesAction(id: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  const categoryIds = formData.getAll('categoryIds').filter((v): v is string => typeof v === 'string');
  const state = await handleAction(
    () =>
      withService((ctx) =>
        setPrices(ctx, id, {
          from: formText(formData, 'from'),
          to: formText(formData, 'to'),
          weekdays: formMask(formData, 'weekdays'),
          categoryIds,
          price: formText(formData, 'price'),
          minStay: formText(formData, 'minStay'),
        }),
      ),
    'pricelists.pricesSet',
  );
  revalidatePath(`/pricelists/${id}`);
  return state;
}

export async function copyPricelistAction(id: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  let copyId: string;
  try {
    copyId = (await withService((ctx) => copyPricelist(ctx, id, formText(formData, 'name')))).id;
  } catch (error) {
    return errorState(error);
  }
  revalidatePath('/pricelists');
  redirect(`/pricelists/${copyId}`);
}
