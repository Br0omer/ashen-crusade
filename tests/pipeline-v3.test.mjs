import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, mkdirSync, writeFileSync, symlinkSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { assertV3Branch, checkIncrementFiles, checkWorktreeFiles, checkIndexModes, v3SpecPath } from '../.opencode/scripts/pipeline-v3.mjs';
import { verifyGodotResult, findFeatureTests } from '../.opencode/scripts/godot-check.mjs';

const branch = 'feature/inc-20261208-deadbeef';
const spec = v3SpecPath(branch);
test('V3 accepts only the current feature spec and Godot text source paths', () => {
  const valid = [spec, 'godot/game/project.godot', 'godot/game/scenes/player/main.tscn',
    'godot/game/scripts/player.gd', 'godot/game/scripts/player.gd.uid',
    'godot/game/assets/material.tres', 'godot/game/assets/fx.gdshader',
    'godot/game/tests/features/move_test.gd', 'godot/game/tests/features/move_test.gd.uid'];
  assert.deepEqual(checkIncrementFiles(branch, valid, { requireSpec: true }), valid);
  for (const name of ['main','feature/old','test/arch062-swap-fire','chore/pipeline-v3-godot','feature/inc-20261208-ABCDEF00'])
    assert.throws(() => assertV3Branch(name));
  for (const path of ['AGENTS.md','.opencode/agents/developer.md','.github/workflows/ci.yml',
    'docs/roadmap.md','docs/increments/feature-other.md','tests/arch062-contract.cjs',
    'arch062/js/gameplay.js','prototypes/combat-integration/js/gameplay.js',
    'godot/smoke/main.tscn','godot/game/.gitignore','godot/game/.godot/cache',
    'godot/game/assets/model.glb','godot/game/assets/model.blend','godot/game/assets/tex.png',
    'godot/game/scripts/secret.gd','godot/game/scripts/../project.godot',
    'godot/game/scripts/.hidden.gd','godot/game/scripts/link/../../main.gd',
    'godot/game/tests/features/helper.gd','godot/game/scripts/bad.gd\n','godot/game/scripts/unknown.js'])
    assert.throws(() => checkIncrementFiles(branch, [spec,path]), /защищённые пути/, path);
  assert.throws(() => checkIncrementFiles(branch, [valid[1]], { requireSpec: true }), /спецификации/);
});
test('guard rejects symlinks, directories as leaf, nonregular and executable Git modes', () => {
  const root = mkdtempSync(join(tmpdir(), 'ashen-v3-'));
  try {
    mkdirSync(join(root, 'godot/game/scripts'), { recursive: true });
    writeFileSync(join(root, 'godot/game/scripts/player.gd'), 'extends Node\n');
    assert.doesNotThrow(() => checkWorktreeFiles(root,['godot/game/scripts/player.gd','godot/game/scripts/deleted.gd']));
    symlinkSync(join(root,'godot/game/scripts/player.gd'),join(root,'godot/game/scripts/link.gd'));
    assert.throws(() => checkWorktreeFiles(root,['godot/game/scripts/link.gd']), /тип файла/);
    symlinkSync(join(root,'godot/game/scripts'),join(root,'godot/game/scripts/escape'));
    assert.throws(() => checkWorktreeFiles(root,['godot/game/scripts/escape/player.gd']));
    mkdirSync(join(root,'godot/game/scripts/dir.gd'));
    assert.throws(() => checkWorktreeFiles(root,['godot/game/scripts/dir.gd']));
    assert.doesNotThrow(() => checkIndexModes('100644 abcd 0\tfile.gd\0'));
    for (const entry of ['100755 abcd 0\tfile.gd','120000 abcd 0\tfile.gd','160000 abcd 0\tfile.gd','100644 abcd 2\tfile.gd'])
      assert.throws(() => checkIndexModes(entry+'\0'));
  } finally { rmSync(root,{recursive:true,force:true}); }
});
const root = new URL('../', import.meta.url);
const rules = name => [...readFileSync(new URL('.opencode/agents/'+name+'.md',root),'utf8')
  .match(/^---\n([\s\S]*?)\n---/)[1].matchAll(/  - action: ([^\n]+)\n    resource: ([^\n]+)\n    effect: ([^\n]+)/g)]
  .map(([,action,resource,effect])=>({action:action.replaceAll('"',''),resource:resource.replaceAll('"',''),effect}));
const matches = (pattern,value) => { const escape = s => [...s].map(c => '\\^$.*+?()[]{}|'.includes(c) ? '\\'+c : c).join(''); return new RegExp('^'+pattern.split('*').map(escape).join('.*')+'
const effective = (items,action,resource='*') => items.filter(x=>matches(x.action,action)&&matches(x.resource,resource)).at(-1)?.effect;
test('custom roles are default-deny and only named MCP actions can be approved',()=>{
  const names=['architect','developer','artist-3d','game-designer','git-operator'];
  for(const name of names){
    const r=rules(name);
    assert.deepEqual(r[0],{action:'*',resource:'*',effect:'deny'});
    for(const action of ['execute','generate_image','generate_video','other_mcp','opencode_read_mcp_resource'])
      assert.equal(effective(r,action),'deny',name+' '+action);
    assert.equal(effective(r,'shell','python3 arbitrary.py'),'deny',name);
    assert.equal(effective(r,'shell','git push origin main'),'deny',name);
    assert.equal(effective(r,'edit','AGENTS.md'),'deny',name);
    assert.equal(effective(r,'edit','godot/smoke/main.tscn'),'deny',name);
    assert.equal(effective(r,'godot_create_scene'),'deny',name);
    assert.equal(effective(r,'godot_add_node'),'deny',name);
    assert.equal(effective(r,'blender_execute_blender_code'),name==='artist-3d'?'ask':'deny',name);
    assert.equal(effective(r,'godot_run_project'),name==='developer'?'ask':'deny',name);
    assert.equal(effective(r,'blender_get_scene_info'),name==='artist-3d'?'ask':'deny',name);
    assert.equal(effective(r,'edit','godot/game/scenes/main.tscn'),name==='developer'?'allow':'deny',name);
    assert.equal(effective(r,'edit','godot/game/assets/model.glb'),'deny',name);
    assert.equal(effective(r,'read','/Users/test/.config/opencode/chapi.key'),'deny',name);
  }
  assert.equal(effective(rules('architect'),'subagent','artist-3d'),'allow');
  assert.equal(effective(rules('artist-3d'),'subagent','developer'),'deny');
  const config=JSON.parse(readFileSync(new URL('opencode.jsonc',root),'utf8'));
  assert.ok(config.policies.some(x=>x.action==='experimental.permission.save'&&x.effect==='deny'));
});
test('Godot result is blocked on exit errors, engine errors, leaks, timeout and missing test marker',()=>{
  const good={status:0,stdout:'Godot Engine\nASHEN_TEST_PASS\n',stderr:''};
  assert.doesNotThrow(()=>verifyGodotResult(good,'test',{marker:true}));
  for(const result of [{...good,status:1},{...good,status:null,error:new Error('timeout')},
    {...good,stderr:'SCRIPT ERROR: bad'},{...good,stderr:'ERROR: Failed to load scene'},
    {...good,stderr:'ERROR: 1 RID allocations of type X were leaked at exit.'},
    {...good,stdout:'no marker'}])
    assert.throws(()=>verifyGodotResult(result,'test',{marker:true}));
  assert.doesNotThrow(()=>verifyGodotResult({status:0,stdout:'Godot Engine',stderr:''},'smoke'));
});
test('Godot discovers deterministic feature tests and rejects symlinks',()=>{
  const dir=mkdtempSync(join(tmpdir(),'ashen-tests-'));
  try{
    mkdirSync(join(dir,'nested'));
    writeFileSync(join(dir,'b_test.gd'),'');
    writeFileSync(join(dir,'nested','a_test.gd'),'');
    writeFileSync(join(dir,'ignore.gd.uid'),'');
    assert.deepEqual(findFeatureTests(dir),[join(dir,'b_test.gd'),join(dir,'nested','a_test.gd')]);
    symlinkSync(join(dir,'b_test.gd'),join(dir,'link_test.gd'));
    assert.throws(()=>findFeatureTests(dir),/Symlink/);
  }finally{rmSync(dir,{recursive:true,force:true});}
});
).test(value); };
const effective = (items,action,resource='*') => items.filter(x=>matches(x.action,action)&&matches(x.resource,resource)).at(-1)?.effect;
test('custom roles are default-deny and only named MCP actions can be approved',()=>{
  const names=['architect','developer','artist-3d','game-designer','git-operator'];
  for(const name of names){
    const r=rules(name);
    assert.deepEqual(r[0],{action:'*',resource:'*',effect:'deny'});
    for(const action of ['execute','generate_image','generate_video','other_mcp','opencode_read_mcp_resource'])
      assert.equal(effective(r,action),'deny',name+' '+action);
    assert.equal(effective(r,'shell','python3 arbitrary.py'),'deny',name);
    assert.equal(effective(r,'shell','git push origin main'),'deny',name);
    assert.equal(effective(r,'edit','AGENTS.md'),'deny',name);
    assert.equal(effective(r,'edit','godot/smoke/main.tscn'),'deny',name);
    assert.equal(effective(r,'godot_create_scene'),'deny',name);
    assert.equal(effective(r,'godot_add_node'),'deny',name);
    assert.equal(effective(r,'blender_execute_blender_code'),name==='artist-3d'?'ask':'deny',name);
    assert.equal(effective(r,'godot_run_project'),name==='developer'?'ask':'deny',name);
    assert.equal(effective(r,'blender_get_scene_info'),name==='artist-3d'?'ask':'deny',name);
    assert.equal(effective(r,'edit','godot/game/scenes/main.tscn'),name==='developer'?'allow':'deny',name);
    assert.equal(effective(r,'edit','godot/game/assets/model.glb'),'deny',name);
    assert.equal(effective(r,'read','/Users/test/.config/opencode/chapi.key'),'deny',name);
  }
  assert.equal(effective(rules('architect'),'subagent','artist-3d'),'allow');
  assert.equal(effective(rules('artist-3d'),'subagent','developer'),'deny');
  const config=JSON.parse(readFileSync(new URL('opencode.jsonc',root),'utf8'));
  assert.ok(config.policies.some(x=>x.action==='experimental.permission.save'&&x.effect==='deny'));
});
test('Godot result is blocked on exit errors, engine errors, leaks, timeout and missing test marker',()=>{
  const good={status:0,stdout:'Godot Engine\nASHEN_TEST_PASS\n',stderr:''};
  assert.doesNotThrow(()=>verifyGodotResult(good,'test',{marker:true}));
  for(const result of [{...good,status:1},{...good,status:null,error:new Error('timeout')},
    {...good,stderr:'SCRIPT ERROR: bad'},{...good,stderr:'ERROR: Failed to load scene'},
    {...good,stderr:'ERROR: 1 RID allocations of type X were leaked at exit.'},
    {...good,stdout:'no marker'}])
    assert.throws(()=>verifyGodotResult(result,'test',{marker:true}));
  assert.doesNotThrow(()=>verifyGodotResult({status:0,stdout:'Godot Engine',stderr:''},'smoke'));
});
test('Godot discovers deterministic feature tests and rejects symlinks',()=>{
  const dir=mkdtempSync(join(tmpdir(),'ashen-tests-'));
  try{
    mkdirSync(join(dir,'nested'));
    writeFileSync(join(dir,'b_test.gd'),'');
    writeFileSync(join(dir,'nested','a_test.gd'),'');
    writeFileSync(join(dir,'ignore.gd.uid'),'');
    assert.deepEqual(findFeatureTests(dir),[join(dir,'b_test.gd'),join(dir,'nested','a_test.gd')]);
    symlinkSync(join(dir,'b_test.gd'),join(dir,'link_test.gd'));
    assert.throws(()=>findFeatureTests(dir),/Symlink/);
  }finally{rmSync(dir,{recursive:true,force:true});}
});
