/* RANGED-CULTIST gameplay = arch062 gameplay + стрелок-культист. Совпадение с arch062 проверяет tests/ranged-cultist-contract.cjs:
 * текст функций rand, hit, burst, enemy, damage, input, update совпадает с arch062/js/gameplay.js, кроме заявленных замен
 * (shooter в enemy(); вызовы sandboxTick / interruptShooter / pickSpawnType / updateShooter / updateEnemyShots;
 * в песочнице нет босса). Блок между маркерами ADDED-BEGIN и ADDED-END — новый код прототипа.
 * Числа стрелка — ГИПОТЕЗЫ ПРОТОТИПА (см. js/ranged-cultist.js), не финальный баланс. */
function rand(a,b){return a+Math.random()*(b-a)}function hit(a,b,r){return Math.hypot(a.x-b.x,a.y-b.y)<r}function burst(px,py,col,n=9){for(let i=0;i<n;i++)particles.push({x:px,y:py,vx:rand(-130,130),vy:rand(-130,130),life:rand(.2,.65),col})}function enemy(type){let a=rand(0,Math.PI*2),r=Math.max(W,H)*.72+150;let cfg=type==='boss'?[320,50,20,'#aa4770']:type==='brute'?[100,42,20,'#aa694c']:type==='shooter'?[RangedCultist.CONFIG.hp,RangedCultist.CONFIG.approachSpeed,RangedCultist.CONFIG.radius,'#5f8fb8']:[45,rand(55,85),12,'#8e9b83'];const e={x:p.x+Math.cos(a)*r,y:p.y+Math.sin(a)*r,hp:cfg[0],max:cfg[0],speed:cfg[1],r:cfg[2],col:cfg[3],type,attack:0};enemies.push(e);if(type==='shooter')RangedCultist.init(e);return e}function damage(e,n){e.flash=.16;e.knock=.12;e.hp-=n;burst(e.x,e.y,e.col,3);if(e.hp<=0){burst(e.x,e.y,'#d6a962',15);score+=e.type==='boss'?1000:100;kills++;exp+=e.type==='boss'?20:1;if(Math.random()<.16)drops.push({x:e.x,y:e.y,type:'heal'});if(e.type==='boss')boss=false;while(exp>=needed){exp-=needed;level++;needed=Math.ceil(needed*1.3);p.max+=12;p.hp=Math.min(p.max,p.hp+30);p.speed+=3}}}function input(){let g=[...navigator.getGamepads?.()||[]].find(Boolean),axes=g?.axes||[],buttons=g?.buttons||[];const b=i=>!!buttons[i]?.pressed,edge=i=>b(i)&&!prev[i];let dx=(keys.KeyD?1:0)-(keys.KeyA?1:0)+(Math.abs(axes[0]||0)>.18?axes[0]:0),dy=(keys.KeyS?1:0)-(keys.KeyW?1:0)+(Math.abs(axes[1]||0)>.18?axes[1]:0);let aimx=axes[2]||0,aimy=axes[3]||0;if(Math.hypot(aimx,aimy)>.25)p.angle=Math.atan2(aimy,aimx);else if(mouse.x||mouse.y)p.angle=Math.atan2((mouse.y-H/2)/.39-(mouse.x-W/2)/.78,(mouse.y-H/2)/.39+(mouse.x-W/2)/.78);const result={dx,dy,swapWeapon:edge(5)||keys.KeyR&&!prev.r,shoot:mouse.down||b(7)||keys.KeyJ,melee:edge(2)||keys.KeyE&&!prev.e,dash:edge(1)||keys.Space&&!prev.space,ability:edge(3)||keys.KeyQ&&!prev.q,heal:edge(4)||keys.KeyH&&!prev.h,pause:edge(9)||keys.Escape&&!prev.esc};for(let i=0;i<buttons.length;i++)prev[i]=b(i);prev.r=!!keys.KeyR;prev.e=!!keys.KeyE;prev.space=!!keys.Space;prev.q=!!keys.KeyQ;prev.h=!!keys.KeyH;prev.esc=!!keys.Escape;return result}
//@@ADDED-BEGIN
/* ---- RANGED-CULTIST: всё ниже — новый код прототипа ---- */
function countShooters(){let n=0;for(const e of enemies)if(e.type==='shooter'&&e.hp>0)n++;return n}
/* Тип нового врага волны: стрелок — только после spawnFromTime и пока живых стрелков меньше maxShooters (гипотеза 5). */
function pickSpawnType(){
  const C=RangedCultist.CONFIG;
  if(!sandboxMode&&t>=C.spawnFromTime&&countShooters()<C.maxShooters&&Math.random()<C.spawnShare)return 'shooter';
  return Math.random()<Math.min(.28,t/200)?'brute':'grunt';
}
/* Виден ли корень врага на экране (та же проекция, что и в render). */
function onScreen(wx,wy){const d=WorldProjection.delta(wx-p.x,wy-p.y);return RangedCultist.isVisible(W/2+d.x,H/2+d.y,W,H)}
function updateShooter(e,dt){
  const out=RangedCultist.step(e,{hx:p.x,hy:p.y,visible:onScreen(e.x,e.y),projectiles:enemyShots.length},dt);
  if(out.fired)enemyShots.push(out.fired);
}
/* Меч X и импульс Y срывают замах (в recover); пули RT эту функцию не вызывают. */
function interruptShooter(e){if(e.type==='shooter')RangedCultist.interrupt(e)}
function updateEnemyShots(dt){
  const r=RangedCultist.stepProjectiles(enemyShots,{x:p.x,y:p.y,inv:p.inv},dt);
  enemyShots=r.list;
  for(const h of r.hits){p.hp-=h.damage;p.inv=RangedCultist.CONFIG.hitInvulnerability;burst(p.x,p.y,'#7fe3ff',10)}
}
function spawnAt(type,wx,wy){const e=enemy(type);e.x=wx;e.y=wy;return e}
/* Песочница: один стрелок справа на экране и три грунта вокруг; герой полностью лечится. */
function spawnSandbox(){
  enemies=[];enemyShots=[];shots=[];
  p.hp=p.max;p.heal=3;p.inv=0;
  spawnAt('shooter',p.x+215,p.y-215);
  for(const a of [Math.PI*.25,Math.PI*.75,Math.PI*1.25])spawnAt('grunt',p.x+Math.cos(a)*300,p.y+Math.sin(a)*300);
}
/* A (кнопка 0) или T — заново расставить врагов; по фронту нажатия. Кнопка A в ARCH-06.2 не используется. */
function sandboxTick(){
  if(!sandboxMode)return;
  const g=[...navigator.getGamepads?.()||[]].find(Boolean),a=!!g?.buttons?.[0]?.pressed,key=!!keys.KeyT;
  const press=(a&&!sandboxPrev.a)||(key&&!sandboxPrev.t);
  sandboxPrev.a=a;sandboxPrev.t=key;
  if(press)spawnSandbox();
}
//@@ADDED-END
function update(dt){
let k=input();
if(k.pause)paused=!paused;
if(paused){prepareCharacterPose();return;}
if(k.swapWeapon)cycleEquippedWeapon();
sandboxTick();
t+=dt;
for(let q of ['fire','melee','dash','ability','inv'])p[q]=Math.max(0,p[q]-dt);
let mag=Math.hypot(k.dx,k.dy)||1,speed=p.speed*(p.dash>.65?2.6:1);
p.vx=k.dx/mag*speed;p.vy=k.dy/mag*speed;p.x+=p.vx*dt;p.y+=p.vy*dt;
if(k.dash&&p.dash<=0){p.dash=.83;p.inv=.35;burst(p.x,p.y,'#7cb9e5',12)}
const fireNow=k.shoot&&p.fire<=0;
if(fireNow)p.fire=.17;
prepareCharacterPose();
if(fireNow){const muzzle=characterVisual.getSocket('muzzle');shots.push({x:muzzle.x,y:muzzle.y,elevationPx:muzzle.elevationPx,vx:Math.cos(p.angle)*780,vy:Math.sin(p.angle)*780,life:.8});burst(muzzle.x,muzzle.y,'#f9b65e',5)}
if(k.melee&&p.melee<=0){p.melee=.65;for(let e of enemies)if(hit(p,e,100)&&Math.cos(Math.atan2(e.y-p.y,e.x-p.x)-p.angle)>.15){damage(e,60+level*3);interruptShooter(e)}burst(p.x+Math.cos(p.angle)*50,p.y+Math.sin(p.angle)*50,'#a6d8e9',15)}
if(k.ability&&p.ability<=0){p.ability=9;for(let e of enemies)if(hit(p,e,240)){damage(e,85+level*5);interruptShooter(e)}burst(p.x,p.y,'#c6a2ff',50)}
if(k.heal&&p.heal>0&&p.hp<p.max){p.heal--;p.hp=Math.min(p.max,p.hp+55);burst(p.x,p.y,'#6bdd9e',18)}
spawn-=dt;
if(!sandboxMode&&spawn<=0&&enemies.length<85){enemy(pickSpawnType());spawn=Math.max(.23,1.3-t*.004)}
if(!sandboxMode&&t>100&&!boss){enemy('boss');boss=true}
for(let s of shots){s.x+=s.vx*dt;s.y+=s.vy*dt;s.life-=dt;for(let e of enemies)if(e.hp>0&&hit(s,e,e.r+5)){damage(e,27+level*2);s.life=0;break}}
shots=shots.filter(s=>s.life>0);
for(let e of enemies){if(e.hp<=0)continue;e.flash=Math.max(0,(e.flash||0)-dt);e.knock=Math.max(0,(e.knock||0)-dt);e.attack-=dt;e.windup=Math.max(0,(e.windup||0)-dt);e.special=Math.max(0,(e.special||0)-dt);let d=Math.hypot(p.x-e.x,p.y-e.y)||1,ux=(p.x-e.x)/d,uy=(p.y-e.y)/d;if(e.type==='shooter'){updateShooter(e,dt)}else if(e.type==='grunt'){e.x+=ux*e.speed*dt-ux*(e.knock>0?90*dt:0);e.y+=uy*e.speed*dt-uy*(e.knock>0?90*dt:0);if(d<e.r+20&&e.attack<=0&&p.inv<=0){p.hp-=7;p.inv=.4;e.attack=.8;burst(p.x,p.y,'#e35d62',10)}}else if(e.type==='brute'){if(e.windup>0){if(e.windup<=dt&&d<e.r+65&&p.inv<=0){p.hp-=21;p.inv=.55;burst(p.x,p.y,'#f5a464',18)}}else if(d<e.r+65&&e.attack<=0){e.windup=.75;e.attack=2.2}else{e.x+=ux*e.speed*dt-ux*(e.knock>0?90*dt:0);e.y+=uy*e.speed*dt-uy*(e.knock>0?90*dt:0)}}else{if(e.windup>0){if(e.windup<=dt&&d<145&&p.inv<=0){p.hp-=25;p.inv=.6;burst(p.x,p.y,'#e575b6',25)}}else if(d<145&&e.attack<=0){e.windup=1.1;e.attack=4}else{let speed=e.special<=0&&d>180?e.speed*2.6:e.speed;e.x+=ux*speed*dt-ux*(e.knock>0?90*dt:0);e.y+=uy*speed*dt-uy*(e.knock>0?90*dt:0);if(e.special<=0)e.special=5}}}
enemies=enemies.filter(e=>e.hp>0);updateEnemyShots(dt);
for(let d of drops)if(hit(d,p,30)){p.hp=Math.min(p.max,p.hp+20);d.used=true;burst(d.x,d.y,'#6bdd9e')}
drops=drops.filter(d=>!d.used);
for(let a of particles){a.x+=a.vx*dt;a.y+=a.vy*dt;a.life-=dt}
particles=particles.filter(a=>a.life>0);
prepareCharacterPose();
if(p.hp<=0){running=false;document.getElementById('start').style.display='grid';document.querySelector('#start h1').textContent='БОЕЦ ПАЛ';document.querySelector('#start p').textContent=`Время ${Math.floor(t)} сек · Убийств ${kills} · Уровень ${level}`;document.getElementById('play').textContent='Повторить'}}
