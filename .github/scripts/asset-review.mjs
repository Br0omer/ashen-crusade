import { createHash } from 'node:crypto';
import { ASSET_MAX_BYTES, parseManifest, verifyAssetBytes, assetOwnerDecision } from './asset-review-core.mjs';
import { ReviewBlocked } from './review-core.mjs';

export async function inspectAssetPR({ github, prefix, owner, pr, pkg }) {
  // Read immutable trees and blobs through GitHub API. Never checkout or run PR code here.
  const treeFor = async sha => {
    const commit = await github(prefix + '/git/commits/' + sha);
    const data = await github(prefix + '/git/trees/' + commit.tree.sha + '?recursive=1');
    if (data.truncated || !Array.isArray(data.tree)) throw new ReviewBlocked('Asset package: неполное Git tree');
    return new Map(data.tree.map(x => [x.path, x]));
  };
  if (!pkg || !/^[0-9a-f]{40}$/.test(pr.head.sha) || !/^[0-9a-f]{40}$/.test(pr.base.sha))
    throw new ReviewBlocked('Asset package: недействительные head/base или inventory');
  const comparison = await github(prefix + '/compare/' + pr.base.sha + '...' + pr.head.sha);
  if (comparison.status !== 'ahead' || comparison.merge_base_commit?.sha !== pr.base.sha)
    throw new ReviewBlocked('Asset package: рабочая ветка должна включать текущий base main. Обновите её и повторите CI/приёмку.');
  const [headTree, baseTree] = await Promise.all([treeFor(pr.head.sha), treeFor(pr.base.sha)]);
  const paths = [pkg.manifest, pkg.spec, pkg.runtime, pkg.import, ...(pkg.hasSource ? [pkg.source] : [])];
  const blobs = new Map();
  for (const path of paths) {
    if (baseTree.has(path)) throw new ReviewBlocked('Asset package: версия уже существует в base: ' + path);
    const item = headTree.get(path);
    const limit = [pkg.manifest,pkg.spec,pkg.import].includes(path) ? 16384 : ASSET_MAX_BYTES;
    if (!item || item.mode !== '100644' || item.type !== 'blob' || !Number.isSafeInteger(item.size) ||
        item.size < 1 || item.size > limit || !/^[0-9a-f]{40}$/.test(item.sha))
      throw new ReviewBlocked('Asset package: неверный Git mode/размер/путь: ' + path);
    const blob = await github(prefix + '/git/blobs/' + item.sha);
    if (blob.encoding !== 'base64' || typeof blob.content !== 'string' || blob.size !== item.size ||
        blob.content.length > Math.ceil(item.size / 3) * 4 + Math.ceil(item.size / 40) + 32)
      throw new ReviewBlocked('Asset package: нет полного Git blob: ' + path);
    const bytes = Buffer.from(blob.content.replace(/\s/g, ''), 'base64');
    const gitHash = createHash('sha1').update('blob ' + bytes.length + '\0').update(bytes).digest('hex');
    if (bytes.length !== item.size || gitHash !== item.sha) throw new ReviewBlocked('Asset package: Git blob не совпадает: ' + path);
    blobs.set(path, bytes);
  }
  const manifest = parseManifest(blobs.get(pkg.manifest), pkg);
  const evidence = verifyAssetBytes(manifest, pkg, path => blobs.get(path));
  const comments = [];
  for (let page = 1; page <= 3; page++) {
    const batch = await github(prefix + '/issues/' + pr.number + '/comments?per_page=100&page=' + page);
    if (!Array.isArray(batch)) throw new ReviewBlocked('Asset package: комментарии недоступны');
    comments.push(...batch);
    if (batch.length < 100) break;
    if (page === 3) throw new ReviewBlocked('Asset package: неполный список комментариев владельца');
  }
  const accepted = assetOwnerDecision(comments, owner, pr.head.sha, pr.base.sha);
  if (!accepted) throw new ReviewBlocked('Asset package: байты, manifest и базовые форматы проверены. Требуется визуальная/лицензионная приёмка владельца на Mac и личный комментарий ASSET_ACCEPT ' + pr.head.sha + ' ' + pr.base.sha + '; затем повторный OpenRouter AI review. Бинарная геометрия LLM не проверяется.');
  return { manifestPath: pkg.manifest, head: pr.head.sha, base: pr.base.sha,
    ownerAccepted: true, files: evidence,
    limitations: 'SHA256, GLB header/JSON and import settings only. Blender magic only. No visual or licensing judgement by AI; owner approved exact head and base.' };
}
