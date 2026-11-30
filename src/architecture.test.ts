import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { hasMessage } from '@/lib/i18n';

const SRC = path.join(process.cwd(), 'src');

function filesIn(dir: string, ext = /\.(ts|tsx)$/): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...filesIn(full, ext));
    else if (ext.test(entry.name)) out.push(full);
  }
  return out;
}

function importsOf(file: string): string[] {
  const source = fs.readFileSync(file, 'utf8');
  return [...source.matchAll(/(?:import|export)[^'"]*?from\s+['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/g)].map((m) => m[1] ?? m[2]!);
}

/** Löst einen Import in einen Pfad relativ zu src/ auf (nur projektinterne Importe). */
function resolveImport(file: string, spec: string): string | null {
  if (spec.startsWith('@/')) return spec.slice(2);
  if (spec.startsWith('.')) return path.relative(SRC, path.resolve(path.dirname(file), spec)).split(path.sep).join('/');
  return null;
}

describe('Architektur', () => {
  const moduleFiles = filesIn(path.join(SRC, 'modules'));

  it('kein Modul importiert aus einem anderen außer über dessen index.ts', () => {
    const violations: string[] = [];
    for (const file of moduleFiles) {
      const own = path.relative(path.join(SRC, 'modules'), file).split(path.sep)[0];
      for (const spec of importsOf(file)) {
        const target = resolveImport(file, spec);
        if (!target?.startsWith('modules/')) continue;
        const [, other, ...rest] = target.split('/');
        if (other === own) continue;
        const viaIndex = rest.length === 0 || (rest.length === 1 && rest[0] === 'index');
        if (!viaIndex) violations.push(`${path.relative(SRC, file)} → ${spec}`);
      }
    }
    expect(violations).toEqual([]);
  });

  it('Bibliotheken (src/lib) hängen von keinem Modul ab', () => {
    const violations = filesIn(path.join(SRC, 'lib')).flatMap((file) =>
      importsOf(file)
        .filter((spec) => resolveImport(file, spec)?.startsWith('modules/'))
        .map((spec) => `${path.relative(SRC, file)} → ${spec}`),
    );
    expect(violations).toEqual([]);
  });

  it('Services importieren weder Next.js noch React', () => {
    const services = moduleFiles.filter((f) => /[\\/](service|seed|schema)\.ts$/.test(f));
    expect(services.length).toBeGreaterThan(0);
    const violations = services.flatMap((file) =>
      importsOf(file)
        .filter((spec) => /^(next|react|react-dom)(\/|$)/.test(spec))
        .map((spec) => `${path.relative(SRC, file)} → ${spec}`),
    );
    expect(violations).toEqual([]);
  });

  it('jedes Modul hat schema.ts, service.ts, permissions.ts, events.ts, index.ts und ui/', () => {
    const modules = fs.readdirSync(path.join(SRC, 'modules'));
    for (const name of modules) {
      for (const required of ['schema.ts', 'service.ts', 'permissions.ts', 'events.ts', 'index.ts', 'ui']) {
        expect(fs.existsSync(path.join(SRC, 'modules', name, required)), `${name}/${required}`).toBe(true);
      }
    }
  });

  it('alle im Code benutzten Textschlüssel stehen in de.json', () => {
    const missing: string[] = [];
    for (const file of filesIn(SRC)) {
      const source = fs.readFileSync(file, 'utf8');
      for (const m of source.matchAll(/\bt\(\s*'([a-zA-Z0-9_.]+)'/g)) {
        if (!hasMessage(m[1]!)) missing.push(`${path.relative(SRC, file)}: ${m[1]}`);
      }
      for (const m of source.matchAll(/'(errors\.[a-zA-Z0-9_]+)'/g)) {
        if (!hasMessage(m[1]!)) missing.push(`${path.relative(SRC, file)}: ${m[1]}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it('zur Laufzeit gebildete Textschlüssel existieren', async () => {
    const { PERMISSION_GROUPS } = await import('@/lib/permissions/codes');
    const { COMPANY_GROUPS } = await import('@/modules/settings/ui/fields');
    const keys = [
      ...PERMISSION_GROUPS.map((g) => `permissions.groups.${g.key}`),
      ...COMPANY_GROUPS.flatMap((g) => [`company.groups.${g.key}`, ...g.fields.map((f) => `company.fields.${f}`)]),
      ...['schedule', 'manual', 'pre_migration'].map((k) => `backup.kinds.${k}`),
      ...['primary', 'secondary'].map((k) => `backup.targets.${k}`),
    ];
    expect(keys.filter((k) => !hasMessage(k))).toEqual([]);
  });

  it('jeder Rechte-Code hat einen Anzeigetext', async () => {
    const { PERMISSIONS } = await import('@/lib/permissions/codes');
    expect(PERMISSIONS.filter((p) => !hasMessage(`permissions.codes.${p.replace(/\./g, '_')}`))).toEqual([]);
  });
});
