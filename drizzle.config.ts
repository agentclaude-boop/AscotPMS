import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  dialect: 'sqlite',
  // Jede Tabelle liegt in der schema.ts ihres Moduls bzw. ihrer Bibliothek.
  schema: ['./src/modules/*/schema.ts', './src/lib/*/schema.ts'],
  out: './drizzle',
  strict: true,
  verbose: true,
});
