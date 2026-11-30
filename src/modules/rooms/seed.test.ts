import { describe, expect, it } from 'vitest';
import { asSystem, createTestDb } from '@/test/helpers';
import { listCategories, listRooms } from './index';

describe('Zimmer und Kategorien', () => {
  it('Seed legt genau 40 Zimmer 1–39 und 141 in dieser Reihenfolge an', () => {
    const db = createTestDb({ testUsers: false });
    const rooms = asSystem(db, (ctx) => listRooms(ctx));
    expect(rooms).toHaveLength(40);
    expect(rooms.map((r) => r.number)).toEqual([...Array.from({ length: 39 }, (_, i) => String(i + 1)), '141']);
    expect(rooms.every((r) => r.active && r.beds === null && r.floor === null)).toBe(true);
  });

  it('Seed legt die vier Kategorien an', () => {
    const db = createTestDb({ testUsers: false });
    expect(asSystem(db, (ctx) => listCategories(ctx)).map((c) => c.name)).toEqual([
      'Einzelzimmer',
      'Doppelzimmer',
      'DZ zur Einzelnutzung',
      'Suite',
    ]);
  });
});
