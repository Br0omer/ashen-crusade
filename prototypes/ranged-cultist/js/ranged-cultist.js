/* RANGED-CULTIST: чистая модель стрелка-культиста. Нет DOM, canvas и глобального состояния игры.
 *
 * ВСЕ ЧИСЛА В CONFIG — ГИПОТЕЗЫ ПРОТОТИПА, НЕ ФИНАЛЬНЫЙ БАЛАНС. Их проверяет владелец на планшете;
 * после проверки значения меняются в одном месте (здесь) и в docs/ranged-cultist.md.
 *
 * Бой стрелка:  idle -> windup(aim -> lock) -> recover -> idle.
 *   idle     — движение по дистанции и ожидание конца цикла;
 *   windup   — стоит на месте. aim (первые ~0,60 с): линия прицела следует за героем;
 *              lock (последние ~0,35 с): угол заморожен, затем ОДИН снаряд;
 *   recover  — короткая пауза после выстрела/отмены или длинная после срыва мечом/импульсом.
 * За один вызов step() происходит не более одного выстрела и не более одного перехода «idle -> windup»;
 * остаток длинного dt не переносится, а сам dt ограничен maxStep.
 */
const RangedCultist=(()=>{
'use strict';
const NOTICE='ПРОТОТИП: числа — гипотезы, не финальный баланс';
const CONFIG=Object.freeze({
  notice:NOTICE,
  hp:32,                    /* гипотеза: 30–35 */
  radius:12,
  approachSpeed:80,         /* дальше rangeMax идёт к герою */
  retreatSpeed:55,          /* «в покое медленно отступает» */
  rangeMin:200,             /* нижняя граница рабочего диапазона 200–340 (справочно; само по себе движения не вызывает) */
  rangeMax:340,             /* дальше — идёт к герою; стрелять можно только на дистанции <= rangeMax */
  retreatEnter:170,         /* ближе — начинает отступать */
  retreatExit:220,          /* гистерезис: отступает, пока дистанция не станет >= 220 */
  windup:.95,
  lockTime:.35,             /* последние 0,35 с замаха — угол заморожен; первые windup-lockTime = 0,60 с — следует за героем */
  cycle:2.8,                /* от начала замаха до начала следующего */
  recover:.45,
  interruptRecover:1.0,     /* после срыва мечом X / импульсом Y */
  initialDelay:.6,          /* пауза после появления, до первого замаха */
  projectileSpeed:280,
  projectileDamage:11,      /* гипотеза: 10–12 */
  projectileRadius:6,
  projectileLife:2.6,
  projectileElevationPx:30, /* визуальная высота над полом в пикселях экрана; на столкновения не влияет */
  muzzleReach:16,
  heroHitRadius:16,
  hitInvulnerability:.4,
  maxShooters:5,            /* гипотеза: 4–6 живых стрелков одновременно */
  maxProjectiles:12,
  cleanupDistance:1600,
  maxStep:.1,
  screenMargin:24,
  bodyScreenHeight:30,
  spawnShare:.14,
  spawnFromTime:8
});
const EPS=1e-6;

function init(e,opts){
  const o=opts||{};
  Object.assign(e,{type:'shooter',state:'idle',phase:null,moveMode:'hold',windupLeft:0,recoverLeft:0,
    cycleLeft:o.delay===undefined?CONFIG.initialDelay:o.delay,aim:0,lockedAim:null,facing:0,
    shotsFired:0,cancelled:0,interrupts:0});
  return e;
}

function makeProjectile(s,angle){
  const c=Math.cos(angle),n=Math.sin(angle);
  return {x:s.x+c*CONFIG.muzzleReach,y:s.y+n*CONFIG.muzzleReach,vx:c*CONFIG.projectileSpeed,vy:n*CONFIG.projectileSpeed,
    angle,life:CONFIG.projectileLife,age:0,damage:CONFIG.projectileDamage,r:CONFIG.projectileRadius,
    elevationPx:CONFIG.projectileElevationPx};
}

/* ctx: {hx,hy: позиция героя, visible: стрелок виден на экране, projectiles: число активных снарядов врагов} */
function step(s,ctx,dt){
  const out={fired:null,event:null};
  if(!s||!(s.hp>0)||!ctx||!Number.isFinite(dt)||dt<=0)return out;   /* мёртвый стрелок не стреляет */
  if(s.state!=='idle'&&s.state!=='windup'&&s.state!=='recover')return out;
  dt=Math.min(dt,CONFIG.maxStep);
  s.cycleLeft=Math.max(0,s.cycleLeft-dt);
  const dx=ctx.hx-s.x,dy=ctx.hy-s.y,d=Math.hypot(dx,dy),near=Number.isFinite(d)&&d>EPS;
  if(near)s.facing=Math.atan2(dy,dx);   /* при d≈0 направление сохраняется: нет деления на ноль и NaN */
  const ux=Math.cos(s.facing),uy=Math.sin(s.facing),room=(ctx.projectiles|0)<CONFIG.maxProjectiles;

  if(s.state==='windup'){
    s.windupLeft-=dt;
    if(s.phase==='aim'){
      if(near)s.aim=s.facing;
      if(s.windupLeft<=CONFIG.lockTime){s.phase='lock';s.lockedAim=s.aim;out.event='lock'}
    }
    if(s.windupLeft<=0){
      const angle=s.lockedAim;
      s.state='recover';s.phase=null;s.windupLeft=0;s.recoverLeft=CONFIG.recover;s.lockedAim=null;
      if(ctx.visible===true&&room&&Number.isFinite(angle)){out.fired=makeProjectile(s,angle);s.shotsFired++;out.event='fire'}
      else{s.cancelled++;out.event='cancel'}   /* не виден на экране или лимит снарядов: выстрела нет */
    }
    return out;
  }
  if(s.state==='recover'){
    s.recoverLeft-=dt;
    if(s.recoverLeft<=0){s.recoverLeft=0;s.state='idle';out.event='ready'}
    return out;
  }

  /* idle: движение с гистерезисом */
  if(Number.isFinite(d)){
    if(d<CONFIG.retreatEnter)s.moveMode='retreat';
    else if(s.moveMode==='retreat'){if(d>=CONFIG.retreatExit)s.moveMode=d>CONFIG.rangeMax+EPS?'approach':'hold'}
    else s.moveMode=d>CONFIG.rangeMax+EPS?'approach':'hold';
    if(s.moveMode==='retreat'){s.x-=ux*CONFIG.retreatSpeed*dt;s.y-=uy*CONFIG.retreatSpeed*dt}
    else if(s.moveMode==='approach'){
      const move=Math.min(CONFIG.approachSpeed*dt,Math.max(0,d-CONFIG.rangeMax));
      s.x+=ux*move;s.y+=uy*move;
    }
    if(s.cycleLeft<=0&&ctx.visible===true&&room&&d<=CONFIG.rangeMax+EPS){
      s.state='windup';s.phase='aim';s.windupLeft=CONFIG.windup;s.cycleLeft=CONFIG.cycle;
      s.aim=s.facing;s.lockedAim=null;out.event='windup';
    }
  }
  return out;
}

/* Срыв мечом X / импульсом Y: только во время замаха. Пули RT эту функцию не вызывают. */
function interrupt(s){
  if(!s||!(s.hp>0)||s.state!=='windup')return false;
  s.state='recover';s.phase=null;s.windupLeft=0;s.lockedAim=null;s.recoverLeft=CONFIG.interruptRecover;s.interrupts++;
  return true;
}

function distToSegment(px,py,x0,y0,x1,y1){
  const vx=x1-x0,vy=y1-y0,len2=vx*vx+vy*vy;
  let u=len2>0?((px-x0)*vx+(py-y0)*vy)/len2:0;
  u=Math.max(0,Math.min(1,u));
  return Math.hypot(px-(x0+vx*u),py-(y0+vy*u));
}

/* Движение снарядов и попадания. Проверяется отрезок пути за тик (нет туннелирования при большом dt).
 * Во время неуязвимости героя (рывок, недавнее попадание) снаряд пролетает насквозь. */
function stepProjectiles(list,hero,dt){
  const kept=[],hits=[];
  const span=Number.isFinite(dt)&&dt>0?dt:0;
  let inv=hero.inv>0?hero.inv:0;
  for(const q of list){
    if(!Number.isFinite(q.x)||!Number.isFinite(q.y)||!(q.life>0))continue;
    const x0=q.x,y0=q.y;
    const flight=Math.min(span,q.life);   /* дальность ограничена жизнью снаряда даже при длинном dt */
    q.x+=q.vx*flight;q.y+=q.vy*flight;q.life-=span;q.age=(q.age||0)+flight;
    if(distToSegment(hero.x,hero.y,x0,y0,q.x,q.y)<q.r+CONFIG.heroHitRadius&&!(inv>0)){
      hits.push({damage:q.damage,x:q.x,y:q.y});inv=CONFIG.hitInvulnerability;continue;
    }
    if(q.life<=0||!(Math.hypot(q.x-hero.x,q.y-hero.y)<=CONFIG.cleanupDistance))continue;
    kept.push(q);
  }
  return {list:kept,hits};
}

/* sx, sy — экранная точка корня стрелка; тело поднято над ней на bodyScreenHeight. */
function isVisible(sx,sy,w,h){
  const m=CONFIG.screenMargin;
  return Number.isFinite(sx)&&Number.isFinite(sy)&&sx>=m&&sx<=w-m&&sy-CONFIG.bodyScreenHeight>=m&&sy<=h-m;
}

const api=Object.freeze({NOTICE,CONFIG,init,step,interrupt,makeProjectile,stepProjectiles,isVisible});
if(typeof module!=='undefined'&&module.exports)module.exports=api;
return api;
})();
