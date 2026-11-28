/* RANGED-CULTIST state: arch062/state.js plus enemy projectiles and the sandbox flag. */
let running=false,paused=false,t=0,last=0,spawn=0,shots=[],enemies=[],particles=[],drops=[],score=0,kills=0,boss=false,level=1,exp=0,needed=8;
let enemyShots=[],sandboxMode=false,sandboxPrev={a:false,t:false};
const p={x:0,y:0,vx:0,vy:0,weaponId:'rifle-default',hp:100,max:100,ammo:0,angle:0,fire:0,melee:0,dash:0,ability:0,heal:3,inv:0,speed:215};
let prev={};
/* Start / restart. sandbox=true: no automatic waves and no boss; one shooter and three grunts are placed near the hero
 * (A / T places them again). Restart clears enemy projectiles. */
function reset(sandbox){
  t=0;spawn=0;shots=[];enemies=[];particles=[];drops=[];score=0;kills=0;boss=false;level=1;exp=0;needed=8;enemyShots=[];
  Object.assign(p,{x:0,y:0,vx:0,vy:0,hp:100,max:100,fire:0,melee:0,dash:0,ability:0,heal:3,inv:0,speed:215});
  sandboxMode=sandbox===true;sandboxPrev={a:false,t:false};
  if(sandboxMode)spawn=1e9;
  running=true;paused=false;document.getElementById('start').style.display='none';prepareCharacterPose();
  if(sandboxMode)spawnSandbox();
}
document.getElementById('play').onclick=()=>reset(false);
document.getElementById('play-sandbox').onclick=()=>reset(true);
