import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores(['.next/**', 'out/**', 'build/**', 'next-env.d.ts', 'data/**', '.e2e-data/**', 'drizzle/**', 'test-results/**', 'playwright-report/**']),
  {
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      '@typescript-eslint/no-non-null-assertion': 'off',
    },
  },
  {
    // Oberflächentexte nie hartkodiert, sondern in src/i18n/de.json (CLAUDE.md).
    files: ['src/**/*.tsx'],
    rules: {
      'react/jsx-no-literals': [
        'error',
        {
          noStrings: false,
          ignoreProps: true,
          allowedStrings: ['·', '–', '—', ':', '/', '(', ')', '%', '…', '×', '→', '*', '|', '#'],
        },
      ],
    },
  },
  {
    // Fachlogik kennt kein Next.js und kein React (CLAUDE.md, Architektur-Regeln).
    files: ['src/modules/*/service.ts', 'src/modules/*/seed.ts', 'src/modules/*/schema.ts', 'src/lib/**/*.ts'],
    ignores: ['**/*.test.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { group: ['next', 'next/*'], message: 'Services und Bibliotheken kennen kein Next.js.' },
            { group: ['react', 'react-dom', 'react/*'], message: 'Services und Bibliotheken kennen kein React.' },
            { group: ['@/server/*', '@/app/*'], message: 'Fachlogik importiert nicht aus der Server- oder App-Schicht.' },
          ],
        },
      ],
    },
  },
  {
    files: ['scripts/**/*.mjs'],
    languageOptions: { globals: { process: 'readonly', console: 'readonly' } },
  },
]);
