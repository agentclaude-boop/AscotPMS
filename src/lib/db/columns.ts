import { text } from 'drizzle-orm/sqlite-core';
import { monotonicFactory } from 'ulid';

const ulid = monotonicFactory();

/** ULID als Primärschlüssel (SPEC 5); monoton, damit die Reihenfolge auch innerhalb einer Millisekunde stimmt. */
export function newId(): string {
  return ulid();
}

/** Gemeinsame Spalten jeder Fachtabelle: id, created_at, updated_at, created_by, updated_by. */
export function baseColumns() {
  return {
    id: text('id').primaryKey(),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
    createdBy: text('created_by'),
    updatedBy: text('updated_by'),
  };
}
