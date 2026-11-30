import { asc } from 'drizzle-orm';
import { requireAuthenticated } from '@/lib/permissions/require';
import type { ServiceContext } from '@/lib/service/context';
import { roomCategories, rooms, type RoomCategoryRow, type RoomRow } from './schema';

export function listRooms(ctx: ServiceContext): RoomRow[] {
  requireAuthenticated(ctx);
  return ctx.tx.select().from(rooms).orderBy(asc(rooms.sortOrder)).all();
}

export function listCategories(ctx: ServiceContext): RoomCategoryRow[] {
  requireAuthenticated(ctx);
  return ctx.tx.select().from(roomCategories).orderBy(asc(roomCategories.sortOrder)).all();
}
