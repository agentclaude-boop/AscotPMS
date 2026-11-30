'use server';

import { revalidatePath } from 'next/cache';
import { formFlag, formObject, handleAction, type ActionState } from '@/server/actions';
import { withService } from '@/server/context';
import { createBlock, createCategory, releaseBlock, updateCategory, updateRoom } from '../index';

function refresh() {
  revalidatePath('/settings/rooms');
  revalidatePath('/plan');
}

export async function updateRoomAction(roomId: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  const state = await handleAction(
    () => withService((ctx) => updateRoom(ctx, roomId, { ...formObject(formData, ['floor', 'beds', 'extraBedPossible', 'features', 'sortOrder']), active: formFlag(formData, 'active') })),
    'common.saved',
  );
  refresh();
  return state;
}

export async function createCategoryAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const state = await handleAction(() => withService((ctx) => createCategory(ctx, { ...formObject(formData, ['code', 'name', 'defaultOccupancy', 'sortOrder']), active: true })), 'common.created');
  refresh();
  return state;
}

export async function updateCategoryAction(id: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  const state = await handleAction(
    () => withService((ctx) => updateCategory(ctx, id, { ...formObject(formData, ['code', 'name', 'defaultOccupancy', 'sortOrder']), active: formFlag(formData, 'active') })),
    'common.saved',
  );
  refresh();
  return state;
}

export async function createBlockAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const state = await handleAction(() => withService((ctx) => createBlock(ctx, formObject(formData, ['roomId', 'from', 'to', 'type', 'reason']))), 'rooms.blockCreated');
  refresh();
  return state;
}

export async function releaseBlockAction(id: string, _prev: ActionState, _formData: FormData): Promise<ActionState> {
  const state = await handleAction(() => withService((ctx) => releaseBlock(ctx, id)), 'rooms.blockReleased');
  refresh();
  return state;
}
