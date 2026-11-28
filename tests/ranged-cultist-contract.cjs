/* node tests/ranged-cultist-contract.cjs
 * RANGED-CULTIST contract (prototypes/ranged-cultist/). All numbers under test are PROTOTYPE HYPOTHESES, not final balance:
 * the tests pin the implemented behaviour and the invariants, the owner decides the values.
 * The page scripts run in an isolated Node VM together with the unchanged arch062/js scripts. Only the browser environment
 * (DOM stubs, getGamepads, Image/canvas stubs) is simulated; real input() / update(dt) / render() are used.
 * Not a sandbox for untrusted code: it executes this repository's own scripts. No real browser, no pixels.
 * Called from tests/arch062-contract.cjs (and so from dev-flow.mjs check). */
'use strict';
const assert=require('node:assert/strict'),crypto=require('node:crypto'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const REPO=path.resolve(__dirname,'..'),PROTO=path.join(REPO,'prototypes/ranged-cultist'),A062=path.join(REPO,'arch062');
const DT=.016;
const BTN={A:0,B:1,X:2,Y:3,LB:4,RB:5,RT:7,VIEW:8,MENU:9};
const read=file=>fs.readFileSync(file,'utf8').replace(/\r\n/g,'\n');
const near=(a,b,eps,msg)=>assert.ok(Math.abs(a-b)<=eps,`${msg}: ${a} vs ${b} (±${eps})`);
const M=require(path.join(PROTO,'js/ranged-cultist.js'));
const C=M.CONFIG;

/* ---------- static: files, page contract, references, shared arch062 files unchanged ---------- */
const SHARED_SHA256={
  'arch062/style.css':'53d1cc6c7cf19eed1036ec18d7b14ccbfec9883f98000ad5e2768252f9fcc61c',
  'arch062/index.html':'2ff614932c38ed507571662d842e477416435791bda4107514253cf9c5a1c32a',
  'arch062/build.json':'d484dd7eeab4a421b30b4ea095434a128f1bec53dea55cbca69fce58af820f11',
  'arch062/js/core.js':'9c2bd92e9a4b2216bed91f81ee9cc0e09081043a3daa135ae819c3e234e94528',
  'arch062/js/input.js':'6a44f93670779a8487fa45674984d2d80dce74ed4971b2a34454894258e570f9',
  'arch062/js/projection.js':'214e3710dfd7d333c40a8e8fc4f5311f0e726251810fcaa4f4512059960efb88',
  'arch062/js/composite-definition.js':'14dd9c2a9f374605933a7f44df8c86f3ed7f04877e36fe4d46386d8fa248ac69',
  'arch062/js/composite-visual.js':'b7c3817aeec6c42e84d4707f5c84eb0caf0a5eab39d33f6c83e1a740d91eaadd',
  'arch062/js/diagnostics.js':'5e478368c20d5f06152afac8e2d2f2535ff09a9540fa70fbcc0a421e35903434',
  'arch062/js/boot.js':'62a08800965ce874eb1582d00155eff38fa4b5f36a3b3e0610de590547278c82',
  'arch062/js/gameplay.js':'9330b51ae05aab6aac1f8dcb99e332c7e3b7a2a55a453132fc2b2657dc39ec9a',
  'arch062/js/state.js':'19c71179a48dffb0cc9b11ada79c908a8460dc6331d47d3fefdd48574f6d3995',
  'arch062/js/render.js':'9844af8c174162d7d6720ab90fdb3f440a79f0cd00cdf0cd2101d84c56c2c823',
  'arch062/js/character-bridge.js':'0b0246844026f1c83ebd182aa86bd2d9337d434b45020d93c0c83bc20972a078',
  'arch062/assets/hero-approved.webp':'1b838d29c12ef3f42269e62922ddd61c1ad1e461cad98bd38a067071913cbb75',
  'arch062/assets/rifle-long-addon.svg':'613e3367b5e7238db244f26397a27a6d151294aef66af32611ae1b894ed3c1e8',
  'arch062/assets/cultist-sprites.svg':'bd296bebd4ea9334885ee3162b5cee979e7b3b50768e54010f2baad43241e0db',
  'arch062/assets/brute-sprites.svg':'6497cddf2a5acdd2e1a4d9f9072ba3a4ff4b10ea057f03e8f4e79f50315187cd'
};
const PROTO_FILES=['build.json','index.html','js/asset-paths.js','js/character-bridge.js','js/gameplay.js','js/ranged-cultist.js','js/render.js','js/state.js','js/version.js'];
const PAGE_SCRIPTS=['js/version.js','../../arch062/js/core.js','../../arch062/js/input.js','../../arch062/js/projection.js','../../arch062/js/composite-definition.js','../../arch062/js/composite-visual.js','js/asset-paths.js','js/ranged-cultist.js','js/state.js','js/gameplay.js','js/render.js','js/character-bridge.js','../../arch062/js/diagnostics.js','../../arch062/js/boot.js'];
function listFiles(dir,base=dir){return fs.readdirSync(dir,{withFileTypes:true}).flatMap(d=>d.isDirectory()?listFiles(path.join(dir,d.name),base):[path.relative(base,path.join(dir,d.name)).split(path.sep).join('/')]);}
function pageScripts(){return [...read(path.join(PROTO,'index.html')).matchAll(/<script[^>]*\ssrc="([^"]+)"/g)].map(m=>m[1]);}
function sha256(file){const buf=fs.readFileSync(file);const data=/\.webp$/.test(file)?buf:Buffer.from(buf.toString('utf8').replace(/\r\n/g,'\n'),'utf8');return crypto.createHash('sha256').update(data).digest('hex');}

function staticChecks(){
  assert.deepEqual(listFiles(PROTO).sort(),PROTO_FILES,'prototype files: copies only of state/gameplay/render/character-bridge, nothing else shared');
  const html=read(path.join(PROTO,'index.html'));
  for(const id of ['c','start','play','play-sandbox','hero-preview','asset-status','build-info','proto-note','diagnostics','swap-weapon','weapon-name','tip'])
    assert.match(html,new RegExp('\\bid="'+id+'"'),'#'+id+' (CI smoke / UI contract)');
  assert.match(html,/<button id="play"[^>]*\bdisabled\b/,'#play starts disabled until the hero is loaded');
  assert.match(html,/<button id="play-sandbox"[^>]*\bdisabled\b/);
  assert.deepEqual(pageScripts(),PAGE_SCRIPTS,'script order');
  const refs=[...html.matchAll(/\s(?:src|href)="([^"]+)"/g)].map(m=>m[1]);
  for(const ref of refs){
    assert.ok(!/^(?:[a-z]+:)?\/\//i.test(ref)&&!ref.startsWith('/'),'absolute reference: '+ref);
    for(const prefix of ['/ashen-crusade','','/other/site/root']){
      const url=new URL(ref,`https://host.test${prefix}/prototypes/ranged-cultist/index.html`);
      assert.ok(url.pathname.startsWith(prefix+'/'),`reference escapes the site prefix ${prefix}: ${ref}`);
      assert.ok(fs.existsSync(path.join(REPO,decodeURIComponent(url.pathname.slice(prefix.length+1)))),`${ref} missing under prefix "${prefix}"`);
    }
  }
  assert.ok(refs.includes('../../arch062/style.css'));
  for(const f of PROTO_FILES)assert.ok(!/ashen-crusade/i.test(read(path.join(PROTO,f))),'hard-coded site prefix in '+f);
  /* "prototype, numbers are hypotheses" memo: page, code, docs */
  const body=html.replace(/<style[\s\S]*?<\/style>|<script[\s\S]*?<\/script>/g,'');
  assert.match(body,/id="proto-note"[^>]*>[^<]*ПРОТОТИП[^<]*гипотезы[^<]*не финальный баланс/);
  assert.match(body,/class="proto-warning"[^>]*>[\s\S]*?гипотезы[\s\S]*?не финальный баланс[\s\S]*?не финальный арт/);
  assert.match(read(path.join(PROTO,'js/ranged-cultist.js')),/ГИПОТЕЗЫ ПРОТОТИПА, НЕ ФИНАЛЬНЫЙ БАЛАНС/);
  assert.match(C.notice,/ПРОТОТИП: числа — гипотезы/);
  const doc=read(path.join(REPO,'docs/ranged-cultist.md'));
  assert.match(doc,/Все числа — гипотезы прототипа/);assert.match(doc,/не финальный баланс/);
  /* build metadata */
  const build=JSON.parse(read(path.join(PROTO,'build.json'))),ref062=JSON.parse(read(path.join(A062,'build.json')));
  const info={textContent:''},ctx=vm.createContext({document:{getElementById:()=>info,title:''}});
  vm.runInContext(read(path.join(PROTO,'js/version.js'))+';globalThis.B=GAME_BUILD;',ctx);
  assert.deepEqual(JSON.parse(JSON.stringify(ctx.B)),build,'version.js and build.json agree');
  assert.equal(build.status,'prototype');assert.match(build.version,/ranged-cultist/);assert.notEqual(build.version,ref062.version);
  assert.equal(build.baseline,'arch062/');assert.match(build.baseCommit,/^[0-9a-f]{40}$/);
  assert.match(info.textContent,/ПРОТОТИП/);
  /* ARCH-06.2 files used by the prototype (and the originals the copies derive from) are byte-identical to the recorded ones */
  for(const [file,hash] of Object.entries(SHARED_SHA256))assert.equal(sha256(path.join(REPO,file)),hash,file+' changed: the accepted ARCH-06.2 must stay untouched');
  console.log('PASS: ranged-cultist static: file set, page ids (CI smoke), relative references under 3 prefixes, prototype memo, build metadata, 18 arch062 files unchanged (SHA-256).');
}

/* ---------- copies equal ARCH-06.2 except the declared replacements ---------- */
const norm=s=>s.replace(/\/\*[\s\S]*?\*\//g,'').replace(/\s+/g,'');
const stripAdded=s=>s.replace(/\/\/@@ADDED-BEGIN[\s\S]*?\/\/@@ADDED-END/g,'');
function applyOnce(text,[from,to],label){
  assert.equal(text.split(from).length,2,`replacement must match exactly once in arch062: ${label}`);
  return text.replace(from,()=>to);
}
function firstDiff(a,b){let i=0;while(i<a.length&&i<b.length&&a[i]===b[i])i++;return `at ${i}: expected …${a.slice(Math.max(0,i-60),i+80)}… got …${b.slice(Math.max(0,i-60),i+80)}…`;}
const GAMEPLAY_REPLACEMENTS=[
  ['enemy shooter config',["'#aa694c']:[45,","'#aa694c']:type==='shooter'?[RangedCultist.CONFIG.hp,RangedCultist.CONFIG.approachSpeed,RangedCultist.CONFIG.radius,'#5f8fb8']:[45,"]],
  ['enemy returns object, init shooter',["enemies.push({x:p.x+Math.cos(a)*r,y:p.y+Math.sin(a)*r,hp:cfg[0],max:cfg[0],speed:cfg[1],r:cfg[2],col:cfg[3],type,attack:0})}","const e={x:p.x+Math.cos(a)*r,y:p.y+Math.sin(a)*r,hp:cfg[0],max:cfg[0],speed:cfg[1],r:cfg[2],col:cfg[3],type,attack:0};enemies.push(e);if(type==='shooter')RangedCultist.init(e);return e}"]],
  ['sandbox tick after weapon swap',["if(k.swapWeapon)cycleEquippedWeapon();t+=dt;","if(k.swapWeapon)cycleEquippedWeapon();sandboxTick();t+=dt;"]],
  ['melee interrupts shooter',["Math.cos(Math.atan2(e.y-p.y,e.x-p.x)-p.angle)>.15)damage(e,60+level*3);","Math.cos(Math.atan2(e.y-p.y,e.x-p.x)-p.angle)>.15){damage(e,60+level*3);interruptShooter(e)}"]],
  ['ability interrupts shooter',["if(hit(p,e,240))damage(e,85+level*5);","if(hit(p,e,240)){damage(e,85+level*5);interruptShooter(e)}"]],
  ['spawn type',["enemy(Math.random()<Math.min(.28,t/200)?'brute':'grunt')","enemy(pickSpawnType())"]],
  ['no wave spawn in sandbox',["spawn-=dt;if(spawn<=0&&enemies.length<85){enemy(","spawn-=dt;if(!sandboxMode&&spawn<=0&&enemies.length<85){enemy("]],
  ['no boss in sandbox',["if(t>100&&!boss){","if(!sandboxMode&&t>100&&!boss){"]],
  ['shooter branch',["if(e.type==='grunt'){","if(e.type==='shooter'){updateShooter(e,dt)}else if(e.type==='grunt'){"]],
  ['enemy projectiles step',["enemies=enemies.filter(e=>e.hp>0);for(let d of drops)","enemies=enemies.filter(e=>e.hp>0);updateEnemyShots(dt);for(let d of drops)"]]
];
const RENDER_REPLACEMENTS=[
  ['cultist sheet path',["cultistSheet.src='assets/cultist-sprites.svg?v=060'","cultistSheet.src=arch062Asset('assets/cultist-sprites.svg?v=060')"]],
  ['brute sheet path',["bruteSheet.src='assets/brute-sprites.svg?v=071'","bruteSheet.src=arch062Asset('assets/brute-sprites.svg?v=071')"]],
  ['shooter sprite',["function cultistSprite(q,e){if(e.type==='boss'){","function cultistSprite(q,e){if(e.type==='shooter'){shooterSprite(q,e);return}if(e.type==='boss'){"]],
  ['ground marks layer',["x.fillRect(q.x-2,q.y-2,4,4)}}let objects=[];","x.fillRect(q.x-2,q.y-2,4,4)}}drawEnemyGroundMarks();let objects=[];"]],
  ['airborne projectiles',["x.arc(q.x,q.y-(s.elevationPx??12),4,0,7);x.fill()}for(let a of particles)","x.arc(q.x,q.y-(s.elevationPx??12),4,0,7);x.fill()}drawEnemyShots();for(let a of particles)"]],
  ['prototype HUD',["characterVisual.getStatus(),18,H-48);if(paused){","characterVisual.getStatus(),18,H-48);drawPrototypeHud();if(paused){"]]
];
function expectedFrom(file,replacements){let text=read(file);for(const [label,pair] of replacements)text=applyOnce(text,pair,label);return norm(text);}
function copyChecks(){
  for(const [name,replacements] of [['gameplay.js',GAMEPLAY_REPLACEMENTS],['render.js',RENDER_REPLACEMENTS]]){
    const expected=expectedFrom(path.join(A062,'js',name),replacements);
    const actualSource=read(path.join(PROTO,'js',name));
    assert.equal((actualSource.match(/\/\/@@ADDED-BEGIN/g)||[]).length,1);assert.equal((actualSource.match(/\/\/@@ADDED-END/g)||[]).length,1);
    const actual=norm(stripAdded(actualSource));
    assert.ok(actual===expected,name+' differs from arch062 beyond the declared replacements '+firstDiff(expected,actual));
    const tampered=norm(stripAdded(actualSource.replace(/p\.hp-=7;/,'p.hp-=8;').replace(/x\.fillStyle='#ffcc72'/,"x.fillStyle='#ffcc73'")));
    assert.ok(tampered!==expected,'the comparison must notice a changed number or colour');
  }
  /* declared state.js and bridge differences: only these */
  const state=read(path.join(PROTO,'js/state.js')),state062=read(path.join(A062,'js/state.js'));
  assert.match(state062,/const p=\{x:0,y:0,vx:0,vy:0,weaponId:'rifle-default',hp:100,max:100,ammo:0,angle:0,fire:0,melee:0,dash:0,ability:0,heal:3,inv:0,speed:215\}/);
  assert.ok(norm(state).includes(norm("const p={x:0,y:0,vx:0,vy:0,weaponId:'rifle-default',hp:100,max:100,ammo:0,angle:0,fire:0,melee:0,dash:0,ability:0,heal:3,inv:0,speed:215};")),'hero state fields as in ARCH-06.2');
  assert.ok(norm(state).includes(norm("Object.assign(p,{x:0,y:0,vx:0,vy:0,hp:100,max:100,fire:0,melee:0,dash:0,ability:0,heal:3,inv:0,speed:215});")),'hero reset as in ARCH-06.2');
  const bridge=read(path.join(PROTO,'js/character-bridge.js')),bridge062=read(path.join(A062,'js/character-bridge.js'));
  for(const piece of ["action:p.fire>.10 ? 'shoot' : p.melee>0 ? 'melee' : p.ability>8.8 ? 'ability' : 'aim'","muzzleFlash:p.fire>.10, hurtFlash:p.inv>0 && Math.floor(t*18)%2===0","locomotion:moving ? (p.dash>.65 ? 'dash' : 'moving') : 'idle'"]){
    assert.ok(bridge.includes(piece)&&bridge062.includes(piece),'pose mapping as in ARCH-06.2: '+piece);
  }
  console.log('PASS: ranged-cultist copies: rand/hit/burst/enemy/damage/input/update and render equal ARCH-06.2 apart from '+(GAMEPLAY_REPLACEMENTS.length+RENDER_REPLACEMENTS.length)+' declared replacements; hero state/pose mapping unchanged.');
}

/* ---------- environment stubs (graphics readiness only) ---------- */
function webpSize(buf){
  assert.equal(buf.toString('latin1',0,4),'RIFF');assert.equal(buf.toString('latin1',8,12),'WEBP');
  const kind=buf.toString('latin1',12,16);
  if(kind==='VP8X')return {w:1+buf.readUIntLE(24,3),h:1+buf.readUIntLE(27,3)};
  if(kind==='VP8 ')return {w:buf.readUInt16LE(26)&0x3fff,h:buf.readUInt16LE(28)&0x3fff};
  if(kind==='VP8L'){const b=buf.readUInt32LE(21);return {w:(b&0x3fff)+1,h:((b>>14)&0x3fff)+1};}
  throw new Error('unknown WebP chunk '+kind);
}
function assetSize(file){
  const data=fs.readFileSync(file);
  if(file.endsWith('.webp'))return webpSize(data);
  const tag=data.toString('utf8').match(/<svg\b[^>]*>/);assert.ok(tag,'svg root element');
  const attr=name=>{const m=tag[0].match(new RegExp('\\s'+name+'="(\\d+(?:\\.\\d+)?)(?:px)?"'));assert.ok(m,'svg root lacks '+name);return Number(m[1]);};
  return {w:attr('width'),h:attr('height')};
}
function stub2d(){
  const img=(w,h)=>({data:new Uint8ClampedArray(w*h*4),width:w,height:h});
  return {drawImage(){},clearRect(){},putImageData(){},setTransform(){},getImageData:(x,y,w,h)=>img(w,h),createImageData:(w,h)=>img(w,h)};
}
function stubElement(){
  return {style:{},textContent:'',disabled:false,hidden:false,onclick:null,src:'',width:0,height:0,dataset:{},
    addEventListener(){},getContext:()=>stub2d(),toDataURL:()=>'data:image/png;base64,'};
}
/* A recording 2D context for the main canvas: every method call is logged with the style values in force at that moment. */
function recorder(){
  const calls=[],store={fillStyle:'#000',strokeStyle:'#000',lineWidth:1,globalAlpha:1},stack=[];
  const ctx=new Proxy(store,{
    get(target,key){
      if(typeof key==='symbol')return undefined;
      if(key in target)return target[key];
      if(key==='save')return ()=>{stack.push({fillStyle:target.fillStyle,strokeStyle:target.strokeStyle,lineWidth:target.lineWidth,globalAlpha:target.globalAlpha});};
      if(key==='restore')return ()=>{Object.assign(target,stack.pop()||{});};
      return (...args)=>{calls.push({op:key,args,fillStyle:target.fillStyle,strokeStyle:target.strokeStyle,lineWidth:target.lineWidth,alpha:target.globalAlpha});};
    },
    set(target,key,value){target[key]=value;return true;}
  });
  return {ctx,calls};
}
/* kind 'proto': exactly the scripts of the prototype page. kind 'arch062': the accepted build, for tick-by-tick comparison. */
async function createGame({kind='proto',aim={x:1,y:0},seed=20261129,width=1280,height=800}={}){
  const gamepad={axes:[0,0,aim.x,aim.y],buttons:Array.from({length:16},()=>({pressed:false}))};
  const rec=recorder(),elements=new Map(),imageRequests=[];
  const baseDir=kind==='proto'?PROTO:A062;
  const getElementById=id=>{
    if(!elements.has(id)){const el=stubElement();if(id==='c')el.getContext=()=>rec.ctx;elements.set(id,el);}
    return elements.get(id);
  };
  class FakeImage{
    set src(value){
      this._src=value;const crossOriginAtSrc=this.crossOrigin===undefined?null:this.crossOrigin;
      Promise.resolve().then(()=>{
        const file=path.resolve(baseDir,String(value).split('?')[0]);
        assert.ok(file.startsWith(REPO+path.sep),'image outside the repository: '+value);
        imageRequests.push({src:value,file:path.relative(REPO,file),crossOriginAtSrc});
        if(!fs.existsSync(file)){this.onerror&&this.onerror(new Error('404 '+value));return;}
        const size=assetSize(file);this.naturalWidth=size.w;this.naturalHeight=size.h;this.complete=true;
        this.onload&&this.onload();
      });
    }
    get src(){return this._src;}
  }
  const sandbox={console,Image:FakeImage,innerWidth:width,innerHeight:height,devicePixelRatio:1,performance:{now:()=>0},
    addEventListener(){},requestAnimationFrame(){},navigator:{getGamepads:()=>[gamepad]},
    document:{getElementById,querySelector:()=>stubElement(),createElement:()=>stubElement()}};
  const context=vm.createContext(sandbox);
  vm.runInContext(`(()=>{let a=${seed|0};Math.random=function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}})()`,context);
  const files=kind==='proto'?pageScripts().map(src=>path.resolve(PROTO,src))
    :['core.js','input.js','projection.js','composite-definition.js','composite-visual.js','state.js','gameplay.js','character-bridge.js'].map(f=>path.join(A062,'js',f));
  for(const file of files){assert.ok(file.startsWith(REPO+path.sep));vm.runInContext(read(file),context,{filename:path.relative(REPO,file)});}
  const ev=code=>vm.runInContext(code,context);
  await ev('characterVisual.load()');
  for(let i=0;i<5;i++)await Promise.resolve();
  assert.equal(ev('characterVisual.getStatus()'),'ready',kind+': graphics must be ready');
  if(kind==='proto'){
    assert.equal(getElementById('play').disabled,false,'#play enabled after the hero is loaded');
    assert.equal(getElementById('play-sandbox').disabled,false,'#play-sandbox enabled after the hero is loaded');
    assert.match(getElementById('asset-status').textContent,/загружен/,'CI smoke waits for "загружен"');
  }
  ev('spawn=1e9');
  const g={context,ev,gamepad,rec,elements,imageRequests,kind,
    json:code=>JSON.parse(ev(`JSON.stringify(${code})`)),
    set(button,value){gamepad.buttons[button].pressed=value;},
    update(dt=DT,n=1){for(let i=0;i<n;i++)ev(`update(${dt})`);},
    press(button,dt=DT){gamepad.buttons[button].pressed=true;ev(`update(${dt})`);gamepad.buttons[button].pressed=false;},
    clear(){
      ev(`enemies=[];shots=[];particles=[];drops=[];paused=false;spawn=1e9;t=0;level=1;exp=0;boss=false;${kind==='proto'?'enemyShots=[];sandboxMode=false;':''}
        Object.assign(p,{x:0,y:0,vx:0,vy:0,hp:100,max:100,fire:0,melee:0,dash:0,ability:0,heal:3,inv:0,speed:215,weaponId:'rifle-default'});prepareCharacterPose();`);
    },
    shooter(x,y,patch={}){return ev(`(()=>{const e=spawnAt('shooter',${x},${y});Object.assign(e,${JSON.stringify(patch)});return enemies.indexOf(e)})()`);},
    muzzle(){ev('prepareCharacterPose()');return g.json('characterVisual.getSocket("muzzle")');},
    until(cond,max=600){let n=0;while(!g.json(cond)){if(n++>=max)assert.fail('condition not reached: '+cond);g.update();}return n;}
  };
  return g;
}

/* ---------- pure model ---------- */
function pure(x,y,patch={}){return Object.assign(M.init({x,y,hp:32,max:32,r:12,speed:80},{delay:0}),patch);}
const at=(hx,hy,extra={})=>({hx,hy,visible:true,projectiles:0,...extra});
function allFinite(o,label){
  for(const [k,v] of Object.entries(o)){
    if(typeof v==='number')assert.ok(Number.isFinite(v),`${label}.${k} is ${v}`);
    else if(v&&typeof v==='object')allFinite(v,label+'.'+k);
  }
}

function modelStates(){
  assert.equal(Object.isFrozen(C),true);assert.equal(Object.isFrozen(M),true);
  /* hypotheses from the approved prototype design */
  assert.ok(C.hp>=30&&C.hp<=35);assert.ok(C.projectileDamage>=10&&C.projectileDamage<=12);
  assert.equal(C.windup,.95);assert.equal(C.lockTime,.35);near(C.windup-C.lockTime,.6,1e-12,'aim phase');assert.equal(C.cycle,2.8);
  assert.equal(C.projectileSpeed,280);assert.equal(C.rangeMin,200);assert.equal(C.rangeMax,340);assert.equal(C.retreatEnter,170);assert.equal(C.retreatExit,220);
  assert.ok(C.maxShooters>=4&&C.maxShooters<=6);
  const s=pure(250,0);
  assert.equal(s.state,'idle');
  let out=M.step(s,at(0,0),.016);
  assert.equal(out.event,'windup');assert.equal(s.state,'windup');assert.equal(s.phase,'aim');near(s.windupLeft,.95,1e-12,'windup');near(s.cycleLeft,2.8,1e-12,'cycle');
  assert.equal(out.fired,null);
  /* aim follows the hero in the aim phase */
  M.step(s,at(0,100),.01);near(s.aim,Math.atan2(100,-250),1e-12,'aim follows');
  M.step(s,at(0,-80),.01);near(s.aim,Math.atan2(-80,-250),1e-12,'aim follows again');assert.equal(s.lockedAim,null);
  /* lock: the angle is frozen; the hero's later position is irrelevant */
  let guard=0;while(s.phase==='aim'&&guard++<200)M.step(s,at(0,-80),.01);
  assert.equal(s.phase,'lock');assert.ok(s.windupLeft<=C.lockTime&&s.windupLeft>C.lockTime-.011,'lock starts at windupLeft<=0.35: '+s.windupLeft);
  const L=s.lockedAim;assert.equal(L,s.aim);near(L,Math.atan2(-80,-250),1e-12,'locked on the hero');
  for(const hero of [[0,300],[500,500],[-1000,-3],[250,0]]){M.step(s,at(hero[0],hero[1]),.01);assert.equal(s.lockedAim,L,'frozen');assert.equal(s.aim,L);}
  /* exactly one projectile, at the end of the windup */
  let fired=[],ticks=0;
  while(s.state==='windup'&&ticks++<500){const o=M.step(s,at(0,300),.01);if(o.fired)fired.push(o.fired);}
  assert.equal(fired.length,1,'exactly one projectile');assert.equal(s.shotsFired,1);assert.equal(s.state,'recover');assert.equal(s.phase,null);
  const q=fired[0];
  near(Math.hypot(q.vx,q.vy),280,1e-9,'speed');near(Math.atan2(q.vy,q.vx),L,1e-9,'direction = locked angle');
  near(q.x,s.x+Math.cos(L)*C.muzzleReach,1e-9,'muzzle x');near(q.y,s.y+Math.sin(L)*C.muzzleReach,1e-9,'muzzle y');
  assert.equal(q.damage,C.projectileDamage);assert.equal(q.elevationPx,C.projectileElevationPx);assert.equal(q.life,C.projectileLife);
  near(s.recoverLeft,C.recover,1e-12,'recover');assert.equal(s.lockedAim,null);
  /* recover blocks movement and attack, then idle */
  const x0=s.x;let t=0,ready=null;
  while(t<1&&ready===null){const o=M.step(s,at(0,0),.01);t+=.01;if(o.event==='ready')ready=t;assert.equal(o.fired,null);if(ready===null)assert.equal(s.x,x0,'no movement in recover');}
  assert.ok(ready!==null,'recover ends');near(ready,C.recover,.011,'recover duration');assert.equal(s.state,'idle');
  assert.equal(s.x,x0,'a holding shooter in the band does not move');
  console.log('PASS: ranged-cultist model: states idle->windup(aim->lock)->fire->recover->idle, aim follows then freezes, one projectile with the locked angle.');
}

function modelCycleTiming(){
  const s=pure(250,0);let t=0,starts=[],fires=[],locks=[];
  while(t<6.0){const o=M.step(s,at(0,0),.01);t=+(t+.01).toFixed(2);if(o.event==='windup')starts.push(t);if(o.event==='lock')locks.push(t);if(o.fired)fires.push(t);}
  assert.equal(fires.length,2);assert.equal(starts.length,3);
  near(starts[1]-starts[0],2.8,.015,'cycle');near(locks[0]-starts[0],.6,.015,'aim duration');near(fires[0]-starts[0],.95,.015,'windup duration');
  console.log('PASS: ranged-cultist model: windup .95 s (aim .60 + lock .35), cycle 2.8 s start-to-start.');
}

function modelLongDt(){
  let s=pure(250,0,{state:'windup',phase:'aim',windupLeft:.05,aim:Math.PI,cycleLeft:2.8}),out=M.step(s,at(0,0),5);
  assert.ok(out.fired,'a long frame at the end of the windup (crossing lock and fire at once) still fires');assert.equal(s.shotsFired,1);assert.equal(s.state,'recover');
  near(Math.atan2(out.fired.vy,out.fired.vx),Math.PI,1e-9,'shot along the aim of that call');
  out=M.step(s,at(0,0),5);assert.equal(out.fired,null,'no second shot in the next call');assert.equal(s.shotsFired,1);assert.equal(s.state,'recover','maxStep keeps recover running');
  /* idle with a ready cycle: a long frame only starts the windup, never fires */
  s=pure(250,0);out=M.step(s,at(0,0),5);assert.equal(out.fired,null);assert.equal(s.state,'windup');near(s.windupLeft,.95,1e-12,'windup not advanced by the starting call');
  /* 100 huge frames = 10 simulated seconds (maxStep): never more than one shot per call and a plausible total */
  s=pure(250,0);let total=0,perCallMax=0;
  for(let i=0;i<100;i++){const o=M.step(s,at(0,0),5);const n=o.fired?1:0;total+=n;perCallMax=Math.max(perCallMax,n);}
  assert.equal(perCallMax,1);assert.ok(total>=3&&total<=4,'shots in 10 simulated seconds: '+total);
  for(const bad of [NaN,Infinity,-1,0,undefined,null]){s=pure(250,0);const before=JSON.stringify(s);M.step(s,at(0,0),bad);assert.equal(JSON.stringify(s),before,'invalid dt '+bad+' changes nothing');}
  console.log('PASS: ranged-cultist model: long dt gives at most one shot per call, maxStep bounds simulated time, invalid dt is ignored.');
}

function modelInterruptAndDeath(){
  for(const phase of ['aim','lock']){
    const s=pure(250,0);M.step(s,at(0,0),.01);
    let guard=0;while(s.phase!==phase&&guard++<200)M.step(s,at(0,0),.01);
    assert.equal(s.phase,phase);
    assert.equal(M.interrupt(s),true);assert.equal(s.state,'recover');assert.equal(s.phase,null);near(s.recoverLeft,C.interruptRecover,1e-12,'interrupt recover');
    assert.equal(s.lockedAim,null);assert.equal(s.interrupts,1);assert.equal(M.interrupt(s),false,'not in windup any more');
    let fired=0;for(let i=0;i<120;i++)if(M.step(s,at(0,0),.01).fired)fired++;
    assert.equal(fired,0,'interrupted windup never produces a shot ('+phase+')');
  }
  const idle=pure(250,0);assert.equal(M.interrupt(idle),false);assert.equal(idle.state,'idle');
  const rec=pure(250,0,{state:'recover',recoverLeft:.3});assert.equal(M.interrupt(rec),false);near(rec.recoverLeft,.3,1e-12,'recover untouched');
  /* the cycle is not reset by an interrupt: the next windup starts about cycle seconds after the interrupted one began */
  const s=pure(250,0);let t=0,starts=[];
  while(t<3.2){const o=M.step(s,at(0,0),.01);t=+(t+.01).toFixed(2);if(o.event==='windup')starts.push(t);if(t===.2)M.interrupt(s);}
  assert.equal(starts.length,2);near(starts[1]-starts[0],2.8,.02,'cycle after an interrupt');
  /* no posthumous shot: dead at any moment of the windup */
  for(const left of [.9,.6,.3,.01,-1]){
    const d=pure(250,0,{state:'windup',phase:'lock',lockedAim:Math.PI,aim:Math.PI,windupLeft:left,hp:0});
    const o=M.step(d,at(0,0),.2);assert.equal(o.fired,null);assert.equal(d.shotsFired,0);assert.equal(d.windupLeft,left,'a dead shooter is inert');
  }
  const neg=pure(250,0,{state:'windup',phase:'lock',lockedAim:Math.PI,aim:Math.PI,windupLeft:.01,hp:-5});assert.equal(M.step(neg,at(0,0),.2).fired,null);
  assert.equal(M.interrupt(pure(250,0,{state:'windup',phase:'aim',hp:0})),false);
  console.log('PASS: ranged-cultist model: interrupt in aim and lock -> recover without a shot, only during windup, cycle kept; a dead shooter never fires.');
}

function modelDistanceZeroAndNaN(){
  for(const d of [0,1e-12,1e-9]){
    const s=pure(5,5);let max=0;
    for(let i=0;i<500;i++){const o=M.step(s,at(5+d,5),.016);allFinite(s,'shooter d='+d);if(o.fired){allFinite(o.fired,'projectile d='+d);max++;}}
    assert.ok(max>=1,'shot fired at d='+d);
  }
  const s=pure(5,5);M.step(s,at(5,5),.016);assert.equal(s.state,'windup','windup starts at d=0');assert.equal(s.aim,0,'aim falls back to the previous facing');
  const r=pure(5,5,{cycleLeft:99});M.step(r,at(5,5),.016);assert.equal(r.moveMode,'retreat');assert.ok(Number.isFinite(r.x)&&Number.isFinite(r.y));
  const n=pure(5,5);
  for(const bad of [{hx:NaN,hy:0},{hx:0,hy:Infinity},{hx:undefined,hy:3}]){M.step(n,{...bad,visible:true,projectiles:0},.016);allFinite(n,'NaN ctx');assert.equal(n.state,'idle');assert.equal(n.x,5);assert.equal(n.y,5);}
  const hits=M.stepProjectiles([{x:0,y:0,vx:0,vy:0,r:6,life:1,damage:11}],{x:0,y:0,inv:0},.016);
  assert.equal(hits.hits.length,1,'a standing projectile on the hero (zero length segment) hits without NaN');
  console.log('PASS: ranged-cultist model: d≈0 and non-finite hero position never produce NaN; direction falls back to the last facing.');
}

function modelHysteresis(){
  const run=(d0,steps,dt=.05,patch={})=>{const s=pure(d0,0,{cycleLeft:999,...patch});const trace=[];for(let i=0;i<steps;i++){M.step(s,at(0,0),dt);trace.push({d:s.x,mode:s.moveMode});}return {s,trace};};
  /* retreat from 160: continues through 170..220 and stops at >=220 */
  let {s,trace}=run(160,60);
  const inBand=trace.filter(p=>p.d>170&&p.d<220);assert.ok(inBand.length>5);assert.ok(inBand.every(p=>p.mode==='retreat'),'retreat continues inside 170..220');
  assert.ok(s.x>=220&&s.x<220+C.retreatSpeed*.05+1e-9,'stops at 220: '+s.x);assert.equal(s.moveMode,'hold');
  const stopped=s.x;for(let i=0;i<40;i++)M.step(s,at(0,0),.05);assert.equal(s.x,stopped,'no further movement at 220');
  /* from rest at 190 or 200 nothing happens (retreat starts only below 170) */
  ({s,trace}=run(190,40));assert.equal(s.x,190);assert.ok(trace.every(p=>p.mode==='hold'));
  ({s,trace}=run(200,40));assert.equal(s.x,200);
  ({s}=run(170,10));assert.equal(s.x,170,'exactly 170 is not below the threshold');
  ({s}=run(169.9,1));assert.equal(s.moveMode,'retreat');assert.ok(s.x>169.9);
  /* retreat ends at exactly >=220, not before */
  s=pure(219,0,{cycleLeft:999,moveMode:'retreat'});M.step(s,at(0,0),.05);assert.equal(s.moveMode,'retreat');
  s=pure(220,0,{cycleLeft:999,moveMode:'retreat'});M.step(s,at(0,0),.05);assert.equal(s.moveMode,'hold');assert.equal(s.x,220);
  /* approach from far: speed 80, stops at 340, comes again when the hero steps away */
  ({s,trace}=run(500,100));
  near(s.x,340,1e-6,'approach stops at the range edge');assert.equal(s.moveMode,'hold');
  assert.ok(Math.abs((trace[1].d-trace[0].d)+C.approachSpeed*.05)<1e-9,'approach speed 80');
  M.step(s,at(0,0),.05);const keep=s.x;for(let i=0;i<20;i++)M.step(s,at(0,0),.05);assert.equal(s.x,keep);
  M.step(s,at(-5,0),.05);assert.equal(s.moveMode,'approach');assert.ok(s.x<keep);
  /* retreat is slower than approach, both far below the hero's speed 215 */
  assert.ok(C.retreatSpeed<C.approachSpeed&&C.approachSpeed<215);
  console.log('PASS: ranged-cultist model: approach to 340, hold on 170..340 from rest, retreat below 170 until 220 (hysteresis), speeds 80/55.');
}

function modelVisibilityAndLimits(){
  /* offscreen: no windup start, a windup finishing offscreen is cancelled without a projectile */
  let s=pure(250,0);for(let i=0;i<300;i++)M.step(s,at(0,0,{visible:false}),.01);
  assert.equal(s.state,'idle');assert.equal(s.shotsFired,0);
  for(const v of [undefined,null,0,'yes'])M.step(s,at(0,0,{visible:v}),.01),assert.equal(s.state,'idle','only visible===true allows a windup: '+v);
  M.step(s,at(0,0),.01);assert.equal(s.state,'windup');
  let fired=0;for(let i=0;i<100;i++)if(M.step(s,at(0,0,{visible:false}),.01).fired)fired++;
  assert.equal(fired,0);assert.equal(s.cancelled,1);assert.equal(s.shotsFired,0);assert.equal(s.state,'recover');
  assert.equal(M.isVisible(640,400,1280,800),true);assert.equal(M.isVisible(10,400,1280,800),false);assert.equal(M.isVisible(1270,400,1280,800),false);
  assert.equal(M.isVisible(640,40,1280,800),false,'body is above the root');assert.equal(M.isVisible(640,790,1280,800),false);assert.equal(M.isVisible(NaN,400,1280,800),false);
  /* too far: no windup beyond the range edge */
  s=pure(341,0);for(let i=0;i<10;i++)M.step(s,at(0,0),.01);assert.ok(s.x<341);
  /* projectile cap: no windup start, and a windup finishing at the cap is cancelled */
  s=pure(250,0);M.step(s,at(0,0,{projectiles:C.maxProjectiles}),.01);assert.equal(s.state,'idle');
  M.step(s,at(0,0,{projectiles:C.maxProjectiles-1}),.01);assert.equal(s.state,'windup');
  let f=0;for(let i=0;i<200;i++)if(M.step(s,at(0,0,{projectiles:C.maxProjectiles}),.01).fired)f++;
  assert.equal(f,0);assert.equal(s.cancelled,1);
  console.log('PASS: ranged-cultist model: offscreen shooter never shoots (start and finish), range edge and projectile cap respected.');
}

function modelProjectiles(){
  const shot=(x,y,angle,extra={})=>({x,y,vx:Math.cos(angle)*280,vy:Math.sin(angle)*280,r:C.projectileRadius,life:C.projectileLife,damage:11,age:0,...extra});
  const hero=(x=0,y=0,inv=0)=>({x,y,inv});
  /* hit / no hit at the exact radius r+16 = 22 */
  let r=M.stepProjectiles([shot(100,0,Math.PI)],hero(),.4);assert.equal(r.hits.length,1);assert.equal(r.list.length,0,'a hit consumes the projectile');assert.equal(r.hits[0].damage,11);
  r=M.stepProjectiles([shot(100,21.5,Math.PI)],hero(),.4);assert.equal(r.hits.length,1,'inside the radius');
  r=M.stepProjectiles([shot(100,22.5,Math.PI)],hero(),.4);assert.equal(r.hits.length,0,'outside the radius');assert.equal(r.list.length,1);
  /* a hero standing off the frozen line is missed for good; the projectile leaves and is cleaned up */
  let list=[shot(100,60,Math.PI)],damage=0;
  for(let i=0;i<400;i++){r=M.stepProjectiles(list,hero(),.016);list=r.list;damage+=r.hits.length;}
  assert.equal(damage,0);assert.equal(list.length,0,'projectile cleaned up after its life/distance');
  /* no tunnelling for a long frame; the range is bounded by the projectile life */
  r=M.stepProjectiles([shot(500,0,Math.PI)],hero(),2);assert.equal(r.hits.length,1,'swept segment hits at dt=2');
  r=M.stepProjectiles([shot(1000,0,Math.PI,{life:.5})],hero(),5);assert.equal(r.hits.length,0,'range limited by life: 140 units only');assert.equal(r.list.length,0);
  /* i-frames: dash / recent hit let the projectile pass through, it keeps flying */
  r=M.stepProjectiles([shot(30,0,Math.PI)],hero(0,0,.35),.2);assert.equal(r.hits.length,0);assert.equal(r.list.length,1);
  r=M.stepProjectiles([shot(30,0,Math.PI),shot(30,0,Math.PI)],hero(),.2);assert.equal(r.hits.length,1,'a hit grants invulnerability to the next projectile in the same tick');assert.equal(r.list.length,1);
  /* cleanup: expired, too far away, non-finite or invalid are removed; the input list is not required to be preserved */
  r=M.stepProjectiles([shot(500,500,0,{life:.01}),shot(1700,0,0),shot(NaN,0,0),shot(10,0,0,{life:0}),shot(200,300,0)],hero(),.02);
  assert.equal(r.list.length,1);assert.equal(r.list[0].y,300);
  assert.equal(M.stepProjectiles([],hero(),.1).list.length,0);
  const frozen=[shot(300,0,Math.PI)];const a=M.stepProjectiles(frozen,hero(0,200),NaN);assert.equal(a.list.length,1);assert.equal(frozen[0].x,300,'invalid dt does not move projectiles');
  console.log('PASS: ranged-cultist model: hit/miss at radius 22, swept collision, i-frames pass-through, cleanup of expired/far/invalid projectiles.');
}

/* ---------- real game (VM): combat through input() / update(dt) ---------- */
async function gameFullCycle(){
  const g=await createGame();g.clear();g.shooter(250,0,{cycleLeft:0});
  const events=[],fireTicks=[];let prevKey='',shots=0,sawProjectile=null;
  for(let n=1;n<=400;n++){
    g.update();
    const e=g.json('({s:enemies[0].state,ph:enemies[0].phase,f:enemies[0].shotsFired,hp:p.hp,shots:enemyShots.length})');
    const key=e.s+'/'+e.ph;if(key!==prevKey){events.push({key,n});prevKey=key;}
    if(e.f>shots){fireTicks.push(n);shots=e.f;sawProjectile=g.json('enemyShots[0]');}
  }
  assert.deepEqual(events.slice(0,5).map(e=>e.key),['windup/aim','windup/lock','recover/null','idle/null','windup/aim']);
  assert.equal(events[0].n,1);
  near((events[1].n-1)*DT,.6,.03,'aim phase');near((events[2].n-1)*DT,.95,.03,'windup');near((events[3].n-events[2].n)*DT,.45,.03,'recover');near((events[4].n-events[0].n)*DT,2.8,.03,'cycle');
  assert.equal(fireTicks.length,2,'two cycles = two shots');assert.equal(fireTicks[0],events[2].n);
  near(Math.hypot(sawProjectile.vx,sawProjectile.vy),280,1e-6,'projectile speed');assert.equal(sawProjectile.damage,11);assert.equal(sawProjectile.elevationPx,30);
  assert.ok(sawProjectile.vx<0&&Math.abs(sawProjectile.vy)<1e-9,'aimed at the stationary hero');
  assert.equal(g.json('p.hp'),100-2*C.projectileDamage,'a standing hero is hit by both projectiles');
  console.log('PASS: ranged-cultist game: real update(): states and times (aim .6 / windup .95 / recover .45 / cycle 2.8), one projectile per cycle, speed 280, hit on a standing hero.');
}

async function gameFrozenAimAndMiss(){
  const g=await createGame();g.clear();g.shooter(250,0,{cycleLeft:0});
  g.update(DT,11);
  g.ev('p.y=100');g.update();
  near(g.json('enemies[0].aim'),Math.atan2(100,-250),1e-12,'aim follows the hero in the aim phase');
  g.until("enemies[0].phase==='lock'");
  const L=g.json('enemies[0].lockedAim'),e0=g.json('enemies[0]');
  near(L,Math.atan2(g.json('p.y')-e0.y,g.json('p.x')-e0.x),1e-12,'locked on the hero position at the lock moment');
  g.ev('p.x=40;p.y=-150');g.update(DT,5);
  assert.equal(g.json('enemies[0].lockedAim'),L,'frozen aim ignores the hero');assert.equal(g.json('enemies[0].aim'),L);
  g.until("enemies[0].shotsFired===1");
  const q=g.json('enemyShots[0]');near(Math.atan2(q.vy,q.vx),L,1e-9,'projectile flies along the frozen angle');
  let minD=1e9;
  for(let i=0;i<150;i++){g.update();for(const s of g.json('enemyShots'))minD=Math.min(minD,Math.hypot(s.x-40,s.y+150));}
  assert.equal(g.json('p.hp'),100,'hero that left the frozen line is not hit');assert.ok(minD>60,'min distance '+minD);
  /* real stick input: the hero walks away after the lock */
  const m=await createGame();m.clear();m.shooter(250,0,{cycleLeft:0});
  m.until("enemies[0].phase==='lock'");m.gamepad.axes[0]=0;m.gamepad.axes[1]=1;
  m.until("enemies[0].shotsFired===1");m.update(DT,100);
  assert.equal(m.json('p.hp'),100,'LS movement after the lock dodges the shot');assert.ok(m.json('p.y')>150);
  /* control: the same scene without moving is a hit */
  const h=await createGame();h.clear();h.shooter(250,0,{cycleLeft:0});
  h.until("enemies[0].shotsFired===1");h.update(DT,100);assert.equal(h.json('p.hp'),100-C.projectileDamage);
  console.log('PASS: ranged-cultist game: aim follows, then freezes; hero moved/teleported after the lock is missed; standing hero is hit.');
}

async function gameBulletsDoNotInterrupt(){
  const g=await createGame();g.clear();
  const m=g.muzzle();
  g.shooter(m.x+230,m.y,{cycleLeft:0,hp:1000,max:1000});
  g.set(BTN.RT,true);
  let prevLeft=null,hits=0,fireTick=0,monotonic=true;
  for(let n=1;n<=90;n++){
    g.update();
    const e=g.json('({s:enemies[0].state,left:enemies[0].windupLeft,f:enemies[0].shotsFired,hp:enemies[0].hp,i:enemies[0].interrupts})');
    if(e.s==='windup'){if(prevLeft!==null&&e.left>prevLeft+1e-12)monotonic=false;prevLeft=e.left;}
    if(e.f===1&&!fireTick)fireTick=n;
    hits=1000-e.hp;
    assert.equal(e.i,0,'bullets never interrupt');
  }
  assert.ok(hits>=29*4,'the shooter was really hit by RT bullets: '+hits);
  assert.ok(monotonic,'the windup timer never restarted or jumped back');
  assert.equal(fireTick,61,'the shot comes at the normal time despite the bullets');
  assert.equal(g.json('enemies[0].shotsFired'),1);
  console.log('PASS: ranged-cultist game: RT bullets damage but never interrupt the windup (shot at the usual tick).');
}

async function gameMeleeAndAbilityInterrupt(){
  for(const phase of ['aim','lock']){
    const g=await createGame();g.clear();g.shooter(60,0,{cycleLeft:0,hp:1000,max:1000});
    g.update();assert.equal(g.json('enemies[0].state'),'windup');
    g.until(`enemies[0].phase==='${phase}'`);
    g.press(BTN.X);
    const e=g.json('enemies[0]');
    assert.equal(e.state,'recover',phase+': X interrupts');assert.equal(e.interrupts,1);assert.equal(e.hp,1000-(60+3));near(e.recoverLeft,C.interruptRecover-DT,1e-9,'recover');
    g.update(DT,100);
    assert.equal(g.json('enemies[0].shotsFired'),0,'no shot from the interrupted windup');
    assert.equal(g.json('enemyShots.length'),0);
    /* X when not in a windup (idle again) is not an interrupt */
    assert.equal(g.json('enemies[0].state'),'idle');g.press(BTN.X);
    assert.equal(g.json('enemies[0].interrupts'),1);assert.notEqual(g.json('enemies[0].state'),'windup');
  }
  const y=await createGame();y.clear();y.shooter(200,0,{cycleLeft:0,hp:1000,max:1000});
  y.update(DT,10);assert.equal(y.json('enemies[0].state'),'windup');
  y.press(BTN.Y);
  let e=y.json('enemies[0]');assert.equal(e.state,'recover','Y interrupts');assert.equal(e.interrupts,1);assert.equal(e.hp,1000-(85+5));
  y.update(DT,200);assert.equal(y.json('enemies[0].shotsFired'),0);
  /* out of reach: X at 120 and Y at 260 do not touch the shooter and do not interrupt */
  const far=await createGame();far.clear();far.shooter(130,0,{cycleLeft:0,hp:1000,max:1000});far.update(DT,10);far.press(BTN.X);
  assert.equal(far.json('enemies[0].state'),'windup');assert.equal(far.json('enemies[0].hp'),1000);
  const far2=await createGame();far2.clear();far2.shooter(260,0,{cycleLeft:0,hp:1000,max:1000});far2.update(DT,10);far2.press(BTN.Y);
  assert.equal(far2.json('enemies[0].state'),'windup');assert.equal(far2.json('enemies[0].hp'),1000);
  /* with the planned health the sword kills in one hit: no windup survives, no posthumous shot */
  const k=await createGame();k.clear();k.shooter(60,0,{cycleLeft:0});k.update(DT,20);
  assert.equal(k.json('enemies[0].state'),'windup');k.press(BTN.X);
  assert.equal(k.json('enemies.length'),0,'default health: the sword kills');k.update(DT,200);assert.equal(k.json('enemyShots.length'),0);assert.equal(k.json('kills'),1);
  console.log('PASS: ranged-cultist game: X (aim and lock) and Y interrupt into recover with no shot; out of reach nothing happens; default health dies to one hit.');
}

async function gameNoPosthumousShot(){
  const g=await createGame();g.clear();g.shooter(250,0,{cycleLeft:0});
  g.until("enemies[0].phase==='lock'");g.ev('damage(enemies[0],999)');
  g.update(DT,200);
  assert.equal(g.json('enemies.length'),0);assert.equal(g.json('enemyShots.length'),0);assert.equal(g.json('p.hp'),100);
  /* killed by real RT bullets inside the lock window */
  const b=await createGame();b.clear();const m=b.muzzle();
  b.shooter(m.x+120,m.y,{cycleLeft:0,hp:20,max:20});
  b.until("enemies[0].phase==='lock'");b.set(BTN.RT,true);
  let maxShots=0;for(let i=0;i<200;i++){b.update();maxShots=Math.max(maxShots,b.json('enemyShots.length'));}
  assert.equal(b.json('enemies.length'),0,'killed by one RT bullet');assert.equal(maxShots,0,'no projectile after death');assert.equal(b.json('p.hp'),100);
  console.log('PASS: ranged-cultist game: a shooter killed during the lock (direct damage or RT bullet) never fires.');
}

async function gameZeroDistance(){
  const g=await createGame();g.clear();g.shooter(0,0,{cycleLeft:0});
  for(let i=0;i<400;i++){g.update();}
  const dump=g.json('({e:enemies,s:enemyShots,p:{x:p.x,y:p.y,hp:p.hp}})');allFinite(dump,'dump');
  assert.ok(dump.e.length===1&&dump.e[0].shotsFired>=1);
  console.log('PASS: ranged-cultist game: a shooter on top of the hero for 400 ticks: no NaN anywhere.');
}

async function gameOffscreen(){
  const g=await createGame({width:300,height:200});g.clear();g.shooter(200,-200,{cycleLeft:0});
  g.update(DT,200);
  assert.equal(g.json('enemies[0].state'),'idle','offscreen shooter in range does not start a windup');assert.equal(g.json('enemies[0].shotsFired'),0);
  g.ev('W=1280;H=800');g.update();assert.equal(g.json('enemies[0].state'),'windup','visible -> windup');
  g.until("enemies[0].phase==='lock'");g.ev('W=300;H=200');
  g.update(DT,200);
  assert.equal(g.json('enemies[0].shotsFired'),0,'windup finished offscreen: cancelled');assert.equal(g.json('enemies[0].cancelled'),1);assert.equal(g.json('enemyShots.length'),0);assert.equal(g.json('p.hp'),100);
  console.log('PASS: ranged-cultist game: offscreen shooter neither starts nor completes a shot.');
}

async function gamePause(){
  const g=await createGame();g.clear();g.shooter(250,0,{cycleLeft:0});
  g.update(DT,70);assert.ok(g.json('enemyShots.length')>=1,'a projectile is in flight');
  g.ev('particles.push({x:1,y:1,vx:5,vy:5,life:1,col:"#fff"})');
  const snapshot=()=>g.json('({t,e:enemies,s:enemyShots,pa:particles,p:{x:p.x,y:p.y,hp:p.hp,inv:p.inv,fire:p.fire}})');
  const before=snapshot();
  g.press(BTN.MENU);assert.equal(g.json('paused'),true);
  g.update(.033,300);
  assert.deepEqual(snapshot(),before,'paused: AI, timers, projectiles, particles and time are frozen');
  g.press(BTN.MENU);assert.equal(g.json('paused'),false);
  g.update(DT,20);const after=snapshot();
  assert.ok(after.t>before.t&&JSON.stringify(after.s)!==JSON.stringify(before.s),'resumed');
  /* pause in the middle of a windup */
  const w=await createGame();w.clear();w.shooter(250,0,{cycleLeft:0});w.update(DT,20);
  const left=w.json('enemies[0].windupLeft');w.press(BTN.MENU);w.update(DT,100);assert.equal(w.json('enemies[0].windupLeft'),left);
  console.log('PASS: ranged-cultist game: pause freezes shooters, windup, projectiles, particles and the clock; resume continues.');
}

const SIM_PICK=`JSON.stringify({x:p.x,y:p.y,vx:p.vx,vy:p.vy,fire:p.fire,dash:p.dash,melee:p.melee,ability:p.ability,heal:p.heal,angle:p.angle,w:p.weaponId,pose:characterVisual.getPose().weaponId,t:t,
  shots:shots.map(s=>[s.x,s.y,s.vx,s.vy,s.life,s.elevationPx])})`;
function drive(g,n){
  const a=g.gamepad.axes;a[0]=.6*Math.cos(n/10);a[1]=-.5*Math.sin(n/7+1);   /* both axes are outside the .18 dead zone on tick 1 */
  g.set(BTN.B,n%25<8);g.set(BTN.RT,true);g.set(BTN.RB,n%9<3);
}
async function gameSimultaneousInputs(){
  const TICKS=140;
  const ref=await createGame({kind:'arch062'});ref.ev('enemies=[];shots=[];spawn=1e9');
  const refTrace=[];
  for(let n=1;n<=TICKS;n++){drive(ref,n);ref.update();refTrace.push(ref.ev(SIM_PICK));}
  const variants={
    'no enemies':g=>{},
    'far shooter':g=>g.shooter(3000,-3000,{}),
    'shooter firing at the hero':g=>g.shooter(-250,0,{cycleLeft:0})   /* behind the hero: hero bullets (aim +x) never touch it */
  };
  for(const [name,setup] of Object.entries(variants)){
    const g=await createGame();g.clear();setup(g);
    for(let n=1;n<=TICKS;n++){
      drive(g,n);g.update();
      if(n===1){
        assert.equal(g.json('p.weaponId'),'rifle-long','RB swapped the weapon first');assert.equal(g.json('characterVisual.getPose().weaponId'),'rifle-long');
        assert.equal(g.json('p.dash'),.83,'B started the dash');assert.equal(g.json('p.inv'),.35,'with i-frames');assert.equal(g.json('p.fire'),.17,'RT fired');
        assert.equal(g.json('shots.length'),1,'exactly one hero bullet');assert.ok(g.json('p.vx')!==0&&g.json('p.vy')!==0,'LS moves the hero');
      }
      assert.equal(g.ev(SIM_PICK),refTrace[n-1],`${name}: tick ${n} differs from ARCH-06.2`);
    }
  }
  console.log('PASS: ranged-cultist game: B+RT+RB+LS held together (plus later edges) give the exact ARCH-06.2 hero and bullet trace for '+TICKS+' ticks, also with a shooter shooting at the hero.');
}

async function gameDashDodge(){
  const g=await createGame();g.clear();g.shooter(250,0,{cycleLeft:0});
  g.until("enemyShots.length>0&&enemyShots[0].x<=64");
  g.press(BTN.B);
  assert.equal(g.json('p.inv')>0,true);
  g.update(DT,60);
  assert.equal(g.json('p.hp'),100,'a well-timed dash lets the projectile through');
  assert.ok(g.json('enemyShots.every(s=>s.x<-22)'),'the projectile went on past the hero');
  console.log('PASS: ranged-cultist game: dash i-frames dodge a projectile.');
}

async function gameLimitsAndCleanup(){
  /* many shooters: never more than maxProjectiles; cancelled shots counted */
  const g=await createGame();g.clear();g.ev('p.hp=1e9;p.max=1e9');
  for(let i=0;i<14;i++){const a=i*Math.PI*2/14;g.shooter(Math.cos(a)*280,Math.sin(a)*280,{cycleLeft:0});}
  let peak=0;
  for(let i=0;i<1200;i++){g.update();peak=Math.max(peak,g.json('enemyShots.length'));assert.ok(g.json('enemyShots.length')<=C.maxProjectiles,'cap exceeded at tick '+i);}
  assert.equal(peak,C.maxProjectiles,'cap reached');assert.ok(g.json('enemies.reduce((n,e)=>n+e.cancelled,0)')>0,'over the cap windups are cancelled');
  /* all shooters removed: remaining projectiles expire */
  g.ev('enemies=[]');g.update(DT,200);assert.equal(g.json('enemyShots.length'),0,'projectiles expire and are removed');
  /* restart clears projectiles and mode */
  g.ev('enemies=[];enemyShots.push({x:1,y:1,vx:0,vy:0,r:6,life:2,damage:11,elevationPx:30})');
  g.elements.get('play').onclick();
  assert.equal(g.json('enemyShots.length'),0);assert.equal(g.json('sandboxMode'),false);assert.equal(g.json('running'),true);assert.equal(g.elements.get('start').style.display,'none');
  /* spawn gating of the wave */
  const w=await createGame();w.clear();w.ev('Math.random=()=>0');
  w.ev('t=50');assert.equal(w.ev('pickSpawnType()'),'shooter');
  w.ev("enemies=[1,2,3,4].map(()=>({type:'shooter',hp:1}))");assert.equal(w.ev('pickSpawnType()'),'shooter','4 alive: the fifth is allowed');
  w.ev("enemies=[1,2,3,4,5].map(()=>({type:'shooter',hp:1}))");assert.notEqual(w.ev('pickSpawnType()'),'shooter','5 alive: cap');
  w.ev("enemies=[1,2,3,4,5].map(()=>({type:'shooter',hp:0}))");assert.equal(w.ev('pickSpawnType()'),'shooter','dead shooters do not count');
  w.ev('enemies=[];t=5');assert.notEqual(w.ev('pickSpawnType()'),'shooter','not before spawnFromTime');
  w.ev('t=50;sandboxMode=true');assert.notEqual(w.ev('pickSpawnType()'),'shooter','no wave shooters in the sandbox');
  /* a simulated wave: never more than the cap alive, never more than the projectile cap, shooters do appear */
  const s=await createGame({seed:7});s.clear();s.ev('spawn=0;p.hp=1e9;p.max=1e9');
  let maxAlive=0,maxShots=0,seen=false;
  for(let i=0;i<2700;i++){s.update(.033);
    const st=s.json('({a:enemies.filter(e=>e.type==="shooter").length,s:enemyShots.length})');
    maxAlive=Math.max(maxAlive,st.a);maxShots=Math.max(maxShots,st.s);if(st.a>0)seen=true;}
  assert.ok(seen,'shooters are mixed into the wave');assert.ok(maxAlive<=C.maxShooters,'alive shooters '+maxAlive);assert.ok(maxShots<=C.maxProjectiles);
  console.log('PASS: ranged-cultist game: projectile cap '+C.maxProjectiles+' (peak '+peak+'), cleanup and restart, wave gating (peak shooters '+maxAlive+'/'+C.maxShooters+', peak projectiles '+maxShots+').');
}

async function gameLongDt(){
  const g=await createGame();g.clear();g.shooter(250,0,{cycleLeft:2.8,state:'windup',phase:'lock',lockedAim:Math.PI,aim:Math.PI,windupLeft:.05});
  g.update(5);
  assert.equal(g.json('enemies[0].shotsFired'),1,'one shot for one huge frame');
  assert.equal(g.json('p.hp'),100-C.projectileDamage,'the long frame sweeps the projectile into the hero (no tunnelling)');
  g.update(5,10);assert.ok(g.json('enemies[0].shotsFired')<=1,'ten more huge frames add no extra shot');
  console.log('PASS: ranged-cultist game: update(5) gives one shot, swept collision, no tunnelling.');
}

async function gameSandbox(){
  const g=await createGame();g.clear();
  g.elements.get('play-sandbox').onclick();
  assert.equal(g.json('sandboxMode'),true);assert.equal(g.json('running'),true);assert.equal(g.elements.get('start').style.display,'none');
  assert.deepEqual(g.json('enemies.map(e=>e.type)'),['shooter','grunt','grunt','grunt']);
  assert.ok(g.json('spawn')>1e8,'no automatic waves');
  assert.equal(g.json('enemies.every(e=>onScreen(e.x,e.y))'),true,'all sandbox enemies start on screen');
  g.update(DT,175);
  assert.equal(g.json('enemies[0].shotsFired'),1,'the shooter shot within 2.8 s');assert.equal(g.json('p.hp'),100-C.projectileDamage,'hero hit by the shooter before the grunts arrive');
  /* A (gamepad 0) re-places everything and heals; edge triggered */
  g.ev('p.hp=40');g.press(BTN.A);
  assert.deepEqual(g.json('enemies.map(e=>e.type)'),['shooter','grunt','grunt','grunt']);assert.equal(g.json('p.hp'),100);
  g.update();   /* A released for one tick */
  g.ev('enemies[0].x=5000');g.set(BTN.A,true);g.update();   /* a new edge: respawn */
  assert.equal(g.json('enemies[0].x')<1000,true,'A respawns on the press');
  g.ev('enemies[0].x=5000');g.update(DT,3);assert.equal(g.json('enemies[0].x')>4000,true,'holding A does not respawn again');g.set(BTN.A,false);g.update();
  g.ev('keys.KeyT=true');g.update();assert.equal(g.json('enemies[0].x')<1000,true,'T respawns');
  g.ev('enemies[0].x=5000');g.update(DT,3);assert.equal(g.json('enemies[0].x')>4000,true,'holding T does not respawn');g.ev('keys.KeyT=false');
  /* no boss in the sandbox even after 100 s */
  g.ev('t=150');g.update();assert.equal(g.json('boss'),false);assert.equal(g.json('enemies.some(e=>e.type==="boss")'),false);
  /* regression: the wave timer must stay inert in the sandbox even if it reaches zero (real update(), 20 s of simulated time) */
  const q=await createGame();q.clear();q.elements.get('play-sandbox').onclick();
  q.ev('p.hp=1e9;p.max=1e9;spawn=0;t=0');   /* spawn=0 would spawn at once outside the sandbox */
  q.update(DT,1250);
  assert.ok(q.json('t')>=19.9,'about 20 s of simulated time passed');
  assert.equal(q.json('sandboxMode'),true);
  assert.deepEqual(q.json('enemies.map(e=>e.type)'),['shooter','grunt','grunt','grunt'],'sandbox keeps exactly 1 shooter + 3 grunts: no wave enemies');
  assert.equal(q.json('enemies.length'),4);assert.equal(q.json('boss'),false);assert.equal(q.json('enemies.some(e=>e.type==="boss"||e.type==="brute")'),false);
  assert.ok(q.json('spawn')<=0,'the countdown still runs (timer unchanged, only the spawn is gated)');
  /* grunts keep their ARCH-06.2 behaviour next to the shooter: contact hit 7, then i-frames 0.4 */
  const c=await createGame();c.clear();c.shooter(3000,-3000,{});c.ev("spawnAt('grunt',10,0)");
  c.update();assert.equal(c.json('p.hp'),93);near(c.json('p.inv'),.4,1e-12,'grunt i-frames');
  /* normal start button: waves, A does nothing special */
  const n=await createGame();n.clear();n.elements.get('play').onclick();
  assert.equal(n.json('sandboxMode'),false);n.update(DT,3);n.press(BTN.A);assert.ok(n.json('enemies.length')<4);
  console.log('PASS: ranged-cultist game: sandbox (1 shooter + 3 grunts, no waves/boss, A/T re-place by edge, heals), grunts unchanged, normal start has waves.');
}

async function gameRender(){
  const g=await createGame();g.clear();g.shooter(250,0,{cycleLeft:0});
  const W=1280,H=800,proj=(wx,wy)=>({x:W/2+((wx-0)-(wy-0))*.78,y:H/2+((wx-0)+(wy-0))*.39});
  const frame=()=>{g.rec.calls.length=0;g.ev('render()');return g.rec.calls.slice();};
  const finite=calls=>{for(const c of calls)for(const a of c.args)if(typeof a==='number')assert.ok(Number.isFinite(a),c.op+' got a non-finite number');};
  g.update(DT,10);
  let calls=frame();finite(calls);
  const aim=calls.filter(c=>c.op==='lineTo'&&c.strokeStyle==='#7fe3ff');
  assert.equal(aim.length,1,'aim line');assert.equal(aim[0].lineWidth,2);near(aim[0].alpha,.4,1e-12,'aim alpha');
  assert.ok(calls.some(c=>c.op==='setLineDash'&&JSON.stringify(c.args)==='[[8,8]]'),'aim line is dashed');
  const end=proj(250+Math.cos(g.json('enemies[0].aim'))*400,Math.sin(g.json('enemies[0].aim'))*400);
  near(aim[0].args[0],end.x,1e-6,'aim end x');near(aim[0].args[1],end.y,1e-6,'aim end y');
  assert.ok(calls.some(c=>c.op==='fill'&&c.fillStyle==='#35557a'),'shooter robe drawn');
  g.until("enemies[0].phase==='lock'");
  calls=frame();const lock=calls.filter(c=>c.op==='lineTo'&&c.strokeStyle==='#ff4d4d');
  assert.equal(lock.length,1,'lock line');assert.equal(lock[0].lineWidth,3);near(lock[0].alpha,.9,1e-12,'lock alpha');
  assert.equal(calls.filter(c=>c.op==='lineTo'&&c.strokeStyle==='#7fe3ff').length,0,'no aim line during lock');
  /* airborne projectile: bright orb 30 px above a flat dark ellipse shadow on the floor */
  g.until("enemyShots.length>0");
  const s=g.json('enemyShots[0]'),q=proj(s.x,s.y);
  calls=frame();finite(calls);
  const shadowIndex=calls.findIndex(c=>c.op==='ellipse'&&c.fillStyle==='#000000a8'&&JSON.stringify(c.args)===JSON.stringify([q.x,q.y,7,3.2,0,0,7]));
  const orbIndex=calls.findIndex(c=>c.op==='arc'&&c.fillStyle==='#eaffff'&&Math.abs(c.args[0]-q.x)<1e-9&&Math.abs(c.args[1]-(q.y-30))<1e-9&&c.args[2]===5);
  assert.ok(shadowIndex>=0,'shadow ellipse on the floor at the collision point');assert.ok(orbIndex>=0,'orb 30 px above');
  assert.ok(shadowIndex<orbIndex,'the floor shadow is drawn before the airborne orb');
  near(calls[shadowIndex].args[1]-calls[orbIndex].args[1],30,1e-9,'elevation');
  assert.ok(calls[shadowIndex].args[3]<calls[shadowIndex].args[2]/2,'shadow is a flat ellipse');
  assert.notEqual(calls[orbIndex].fillStyle,'#ffcc72','not the amber colour of hero bullets');
  /* memo text in the frame, pause overlay still draws */
  assert.ok(calls.some(c=>c.op==='fillText'&&String(c.args[0]).includes('ПРОТОТИП RANGED-CULTIST · числа — гипотезы')),'prototype memo in the frame');
  g.ev('paused=true');calls=frame();finite(calls);assert.ok(calls.some(c=>c.op==='fillText'&&c.args[0]==='ПАУЗА'));
  /* recover/idle shapes and d≈0 render without NaN */
  const z=await createGame();z.clear();z.shooter(0,0,{cycleLeft:0});for(let i=0;i<80;i++){z.update();}
  z.rec.calls.length=0;z.ev('render()');finite(z.rec.calls);
  /* hero loading images: crossOrigin set before src (preview host redirect), copies of the sheets come from arch062/ */
  const heroReq=g.imageRequests.filter(r=>/hero-approved\.webp|rifle-long-addon\.svg/.test(r.file));
  assert.ok(heroReq.length>=2&&heroReq.every(r=>r.crossOriginAtSrc==='anonymous'),'hero images requested with crossOrigin=anonymous before src');
  assert.ok(g.imageRequests.every(r=>r.file.startsWith('arch062'+path.sep+'assets')),'every image comes from arch062/assets');
  console.log('PASS: ranged-cultist render: aim line dashed blue -> solid red, orb 30 px above a flat floor shadow (shadow first), memo text, no NaN, hero images with crossOrigin.');
}

async function run(){
  const steps=[['static',staticChecks],['copies',copyChecks],['model-states',modelStates],['model-timing',modelCycleTiming],['model-long-dt',modelLongDt],
    ['model-interrupt',modelInterruptAndDeath],['model-d0',modelDistanceZeroAndNaN],['model-hysteresis',modelHysteresis],['model-visibility',modelVisibilityAndLimits],
    ['model-projectiles',modelProjectiles],['game-cycle',gameFullCycle],['game-frozen-aim',gameFrozenAimAndMiss],['game-bullets',gameBulletsDoNotInterrupt],
    ['game-interrupt',gameMeleeAndAbilityInterrupt],['game-posthumous',gameNoPosthumousShot],['game-d0',gameZeroDistance],['game-offscreen',gameOffscreen],
    ['game-pause',gamePause],['game-b-rt-rb-ls',gameSimultaneousInputs],['game-dash',gameDashDodge],['game-limits',gameLimitsAndCleanup],['game-long-dt',gameLongDt],
    ['game-sandbox',gameSandbox],['game-render',gameRender]];
  for(const [name,fn] of steps){
    try{await fn();}
    catch(error){
      const message=String(error&&error.message||error).split('\n').slice(0,6).join(' | ').slice(0,900);
      const wrapped=new Error(`[ranged-cultist:${name}] ${message}`);
      wrapped.stack=wrapped.message+'\n'+String(error&&error.stack||'').split('\n').slice(1,4).join('\n');
      throw wrapped;
    }
  }
  console.log('PASS: ranged-cultist contract (numbers are prototype hypotheses; tablet and art acceptance stay with the owner).');
}
module.exports={run};
if(require.main===module)run().catch(error=>{console.error(error.stack||error);process.exitCode=1;});
