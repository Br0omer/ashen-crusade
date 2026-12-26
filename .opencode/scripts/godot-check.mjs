#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import { readdirSync, existsSync, lstatSync } from 'node:fs';
import { resolve, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
export const GODOT_VERSION = '4.7.2';
export const TEST_MARKER = 'ASHEN_TEST_PASS';
export function verifyGodotResult(result, label, { marker = false } = {}) {
  const output = String(result.stdout || '') + '\n' + String(result.stderr || '');
  if (result.error || result.status !== 0 ||
      /^\s*(?:SCRIPT ERROR|ERROR|Parse Error):/im.test(output) ||
      /RID allocations?[^\n]*leaked|ObjectDB instances leaked/i.test(output) ||
      (marker && !output.split(/\r?\n/).some(line => line.trim() === TEST_MARKER)))
    throw new Error(label + ': ' + (result.error?.message || '') + '\n' + output.slice(-5000));
  return output;
}
export function findFeatureTests(root) {
  if (!existsSync(root)) return [];
  if (!lstatSync(root).isDirectory() || lstatSync(root).isSymbolicLink()) throw new Error('Invalid Godot feature test directory: ' + root);
  const found = [];
  function visit(dir) {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const file = join(dir, entry.name);
      if (entry.isSymbolicLink()) throw new Error('Symlink in Godot feature tests: ' + file);
      if (entry.isDirectory()) visit(file);
      else if (entry.isFile() && /_test\.gd$/.test(entry.name)) found.push(file);
    }
  }
  visit(root);
  return found.sort();
}

export function runGodotChecks() {
  const bin = process.env.GODOT_BIN || (process.platform === 'darwin'
    ? '/Applications/Godot.app/Contents/MacOS/Godot' : 'godot');
  const run = (args, label, options) => {
    const result = spawnSync(bin, args, { cwd: ROOT, encoding: 'utf8', shell: false,
      timeout: 120000, maxBuffer: 8 * 1024 * 1024 });
    const output = verifyGodotResult(result, label, options);
    console.log('PASS: ' + label);
    return output;
  };
  const version = verifyGodotResult(spawnSync(bin, ['--version'], { cwd: ROOT, encoding: 'utf8', shell: false, timeout: 30000 }), 'Godot version');
  if (!/^4\.7\.2\.stable(?:\.|\s|$)/m.test(version))
    throw new Error('Ожидается Godot ' + GODOT_VERSION + ' stable, получено: ' + version.trim());
  console.log('PASS: Godot version ' + version.trim());
  for (const project of ['godot/smoke', 'godot/game']) {
    const path = resolve(ROOT, project);
    run(['--headless', '--path', path, '--editor', '--import'], project + ' import');
    run(['--headless', '--path', path, '--quit-after', '2'], project + ' main scene');
    if (project === 'godot/game') {
      run(['--headless', '--path', path, '--script', 'res://tests/asset_import_test.gd'], 'godot/game imported asset scenes', { marker: true });
      for (const file of findFeatureTests(join(path, 'tests/features'))) {
        const res = 'res://' + relative(path, file).split(sep).join('/');
        run(['--headless', '--path', path, '--script', res], res, { marker: true });
      }
    }
  }
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { runGodotChecks(); }
  catch (error) { console.error('Godot checks BLOCKED: ' + error.message); process.exitCode = 1; }
}
