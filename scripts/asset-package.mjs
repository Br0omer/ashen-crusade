#!/usr/bin/env node
// Owner-only tool. Reads prepared local files; never changes Git, assets, or settings.
// Run from repository root, not from an AI agent's unrestricted shell.
import { readFileSync, lstatSync, realpathSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assetPaths, parseManifest, verifyAssetBytes, sha256, ASSET_MAX_BYTES } from '../.github/scripts/asset-review-core.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
function readLocal(path, limit) {
  const full = join(root, path);
  const info = lstatSync(full);
  if (!info.isFile() || info.isSymbolicLink() || info.size < 1 || info.size > limit ||
      (info.mode & 0o111) !== 0 || realpathSync(full) !== resolve(full)) throw Error('Invalid local file: ' + path);
  return readFileSync(full);
}
function main() {
  const [action, branch, metadataFile, ...extra] = process.argv.slice(2);
  if (extra.length || !['manifest','verify'].includes(action) || !branch ||
      (action === 'manifest' ? !metadataFile : !!metadataFile))
    throw Error('Usage: node scripts/asset-package.mjs manifest asset/<id>-v001 /tmp/metadata.json | verify asset/<id>-v001');
  const paths = assetPaths(branch);
  let manifest;
  if (action === 'manifest') {
    // Metadata must be supplied by owner, not inferred or fabricated by the script.
    const stat = lstatSync(metadataFile);
    if (!stat.isFile() || stat.isSymbolicLink() || stat.size > 16384) throw Error('Invalid metadata file');
    const meta = JSON.parse(readFileSync(metadataFile, 'utf8'));
    if (typeof meta.has_source !== 'boolean') throw Error('Set has_source to true or false');
    const p = { ...paths, hasSource: meta.has_source };
    const entries = [['runtime',p.runtime], ['import',p.import], ...(p.hasSource ? [['source',p.source]] : [])];
    const fs = entries.map(([role,path]) => {
      const bytes = readLocal(path, role === 'import' ? 16384 : ASSET_MAX_BYTES);
      return { role,path,bytes:bytes.length,sha256:sha256(bytes) };
    });
    manifest = {schema:1,id:p.id,version:p.version,title:meta.title,recipe:meta.recipe,
      origin:meta.origin,technical:meta.technical,files:fs};
    const bytes = Buffer.from(JSON.stringify(manifest,null,2)+'\n');
    parseManifest(bytes,p);
    verifyAssetBytes(manifest,p,path=>readLocal(path,path===p.import?16384:ASSET_MAX_BYTES));
    process.stdout.write(bytes);
  } else {
    const bytes = readLocal(paths.manifest,16384);
    const raw = JSON.parse(bytes.toString('utf8'));
    const p = {...paths,hasSource:Array.isArray(raw.files) && raw.files.some(x=>x.role==='source')};
    manifest = parseManifest(bytes,p);
    const evidence = verifyAssetBytes(manifest,p,path=>readLocal(path,path===p.import?16384:ASSET_MAX_BYTES));
    console.log(JSON.stringify({result:'PASS',limitations:'Byte and structure checks only; owner review and CI required',files:evidence},null,2));
  }
}
try {
  if (realpathSync(process.cwd()) !== realpathSync(root)) throw Error('Run from repository root');
  main();
} catch (error) {
  console.error('Asset package BLOCKED: '+error.message);
  process.exitCode = 1;
}
