// Trusted, data-only verification for isolated, owner-managed asset PRs.
// Never execute Blender, Godot, shell or code from a PR in the privileged reviewer.
import { createHash } from 'node:crypto';
import { ReviewBlocked } from './review-core.mjs';

export const ASSET_MAX_BYTES = 10 * 1024 * 1024;
const MAX_MANIFEST = 16384;
const MAX_IMPORT = 16384;
const fail = message => { throw new ReviewBlocked('Asset package: ' + message); };
export const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const isObject = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const textField = (x, max = 500) => typeof x === 'string' && x.trim().length > 0 && x.length <= max && !/[\u0000-\u001f]/.test(x) && !/^REPLACE_WITH_/i.test(x.trim());
const governed = p => typeof p === 'string' && (/^art3d\//i.test(p) ||
  /^godot\/game\/assets\/imported\//i.test(p) || /\.(?:blend|glb)(?:\.import)?$/i.test(p));

export function assetPaths(branch) {
  const match = typeof branch === 'string' && /^asset\/([a-z0-9][a-z0-9-]{0,47})-(v[0-9]{3})$/.exec(branch);
  if (!match || match[2] === 'v000' || /[\r\n]/.test(branch)) fail('нужна ветка asset/<id>-v001 (или следующая версия)');
  const [, id, version] = match;
  const dir = id + '/' + version;
  const runtime = 'godot/game/assets/imported/' + dir + '/model.glb';
  return { id, version, runtime, import: runtime + '.import',
    source: 'art3d/source/' + dir + '/source.blend',
    manifest: 'art3d/manifests/' + id + '-' + version + '.json',
    spec: 'docs/increments/asset-' + id + '-' + version + '.md' };
}

export function classifyAssetPR(branch, files) {
  const explicit = typeof branch === 'string' && branch.startsWith('asset/');
  const touches = files.some(f => governed(f.filename) || governed(f.previous_filename));
  if (!explicit && !touches) return null;
  if (!explicit) fail('бинарные ассеты и принятые asset-каталоги допускаются только в отдельном asset PR');
  const p = assetPaths(branch);
  const required = [p.spec, p.manifest, p.runtime, p.import];
  const allowed = new Set([...required, p.source]);
  const names = files.map(f => f.filename);
  if (new Set(names).size !== names.length || files.some(f => f.status !== 'added' ||
      f.previous_filename || !allowed.has(f.filename)) || required.some(x => !names.includes(x)))
    fail('одна новая неизменяемая версия; только manifest, spec, GLB, .import и опциональный BLEND. Запрещены удаления, правки старых версий и смешанные PR');
  return { ...p, hasSource: names.includes(p.source),
    textFiles: files.filter(f => f.filename !== p.runtime && f.filename !== p.source),
    binaryFiles: names.filter(n => n === p.runtime || n === p.source) };
}

function decode(bytes, label) {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
  catch { fail('невалидный UTF-8: ' + label); }
}
export function parseManifest(bytes, p) {
  if (!Buffer.isBuffer(bytes) || !bytes.length || bytes.length > MAX_MANIFEST) fail('неверный размер manifest');
  let m;
  try { m = JSON.parse(decode(bytes, p.manifest)); } catch { fail('manifest не является JSON'); }
  if (!isObject(m) || m.schema !== 1 || m.id !== p.id || m.version !== p.version ||
      !textField(m.title, 120) || !textField(m.recipe, 1500) ||
      !isObject(m.origin) || !['original', 'third_party'].includes(m.origin.kind) ||
      !textField(m.origin.author) || !textField(m.origin.source) ||
      !textField(m.origin.license) || !textField(m.origin.attribution) || m.origin.public_redistribution !== true ||
      !isObject(m.technical) || m.technical.godot_version !== '4.7.2' ||
      !textField(m.technical.blender_version, 50) || m.technical.unit !== 'meter' ||
      m.technical.gltf_up !== 'Y' || !Array.isArray(m.technical.animations) ||
      m.technical.animations.length > 100 || !m.technical.animations.every(s => textField(s, 100)) ||
      new Set(m.technical.animations).size !== m.technical.animations.length ||
      !Array.isArray(m.files)) fail('manifest: не хватает происхождения, лицензии, технических данных или метаданных файлов');
  const expected = new Map([['runtime', p.runtime], ['import', p.import], ...(p.hasSource ? [['source', p.source]] : [])]);
  if (m.files.length !== expected.size) fail('manifest не покрывает все файлы пакета');
  for (const f of m.files) {
    if (!isObject(f) || expected.get(f.role) !== f.path || !expected.has(f.role) ||
        !Number.isSafeInteger(f.bytes) || f.bytes < 1 ||
        f.bytes > (f.role === 'import' ? MAX_IMPORT : ASSET_MAX_BYTES) ||
        typeof f.sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(f.sha256)) fail('неверный файл manifest');
    expected.delete(f.role);
  }
  return m;
}

export function inspectGlb(bytes) {
  if (!Buffer.isBuffer(bytes) || bytes.length < 28 || bytes.length > ASSET_MAX_BYTES ||
      bytes.toString('ascii', 0, 4) !== 'glTF' || bytes.readUInt32LE(4) !== 2 ||
      bytes.readUInt32LE(8) !== bytes.length) fail('GLB: неверный заголовок/размер/версия');
  let offset = 12;
  const chunks = [];
  while (offset < bytes.length) {
    if (offset + 8 > bytes.length) fail('GLB: неполный заголовок чанка');
    const size = bytes.readUInt32LE(offset);
    const type = bytes.readUInt32LE(offset + 4);
    offset += 8;
    if (size % 4 !== 0 || offset + size > bytes.length || chunks.length >= 2) fail('GLB: неверные границы чанков');
    chunks.push({ type, data: bytes.subarray(offset, offset + size) });
    offset += size;
  }
  if (chunks.length !== 2 || chunks[0].type !== 0x4e4f534a || chunks[1].type !== 0x004e4942)
    fail('GLB: необходимы JSON и встроенный BIN');
  let gltf;
  try { gltf = JSON.parse(decode(chunks[0].data, 'GLB JSON')); } catch { fail('GLB: невалидный JSON'); }
  const bin = chunks[1].data;
  if (!isObject(gltf) || gltf.asset?.version !== '2.0' ||
      !Array.isArray(gltf.buffers) || gltf.buffers.length !== 1 ||
      !Number.isSafeInteger(gltf.buffers[0]?.byteLength) || gltf.buffers[0].byteLength < 1 ||
      gltf.buffers[0].byteLength > bin.length || bin.length - gltf.buffers[0].byteLength > 3 ||
      !Array.isArray(gltf.meshes) || !gltf.meshes.length ||
      !gltf.meshes.every(m => Array.isArray(m?.primitives) && m.primitives.length))
    fail('GLB: нет поддерживаемого встроенного буфера/меша');
  const pending = [gltf];
  while (pending.length) {
    const x = pending.pop();
    if (x && typeof x === 'object') {
      if (Object.hasOwn(x, 'uri')) fail('GLB: внешние URI и data URI запрещены, используйте bufferView');
      for (const value of Object.values(x)) if (value && typeof value === 'object') pending.push(value);
    }
  }
  if (gltf.images !== undefined && (!Array.isArray(gltf.images) || !gltf.images.every(i =>
    Number.isSafeInteger(i?.bufferView) && i.bufferView >= 0 && i.bufferView < (gltf.bufferViews?.length ?? 0) &&
    ['image/png','image/jpeg'].includes(i.mimeType)))) fail('GLB: только встроенные PNG/JPEG');
  const animations = gltf.animations === undefined ? [] : gltf.animations;
  if (!Array.isArray(animations) || !animations.every(a => textField(a?.name, 100))) fail('GLB: именуйте все анимации');
  const names = animations.map(a => a.name);
  if (new Set(names).size !== names.length) fail('GLB: дубли имён анимаций');
  return { meshes: gltf.meshes.length, skins: Array.isArray(gltf.skins) ? gltf.skins.length : 0,
    images: gltf.images?.length ?? 0, animations: names.sort() };
}

export function verifyImport(bytes, path) {
  const s = decode(bytes, path);
  // Only default scene import with embedded textures and no import scripts or custom subresources.
  if (s.length > MAX_IMPORT || /[\\\u0000]/.test(s)) fail('.import: неподдерживаемый формат');
  const single = (key, value) => {
    const lines = s.split(/\r?\n/).filter(l => l.trimStart().startsWith(key + '='));
    if (lines.length !== 1 || lines[0].trim() !== key + '=' + value) fail('.import: ожидается ' + key + '=' + value);
  };
  single('importer', '"scene"');
  single('type', '"PackedScene"');
  single('source_file', JSON.stringify('res://' + path.replace(/^godot\/game\//, '').replace(/\.import$/, '')));
  single('import_script/path', '""');
  single('gltf/embedded_image_handling', '3');
  if (!/^\s*_subresources=\{\s*\}\s*$/m.test(s) || (s.match(/^\s*_subresources=/gm) || []).length !== 1)
    fail('.import: custom subresources запрещены');
  const permittedSource = 'res://' + path.replace(/^godot\/game\//, '').replace(/\.import$/, '');
  const remap = /^res:\/\/\.godot\/imported\/model\.glb-[0-9a-f]{32}\.scn$/;
  for (const uri of s.match(/res:\/\/[^"\s,\]]+/g) || []) {
    if (uri !== permittedSource && !remap.test(uri)) fail('.import: посторонний ресурс ' + uri.slice(0, 100));
  }
  for (const line of s.split(/\r?\n/)) {
    if (/^\s*[^=]*(?:script|plugin)[^=]*=/i.test(line) && line.trim() !== 'import_script/path=""' &&
        !/^\s*[^=]+=""\s*$/.test(line)) fail('.import: скрипты/плагины запрещены');
  }
  return true;
}

export function verifyAssetBytes(m, p, read) {
  const evidence = [];
  for (const f of m.files) {
    const bytes = read(f.path);
    if (!Buffer.isBuffer(bytes) || bytes.length !== f.bytes || sha256(bytes) !== f.sha256)
      fail('размер или SHA256 не совпадает: ' + f.path);
    if (f.role === 'runtime') {
      const stats = inspectGlb(bytes);
      if (JSON.stringify(stats.animations) !== JSON.stringify([...m.technical.animations].sort())) fail('имена анимаций не совпадают');
      evidence.push({ ...f, ...stats });
    } else if (f.role === 'source') {
      // Uncompressed Blender file; magic is only a sanity check, not parsing or validation.
      if (bytes.length < 17 || bytes.toString('ascii', 0, 7) !== 'BLENDER')
        fail('BLEND: сохраните исходник без сжатия, не используйте LFS pointer');
      evidence.push({ ...f, checked: 'hash + Blender magic only; visual owner review required' });
    } else {
      verifyImport(bytes, p.import);
      evidence.push({ ...f, checked: 'hash + bounded import settings' });
    }
  }
  return evidence;
}

export function assetOwnerDecision(comments, owner, head, base) {
  if (!/^[0-9a-f]{40}$/.test(head || '') || !/^[0-9a-f]{40}$/.test(base || '') || typeof owner !== 'string') return false;
  const relevant = comments.filter(c => c.user?.login === owner && c.user?.type === 'User' &&
    c.author_association === 'OWNER' && typeof c.body === 'string')
    .filter(c => c.body.trim() === 'ASSET_ACCEPT ' + head + ' ' + base ||
      c.body.trim() === 'ASSET_REJECT ' + head + ' ' + base);
  return relevant.at(-1)?.body.trim() === 'ASSET_ACCEPT ' + head + ' ' + base;
}
