import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import yaml from 'js-yaml';

const TS = resolve(__dirname, '..');
const pkg = JSON.parse(readFileSync(resolve(TS, 'package.json'), 'utf8'));
const record = yaml.load(readFileSync(resolve(TS, '../docs/assets/third-party.yaml'), 'utf8')) as {
  assets: { path: string; licence: string; version: string }[];
};

describe('A2UI dependency record (ADR-026, ADR-031, ADR-038)', () => {
  it('test_a2ui_dependency_record', () => {
    const pinned = pkg.dependencies['@a2ui/web_core'];
    expect(pinned).toMatch(/^\d+\.\d+\.\d+$/);
    const entry = record.assets.find((a) => a.path === 'ts/node_modules/@a2ui/web_core');
    expect(entry).toBeDefined();
    expect(entry!.version).toBe(pinned);
    expect(entry!.licence).toBe('Apache-2.0');
    const installed = JSON.parse(readFileSync(resolve(TS, 'node_modules/@a2ui/web_core/package.json'), 'utf8'));
    expect(installed.version).toBe(pinned);
  });

  it('test_a2ui_every_recorded_package_matches_the_installed_version', () => {
    const packages = record.assets.filter((a) => a.path.startsWith('ts/node_modules/'));
    expect(packages.length).toBeGreaterThanOrEqual(11);
    for (const entry of packages) {
      const dir = resolve(TS, entry.path.slice('ts/'.length));
      const installed = JSON.parse(readFileSync(resolve(dir, 'package.json'), 'utf8')) as { version: string };
      expect({ path: entry.path, version: installed.version }).toEqual({ path: entry.path, version: entry.version });
    }
  });

  it('test_a2ui_web_core_imported_only_by_core_wrapper', async () => {
    const { execSync } = await import('node:child_process');
    const named = execSync('git grep -l "@a2ui/web_core" -- src', { cwd: TS, encoding: 'utf8' })
      .split('\n').filter(Boolean).map((p) => p.replace(/\\/g, '/'));
    const hits = named.filter((p) => /(from|import\()\s*['"]@a2ui\/web_core/.test(readFileSync(resolve(TS, p), 'utf8')));
    expect(hits).toEqual(['src/ui/a2ui/core.ts']);
  });
});
