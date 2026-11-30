'use server';

import { revalidatePath } from 'next/cache';
import { formObject, handleAction, type ActionState } from '@/server/actions';
import { withService } from '@/server/context';
import { createCompany, updateCompany } from '../index';

const COMPANY_FIELDS = ['name', 'street', 'zip', 'city', 'country', 'vatId', 'customerNumber', 'billingEmail', 'costCenter', 'paymentTerms', 'notes'] as const;

export async function createCompanyAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const state = await handleAction(() => withService((ctx) => createCompany(ctx, formObject(formData, COMPANY_FIELDS))), 'common.created');
  revalidatePath('/companies');
  return state;
}

export async function updateCompanyAction(id: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  const state = await handleAction(() => withService((ctx) => updateCompany(ctx, id, formObject(formData, COMPANY_FIELDS))), 'common.saved');
  revalidatePath('/companies');
  return state;
}
