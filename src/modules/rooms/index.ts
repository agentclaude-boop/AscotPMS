/** Öffentliche Schnittstelle des Moduls rooms (Zimmer, Kategorien, Sperren, Belegung). */
export {
  listRooms,
  listRoomsUnchecked,
  getRoom,
  updateRoom,
  listCategories,
  listCategoriesUnchecked,
  getCategoryUnchecked,
  createCategory,
  updateCategory,
  activeRoomCount,
  occupyStay,
  releaseStay,
  nightUsage,
  listBlocks,
  listBlocksUnchecked,
  oosBlocksFor,
  createBlock,
  updateBlock,
  releaseBlock,
  type OccupyInput,
  type NightUsage,
} from './service';
export { seedRooms, seedCategories, ROOM_NUMBERS, DEFAULT_CATEGORIES } from './seed';
export { ROOMS_PERMISSIONS } from './permissions';
export { ROOMS_EVENTS } from './events';
export { rooms, roomCategories } from './schema';
export type { RoomRow, RoomCategoryRow, RoomBlockRow } from './schema';
