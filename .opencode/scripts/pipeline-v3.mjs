import { lstatSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// This is the automatic text-only increment boundary, not a sandbox.
// Infrastructure, historical builds and binary assets require an owner PR.
const INC = /^feature\/inc-\d{8}-[0-9a-f]{8}$/;
const SEG = '[A-Za-z0-9][A-Za-z0-9_-]*';
const directory = '(?:' + SEG + '/)*';
const rules = [
  new RegExp('^godot/game/scenes/' + directory + SEG + '\\.tscn$'),
  new RegExp('^godot/game/scripts/' + directory + SEG + '\\.gd(?:\\.uid)?$'),
  new RegExp('^godot/game/assets/' + directory + SEG + '\\.(?:tres|gdshader|gdshader\\.uid)$'),
  new RegExp('^godot/game/tests/features/' + directory + SEG + '_test\\.gd(?:\\.uid)?$'),
];
const privateName = /secret|token|password|credential/i;

export function assertV3Branch(name) {
  if (typeof name !== 'string' || /[\r\n]/.test(name) || !INC.test(name))
    throw new Error('Pipeline V3: нужна новая feature/inc-YYYYMMDD-XXXXXXXX от main.');
  return name;
}

export function v3SpecPath(name) {
  return 'docs/increments/' + assertV3Branch(name).replace('/', '-') + '.md';
}

export function checkIncrementFiles(name, paths, { requireSpec = false } = {}) {
  const spec = v3SpecPath(name);
  if (!Array.isArray(paths) || !paths.length) throw new Error('Нет изменений для инкремента.');
  const blocked = paths.filter(p => typeof p !== 'string' ||
    /[\x00-\x20\x7f]/.test(p) || /^godot\/game\/assets\/imported\//i.test(p) || privateName.test(p) || !(p === spec || p === 'godot/game/project.godot' ||
      rules.some(r => r.test(p))));
  if (blocked.length) throw new Error('Pipeline V3: защищённые пути или бинарные ассеты: ' + blocked.join(', '));
  if (requireSpec && !paths.includes(spec)) throw new Error('Нет спецификации текущего инкремента: ' + spec);
  return paths;
}

// Reject links and special files before Git staging and before executing checks.
// Missing leaf/parent is permitted for a deletion, not for a spec read.
export function checkWorktreeFiles(root, paths) {
  for (const file of paths) {
    const parts = file.split('/');
    let current = root;
    for (let i = 0; i < parts.length; i++) {
      current = join(current, parts[i]);
      let stat;
      try { stat = lstatSync(current); }
      catch (e) { if (e.code === 'ENOENT') break; throw e; }
      if (stat.isSymbolicLink() || (i < parts.length - 1 ? !stat.isDirectory() : !stat.isFile() || (stat.mode & 0o111) !== 0))
        throw new Error('Pipeline V3: недопустимый тип файла: ' + file);
    }
  }
}

export function checkIndexModes(raw) {
  for (const entry of raw.split('\0').filter(Boolean)) {
    if (!/^100644 [0-9a-f]+ 0\t/.test(entry))
      throw new Error('Pipeline V3: недопустимый Git mode или конфликт индекса: ' + entry.slice(0, 100));
  }
}

export function requireV3Spec(root, branch) {
  const path = v3SpecPath(branch);
  checkWorktreeFiles(root, [path]);
  const text = readFileSync(join(root, path), 'utf8').trim();
  if (text.length < 160 || text.length > 8000 || !['Цель','Критерии приёмки','Проверки'].every(h => text.split(/\r?\n/).some(l => l.trim() === '## ' + h)))
    throw new Error('Нет действующей спецификации V3: ' + path);
  return text;
}
