/** Öffentliche Schnittstelle des Moduls rooms (Zimmer und Kategorien). */
export { listRooms, listCategories } from './service';
export { seedRooms, seedCategories, ROOM_NUMBERS, DEFAULT_CATEGORIES } from './seed';
export { ROOMS_PERMISSIONS } from './permissions';
export { ROOMS_EVENTS } from './events';
export type { RoomRow, RoomCategoryRow } from './schema';
