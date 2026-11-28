/* node tests/combat-directed-dash-contract.cjs
 * COMBAT-DIRECTED-DASH contract. The prototype page scripts (prototypes/combat-directed-dash/index.html) run in
 * an isolated Node VM together with the unchanged arch062/js scripts. Only the browser environment (DOM stubs,
 * getGamepads, Image/canvas stubs) is simulated; real input() and update(dt) are used throughout. The accepted
 * arch062 build runs through the same harness as a reference. Not a sandbox for untrusted code: it executes
 * this repository's own scripts. No real browser is used; tablet and gamepad feel stay with the owner.
 */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const REPO=path.resolve(__dirname,'..');
const PROTO=path.join(REPO,'prototypes/combat-directed-dash');
const A062=path.join(REPO,'arch062');
const PAGE='prototypes/combat-directed-dash/index.html';
const BTN={B:1,RB:5,RT:7,PAUSE:9};
const DT=.016,EPS=1e-9,SPEED=215,BOOST=2.6;
const read=file=>fs.readFileSync(file,'utf8');
const near=(a,b,msg)=>assert.ok(Math.abs(a-b)<EPS,`${msg}: ${a} vs ${b}`);
const assertInside=file=>{assert.ok(file.startsWith(REPO+path.sep),'path escapes the repository: '+file);return file;};

/* ---------- environment stubs (graphics readiness only) ---------- */
function ctxProxy(texts){
  const store={};
  return new Proxy(store,{
    get(target,key){
      if(typeof key==='symbol')return undefined;
      if(key in target)return target[key];
      if(key==='fillText')return (text,px,py)=>{texts.push({text:String(text),x:px,y:py,fillStyle:target.fillStyle,textAlign:target.textAlign});};
      if(key==='getImageData'||key==='createImageData'){
        return target[key]=(a,b,c,d)=>{const w=key==='getImageData'?c:a,h=key==='getImageData'?d:b;return {data:new Uint8ClampedArray(w*h*4),width:w,height:h};};
      }
      return target[key]=()=>{};
    },
    set(target,key,value){target[key]=value;return true;}
  });
}
function securityError(what){const e=new Error(`Failed to execute '${what}': The canvas has been tainted by cross-origin data.`);e.name='SecurityError';return e;}
/* A canvas that is origin-clean until a non-CORS cross-origin image (or a tainted canvas) is drawn on it. */
function modelCanvas(stub,texts){
  const canvas=stub();let ctx=null;canvas.tainted=false;
  canvas.getContext=()=>ctx||(ctx=new Proxy(ctxProxy(texts),{
    get(target,key){
      if(key==='drawImage')return source=>{if(source&&source.tainted)canvas.tainted=true;};
      if(key==='getImageData')return (...a)=>{if(canvas.tainted)throw securityError('getImageData');return target.getImageData(...a);};
      return target[key];
    },
    set(target,key,value){target[key]=value;return true;}
  }));
  canvas.toDataURL=()=>{if(canvas.tainted)throw securityError('toDataURL');return 'data:image/png;base64,AAAA';};
  return canvas;
}
function webpSize(buf){
  assert.equal(buf.toString('latin1',0,4),'RIFF');assert.equal(buf.toString('latin1',8,12),'WEBP');
  const kind=buf.toString('latin1',12,16);
  if(kind==='VP8X')return {w:1+buf.readUIntLE(24,3),h:1+buf.readUIntLE(27,3)};
  if(kind==='VP8 ')return {w:buf.readUInt16LE(26)&0x3fff,h:buf.readUInt16LE(28)&0x3fff};
  if(kind==='VP8L'){const b=buf.readUInt32LE(21);return {w:(b&0x3fff)+1,h:((b>>14)&0x3fff)+1};}
  throw new Error('unknown WebP chunk '+kind);
}
function svgSize(text){
  const tag=text.match(/<svg\b[^>]*>/);assert.ok(tag,'svg root element');
  const attr=name=>{const m=tag[0].match(new RegExp('\\s'+name+'="(\\d+(?:\\.\\d+)?)(?:px)?"'));assert.ok(m,'svg root lacks '+name);return Number(m[1]);};
  return {w:attr('width'),h:attr('height')};
}
function assetBytes(file){
  const data=fs.readFileSync(file);
  return file.endsWith('.webp')?{...webpSize(data),bytes:data.length}:{...svgSize(data.toString('utf8')),bytes:data.length};
}
/* Origin model. The raw.githack redirect of the .webp to raw.githubusercontent.com is a recorded observation of
 * the preview host (see docs/increments), not something this test can fetch. */
const PREVIEW_SHA='8d5278c62b3de6bb2dd50bb8ac5b4ad3b684c63e';
const GITHACK={page:`https://raw.githack.com/Br0omer/ashen-crusade/${PREVIEW_SHA}/${PAGE}`,
  root:`/Br0omer/ashen-crusade/${PREVIEW_SHA}/`,redirects:{'.webp':'https://raw.githubusercontent.com'},
  acao:{'https://raw.githubusercontent.com':'*','https://raw.githack.com':'*'}};
const SCENARIOS={
  githack:GITHACK,
  githackNoCors:{...GITHACK,acao:{}},
  pages:{page:'https://br0omer.github.io/ashen-crusade/'+PAGE,root:'/ashen-crusade/',redirects:{},acao:{}},
  arch062:{page:'https://br0omer.github.io/ashen-crusade/arch062/index.html',root:'/ashen-crusade/',redirects:{},acao:{}}
};
function pageScripts(){return [...read(path.join(PROTO,'index.html')).matchAll(/<script[^>]*\ssrc="([^"]+)"/g)].map(m=>m[1]);}
const ARCH_SCRIPTS=['core.js','input.js','projection.js','composite-definition.js','composite-visual.js','state.js','gameplay.js','character-bridge.js'];

/* kind 'arch062': the accepted build (reference). kind 'dash': exactly the scripts listed in the prototype page. */
async function createGame({kind='dash',axes=[0,0,0,0],seed=20261129,scenario=kind==='dash'?'githack':'arch062',bridgeTransform=null,expectLoadFailure=false}={}){
  const gamepad={axes:[...axes],buttons:Array.from({length:10},()=>({pressed:false}))};
  const elements=new Map(),imageSrcs=[],texts=[],imageRequests=[],canvases=[];
  const env=SCENARIOS[scenario];assert.ok(env,'unknown scenario '+scenario);
  const getElementById=id=>{if(!elements.has(id))elements.set(id,stubElement());return elements.get(id);};
  function stubElement(){
    return {style:{},textContent:'',disabled:false,onclick:null,src:'',width:0,height:0,dataset:{},
      addEventListener(){},getContext:()=>ctxProxy(texts),toDataURL:()=>'data:image/png;base64,'};
  }
  class FakeImage{
    set src(value){
      this._src=value;imageSrcs.push(value);
      const crossOriginAtSrc=this.crossOrigin===undefined?null:this.crossOrigin; // value when the request starts
      Promise.resolve().then(()=>{
        const pageUrl=new URL(env.page),url=new URL(value,pageUrl);
        assert.ok(url.pathname.startsWith(env.root),'image outside the site root: '+value);
        const file=assertInside(path.join(REPO,decodeURIComponent(url.pathname.slice(env.root.length))));
        const ext=path.extname(url.pathname),finalOrigin=env.redirects[ext]||url.origin;
        const crossOrigin=finalOrigin!==pageUrl.origin;
        const request={src:value,file:path.relative(REPO,file),finalOrigin,crossOrigin,crossOriginAtSrc,ok:false};
        imageRequests.push(request);
        if(!fs.existsSync(file)){this.onerror&&this.onerror(new Error('404'));return;}
        if(crossOrigin&&crossOriginAtSrc==='anonymous'&&env.acao[finalOrigin]!=='*'){this.onerror&&this.onerror(new Error('CORS'));return;}
        const size=assetBytes(file);
        this.naturalWidth=size.w;this.naturalHeight=size.h;this.complete=true;
        this.tainted=crossOrigin&&crossOriginAtSrc!=='anonymous';
        request.ok=true;request.tainted=this.tainted;
        this.onload&&this.onload();
      });
    }
    get src(){return this._src;}
  }
  const sandbox={console,Image:FakeImage,innerWidth:1280,innerHeight:800,devicePixelRatio:1,performance:{now:()=>0},
    addEventListener(){},requestAnimationFrame(){},navigator:{getGamepads:()=>[gamepad]},
    document:{getElementById,querySelector:()=>stubElement(),
      createElement:tag=>{if(tag!=='canvas')return stubElement();const c=modelCanvas(stubElement,texts);canvases.push(c);return c;}}};
  const context=vm.createContext(sandbox);
  vm.runInContext(`(()=>{let a=${seed|0};Math.random=function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}})()`,context);
  const files=kind==='dash'?pageScripts().map(src=>assertInside(path.resolve(PROTO,src))):ARCH_SCRIPTS.map(f=>path.join(A062,'js',f));
  for(const file of files){
    let source=read(file);
    if(bridgeTransform&&file.endsWith('character-bridge.js'))source=bridgeTransform(source);
    vm.runInContext(source,context,{filename:path.relative(REPO,file)});
  }
  const ev=code=>vm.runInContext(code,context);
  let loadError=null;
  try{await ev('characterVisual.load()');}catch(error){loadError=error;}
  for(let i=0;i<5;i++)await Promise.resolve();
  if(expectLoadFailure)assert.ok(loadError,'load() must reject in this scenario');
  else{
    assert.equal(loadError,null,kind+': load() rejected: '+(loadError&&loadError.message));
    assert.equal(ev('characterVisual.getStatus()'),'ready',kind+': graphics must be ready');
  }
  ev('spawn=1e9');
  const g={context,ev,gamepad,elements,imageSrcs,imageRequests,canvases,loadError,texts,files,
    json:code=>JSON.parse(ev(`JSON.stringify(${code})`)),
    set(button,value){gamepad.buttons[button].pressed=value;},
    sticks(lx,ly,rx=gamepad.axes[2],ry=gamepad.axes[3]){gamepad.axes[0]=lx;gamepad.axes[1]=ly;gamepad.axes[2]=rx;gamepad.axes[3]=ry;},
    key(code,value){ev(`keys.${code}=${!!value}`);},
    update(dt=DT){ev(`update(${dt})`);},
    state:()=>g.json('({x:p.x,y:p.y,vx:p.vx,vy:p.vy,dash:p.dash,inv:p.inv,fire:p.fire,hp:p.hp,angle:p.angle,speed:p.speed})'),
    enemies(list){
      ev(`for(const o of ${JSON.stringify(list)})enemies.push(Object.assign({hp:1000,max:1000,speed:0,r:12,col:'#8e9b83',type:'grunt',attack:0},o))`);
    }
  };
  return g;
}
const angleOf=v=>Math.atan2(v.y,v.x);
const unit=a=>({x:Math.cos(a),y:Math.sin(a)});
const normalize=(x,y)=>{const m=Math.hypot(x,y);return {x:x/m,y:y/m};};
/* Ordinary movement: per-axis dead zone .18, then the direction is normalised (full speed), nothing -> standing. */
const ordinary=(lx,ly)=>{const dz=v=>Math.abs(v)>.18?v:0,dx=dz(lx),dy=dz(ly);return dx||dy?normalize(dx,dy):{x:0,y:0};};
/* Independent model of the movement-phase length: the timers are decremented before the movement of each tick. */
function boostTicks(count){const out=[true];let d=.83;for(let i=1;i<count;i++){d=Math.max(0,d-DT);out.push(d>.65);}return out;}

/* ---------- static: files, ids, build info, resource paths ---------- */
const PREFIXES=['/ashen-crusade','','/other/site/root'];
function resolveUnderPrefix(prefix,ref){
  const url=new URL(ref,`https://host.test${prefix}/${PAGE}`);
  assert.ok(url.pathname.startsWith(prefix+'/'),`reference escapes the site prefix ${prefix}: ${ref}`);
  return assertInside(path.join(REPO,decodeURIComponent(url.pathname.slice(prefix.length+1))));
}
function staticChecks(){
  const html=read(path.join(PROTO,'index.html'));
  for(const id of ['play','asset-status','hero-preview','start','c'])assert.ok(new RegExp('id="'+id+'"').test(html),'smoke id missing: #'+id);
  for(const name of ['input.js','projection.js','composite-definition.js','composite-visual.js','diagnostics.js','boot.js','core.js','state.js','style.css','assets'])
    assert.ok(!fs.existsSync(path.join(PROTO,name))&&!fs.existsSync(path.join(PROTO,'js',name)),'copy of shared file: '+name);
  const refs=[...html.matchAll(/\s(?:src|href)="([^"]+)"/g)].map(m=>m[1]);
  assert.ok(refs.length>=13);
  for(const ref of refs){
    assert.ok(!/^(?:[a-z]+:)?\/\//i.test(ref)&&!ref.startsWith('/'),'absolute reference: '+ref);
    for(const prefix of PREFIXES)assert.ok(fs.existsSync(resolveUnderPrefix(prefix,ref)),`${ref} missing under prefix "${prefix}"`);
  }
  for(const shared of ['style.css','js/core.js','js/input.js','js/projection.js','js/composite-definition.js','js/composite-visual.js','js/state.js','js/diagnostics.js','js/boot.js'])
    assert.ok(refs.includes('../../arch062/'+shared),'page must use arch062/'+shared);
  const scripts=pageScripts();
  assert.ok(scripts.indexOf('js/asset-paths.js')<scripts.indexOf('js/render.js')&&scripts.indexOf('js/asset-paths.js')<scripts.indexOf('js/character-bridge.js'));
  assert.ok(scripts.indexOf('../../arch062/js/state.js')<scripts.indexOf('js/gameplay.js'));
  assert.equal(scripts[scripts.length-1],'../../arch062/js/boot.js');
  for(const file of ['index.html','build.json',...fs.readdirSync(path.join(PROTO,'js')).map(f=>'js/'+f)])
    assert.ok(!/ashen-crusade/i.test(read(path.join(PROTO,file))),'hard-coded site prefix in '+file);
  const build=JSON.parse(read(path.join(PROTO,'build.json'))),ref062=JSON.parse(read(path.join(A062,'build.json')));
  const info={textContent:''},ctx=vm.createContext({document:{getElementById:()=>info,title:''}});
  vm.runInContext(read(path.join(PROTO,'js/version.js')),ctx);
  assert.equal(vm.runInContext('JSON.stringify(GAME_BUILD)',ctx),JSON.stringify(build),'js/version.js must equal build.json');
  assert.notEqual(build.version,ref062.version);assert.notEqual(build.build,ref062.build);
  assert.match(build.version,/combat-directed-dash/);assert.match(info.textContent,/combat-directed-dash/);
  assert.equal(build.baseline,'arch062/');assert.notEqual(build.status,'accepted');
  assert.match(html,/<title>[^<]*COMBAT-DIRECTED-DASH/);
  assert.ok(!/ARCH-06\.2 ·|ИГРОВОЙ СПРАЙТ|<title>[^<]*ARCH-06\.2/.test(html),'stale ARCH-06.2 page title/label');
  for(const fact of ['×2,6','0,83','0,35','по левому стику','по последнему прицелу'])assert.ok(html.includes(fact),'page text lacks: '+fact);
  return 'static';
}

/* The copied code must stay identical to arch062 apart from the declared differences. */
const squash=s=>s.replace(/\/\*[\s\S]*?\*\//g,'').replace(/\/\/[^\n]*/g,'').replace(/\s+/g,'');
function between(source,begin,end){
  const a=source.indexOf(begin),b=source.indexOf(end);assert.ok(a>=0&&b>a,'markers '+begin);
  return source.slice(a+begin.length,b);
}
const ORIGINAL_DASH_SEGMENT="let mag=Math.hypot(k.dx,k.dy)||1,speed=p.speed*(p.dash>.65?2.6:1);p.vx=k.dx/mag*speed;p.vy=k.dy/mag*speed;p.x+=p.vx*dt;p.y+=p.vy*dt;if(k.dash&&p.dash<=0){p.dash=.83;p.inv=.35;burst(p.x,p.y,'#7cb9e5',12)}";
const ORIGINAL_HUD_SEGMENT="W-20,28);x.textAlign='left'";
function fidelityChecks(){
  const origGame=squash(read(path.join(A062,'js/gameplay.js'))),mineSrc=read(path.join(PROTO,'js/gameplay.js'));
  assert.ok(origGame.includes(squash(ORIGINAL_DASH_SEGMENT)),'reference dash segment present in arch062');
  const dashBlock=between(mineSrc,'/*DASH-BEGIN*/','/*DASH-END*/');
  const expectedGame='letdashDir={x:0,y:0};'+origGame.replace(squash(ORIGINAL_DASH_SEGMENT),squash(dashBlock));
  assert.equal(squash(mineSrc),expectedGame,'gameplay.js differs from arch062 beyond the declared dash block');
  const origRender=squash(read(path.join(A062,'js/render.js'))),mineRender=read(path.join(PROTO,'js/render.js'));
  const hud=between(mineRender,'/*DASH-HUD-BEGIN*/','/*DASH-HUD-END*/');
  assert.ok(origRender.includes(squash(ORIGINAL_HUD_SEGMENT)));
  const restored=squash(mineRender).replace(squash(hud),'')
    .replace("arch062Asset('assets/cultist-sprites.svg?v=060')","'assets/cultist-sprites.svg?v=060'")
    .replace("arch062Asset('assets/brute-sprites.svg?v=071')","'assets/brute-sprites.svg?v=071'");
  assert.equal(restored,origRender,'render.js differs from arch062 beyond asset paths and the dash HUD line');
  // no new mechanic hides in the dash block: it touches only dash state and movement
  for(const forbidden of ['buffer','queue','setTimeout','Date.now','p.hp','shots','enemies'])assert.ok(!dashBlock.includes(forbidden),'dash block must not contain '+forbidden);
  return 'fidelity';
}

/* ---------- same tick, direction, priority ---------- */
async function pressDash(g,via='pad'){
  if(via==='pad')g.set(BTN.B,true);else g.key('Space',true);
  g.update();
}
async function sameTick(){
  let count=0;
  const aims=[{x:.6,y:-.3},{x:-.7,y:.25},{x:0,y:1},{x:-1,y:0},{x:.3,y:.9},{x:1,y:0},{x:-.2,y:-.95}];
  for(const via of ['pad','space'])for(const aim of aims){
    const label=`${via} aim ${JSON.stringify(aim)}`;
    const g=await createGame({axes:[0,0,aim.x,aim.y]});
    g.update();                                   // RS sets p.angle ...
    g.sticks(0,0,0,0);                            // ... and is then released: p.angle is the last aim
    const before=g.state();
    near(before.angle,Math.atan2(aim.y,aim.x),label+' last aim');
    assert.equal(before.dash,0);assert.equal(before.x,0);
    await pressDash(g,via);
    const s=g.state(),dir=unit(Math.atan2(aim.y,aim.x));
    assert.equal(s.dash,.83,label+': cooldown .83 starts');assert.equal(s.inv,.35,label+': invulnerability .35');
    near(s.vx,dir.x*SPEED*BOOST,label+' vx');near(s.vy,dir.y*SPEED*BOOST,label+' vy');
    near(s.x,dir.x*SPEED*BOOST*DT,label+' moved in the same tick x');near(s.y,dir.y*SPEED*BOOST*DT,label+' moved in the same tick y');
    near(s.angle,before.angle,label+' aim untouched');
    // reference: the accepted build starts moving only on a later tick, and not at all without stick input
    const r=await createGame({kind:'arch062',axes:[0,0,aim.x,aim.y]});
    r.update();r.sticks(0,0,0,0);await pressDash(r,via);
    const rs=r.state();
    assert.equal(rs.dash,.83);assert.equal(rs.x,0,label+': arch062 does not move in the dash tick');assert.equal(rs.vx,0);
    r.update();assert.equal(r.state().x,0,label+': arch062 stands still without a stick');
    count++;
  }
  // PC aim (mouse) is the same "last aim"
  const g=await createGame();
  g.ev('mouse.x=900;mouse.y=300');g.update();
  const mx=900-640,my=300-400,a=Math.atan2(my/.39-mx/.78,my/.39+mx/.78);
  near(g.state().angle,a,'mouse angle');
  await pressDash(g,'space');
  const s=g.state();near(s.vx,Math.cos(a)*SPEED*BOOST,'mouse vx');near(s.vy,Math.sin(a)*SPEED*BOOST,'mouse vy');
  return `same tick ${count+1} cases`;
}
async function priority(){
  const R=Math.SQRT1_2;
  // [label, left stick, keys, expected unit direction]; aim is straight down (0,1) with RS held
  const cases=[
    ['LS right',{lx:1,ly:0},{},{x:1,y:0}],
    ['LS left-up',{lx:-.6,ly:-.8},{},{x:-.6,y:-.8}],
    ['LS diagonal normalised',{lx:.5,ly:.5},{},{x:R,y:R}],
    ['LS small but over the dead zone',{lx:.3,ly:0},{},{x:1,y:0}],
    ['LS over the zone on one axis only',{lx:.5,ly:.1},{},{x:1,y:0}],
    ['LS up',{lx:0,ly:-1},{},{x:0,y:-1}],
    ['LS opposite to the aim',{lx:0,ly:-1},{},{x:0,y:-1}],
    ['key D',{lx:0,ly:0},{KeyD:true},{x:1,y:0}],
    ['key W+A',{lx:0,ly:0},{KeyW:true,KeyA:true},{x:-R,y:-R}]
  ];
  for(const [label,ls,keys,dir] of cases){
    const g=await createGame({axes:[ls.lx,ls.ly,0,1]});
    for(const [code,v] of Object.entries(keys))g.key(code,v);
    g.update();                                   // moving normally; RS still held
    await pressDash(g);
    const s=g.state();
    near(s.vx,dir.x*SPEED*BOOST,label+' vx');near(s.vy,dir.y*SPEED*BOOST,label+' vy');
    near(s.angle,Math.PI/2,label+': aim is not the dash direction');
  }
  // movement that does not pass the existing dead zone, or cancels out, falls back to the aim
  for(const [label,ls,keys] of [['LS inside the dead zone',{lx:.1,ly:.17},{}],['A+D cancel',{lx:0,ly:0},{KeyA:true,KeyD:true}],['LS at the edge .18',{lx:.18,ly:-.18},{}]]){
    const g=await createGame({axes:[ls.lx,ls.ly,0,1]});
    for(const [code,v] of Object.entries(keys))g.key(code,v);
    g.update();await pressDash(g);
    const s=g.state();
    near(s.vx,0,label+' vx');near(s.vy,SPEED*BOOST,label+' vy: along the aim (down)');
  }
  return 'LS priority and dead zone';
}

/* ---------- vector is fixed for the whole movement phase, then ordinary input ---------- */
async function fixation(){
  const model=boostTicks(30),boosted=model.filter(Boolean).length;
  assert.equal(boosted,12,'movement phase = ticks while p.dash > .65 (tick of the press included)');
  assert.equal(model.indexOf(false),12);
  for(const start of [{ls:[1,0],rs:[0,1]},{ls:[0,0],rs:[0,1]}]){
    const g=await createGame({axes:[start.ls[0],start.ls[1],start.rs[0],start.rs[1]]});
    g.update();
    const base=g.state();
    const dir=start.ls[0]||start.ls[1]?normalize(start.ls[0],start.ls[1]):unit(Math.PI/2);
    g.set(BTN.B,true);                            // held for the whole test: no repeat (edge)
    const states=[];
    for(let i=0;i<30;i++){
      if(i>0){                                    // swing both sticks every tick, the dash must not follow
        const a=i*.9;g.sticks(Math.cos(a),Math.sin(a),Math.cos(-a*1.3),Math.sin(-a*1.3));
      }
      g.update();states.push(g.state());
    }
    for(let i=0;i<30;i++){
      const s=states[i];
      if(model[i]){
        near(s.vx,dir.x*SPEED*BOOST,`tick ${i} vx fixed`);near(s.vy,dir.y*SPEED*BOOST,`tick ${i} vy fixed`);
      }else{
        const a=i*.9,ord=ordinary(Math.cos(a),Math.sin(a));
        near(s.vx,ord.x*SPEED,`tick ${i} ordinary vx`);near(s.vy,ord.y*SPEED,`tick ${i} ordinary vy`);
      }
    }
    // displacement of the whole phase is exactly the fixed vector times speed times time
    near(states[11].x-base.x,dir.x*SPEED*BOOST*DT*12,'phase displacement x');near(states[11].y-base.y,dir.y*SPEED*BOOST*DT*12,'phase displacement y');
    // after the phase: released sticks stand still
    g.sticks(0,0,0,0);g.update();
    assert.equal(g.state().vx,0);assert.equal(g.state().vy,0);
  }
  // the vector comes from the press tick only: a different stick at the press tick gives a different, equally fixed vector
  const g=await createGame({axes:[0,-1,1,0]});
  g.update();await pressDash(g);
  const first=g.state();
  g.sticks(1,0,-1,0);
  for(let i=1;i<12;i++)g.update();
  near(g.state().vx,0,'still the first vector (vx)');near(g.state().vy,-SPEED*BOOST,'still the first vector (vy)');
  near(g.state().y,first.y-SPEED*BOOST*DT*11,'moved along the fixed vector');
  return 'fixation 12 ticks';
}

/* ---------- B held, cooldown, no buffer, pause, restart ---------- */
async function holdAndBuffer(){
  // held B (and held Space): one dash, never repeated
  for(const via of ['pad','space']){
    const g=await createGame({axes:[0,0,1,0]});
    g.update();let starts=0,prev=0;
    if(via==='pad')g.set(BTN.B,true);else g.key('Space',true);
    for(let i=0;i<150;i++){g.update();const d=g.state().dash;if(d>prev)starts++;prev=d;}
    assert.equal(starts,1,via+': a held button starts exactly one dash');
    assert.equal(g.state().dash,0);
  }
  // press during the cooldown and hold through its end: consumed, no buffered dash
  const g=await createGame({axes:[0,0,1,0]});
  g.update();await pressDash(g);g.set(BTN.B,false);
  for(let i=0;i<19;i++)g.update();
  assert.ok(g.state().dash>0);
  g.set(BTN.B,true);                              // pressed mid-cooldown
  const log=[];
  for(let i=0;i<60;i++){g.update();log.push(g.state());}
  assert.ok(log.every(s=>s.inv<.35),'no new invulnerability: '+log.map(s=>s.inv).join());
  assert.equal(log[log.length-1].dash,0);
  assert.ok(log.every(s=>s.dash<.83),'the early press did not restart the cooldown');
  g.set(BTN.B,false);g.update();g.set(BTN.B,true);g.update();
  assert.equal(g.state().dash,.83,'a fresh press after the cooldown dashes');
  // tick-exact parity of cooldown and invulnerability with the accepted build under repeated presses
  const runs={};
  for(const kind of ['arch062','dash']){
    const h=await createGame({kind,axes:[0,0,1,0]});h.update();const rows=[];
    for(let i=0;i<160;i++){h.set(BTN.B,i%2===0);h.update();const s=h.state();rows.push([s.dash,s.inv]);}
    runs[kind]=rows;
  }
  assert.deepEqual(runs.dash,runs.arch062,'p.dash and p.inv follow the arch062 timeline tick by tick');
  assert.ok(runs.dash.filter(([d],i)=>d===.83).length>=3,'several dashes occurred');
  return 'hold, no buffer, cooldown parity';
}
async function pauseAndRestart(){
  const g=await createGame({axes:[0,0,1,0]});
  g.update();
  g.set(BTN.PAUSE,true);g.update();g.set(BTN.PAUSE,false);
  assert.equal(g.ev('paused'),true);
  const t0=g.ev('t');g.set(BTN.B,true);
  for(let i=0;i<5;i++)g.update();
  assert.equal(g.state().dash,0,'no dash while paused');assert.equal(g.state().x,0);assert.equal(g.ev('t'),t0);
  g.set(BTN.PAUSE,true);g.update();g.set(BTN.PAUSE,false);
  assert.equal(g.ev('paused'),false);
  g.update();
  assert.equal(g.state().dash,0,'B held through the pause is not buffered');
  // restart clears the dash; stale direction cannot move the hero
  const h=await createGame({axes:[0,0,1,0]});
  h.update();await pressDash(h);h.update();h.update();
  assert.ok(h.state().vx>0);
  h.elements.get('play').onclick();
  assert.equal(h.state().dash,0);assert.equal(h.ev('running'),true);
  h.set(BTN.B,false);h.update();
  assert.equal(h.state().vx,0);assert.equal(h.state().vy,0);assert.equal(h.state().x,0);
  return 'pause, restart';
}

/* ---------- balance parameters ---------- */
async function parameters(){
  const g=await createGame({axes:[0,0,1,0]});
  g.update();await pressDash(g);
  let s=g.state();
  assert.equal(s.dash,.83);assert.equal(s.inv,.35);
  near(Math.hypot(s.vx,s.vy),SPEED*BOOST,'speed = p.speed * 2.6');
  assert.equal(g.ev('p.speed'),SPEED);
  // p.speed grows with the level: the boost keeps multiplying the current speed, not a constant
  const h=await createGame({axes:[0,0,0,1]});
  h.ev('p.speed=233');h.update();await pressDash(h);
  near(Math.hypot(h.state().vx,h.state().vy),233*BOOST,'speed follows p.speed');
  // the movement window is the arch062 condition p.dash > .65, the boost ends exactly there
  const w=await createGame({axes:[0,0,1,0]});w.update();await pressDash(w);
  let boostedTicks=1;
  for(let i=1;i<40;i++){w.update();const st=w.state();if(Math.hypot(st.vx,st.vy)>SPEED+1e-6){boostedTicks++;assert.ok(st.dash>.65);}else assert.ok(st.dash<=.65,'boost ended only when p.dash<=.65');}
  assert.equal(boostedTicks,12);
  // invulnerability: a brute strike that lands in the dash tick is absorbed; the same strike hurts without a dash
  const strike=async dash=>{
    const k=await createGame({axes:[0,0,1,0]});k.update();
    k.enemies([{x:-40,y:0,r:20,type:'brute',hp:100,max:100,windup:.02}]);
    if(dash)await pressDash(k);else k.update();
    return k.state().hp;
  };
  assert.equal(await strike(false),100-21,'control: the strike lands');
  assert.equal(await strike(true),100,'0.35 s invulnerability covers the strike in the dash tick');
  return 'parameters 2.6x/.83/.35';
}

/* ---------- combat use: dodge the wind-up and answer with a shot ---------- */
async function dodgeAndShoot(){
  const run=async dash=>{
    const g=await createGame({axes:[0,0,1,0]});
    g.update();
    g.enemies([{x:-40,y:0,r:20,type:'brute',hp:100,max:100,tag:'brute'}]);
    g.update();                                   // the brute starts its .75 s wind-up
    assert.ok(g.ev('enemies[0].windup')>0.7,'wind-up started');
    if(dash){g.set(BTN.B,true);g.update();g.set(BTN.B,false);}
    for(let i=0;i<60;i++)g.update();              // past the end of the wind-up and the invulnerability
    return {hp:g.state().hp,x:g.state().x};
  };
  const stay=await run(false),away=await run(true);
  assert.equal(stay.hp,100-21,'control: staying in reach is hit');
  assert.equal(away.hp,100,'a dash along the aim leaves the strike');
  assert.ok(away.x>100,'the hero moved out of reach: '+away.x);
  // answer: B, RT and the aim reversed to the brute in one tick: the shot fires on the dash tick
  const g=await createGame({axes:[0,0,-1,0]});
  g.update();
  g.sticks(0,0,-1,0);g.set(BTN.B,true);g.set(BTN.RT,true);g.update();
  assert.equal(g.ev('shots.length'),1,'a shot leaves in the dash tick');
  assert.equal(g.state().fire,.17);
  assert.equal(g.ev('shots[0].vx'),-780);near(g.ev('shots[0].vy'),0,'shot along the aim');
  assert.ok(g.state().x<0&&g.state().dash===.83,'dashing along the aim at the same time');
  return 'dodge and shoot';
}

/* ---------- other mechanics unchanged: tick-by-tick parity without dash ---------- */
async function parity(){
  const run=async kind=>{
    const g=await createGame({kind,axes:[0,0,.8,.3]});
    g.enemies([{x:200,y:60,hp:45,max:45,type:'grunt',speed:60},{x:-150,y:100,hp:100,max:100,r:20,type:'brute',speed:42},{x:90,y:-120,hp:320,max:320,r:20,type:'boss',speed:50}]);
    g.set(BTN.RT,true);const rows=[];
    for(let i=0;i<140;i++){
      const a=i*.11;g.sticks(Math.cos(a)*(i%40<30?1:0),Math.sin(a*.7),.8,.3);
      g.set(2,i%50===10);g.set(3,i===60);g.set(4,i===80);g.set(BTN.RB,i===30);
      g.update();
      rows.push(g.ev(`JSON.stringify({x:p.x,y:p.y,vx:p.vx,vy:p.vy,hp:p.hp,inv:p.inv,dash:p.dash,fire:p.fire,melee:p.melee,ability:p.ability,heal:p.heal,weapon:p.weaponId,level,score,kills,
        shots:shots.map(s=>[s.x,s.y,s.life]),enemies:enemies.map(e=>[e.x,e.y,e.hp,e.windup,e.attack]),particles:particles.length,drops:drops.length})`));
    }
    return rows;
  };
  const ref=await run('arch062'),mine=await run('dash');
  assert.equal(mine.length,ref.length);
  for(let i=0;i<ref.length;i++)assert.equal(mine[i],ref[i],'diverges from arch062 at tick '+i);
  const states=mine.map(s=>JSON.parse(s));
  assert.ok(states.some(s=>s.shots.length>0)&&states.some(s=>s.melee>0)&&states.some(s=>s.ability>0)&&states.some(s=>s.weapon==='rifle-long'),'the scenario exercises shots, melee, impulse and weapon swap');
  return 'parity without dash';
}

/* ---------- RB + RT in the same tick (ARCH-062 regression) in this prototype ---------- */
function expectedMuzzle(def,weaponId,rootPos,angle){
  const w=def.weapons.find(x=>x.id===weaponId);
  const aimScreenX=(Math.cos(angle)-Math.sin(angle))*.78;
  assert.ok(Math.abs(aimScreenX)>.06,'test aim must not hit the facing dead zone');
  const facing=aimScreenX<0?-1:1,scale=def.displayHeight/def.height;
  const ox=(w.muzzle.x+def.grips.primary.x-w.grip.x-def.anchor.x)*scale*facing;
  const oy=(w.muzzle.y+def.grips.primary.y-w.grip.y-def.anchor.y)*scale+def.projectileElevationPx;
  return {x:rootPos.x+(ox/.78+oy/.39)/2,y:rootPos.y+(oy/.39-ox/.78)/2,elevationPx:def.projectileElevationPx};
}
const START={x:123,y:-67};
async function swapFire(){
  const A='rifle-default',B='rifle-long';let count=0;
  for(const aim of [{x:.6,y:-.3},{x:-.7,y:.25}])for(const [from,to] of [[A,B],[B,A]]){
    const g=await createGame({axes:[0,0,aim.x,aim.y]}),def=g.json('DASH_HERO_DEFINITION'),label=`${from}->${to} ${JSON.stringify(aim)}`;
    g.ev(`p.x=${START.x};p.y=${START.y};p.weaponId='${from}';prepareCharacterPose()`);
    g.set(BTN.RB,true);g.set(BTN.RT,true);g.update();
    assert.equal(g.ev('p.weaponId'),to,label+' swapped before the shot');
    assert.equal(g.ev('characterVisual.getPose().weaponId'),to);
    assert.equal(g.ev('shots.length'),1,label+' exactly one bullet');
    assert.equal(g.ev('p.fire'),.17,label+' cooldown .17');
    near(g.ev('p.x'),START.x,label+' hero x');near(g.ev('p.y'),START.y,label+' hero y');
    const shot=g.json('({x:shots[0].x,y:shots[0].y,vx:shots[0].vx,vy:shots[0].vy,life:shots[0].life,e:shots[0].elevationPx})'),angle=g.ev('p.angle');
    near(shot.vx,Math.cos(angle)*780,label+' vx');near(shot.vy,Math.sin(angle)*780,label+' vy');
    const origin={x:shot.x-shot.vx*DT,y:shot.y-shot.vy*DT},fresh=expectedMuzzle(def,to,START,angle),stale=expectedMuzzle(def,from,START,angle);
    near(origin.x,fresh.x,label+' muzzle x');near(origin.y,fresh.y,label+' muzzle y');
    assert.equal(shot.e,fresh.elevationPx);near(shot.life,.8-DT,label+' life');
    assert.ok(Math.hypot(origin.x-stale.x,origin.y-stale.y)>5,label+' not the old muzzle');
    g.update();                                   // both buttons still held: no reverse swap, no shot while cooling down
    assert.equal(g.ev('p.weaponId'),to,label+' no reverse swap');assert.equal(g.ev('shots.length'),1);
    // residual cooldown
    const r=await createGame({axes:[0,0,aim.x,aim.y]});
    r.ev(`p.x=${START.x};p.y=${START.y};p.weaponId='${from}';p.fire=.05;prepareCharacterPose()`);
    r.set(BTN.RB,true);r.set(BTN.RT,true);r.update(.016);
    assert.equal(r.ev('p.weaponId'),to);assert.equal(r.ev('shots.length'),0,label+' no bullet while cooling down');
    near(r.ev('p.fire'),.05-.016,label+' cooldown minus dt');
    r.update(.01);assert.equal(r.ev('p.weaponId'),to);assert.equal(r.ev('shots.length'),0);
    count++;
  }
  // RB + RT + B in one tick: swap, dash movement, then the shot leaves the NEW weapon's muzzle at the moved position
  for(const aim of [{x:.6,y:-.3},{x:-.7,y:.25}]){
    const g=await createGame({axes:[0,0,aim.x,aim.y]}),def=g.json('DASH_HERO_DEFINITION'),label='RB+RT+B '+JSON.stringify(aim);
    g.ev(`p.x=${START.x};p.y=${START.y};p.weaponId='${A}';prepareCharacterPose()`);
    g.set(BTN.RB,true);g.set(BTN.RT,true);g.set(BTN.B,true);g.update();
    assert.equal(g.ev('p.weaponId'),B);assert.equal(g.ev('shots.length'),1);
    const angle=g.ev('p.angle'),dir=unit(angle),moved={x:START.x+dir.x*SPEED*BOOST*DT,y:START.y+dir.y*SPEED*BOOST*DT};
    near(g.ev('p.x'),moved.x,label+' moved x');near(g.ev('p.y'),moved.y,label+' moved y');
    const shot=g.json('({x:shots[0].x,y:shots[0].y,vx:shots[0].vx,vy:shots[0].vy})'),origin={x:shot.x-shot.vx*DT,y:shot.y-shot.vy*DT},fresh=expectedMuzzle(def,B,moved,angle);
    near(origin.x,fresh.x,label+' muzzle x');near(origin.y,fresh.y,label+' muzzle y');
    count++;
  }
  return `RB+RT ${count} cases`;
}

/* ---------- HUD indicator ---------- */
async function indicator(){
  const g=await createGame({axes:[0,0,1,0]});
  const line=()=>{g.texts.length=0;g.ev('render()');const l=g.texts.filter(t=>t.text.startsWith('B · Рывок'));assert.equal(l.length,1,'exactly one dash line');return l[0];};
  let l=line();
  assert.equal(l.text,'B · Рывок ГОТОВ');assert.equal(l.fillStyle,'#7cd7ff');assert.equal(l.textAlign,'right');
  g.update();await pressDash(g);
  l=line();assert.match(l.text,/^B · Рывок 0\.8с$/);assert.equal(l.fillStyle,'#8f8576','not ready: muted');
  for(let i=0;i<52;i++)g.update();
  assert.equal(g.state().dash,0);
  l=line();assert.equal(l.text,'B · Рывок ГОТОВ');
  // the impulse line and the rest of the HUD are still drawn
  g.texts.length=0;g.ev('render()');
  assert.ok(g.texts.some(t=>t.text.startsWith('Импульс ГОТОВ'))&&g.texts.some(t=>t.text.includes('ПЕПЕЛЬНЫЙ')));
  return 'ready indicator';
}

/* ---------- resources and hero load chain (relative paths, crossOrigin before src) ---------- */
async function pageResources(){
  const g=await createGame();
  const expected=['arch062/assets/hero-approved.webp','arch062/assets/rifle-long-addon.svg','arch062/assets/cultist-sprites.svg','arch062/assets/brute-sprites.svg'];
  assert.equal(g.imageSrcs.length,expected.length,'exactly the expected images: '+g.imageSrcs.join(' '));
  for(const prefix of PREFIXES){
    const files=g.imageSrcs.map(src=>path.relative(REPO,resolveUnderPrefix(prefix,src.split(/[?#]/)[0])));
    for(const file of files)assert.ok(fs.existsSync(path.join(REPO,file)),`image missing under "${prefix}": ${file}`);
    assert.deepEqual([...files].sort(),[...expected].sort(),'image set under prefix "'+prefix+'"');
  }
  assert.ok(g.elements.get('build-info').textContent.includes('combat-directed-dash'));
  assert.equal(g.elements.get('play').disabled,false,'start enabled after load');
  assert.match(g.elements.get('asset-status').textContent,/загружен/,'the browser smoke waits for this word');
  assert.equal(g.elements.get('swap-weapon').disabled,false);
  // the whole scene renders with every enemy type, projectiles and the pause overlay
  g.enemies([{x:0,y:0,type:'grunt'},{x:50,y:0,type:'brute',r:20,windup:1},{x:-50,y:0,type:'boss',r:20}]);
  g.ev("shots.push({x:5,y:5,vx:1,vy:0,life:1,elevationPx:12})");g.ev('paused=true');g.ev('render()');
  return 'page resources';
}
async function heroLoadChain(){
  const g=await createGame(),def=g.json('DASH_HERO_DEFINITION');
  const webp=assetBytes(path.join(A062,'assets/hero-approved.webp')),addon=assetBytes(path.join(A062,'assets/rifle-long-addon.svg'));
  assert.deepEqual([webp.w,webp.h],[def.width,def.height],'webp vs base.width/height (from the RIFF header)');
  assert.deepEqual([addon.w,addon.h],[def.canvasWidth,def.height],'svg vs canvasWidth/height');
  const req=Object.fromEntries(g.imageRequests.map(r=>[path.basename(r.file),r]));
  assert.equal(req['hero-approved.webp'].finalOrigin,'https://raw.githubusercontent.com');
  assert.equal(req['hero-approved.webp'].crossOrigin,true,'the preview hero image is cross-origin');
  for(const name of ['hero-approved.webp','rifle-long-addon.svg']){
    assert.equal(req[name].crossOriginAtSrc,'anonymous',name+': crossOrigin must be set BEFORE src is assigned');
    assert.equal(req[name].ok,true);assert.equal(req[name].tainted,false,name+' must be CORS-clean');
  }
  assert.ok(g.canvases.length>=9&&g.canvases.every(c=>!c.tainted),'no canvas may be tainted');
  assert.match(g.elements.get('hero-preview').src,/^data:image\/png/,'hero preview filled');
  assert.equal(g.elements.get('play').disabled,false);
  g.elements.get('play').onclick();
  assert.equal(g.elements.get('start').style.display,'none');assert.equal(g.ev('running'),true);
  const pages=await createGame({scenario:'pages'});
  assert.ok(pages.imageRequests.every(r=>!r.crossOrigin&&r.ok),'same-origin hosting works');
  assert.equal(pages.elements.get('play').disabled,false);
  // NEGATIVE: without crossOrigin the preview host taints the canvas and start stays blocked
  const oldBridge=src=>{const out=src.replace(', DASH_IMAGE_FACTORY);',');');assert.notEqual(out,src,'transform must apply');return out;};
  const old=await createGame({bridgeTransform:oldBridge,expectLoadFailure:true});
  assert.equal(old.loadError.name,'SecurityError');assert.equal(old.elements.get('play').disabled,true);
  assert.match(old.elements.get('asset-status').textContent,/этап: load; SecurityError/);
  // NEGATIVE: crossOrigin assigned after src does not help
  const late=await createGame({expectLoadFailure:true,bridgeTransform:src=>{
    const out=src.replace("image.crossOrigin='anonymous';return image;","Promise.resolve().then(()=>{image.crossOrigin='anonymous'});return image;");
    assert.notEqual(out,src,'transform must apply');return out;}});
  assert.equal(late.loadError.name,'SecurityError');
  return 'hero load chain';
}

async function run(){
  const steps=[staticChecks,fidelityChecks,sameTick,priority,fixation,holdAndBuffer,pauseAndRestart,parameters,dodgeAndShoot,parity,swapFire,indicator,pageResources,heroLoadChain];
  const done=[];
  for(const step of steps)done.push(await step());
  console.log('PASS: COMBAT-DIRECTED-DASH contract: '+done.join(', ')+'.');
}
module.exports={run};
if(require.main===module)run().catch(error=>{console.error(error);process.exitCode=1;});
