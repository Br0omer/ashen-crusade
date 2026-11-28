/* RANGED-CULTIST render = arch062 scene + стрелок (простые геометрические формы, НЕ финальный арт) + снаряды врагов.
 * Совпадение с arch062/js/render.js проверяет tests/ranged-cultist-contract.cjs: отличия — пути к спрайтам (через arch062/),
 * ветка shooter в cultistSprite и вызовы drawEnemyGroundMarks / drawEnemyShots / drawPrototypeHud.
 * Блок между маркерами ADDED-BEGIN и ADDED-END — новый код прототипа. */
function poly(cx,cy,r,n,rot=0){x.beginPath();for(let i=0;i<n;i++){let a=rot+i*Math.PI*2/n;x[i?'lineTo':'moveTo'](cx+Math.cos(a)*r,cy+Math.sin(a)*r)}x.closePath()}const cultistSheet=new Image();cultistSheet.src=arch062Asset('assets/cultist-sprites.svg?v=060');const bruteSheet=new Image();bruteSheet.src=arch062Asset('assets/brute-sprites.svg?v=071');function bossSprite(q,e){x.save();x.translate(q.x,q.y);let pulse=Math.sin(t*3)*2;x.fillStyle='#080911b0';x.beginPath();x.ellipse(0,6,48,15,0,0,7);x.fill();x.translate(0,pulse);const r=(a,b,w,h,c)=>{x.fillStyle=c;x.fillRect(a,b,w,h)};r(-37,-42,27,48,'#202630');r(13,-42,27,48,'#202630');r(-33,-37,20,40,'#66505a');r(17,-37,20,40,'#66505a');r(-47,-100,94,68,'#1d222d');r(-41,-95,82,60,'#654750');r(-32,-88,64,49,'#91717a');r(-20,-78,40,28,'#242630');r(-7,-76,14,27,'#cf5b60');r(-60,-102,30,58,'#242a34');r(32,-102,30,58,'#242a34');r(-56,-96,26,45,'#897078');r(34,-96,25,45,'#897078');r(-49,-92,12,5,'#c8a77b');r(39,-92,12,5,'#c8a77b');r(-26,-139,53,45,'#1d222c');r(-22,-135,45,38,'#79616c');r(-17,-127,35,23,'#b59b8c');r(-14,-119,12,6,'#ff705b');r(7,-119,12,6,'#ff705b');r(-6,-107,14,5,'#2b2730');r(-71,-70,30,22,'#252b35');r(-69,-76,23,15,'#79808b');r(-80,-66,13,7,'#d2a56c');r(41,-77,40,24,'#222833');r(46,-82,28,16,'#7b838e');r(77,-72,14,7,'#c49a6a');r(-32,-91,8,31,'#2b3039');r(24,-91,8,31,'#2b3039');r(-30,-63,10,6,'#f0a866');r(20,-63,10,6,'#f0a866');x.restore()}function cultistSprite(q,e){if(e.type==='shooter'){shooterSprite(q,e);return}if(e.type==='boss'){bossSprite(q,e);return}if(e.type==='brute'&&bruteSheet.complete&&bruteSheet.naturalWidth){let frame=Math.floor(t*4+e.x*.01)%4;x.save();x.imageSmoothingEnabled=false;x.drawImage(bruteSheet,frame*96,0,96,96,q.x-48,q.y-83,96,96);x.restore();return}if(e.type==='grunt'&&cultistSheet.complete&&cultistSheet.naturalWidth){let frame=Math.floor(t*6+e.x*.01)%4;x.save();x.imageSmoothingEnabled=false;x.drawImage(cultistSheet,frame*64,0,64,64,q.x-32,q.y-57,64,64);x.restore();return}x.save();x.translate(q.x,q.y);let sc=e.type==='boss'?1.65:1.3;x.scale(sc,sc);let bob=Math.sin(t*5+e.x*.01)*1.5;x.translate(0,bob);x.fillStyle='#090b13aa';x.beginPath();x.ellipse(0,4,24,8,0,0,7);x.fill();x.fillStyle='#252934';x.fillRect(-17,-20,14,25);x.fillRect(6,-20,14,25);x.fillStyle='#78635b';x.fillRect(-15,-18,10,20);x.fillRect(8,-18,10,20);x.fillStyle='#272c36';x.fillRect(-23,-52,47,38);x.fillStyle='#765e57';x.fillRect(-20,-49,40,32);x.fillStyle='#a48671';x.fillRect(-16,-46,32,23);x.fillStyle='#3a3336';x.fillRect(-9,-40,18,17);x.fillStyle='#ae4c41';x.fillRect(-4,-38,8,13);x.fillStyle='#252b36';x.fillRect(-30,-51,17,29);x.fillRect(15,-51,17,29);x.fillStyle='#9c7e6b';x.fillRect(-28,-48,15,20);x.fillRect(17,-48,13,20);x.fillStyle='#2c303a';x.fillRect(-14,-71,29,24);x.fillStyle='#917567';x.fillRect(-11,-68,23,19);x.fillStyle='#c3a28a';x.fillRect(-8,-64,17,12);x.fillStyle='#e96b4e';x.fillRect(-7,-61,5,3);x.fillRect(5,-61,5,3);x.fillStyle='#2b2c34';x.fillRect(19,-35,30,12);x.fillStyle='#737b83';x.fillRect(25,-37,21,8);x.fillStyle='#c2a16b';x.fillRect(45,-33,9,4);x.restore()}function iso(wx,wy){const d=WorldProjection.delta(wx-p.x,wy-p.y);return {x:W/2+d.x,y:H/2+d.y}}function diamond(wx,wy,size,fill,stroke){let q=iso(wx,wy),r=size*.78,h=size*.39;x.beginPath();x.moveTo(q.x,q.y-h);x.lineTo(q.x+r,q.y);x.lineTo(q.x,q.y+h);x.lineTo(q.x-r,q.y);x.closePath();x.fillStyle=fill;x.fill();if(stroke){x.strokeStyle=stroke;x.lineWidth=1;x.stroke()}}function deckProp(wx,wy,type){let q=iso(wx,wy);x.save();x.translate(q.x,q.y);if(type===0){x.fillStyle='#151c25';x.fillRect(-23,-22,46,25);x.fillStyle='#59606a';x.fillRect(-20,-27,40,8);x.fillStyle='#987248';x.fillRect(-19,-23,38,3);for(let z=-12;z<=12;z+=12){x.fillStyle='#343a43';x.fillRect(z,-17,7,13)}}else if(type===1){x.fillStyle='#242c34';x.fillRect(-18,-18,36,20);x.fillStyle='#70717a';x.fillRect(-18,-22,36,7);x.fillStyle='#bd894e';x.fillRect(-15,-19,30,3);x.fillStyle='#e7a552';x.fillRect(-5,-28,10,6)}else{ x.fillStyle='#1b242e';x.fillRect(-12,-35,24,38);x.fillStyle='#59616c';x.fillRect(-9,-33,18,31);x.fillStyle='#bd794d';x.fillRect(-6,-27,12,5);x.fillStyle='#f0b76c';x.fillRect(-3,-25,6,3)}x.restore()}function pillar(wx,wy){let q=iso(wx,wy),h=53;x.fillStyle='#080a12aa';x.beginPath();x.ellipse(q.x+12,q.y+8,24,9,0,0,7);x.fill();x.fillStyle='#343b4b';x.beginPath();x.moveTo(q.x-13,q.y);x.lineTo(q.x-13,q.y-h);x.lineTo(q.x+1,q.y-h-7);x.lineTo(q.x+1,q.y-7);x.fill();x.fillStyle='#586073';x.beginPath();x.moveTo(q.x+1,q.y-7);x.lineTo(q.x+1,q.y-h-7);x.lineTo(q.x+14,q.y-h);x.lineTo(q.x+14,q.y);x.fill();x.fillStyle='#79808d';x.fillRect(q.x-15,q.y-h-8,30,7);x.fillStyle='#a57a48';x.fillRect(q.x-14,q.y-h-10,28,3)}
//@@ADDED-BEGIN
/* ---- RANGED-CULTIST: новый код прототипа. Простые формы, не финальный арт. ---- */
/* Стрелок: мантия-трапеция, капюшон-треугольник, посох с шаром. Цвет шара и глаз показывает фазу:
 * голубой — ожидание, жёлтый — прицеливание (линия следует за героем), красный — фиксация (линия заморожена), серый — пауза после выстрела/срыва. */
function shooterSprite(q,e){
  const C=RangedCultist.CONFIG,windup=e.state==='windup',lock=windup&&e.phase==='lock',recover=e.state==='recover';
  const charge=windup?Math.max(0,Math.min(1,1-e.windupLeft/C.windup)):0;
  const glow=lock?'#ff4d4d':windup?'#ffd36a':recover?'#7a8794':'#5ad7ff';
  x.save();x.translate(q.x,q.y);
  x.fillStyle='#1b2536';x.beginPath();x.moveTo(-18,0);x.lineTo(-9,-38);x.lineTo(9,-38);x.lineTo(18,0);x.closePath();x.fill();
  x.fillStyle='#35557a';x.beginPath();x.moveTo(-13,-2);x.lineTo(-6,-36);x.lineTo(6,-36);x.lineTo(13,-2);x.closePath();x.fill();
  x.fillStyle='#8fb4d6';x.fillRect(-13,-8,26,3);
  x.fillStyle='#202c40';x.beginPath();x.moveTo(-11,-34);x.lineTo(0,-66);x.lineTo(11,-34);x.closePath();x.fill();
  x.fillStyle='#07090f';x.beginPath();x.arc(0,-46,7,0,7);x.fill();
  x.fillStyle=glow;x.fillRect(-4,-48,3,3);x.fillRect(2,-48,3,3);
  x.fillStyle='#6d5b45';x.fillRect(15,-56,3,56);
  const orb=5+charge*4+(lock?1.5:0);
  x.globalAlpha=.35;x.fillStyle=glow;x.beginPath();x.arc(16.5,-60,orb+5,0,7);x.fill();
  x.globalAlpha=1;x.fillStyle=glow;x.beginPath();x.arc(16.5,-60,orb,0,7);x.fill();
  x.restore();
}
/* Слой пола (до сортировки объектов): линия прицеливания замаха. Пунктир тонкий голубой — следует за героем;
 * сплошная толстая красная — угол заморожен, героя нужно сместить с линии. */
function drawEnemyGroundMarks(){
  const C=RangedCultist.CONFIG;
  for(const e of enemies){
    if(e.type!=='shooter'||e.state!=='windup')continue;
    const lock=e.phase==='lock',a=lock?e.lockedAim:e.aim;
    if(!Number.isFinite(a))continue;
    const o=iso(e.x,e.y),f=iso(e.x+Math.cos(a)*(C.rangeMax+60),e.y+Math.sin(a)*(C.rangeMax+60));
    x.save();x.lineCap='round';
    if(lock){x.strokeStyle='#ff4d4d';x.lineWidth=3;x.globalAlpha=.9}
    else{x.strokeStyle='#7fe3ff';x.lineWidth=2;x.globalAlpha=.4;x.setLineDash([8,8])}
    x.beginPath();x.moveTo(o.x,o.y);x.lineTo(f.x,f.y);x.stroke();
    x.restore();
  }
  /* Тень снаряда: плоский тёмный эллипс в точке на полу, где снаряд реально сталкивается с героем. */
  for(const s of enemyShots){const q=iso(s.x,s.y);x.fillStyle='#000000a8';x.beginPath();x.ellipse(q.x,q.y,7,3.2,0,0,7);x.fill()}
}
/* Снаряд в воздухе: яркий шар на elevationPx выше своей тени, тонкая пунктирная «ножка» к полу и короткий след.
 * Цвет бирюзовый/белый — не путать с янтарными пулями героя. Рисуется после объектов, поверх героя. */
function drawEnemyShots(){
  for(const s of enemyShots){
    const lift=s.elevationPx,q=iso(s.x,s.y),tail=iso(s.x-s.vx*.06,s.y-s.vy*.06);
    x.save();x.lineCap='round';
    x.globalAlpha=.3;x.strokeStyle='#9fe9ff';x.lineWidth=1;x.setLineDash([2,3]);
    x.beginPath();x.moveTo(q.x,q.y);x.lineTo(q.x,q.y-lift);x.stroke();x.setLineDash([]);
    x.globalAlpha=.55;x.strokeStyle='#38c6ff';x.lineWidth=4;
    x.beginPath();x.moveTo(tail.x,tail.y-lift);x.lineTo(q.x,q.y-lift);x.stroke();
    x.globalAlpha=.45;x.fillStyle='#38c6ff';x.beginPath();x.arc(q.x,q.y-lift,10,0,7);x.fill();
    x.globalAlpha=1;x.fillStyle='#eaffff';x.beginPath();x.arc(q.x,q.y-lift,5,0,7);x.fill();
    x.restore();
  }
}
/* Памятка в кадре: что это прототип и что числа временные. */
function drawPrototypeHud(){
  const C=RangedCultist.CONFIG;
  x.save();
  x.fillStyle='#080b12d9';x.fillRect(12,120,285,sandboxMode?64:46);
  x.fillStyle='#ffb07a';x.font='bold 12px system-ui';x.fillText('ПРОТОТИП RANGED-CULTIST · числа — гипотезы',22,138);
  x.fillStyle='#f4e7d3';x.font='12px system-ui';x.fillText('Стрелки '+countShooters()+'/'+C.maxShooters+' · снаряды врага '+enemyShots.length,22,156);
  if(sandboxMode){x.fillStyle='#9fe9ff';x.fillText('Песочница · A / T — заново: стрелок + 3 грунта',22,174)}
  x.restore();
}
//@@ADDED-END
function render(){x.fillStyle='#090c14';x.fillRect(0,0,W,H);let extent=Math.ceil(Math.max(W,H)/60)+8,ci=Math.floor(p.x/80),cj=Math.floor(p.y/80);for(let i=ci-extent;i<=ci+extent;i++)for(let j=cj-extent;j<=cj+extent;j++){let q=iso(i*80,j*80);if(q.x< -120||q.x>W+120||q.y< -90||q.y>H+90)continue;let h=((i*73856093)^(j*19349663))>>>0;let tile=h%11;diamond(i*80,j*80,80,tile===0?'#343340':tile===1?'#2a343b':tile===2?'#3b3030':(i+j)%2?'#222b36':'#28303b','#45505a');if(tile===0||tile===1){x.strokeStyle='#756344';x.lineWidth=2;x.beginPath();x.moveTo(q.x-19,q.y);x.lineTo(q.x+19,q.y);x.moveTo(q.x,q.y-10);x.lineTo(q.x,q.y+10);x.stroke()}if(tile===2){x.fillStyle='#693d3c';x.beginPath();x.ellipse(q.x+4,q.y,16,5,.2,0,7);x.fill()}if(tile===3||tile===4){x.strokeStyle='#141d25';x.lineWidth=3;for(let k=-2;k<=2;k++){x.beginPath();x.moveTo(q.x-16+k*7,q.y-8);x.lineTo(q.x-4+k*7,q.y+8);x.stroke()}}if(tile===5){x.fillStyle='#9e7648';x.fillRect(q.x-2,q.y-2,4,4)}}drawEnemyGroundMarks();let objects=[];for(let i=ci-extent;i<=ci+extent;i++)for(let j=cj-extent;j<=cj+extent;j++){if((i*31+j*17)%29===0&&Math.abs(i)+Math.abs(j)>2)objects.push({y:(i+j)*80,draw:()=>pillar(i*80,j*80)});else if((i*11+j*23)%37===0&&Math.abs(i)+Math.abs(j)>3)objects.push({y:(i+j)*80,draw:()=>deckProp(i*80,j*80,Math.abs(i+j)%3)})}for(let d of drops)objects.push({y:d.y,draw:()=>{let q=iso(d.x,d.y);x.fillStyle='#55dfa1';x.beginPath();x.ellipse(q.x,q.y-5,9,5,0,0,7);x.fill();x.fillStyle='#9ef7bd';x.fillRect(q.x-2,q.y-15,4,10)}});for(let e of enemies)objects.push({y:e.y,draw:()=>{let q=iso(e.x,e.y);x.fillStyle='#0008';x.beginPath();x.ellipse(q.x,q.y+3,e.r*.85,e.r*.32,0,0,7);x.fill();cultistSprite(q,e);if(e.windup>0){x.save();x.globalAlpha=.3+.2*Math.sin(t*20);x.strokeStyle=e.type==='boss'?'#e77bc5':'#ffa65d';x.lineWidth=4;x.beginPath();x.ellipse(q.x,q.y+3,e.type==='boss'?110:55,e.type==='boss'?43:22,0,0,7);x.stroke();x.restore()}if(e.flash>0){x.save();x.globalAlpha=Math.min(.75,e.flash*4);x.fillStyle='#fff1cf';x.beginPath();x.ellipse(q.x,q.y-25,e.r*1.5,e.r*2.1,0,0,7);x.fill();x.restore()}x.fillStyle='#16151b';x.fillRect(q.x-e.r,q.y-e.r-26,e.r*2,4);x.fillStyle='#df6671';x.fillRect(q.x-e.r,q.y-e.r-26,e.r*2*Math.max(0,e.hp/e.max),4)}});objects.push({y:p.y,draw:()=>characterVisual.render(x,iso(p.x,p.y))});objects.sort((a,b)=>a.y-b.y);for(let o of objects)o.draw();for(let s of shots){let q=iso(s.x,s.y);x.fillStyle='#ffcc72';x.beginPath();x.arc(q.x,q.y-(s.elevationPx??12),4,0,7);x.fill()}drawEnemyShots();for(let a of particles){let q=iso(a.x,a.y);x.globalAlpha=Math.min(1,a.life*2);x.fillStyle=a.col;x.fillRect(q.x-2,q.y-13,4,4)}x.globalAlpha=1;x.fillStyle='#080b12d9';x.fillRect(12,12,285,102);x.fillStyle='#e4c68e';x.font='bold 16px system-ui';x.fillText('ПЕПЕЛЬНЫЙ КРЕСТОВЫЙ ПОХОД',22,34);x.fillStyle='#42232c';x.fillRect(22,46,255,15);x.fillStyle='#c95365';x.fillRect(22,46,255*Math.max(0,p.hp/p.max),15);x.fillStyle='#f4e7d3';x.font='12px system-ui';x.fillText('HP '+Math.max(0,Math.ceil(p.hp))+'/'+p.max+' · Уровень '+level+' · Лечение '+p.heal,22,77);x.fillText('Время '+Math.floor(t)+'с · Убийств '+kills+' · Счёт '+score,22,96);x.textAlign='right';x.fillStyle='#d9b784';x.fillText('Импульс '+(p.ability>0?p.ability.toFixed(1)+'с':'ГОТОВ')+' · '+(boss?'БОСС НА АРЕНЕ':t<100?'Босс через '+Math.ceil(100-t)+'с':'Зачистка'),W-20,28);x.textAlign='left';x.fillStyle='#e6c680';x.font='bold 15px system-ui';x.fillText(GAME_BUILD.version+' · ГЕРОЙ: '+characterVisual.getStatus(),18,H-48);drawPrototypeHud();if(paused){x.fillStyle='#000a';x.fillRect(0,0,W,H);x.fillStyle='#f0d4a3';x.textAlign='center';x.font='bold 40px system-ui';x.fillText('ПАУЗА',W/2,H/2);x.textAlign='left'}}
