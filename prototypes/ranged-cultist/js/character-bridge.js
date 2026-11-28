/* Composition root: only this bridge knows both gameplay state and the visual.
 * The hero definition and bitmap loader come unchanged from arch062/. Only the page-relative
 * image paths are rebased here, because the page lives two directories deeper.
 * Pose, weapon swap (RB) and start-button logic are the same as arch062/js/character-bridge.js;
 * the sandbox start button is enabled together with the normal one. */
const RANGED_HERO_DEFINITION=(base=>Object.freeze({
  ...base,
  source:arch062Asset(base.source),
  weapons:Object.freeze(base.weapons.map(w=>Object.freeze(w.addon?{...w,addon:arch062Asset(w.addon)}:{...w})))
}))(COMPOSITE_HERO_DEFINITION);
/* The visual copies the source bitmap into a canvas and reads its pixels back (getImageData), and
 * the previews use toDataURL. Both throw SecurityError if any drawn image is not origin-clean.
 * A page served by a preview host (raw.githack.com) is redirected for the .webp to another origin
 * (raw.githubusercontent.com); without CORS that image taints the canvas. The shared arch062 visual
 * creates `new Image()` without crossOrigin, so the composition root injects its own factory:
 * crossOrigin MUST be set BEFORE `src` is assigned (the visual assigns src after calling the factory).
 * On a same-origin host (GitHub Pages, local server) 'anonymous' is harmless. */
const RANGED_IMAGE_FACTORY = () => {const image=new Image();image.crossOrigin='anonymous';return image;};
let characterVisual = new CompositeCharacterViews.LayeredSpriteVisual(RANGED_HERO_DEFINITION, WorldProjection, (w,h) => {const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;return canvas;}, RANGED_IMAGE_FACTORY);
function prepareCharacterPose() {
  const moving = Math.hypot(p.vx || 0, p.vy || 0) > .001;
  return characterVisual.preparePose({
    root: {x:p.x, y:p.y}, velocity: {x:p.vx || 0, y:p.vy || 0},
    aimAngle:p.angle, time:t, weaponId:p.weaponId || 'rifle-default',
    locomotion:moving ? (p.dash>.65 ? 'dash' : 'moving') : 'idle',
    action:p.fire>.10 ? 'shoot' : p.melee>0 ? 'melee' : p.ability>8.8 ? 'ability' : 'aim',
    muzzleFlash:p.fire>.10, hurtFlash:p.inv>0 && Math.floor(t*18)%2===0
  });
}
const characterStart = document.getElementById('play');
const characterSandbox = document.getElementById('play-sandbox');
const characterStatus = document.getElementById('asset-status');
characterStart.disabled = true;
characterSandbox.disabled = true;
prepareCharacterPose();
// Failure stage is shown to the player/tester: 'load' = images, sizes, pixel readback;
// 'preview' = the DOM previews built after a successful load. Start stays blocked in both cases.
let characterStage = 'load';
function describeCharacterFailure(stage, error) {
  const name = error && error.name || 'Error', message = String(error && error.message || error).slice(0, 160);
  return 'Не удалось загрузить героя (этап: '+stage+'; '+name+': '+message+'). Начало игры заблокировано; обновите страницу.';
}
characterVisual.load().then(() => {
  characterStage = 'preview';
  prepareCharacterPose();
  refreshEquipmentView();
  document.getElementById('swap-weapon').disabled=false;
  for(const [id,part] of characterVisual.parts){const preview=document.querySelector('[data-part="'+id+'"]');if(preview)preview.src=part.toDataURL('image/png');}
  characterStatus.textContent = 'Составной герой загружен · RB / R — смена винтовки · ноги статичны · ПРОТОТИП: числа — гипотезы';
  characterStart.disabled = false;
  characterSandbox.disabled = false;
}).catch(error => {
  characterStart.disabled = true;
  characterSandbox.disabled = true;
  characterStatus.textContent = describeCharacterFailure(characterStage, error);
  console.error(error);
});

// Only the bridge mutates equipment. Health, fire cooldown and movement are untouched.
function cycleEquippedWeapon() {
  if(characterVisual.getStatus()!=='ready' || paused)return;
  const list=RANGED_HERO_DEFINITION.weapons;
  const index=list.findIndex(w=>w.id===p.weaponId);
  p.weaponId=list[(index+1)%list.length].id;
  prepareCharacterPose();refreshEquipmentView();
}
function refreshEquipmentView(){
  const weapon=RANGED_HERO_DEFINITION.weapons.find(w=>w.id===p.weaponId);
  document.getElementById('weapon-name').textContent=weapon.name;
  const canvas=characterVisual.composites.get(p.weaponId);
  if(canvas)document.getElementById('hero-preview').src=canvas.toDataURL('image/png');
}
document.getElementById('swap-weapon').onclick=cycleEquippedWeapon;
