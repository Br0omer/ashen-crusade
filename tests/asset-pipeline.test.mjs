import test from 'node:test';
import assert from 'node:assert/strict';
import { assetPaths, classifyAssetPR, parseManifest, inspectGlb, verifyAssetBytes, sha256, assetOwnerDecision } from '../.github/scripts/asset-review-core.mjs';
import { inspectAssetPR } from '../.github/scripts/asset-review.mjs';
import { prepareReviewChunks } from '../.github/scripts/review-core.mjs';
import { createHash } from 'node:crypto';

const branch = 'asset/test-cube-v001';
const p = assetPaths(branch);
const inventory = (...paths) => paths.map(filename => ({ filename, status:'added', patch: 'diff' }));
const pkg = classifyAssetPR(branch, inventory(p.manifest,p.spec,p.runtime,p.import,p.source));
function glb(overrides = {}) {
  const obj = { asset:{version:'2.0'}, buffers:[{byteLength:4}], meshes:[{primitives:[{}]}], ...overrides };
  const raw = Buffer.from(JSON.stringify(obj));
  const json = Buffer.concat([raw,Buffer.alloc((4-raw.length%4)%4,32)]);
  const out = Buffer.alloc(12+8+json.length+8+4);
  out.write('glTF');out.writeUInt32LE(2,4);out.writeUInt32LE(out.length,8);
  out.writeUInt32LE(json.length,12);out.writeUInt32LE(0x4e4f534a,16);json.copy(out,20);
  out.writeUInt32LE(4,20+json.length);out.writeUInt32LE(0x004e4942,24+json.length);
  return out;
}
const source = Buffer.from('BLENDER17-v0530 fake header test, not a real blend');
const importText = Buffer.from('[remap]\nimporter="scene"\ntype="PackedScene"\n[deps]\nsource_file="res://assets/imported/test-cube/v001/model.glb"\n[params]\nimport_script/path=""\ngltf/embedded_image_handling=3\n_subresources={\n}\n');
const makeFile = (role,path,bytes) => ({role,path,bytes:bytes.length,sha256:sha256(bytes)});
function fixture() {
  const runtime = glb();
  const map = new Map([[p.runtime,runtime],[p.import,importText],[p.source,source]]);
  const m = {schema:1,id:p.id,version:p.version,title:'Test fixture',recipe:'Unit test only',
    origin:{kind:'original',author:'Owner',source:'created for test',license:'CC0-1.0',attribution:'None',public_redistribution:true},
    technical:{blender_version:'5.3.0',godot_version:'4.7.2',unit:'meter',gltf_up:'Y',animations:[]},
    files:[makeFile('runtime',p.runtime,runtime),makeFile('import',p.import,importText),makeFile('source',p.source,source)]};
  return {m,map};
}
test('asset PR is isolated, append-only, exactly one version; ordinary text review unaffected',()=>{
  assert.equal(classifyAssetPR('feature/inc-20261210-deadbeef',inventory('godot/game/scripts/player.gd')),null);
  assert.throws(()=>classifyAssetPR('feature/inc-20261210-deadbeef',inventory(p.runtime)),/отдельном asset PR/);
  assert.throws(()=>classifyAssetPR(branch,inventory(p.manifest,p.spec,p.runtime,p.import,'godot/game/scripts/player.gd')),/смешанные PR/);
  assert.throws(()=>classifyAssetPR(branch,inventory(p.manifest,p.spec,p.runtime)),/одна новая/);
  assert.throws(()=>classifyAssetPR(branch,[...inventory(p.manifest,p.spec,p.runtime),{filename:p.import,status:'modified'}]));
  assert.throws(()=>classifyAssetPR(branch,inventory(p.manifest,p.spec,p.runtime,p.import,p.import)));
  assert.throws(()=>assetPaths('asset/../x-v001'));
  assert.throws(()=>assetPaths('asset/test-v000'));
  assert.equal(pkg.hasSource,true);
  assert.doesNotThrow(()=>prepareReviewChunks(pkg.textFiles));
  const missingText = classifyAssetPR(branch,[...inventory(p.manifest,p.spec,p.runtime),{filename:p.import,status:'added'}]);
  assert.throws(()=>prepareReviewChunks(missingText.textFiles),/текстового diff/);
  assert.throws(()=>prepareReviewChunks([{filename:'unrelated.bin',status:'added'}]),/текстового diff/);
  assert.deepEqual(pkg.binaryFiles,[p.runtime,p.source]);
  assert.equal(classifyAssetPR(branch,inventory(p.manifest,p.spec,p.runtime,p.import)).hasSource,false);
});
test('manifest hashes, provenance and GLB metadata are bound to exact bytes',()=>{
  const {m,map}=fixture();
  const parsed=parseManifest(Buffer.from(JSON.stringify(m)),pkg);
  assert.equal(verifyAssetBytes(parsed,pkg,path=>map.get(path)).length,3);
  assert.throws(()=>parseManifest(Buffer.from(JSON.stringify({...m,origin:{...m.origin,public_redistribution:false}})),pkg));
  assert.throws(()=>parseManifest(Buffer.from(JSON.stringify({...m,files:m.files.slice(1)})),pkg));
  const other=Buffer.from(map.get(p.runtime));other[other.length-1]=1;map.set(p.runtime,other);
  assert.throws(()=>verifyAssetBytes(m,pkg,path=>map.get(path)),/SHA256/);
  assert.throws(()=>inspectGlb(Buffer.from('version https://git-lfs.github.com/spec/v1')),/GLB/);
  assert.throws(()=>inspectGlb(glb({buffers:[{byteLength:4,uri:'https://invalid.example/file.bin'}]})),/URI/);
  assert.throws(()=>inspectGlb(glb({images:[{uri:'../texture.png'}]})),/URI/);
  const bad=glb();bad.writeUInt32LE(2,8);assert.throws(()=>inspectGlb(bad));
  assert.deepEqual(inspectGlb(glb({animations:[{name:'idle'}]})).animations,['idle']);
});
test('owner decision must bind full head and base; forged or revoked approvals do not pass',()=>{
  const h='a'.repeat(40),b='b'.repeat(40),owner='Br0omer';
  const comment=(body,login=owner,association='OWNER')=>({body,user:{login,type:'User'},author_association:association});
  const accept=comment('ASSET_ACCEPT '+h+' '+b);
  assert.equal(assetOwnerDecision([accept],owner,h,b),true);
  assert.equal(assetOwnerDecision([accept],owner,'c'.repeat(40),b),false);
  assert.equal(assetOwnerDecision([accept],owner,h,'c'.repeat(40)),false);
  assert.equal(assetOwnerDecision([comment(accept.body,'stranger')],owner,h,b),false);
  assert.equal(assetOwnerDecision([comment(accept.body,owner,'MEMBER')],owner,h,b),false);
  assert.equal(assetOwnerDecision([accept,comment('ASSET_REJECT '+h+' '+b)],owner,h,b),false);
});
test('trusted GitHub verification checks raw blobs, modes, base collisions and owner approval',async()=>{
  const {m,map}=fixture();map.set(p.manifest,Buffer.from(JSON.stringify(m)));map.set(p.spec,Buffer.from('## Цель\nTest\n## Критерии приёмки\nTest\n## Проверки\nTest'));
  const sha=(bytes)=>createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
  const items=[...map].map(([path,bytes])=>({path,mode:'100644',type:'blob',size:bytes.length,sha:sha(bytes)}));
  const pr={number:1,head:{sha:'a'.repeat(40)},base:{sha:'b'.repeat(40)}};
  let approve=true, collision=false, mode='100644', corrupt=false, staleBase=false;
  const github=async path=>{
    if(path.includes('/compare/'))return {status:staleBase?'diverged':'ahead',merge_base_commit:{sha:pr.base.sha}};
    if(path.includes('/git/commits/'))return {tree:{sha:path.endsWith(pr.head.sha)?'head':'base'}};
    if(path.includes('/git/trees/head'))return {tree:items.map(x=>x.path===p.runtime?{...x,mode}:x)};
    if(path.includes('/git/trees/base'))return {tree:collision?[items[0]]:[]};
    if(path.includes('/git/blobs/')) {
      const item=items.find(x=>path.endsWith(x.sha)), bytes=map.get(item.path);
      return {encoding:'base64',size:bytes.length,content:(corrupt&&item.path===p.runtime?Buffer.alloc(bytes.length):bytes).toString('base64')};
    }
    if(path.includes('/comments'))return approve?[{body:'ASSET_ACCEPT '+pr.head.sha+' '+pr.base.sha,user:{login:'Br0omer',type:'User'},author_association:'OWNER'}]:[];
    throw Error(path);
  };
  const args={github,prefix:'/repos/Br0omer/ashen-crusade',owner:'Br0omer',pr,pkg};
  assert.equal((await inspectAssetPR(args)).ownerAccepted,true);
  approve=false;await assert.rejects(inspectAssetPR(args),/ASSET_ACCEPT/);approve=true;
  staleBase=true;await assert.rejects(inspectAssetPR(args),/base main/);staleBase=false;
  collision=true;await assert.rejects(inspectAssetPR(args),/base/);collision=false;
  mode='120000';await assert.rejects(inspectAssetPR(args),/Git mode/);mode='100644';
  corrupt=true;await assert.rejects(inspectAssetPR(args),/Git blob/);
});
