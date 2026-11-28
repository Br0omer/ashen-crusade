/* node tests/cultist-attack-study-contract.cjs
 * Isolated viewer prototypes/cultist-attack-study/. Pure model + fake DOM; no real browser, no bitmap decoding.
 * The artistic quality is NOT judged here (owner's decision). The 0.8 s timing is an art study only: the grunt has no
 * windup in the game (checked below). Called from tests/arch062-contract.cjs. */
'use strict';
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.resolve(__dirname, '..'), PAGE = 'prototypes/cultist-attack-study/index.html';
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
const html = read(PAGE);
const near = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= eps, (msg || 'value') + ': expected ' + b + ' ± ' + eps + ', got ' + a);
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const CYCLE = .8;

function scriptText(id) {
  const m = new RegExp('<script id="' + id + '">([\\s\\S]*?)</script>').exec(html);
  assert.ok(m, 'script #' + id + ' is missing');
  return m[1];
}
function loadModel() {
  const ctx = vm.createContext({console});
  vm.runInContext(scriptText('model'), ctx, {filename: 'cultist-model.js'});
  return vm.runInContext('CultistAttack', ctx);
}
const geometry = (M, v, t) => M.solve(M.poseAt(v, t));

function staticPage() {
  const ids = ['c', 'start', 'play', 'hero-preview', 'asset-status', 'readout', 'note', 'toggle', 'prev', 'next',
    'var-0', 'var-1', 'pose-0', 'pose-1', 'pose-2', 'pose-3'];
  for (const id of ids) assert.match(html, new RegExp('\\bid="' + id + '"'), 'element #' + id);
  assert.match(html, /<button id="play"[^>]*\bdisabled\b/, '#play starts disabled until the hero is loaded');
  const refs = [...html.matchAll(/\b(?:src|href)\s*=\s*"([^"]*)"/g)].map(m => m[1]);
  assert.equal(refs.length, 1);
  assert.equal(refs[0], '../../arch062/assets/hero-approved.webp', 'the only external file is the approved hero image');
  assert.ok(fs.existsSync(path.join(root, 'arch062/assets/hero-approved.webp')));
  assert.ok(!/https?:\/\//i.test(html) && !/url\s*\(/i.test(html) && !/<script[^>]+src=/i.test(html), 'standalone page');
  assert.ok(!/user-scalable\s*=\s*no|maximum-scale/i.test(html), 'browser zoom stays available on the tablet');
  assert.match(html, /min-height:56px/);
  assert.match(html, /touch-action:manipulation/);
  const banned = /Math\.random|Date\.now|performance\.now|shadowBlur|fillText|strokeText|createRadialGradient|createLinearGradient|setLineDash|globalAlpha|setInterval|setTimeout|@keyframes|animation\s*:|transition\s*:/;
  assert.ok(!banned.test(html), 'no text on the figures, no effects, no blinking: ' + (banned.exec(html) || [])[0]);
  // the page itself must say that it is an art study and not a game warning (text outside the canvas)
  const body = html.replace(/<style[\s\S]*?<\/style>|<script[\s\S]*?<\/script>/g, '');
  assert.match(body, /id="note"[^>]*>[^<]*Художественный этюд[^<]*нет анимации и предупреждения удара/, 'permanent note in the panel');
  assert.match(body, /Это художественный этюд/); assert.match(body, /нет ни анимации удара, ни замаха/);
  assert.match(body, /не является игровым предупреждением/);
  assert.match(body, /1:1 без увеличения/);
  console.log('PASS: cultist-attack-study: standalone page, required ids, one approved image, art-study disclaimer, no effects/text/blink APIs.');
}

function realValues(M) {
  const gameplay = read('arch062/js/gameplay.js'), render = read('arch062/js/render.js'), visual = read('arch062/js/composite-visual.js');
  // the grunt: radius 12, immediate hit at d < r + 20 with a 0.8 s cooldown, 7 damage, and NO windup of its own
  assert.match(gameplay, /\[45,rand\(55,85\),12,/, 'grunt radius 12');
  const grunt = /if\(e\.type==='grunt'\)\{([\s\S]*?)\}else if/.exec(gameplay);
  assert.ok(grunt, 'grunt branch of update()');
  assert.match(grunt[1], /d<e\.r\+20&&e\.attack<=0&&p\.inv<=0/, 'grunt strike trigger r+20');
  assert.match(grunt[1], /p\.hp-=7/, 'grunt damage 7');
  assert.match(grunt[1], /e\.attack=\.8/, 'grunt cooldown 0.8');
  assert.ok(!/windup/.test(grunt[1]), 'the grunt has no windup in the game: the study timing is not a game warning');
  assert.match(render, /drawImage\(cultistSheet,frame\*64,0,64,64,q\.x-32,q\.y-57,64,64\)/, 'cultist 64x64 drawn 1:1');
  assert.match(render, /ellipse\(q\.x,q\.y\+3,e\.r\*\.85,e\.r\*\.32/, 'enemy shadow');
  assert.match(visual, /ellipse\(screenRoot\.x,screenRoot\.y\+1,22,7/, 'hero shadow');
  assert.match(render, /characterVisual\.render\(x,iso\(p\.x,p\.y\)\)/, 'hero drawn at 1:1 through the shared projection');
  const g = M.GAME;
  assert.equal(g.cooldown, .8); assert.equal(g.cultistRadius, 12); assert.equal(g.reachBeyondRadius, 20); assert.equal(g.damage, 7);
  near(g.cultistShadow.rx, g.cultistRadius * .85, 1e-12); near(g.cultistShadow.ry, g.cultistRadius * .32, 1e-12);
  assert.equal(g.cultistShadow.dy, 3);
  assert.equal(g.cultistSprite.w, 64); assert.equal(g.cultistSprite.h, 64);
  assert.equal(g.cultistSprite.dx, -32); assert.equal(g.cultistSprite.dy, -57);

  // sprite sheet: 4 frames of 64x64; the first frame's rows/columns give the real silhouette
  const svg = read('arch062/assets/cultist-sprites.svg');
  assert.match(svg, /width="256" height="64"/);
  const first = /<g transform="translate\(0 0\)"[^>]*>([\s\S]*?)<\/g>/.exec(svg);
  assert.ok(first, 'first sprite frame');
  const rects = [...first[1].matchAll(/<rect x="(\d+)" y="(\d+)" width="(\d+)" height="(\d+)"/g)].map(m => m.slice(1).map(Number));
  assert.ok(rects.length > 10);
  const topRow = Math.min(...rects.map(r => r[1])), rightCol = Math.max(...rects.map(r => r[0] + r[2]));
  assert.equal(topRow, g.cultistSprite.headTopRow);
  const spriteHeight = -g.cultistSprite.dy - topRow; // above the root
  const spriteReach = rightCol + g.cultistSprite.dx; // weapon tip in front of the root
  assert.equal(spriteHeight, 46); assert.equal(spriteReach, 32);

  const ctx = vm.createContext({});
  vm.runInContext(read('arch062/js/projection.js') + '\n' + read('arch062/js/composite-definition.js') +
    '\nglobalThis.P=WorldProjection;globalThis.D=COMPOSITE_HERO_DEFINITION;', ctx);
  const P = ctx.P, D = ctx.D;
  for (const x of [-170, -59, 0, 37, 59, 200]) for (const y of [-200, -59, 0, 12, 59, 170]) {
    const a = P.delta(x, y), b = M.iso(x, y);
    near(b.x, a.x, 1e-12, 'iso x'); near(b.y, a.y, 1e-12, 'iso y');
  }
  assert.equal(g.heroDisplayHeight, D.displayHeight);
  assert.equal(g.heroSourceHeight, D.height);
  assert.equal(g.heroSourceWidth, D.width);
  near(g.heroAnchor.x, D.anchor.x, 1e-12); near(g.heroAnchor.y, D.anchor.y, 1e-12);
  near(M.HERO.scale, D.displayHeight / D.height, 1e-12, 'hero scale');
  // the still hero stands exactly where a grunt strikes from: inside r + 20, on the same screen row (side view)
  const w = M.HERO.world, d = Math.hypot(w.x, w.y);
  assert.ok(d < g.cultistRadius + g.reachBeyondRadius, 'hero distance ' + d);
  assert.ok(d > g.cultistRadius + g.reachBeyondRadius - 6, 'hero not far from the trigger distance ' + d);
  const h = M.iso(w.x, w.y);
  near(h.y, 0, 1e-12, 'hero on the cultist screen row'); assert.ok(h.x > 25 && h.x < 45, 'hero screen offset ' + h.x);
  // idle stance: head top and blade reach agree with the shipped sprite (the study is not bigger than the game cultist)
  for (let v = 0; v < M.VARIANTS.length; v++) {
    const stance = geometry(M, v, 0);
    const headTop = -(stance.head.y - M.BODY.headH / 2);
    assert.ok(Math.abs(headTop - spriteHeight) <= 6, M.VARIANTS[v].id + ' height ' + headTop + ' vs sprite ' + spriteHeight);
    assert.ok(Math.abs(stance.tip.x - spriteReach) <= 8, M.VARIANTS[v].id + ' stance blade reach ' + stance.tip.x + ' vs sprite ' + spriteReach);
    assert.ok(Math.abs(M.BODY.hemHalf - 17) <= 1, 'robe width as in the sprite (±17)');
  }
  console.log('PASS: cultist-attack-study: grunt r12, trigger r+20, cooldown .8, NO windup, sprite 64x64 1:1, height 46 / reach 32, projection .78/.39, hero scale .375 match ARCH-06.2 sources.');
}

function timing(M) {
  assert.equal(M.VARIANTS.length, 2);
  assert.deepEqual(Array.from(M.VARIANTS, x => x.id), ['chop', 'thrust']);
  assert.equal(M.VARIANTS[0].label, 'A · Рубящий сверху вниз'); assert.equal(M.VARIANTS[1].label, 'B · Колющий выпад');
  assert.equal(M.CYCLE, CYCLE); assert.equal(M.CYCLE, M.GAME.cooldown);
  near(M.REST_AT, .70, 1e-12, 'rest hold starts exactly at .70 (approved .70-.80 window)'); assert.ok(M.REST_AT < M.CYCLE);
  near(M.CYCLE - M.REST_AT, .10, 1e-12, 'rest hold lasts .10 s up to the .80 loop end');
  assert.deepEqual(Array.from(M.TIMES), [0, .24, .36, .56]);
  M.VARIANTS.forEach((V, v) => {
    assert.deepEqual(Array.from(V.keys, x => x.id), ['stance', 'windup', 'strike', 'return']);
    assert.deepEqual(Array.from(V.keys, x => x.t), [0, .24, .36, .56]);
    const k = V.keys;
    near(k[2].t - k[0].t, .36, 1e-12); near(k[1].t - k[0].t, .24, 1e-12); near(k[2].t - k[1].t, .12, 1e-12);
    near(k[3].t - k[2].t, .20, 1e-12); near(M.CYCLE - k[3].t, .24, 1e-12);
    for (const key of k) for (const name of M.PARAMS) near(M.poseAt(v, key.t)[name], key.pose[name], 1e-12, V.id + ' ' + key.id + '.' + name);
    const eps = 1e-6, at = (t, field) => M.phaseAt(v, t)[field];
    assert.equal(at(0, 'key'), 0); assert.equal(at(M.CYCLE, 'key'), 0); assert.equal(at(-1e-4, 'segment'), 3);
    assert.equal(at(.24 - eps, 'segment'), 0); assert.equal(at(.24, 'key'), 1); assert.equal(at(.24 + eps, 'segment'), 1);
    assert.equal(at(.36 - eps, 'segment'), 1); assert.equal(at(.36, 'key'), 2); assert.equal(at(.36 + eps, 'segment'), 2);
    assert.equal(at(.56 - eps, 'segment'), 2); assert.equal(at(.56, 'key'), 3); assert.equal(at(.56 + eps, 'segment'), 3);
    assert.equal(at(M.CYCLE - eps, 'segment'), 3);
    const n = V.names;
    assert.equal(M.phaseAt(v, .1).text, n[0] + ' → ' + n[1]); assert.equal(M.phaseAt(v, .7).text, n[3] + ' → ' + n[0]);
    assert.equal(M.phaseAt(v, .36).text, n[2]);
    const player = M.createPlayer(); player.setVariant(v); player.play();
    const crossed = {};
    for (let i = 0; i < 800; i++) {
      player.advance(.001);
      for (const key of k) if (key.t > 0 && crossed[key.id] === undefined && player.time >= key.t - 1e-9) crossed[key.id] = i + 1;
    }
    assert.ok(Math.abs(crossed.windup - 240) <= 1 && Math.abs(crossed.strike - 360) <= 1 && Math.abs(crossed['return'] - 560) <= 1, JSON.stringify(crossed));
  });
  assert.deepEqual(Array.from(M.VARIANTS[0].names), ['Стойка', 'Занос', 'Удар', 'Возврат']);
  assert.deepEqual(Array.from(M.VARIANTS[1].names), ['Стойка', 'Отвод', 'Выпад', 'Возврат']);
  console.log('PASS: cultist-attack-study: both variants, cycle 0.80 s = grunt cooldown, phases .24/.12/.20/.24, boundaries and wrap (art timing, not a game warning).');
}

function bodyLanguage(M) {
  const B = M.BODY, hx = M.iso(M.HERO.world.x, M.HERO.world.y).x, nearEdge = hx - M.HERO.bodyHalf;
  const fist = g => g.nearArm.fist;
  for (let v = 0; v < 2; v++) {
    const id = M.VARIANTS[v].id, gs = M.VARIANTS[v].keys.map(k => geometry(M, v, k.t)), [g0, g1, g2, g3] = gs;
    const headTop = g => g.head.y - B.headH / 2;
    // common: windup shifts weight/torso/head back and turns the striking shoulder back; the strike goes forward
    assert.ok(g1.lean <= g0.lean - .2, id + ' torso leans back'); assert.ok(g1.hip.x <= g0.hip.x - 2.5, id + ' hips back');
    assert.ok(g1.head.x <= g0.head.x - 5, id + ' head back'); assert.ok(g1.nearShoulder.x < g1.farShoulder.x, id + ' striking shoulder back');
    assert.ok(g2.lean >= g0.lean + .25, id + ' strike leans forward'); assert.ok(g2.hip.x >= g0.hip.x + 3, id + ' hips forward');
    assert.ok(g2.head.x >= g0.head.x + 8, id + ' head forward'); assert.ok(g2.nearShoulder.x > g2.farShoulder.x, id + ' striking shoulder forward');
    // the strike reaches the hero's body but does not go through it
    assert.ok(g2.tip.x >= nearEdge + 4 && g2.tip.x <= hx + 18, id + ' tip ' + g2.tip.x + ' vs hero body ' + nearEdge + '..' + hx);
    assert.ok(fist(g2).x < hx, id + ' hand does not pass the hero root');
    assert.ok(g2.nearArm.reach >= .75 && g2.nearArm.reach < .98, id + ' reach ' + g2.nearArm.reach);
    assert.ok(g2.tip.y > -40 && g2.tip.y < -5, id + ' strike height ' + g2.tip.y);
    // all four poses are mutually distinct by the blade tip and by the body
    for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) {
      assert.ok(dist(gs[i].tip, gs[j].tip) >= 8, id + ' tip ' + i + '/' + j + ' ' + dist(gs[i].tip, gs[j].tip));
      assert.ok(dist(gs[i].head, gs[j].head) >= 3 || Math.abs(gs[i].hip.x - gs[j].hip.x) >= 1.5 || Math.abs(gs[i].lean - gs[j].lean) >= .05, id + ' body ' + i + '/' + j);
    }
    // return: between stance and strike
    assert.ok(g3.lean < g2.lean && g3.lean > g0.lean, id + ' return lean between');
    // the strike is the fastest move of the blade tip
    const speed = (a, b) => { let m = 0; for (let t = a; t < b; t += .001) m = Math.max(m, dist(geometry(M, v, t).tip, geometry(M, v, t + .001).tip)); return m; };
    const sStrike = speed(.24, .36);
    for (const [a, b] of [[0, .24], [.36, .56], [.56, .8]]) assert.ok(sStrike > 1.5 * speed(a, b), id + ' strike speed vs ' + a);
    const mono = (arr, sign) => arr.every((x, i) => i === 0 || sign * (x - arr[i - 1]) >= -.2);
    const series = (a, b, f) => { const out = []; for (let t = a; t <= b + 1e-9; t += .005) out.push(f(geometry(M, v, t))); return out; };
    if (v === 0) {
      // A: blade over the head at the windup, the hand rises, then comes down in front of the body
      assert.ok(g1.tip.y <= headTop(g1) - 4, 'chop: blade above the head at the windup ' + g1.tip.y + ' vs ' + headTop(g1));
      assert.ok(g1.tip.x < g1.head.x, 'chop: blade raised behind the head centre');
      assert.ok(fist(g1).x + B.handR <= g1.head.x - B.headW / 2 + 4, 'chop: hand clear behind the hood');
      assert.ok(fist(g1).y < g1.head.y + 2, 'chop: hand at head height or above');
      assert.ok(g1.angle < -1.5 && g1.angle > -2.6, 'chop: blade pointing up (and a little back) at the windup');
      assert.ok(g2.angle > .3 && g2.angle < 1.2, 'chop: blade pointing down and forward at the strike');
      assert.ok(g2.tip.y >= g1.tip.y + 35, 'chop: the tip travels down by 35+ px');
      assert.ok(fist(g3).y > fist(g2).y + 4, 'chop: hand dropped in the return');
      assert.ok(mono(series(0, .24, g => fist(g).y), -1), 'stance -> windup raises the hand');
      assert.ok(mono(series(.24, .36, g => fist(g).y), 1), 'windup -> strike lowers the hand');
      assert.ok(mono(series(0, .24, g => g.angle), -1) && mono(series(.24, .36, g => g.angle), 1), 'blade angle sweeps once, one way');
    } else {
      // B: blade drawn back to the hip, level thrust forward at chest height of the cultist
      assert.ok(fist(g1).x <= fist(g0).x - 25, 'thrust: hand drawn back');
      assert.ok(fist(g1).x + B.handR < g1.hip.x, 'thrust: hand behind the hips at the windup');
      assert.ok(Math.abs(g1.angle) < .3 && Math.abs(g2.angle) < .3 && Math.abs(g0.angle) < .3, 'thrust: blade stays level');
      assert.ok(g2.tip.x >= Math.max(g0.tip.x, g1.tip.x, g3.tip.x) + 10, 'thrust: the strike reaches farthest forward');
      assert.ok(g2.tip.y < -15 && g2.tip.y > -35, 'thrust: tip at chest height');
      assert.ok(mono(series(0, .24, g => fist(g).x), -1), 'stance -> windup pulls the hand back');
      assert.ok(mono(series(.24, .36, g => fist(g).x), 1), 'windup -> strike pushes the hand forward');
      assert.ok(mono(series(.36, .56, g => fist(g).x), -1), 'strike -> return pulls the hand back');
    }
  }
  // the two attacks differ clearly: blade over the head vs hand low behind the hips
  const a1 = geometry(M, 0, .24), b1 = geometry(M, 1, .24);
  assert.ok(dist(a1.tip, b1.tip) > 40, 'windups of A and B are different pictures');
  console.log('PASS: cultist-attack-study: A chop (blade over the head, down in front) and B thrust (hand drawn back, level lunge) read by the body; strike reaches the hero body, fastest move.');
}

function smoothness(M) {
  const joints = g => [g.nearArm.fist, g.nearArm.elbow, g.farArm.fist, g.farArm.elbow, g.tip, g.head, g.nearShoulder,
    g.farShoulder, g.backLeg.knee, g.frontLeg.knee, g.hip, g.center];
  for (let v = 0; v < 2; v++) {
    const id = M.VARIANTS[v].id;
    let worst = 0, maxReach = 0, minHand = 99;
    for (let t = 0; t < M.CYCLE; t += .001) {
      const a = geometry(M, v, t), b = geometry(M, v, t + .001), ja = joints(a), jb = joints(b);
      ja.forEach((p, i) => { worst = Math.max(worst, dist(p, jb[i])); });
      assert.ok(!a.backLeg.clamped && !a.frontLeg.clamped, id + ' legs reach the planted feet at ' + t);
      near(a.backLeg.foot.x, M.FEET.back.x, 1e-12); near(a.frontLeg.foot.y, M.FEET.front.y, 1e-12);
      for (const arm of [a.nearArm, a.farArm]) maxReach = Math.max(maxReach, arm.reach);
      minHand = Math.min(minHand, dist(a.nearArm.fist, a.nearShoulder));
      for (const p of joints(a)) assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y));
    }
    assert.ok(worst <= 1.6, id + ' max joint step per millisecond ' + worst);
    assert.ok(maxReach < .98, id + ' arms never lock out ' + maxReach);
    assert.ok(minHand >= 6, id + ' hand never collapses into the shoulder ' + minHand);
    // loop closure: position and speed on both sides of the return -> stance join
    const h = 1e-4, g0 = joints(geometry(M, v, 0)), gEnd = joints(geometry(M, v, M.CYCLE - 1e-9));
    g0.forEach((p, i) => near(dist(p, gEnd[i]), 0, 1e-6, id + ' wrap position of joint ' + i));
    const before = joints(geometry(M, v, -h)), after = joints(geometry(M, v, h));
    g0.forEach((p, i) => {
      const vb = dist(p, before[i]) / (h * 1000), va = dist(p, after[i]) / (h * 1000);
      assert.ok(vb < 1e-3 && va < 1e-3, id + ' joint ' + i + ' rests at the join: ' + vb + ' / ' + va);
    });
    // rest hold: the return settles exactly into the stance pose until the loop restarts
    const s = joints(geometry(M, v, 0));
    // fixed approved window .70-.80 (not derived from REST_AT, so the criterion cannot be loosened by the model); both ends inclusive
    for (let n = 140; n <= 160; n++) { const t = n * .005; joints(geometry(M, v, t)).forEach((p, i) => near(dist(p, s[i]), 0, 1e-9, id + ' rest ' + t)); }
    // ...and the pose is still genuinely moving before the window opens
    const pre = joints(geometry(M, v, .65)); assert.ok(pre.some((p, i) => dist(p, s[i]) > 1e-3), id + ' still settling at .65 (rest does not start early)');
    // no overshoot between neighbouring knots
    const knots = M.VARIANTS[v].knots;
    for (let t = 0; t < M.CYCLE; t += .001) {
      let i = knots.length - 1; while (i > 0 && t < knots[i].t) i--;
      const j = (i + 1) % knots.length, p = M.poseAt(v, t);
      for (const name of M.PARAMS) {
        const a = knots[i].values[name], b = knots[j].values[name];
        assert.ok(p[name] >= Math.min(a, b) - 1e-9 && p[name] <= Math.max(a, b) + 1e-9, id + ' ' + name + ' overshoots at ' + t);
      }
    }
    // the cultist body stays at its own size: nothing leaves a 120 x 80 box around the root
    for (let t = 0; t < M.CYCLE; t += .01) for (const p of joints(geometry(M, v, t)))
      assert.ok(p.x > -60 && p.x < 60 && p.y > -70 && p.y < 10, id + ' joint inside the sprite-sized box: ' + p.x + ',' + p.y);
  }
  console.log('PASS: cultist-attack-study: continuous joints (≤1.6 px/ms), rest at the return -> stance join, no overshoot, no arm lock-out, planted feet, sprite-sized envelope.');
}

function playerControls(M) {
  const p = M.createPlayer();
  assert.equal(p.time, 0); assert.equal(p.playing, false); assert.equal(p.variant, 0);
  assert.equal(p.advance(.5), 0, 'paused player does not move');
  p.play(); p.advance(.05); p.advance(.05); p.advance(.03); near(p.time, .13, 1e-12);
  p.toggle(); assert.equal(p.playing, false); p.advance(.3); near(p.time, .13, 1e-12, 'pause freezes the time');
  p.toggle(); p.advance(.05); near(p.time, .18, 1e-12, 'resume continues from the same time');
  p.advance(5); near(p.time, .28, 1e-12, 'a long frame is clamped to 0.1 s');
  p.advance(NaN); p.advance(-1); near(p.time, .28, 1e-12);
  const rangeError = e => e && e.name === 'RangeError'; // the model runs in another vm realm
  assert.equal(p.select(2), 2); assert.equal(p.time, .36); assert.equal(p.playing, false, 'selecting a pose stops there');
  assert.equal(p.activeKey(), 2); p.advance(.1); assert.equal(p.time, .36);
  p.play(); assert.equal(p.select(3), 3); assert.equal(p.time, .56); assert.equal(p.playing, false);
  assert.throws(() => p.select(4), rangeError); assert.throws(() => p.select(-1), rangeError); assert.throws(() => p.select(1.5), rangeError);
  assert.throws(() => p.setVariant(2), rangeError); assert.throws(() => p.setVariant(-1), rangeError); assert.throws(() => p.setVariant(.5), rangeError);
  p.select(0); assert.equal(p.step(1), 1); assert.equal(p.time, .24); assert.equal(p.step(1), 2); assert.equal(p.step(1), 3);
  assert.equal(p.step(1), 0); assert.equal(p.time, 0, 'next after the return wraps to the stance');
  assert.equal(p.step(-1), 3); assert.equal(p.time, .56, 'previous before the stance wraps to the return');
  assert.equal(p.step(-1), 2); assert.equal(p.step(-1), 1); assert.equal(p.step(-1), 0);
  p.play(); p.advance(.05); p.pause(); assert.equal(p.step(1), 1);
  p.select(0); p.play(); p.advance(.05); p.pause();
  assert.equal(p.step(-1), 0, 'previous from the middle of the stance -> windup goes to the stance'); assert.equal(p.playing, false);
  p.select(0); p.play(); for (let i = 0; i < 7; i++) p.advance(.1); p.pause(); near(p.time, .7, 1e-9);
  assert.equal(p.step(1), 0); p.select(0); p.play(); for (let i = 0; i < 7; i++) p.advance(.1); p.pause();
  assert.equal(p.step(-1), 3, 'previous from the rest hold -> return');
  // switching the attack keeps the moment of the cycle and the playback state
  const q = M.createPlayer(); q.play(); q.advance(.05); q.advance(.05);
  assert.equal(q.setVariant(1), 1); assert.equal(q.variant, 1); near(q.time, .1, 1e-12); assert.equal(q.playing, true);
  q.pause(); q.select(2); assert.equal(q.time, .36); assert.equal(q.setVariant(0), 0); near(q.time, .36, 1e-12); assert.equal(q.activeKey(), 2);
  // 60 fps playback: key poses are reached on the expected frame and the loop closes
  const r = M.createPlayer(); r.play();
  const hit = {};
  for (let f = 1; f <= 48; f++) {
    r.advance(1 / 60);
    for (const k of M.VARIANTS[0].keys) if (k.t > 0 && hit[k.id] === undefined && r.time >= k.t - 1e-9) hit[k.id] = f;
  }
  assert.equal(hit.windup, 15); assert.equal(hit.strike, 22); assert.equal(hit['return'], 34);
  assert.ok(Math.min(r.time, M.CYCLE - r.time) < 1e-6, 'after 48 frames the loop is back at the stance: ' + r.time);
  console.log('PASS: cultist-attack-study: play/pause, 0.1 s frame clamp, exact stop on poses, step/wrap, variant switch keeps time, 60 fps frame counts.');
}

function makeEnv(heroOk) {
  const log = [], raf = [], docListeners = {}, els = {};
  const ctx = new Proxy({}, {
    get(o, k) { if (k in o) return o[k]; return (...a) => { log.push([String(k), ...a]); }; },
    set(o, k, v) { log.push(['set:' + String(k), v]); o[k] = v; return true; }
  });
  function el(id, extra) {
    const listeners = {}, e = {
      id, style: {}, textContent: '', disabled: false, attrs: {}, classes: new Set(), listeners,
      addEventListener(type, fn) { (listeners[type] = listeners[type] || []).push(fn); },
      setAttribute(k, v) { e.attrs[k] = String(v); },
      classList: {toggle(c, on) { if (on) e.classes.add(c); else e.classes.delete(c); }},
      click() { if (!e.disabled) (listeners.click || []).forEach(f => f({type: 'click'})); },
      ...extra
    };
    els[id] = e; return e;
  }
  const canvas = el('c', {clientWidth: 1138, clientHeight: 640, width: 0, height: 0, getContext: () => ctx});
  const hero = el('hero-preview', {complete: true, naturalWidth: heroOk ? 208 : 0, naturalHeight: heroOk ? 256 : 0});
  const names = ['Стойка', 'Занос', 'Удар', 'Возврат'];
  for (const id of ['start', 'play', 'asset-status', 'readout', 'toggle', 'prev', 'next', 'var-0', 'var-1']) el(id);
  names.forEach((n, i) => { el('pose-' + i).textContent = n; });
  els.play.disabled = true; els['asset-status'].textContent = 'Загружаем изображение героя…';
  for (const id of ['toggle', 'prev', 'next', 'var-0', 'var-1', 'pose-0', 'pose-1', 'pose-2', 'pose-3']) els[id].disabled = true;
  const document = {
    getElementById(id) { assert.ok(els[id], 'view asks for a missing #' + id); return els[id]; },
    addEventListener(type, fn) { docListeners[type] = fn; }
  };
  const sandbox = vm.createContext({console, document, innerWidth: 1138, innerHeight: 712, devicePixelRatio: 2.4,
    addEventListener() {}, requestAnimationFrame(fn) { raf.push(fn); }});
  vm.runInContext(scriptText('model'), sandbox, {filename: 'cultist-model.js'});
  vm.runInContext(scriptText('view'), sandbox, {filename: 'cultist-view.js'});
  return {
    els, canvas, hero, log, raf, docListeners,
    tick(ms) { const f = raf.shift(); assert.ok(f, 'a frame is always scheduled'); log.length = 0; f(ms); return log.slice(); },
    time() { const m = /(\d+\.\d\d) \/ 0\.80/.exec(els.readout.textContent); assert.ok(m, els.readout.textContent); return Number(m[1]); }
  };
}

function isTranslucentColor(value) {
  if (typeof value !== 'string') return false;
  const hex = /^#([\da-f]{4}|[\da-f]{8})$/i.exec(value);
  if (hex) return hex[1].length === 4
    ? parseInt(hex[1][3], 16) < 15 : parseInt(hex[1].slice(6), 16) < 255;
  const rgba = /^rgba\([^,]+,[^,]+,[^,]+,\s*([\d.]+)\s*\)$/i.exec(value);
  return rgba ? Number(rgba[1]) < 1 : value.toLowerCase() === 'transparent';
}

function assertOnlyShadowsAreTranslucent(commands) {
  let fillStyle, strokeStyle, ellipseOnly = false;
  for (const [op, value] of commands) {
    if (op === 'set:fillStyle') fillStyle = value;
    if (op === 'set:strokeStyle') strokeStyle = value;
    if (op === 'beginPath') ellipseOnly = false;
    if (op === 'ellipse') ellipseOnly = true;
    if (['arc', 'rect', 'moveTo', 'lineTo', 'bezierCurveTo', 'quadraticCurveTo'].includes(op)) ellipseOnly = false;
    if (op === 'fill' || op === 'fillRect')
      assert.ok(!isTranslucentColor(fillStyle) || (op === 'fill' && ellipseOnly),
        'translucent fill is allowed only for an ellipse shadow: ' + fillStyle + ' / ' + op);
    if (op === 'stroke' || op === 'strokeRect')
      assert.ok(!isTranslucentColor(strokeStyle), 'body outlines must be opaque: ' + strokeStyle);
  }
}

function viewerBehaviour(M) {
  assert.throws(() => assertOnlyShadowsAreTranslucent([
    ['set:fillStyle', 'rgba(10, 20, 30, 0.5)'], ['beginPath'], ['lineTo', 0, 0], ['fill']
  ]), /translucent fill/, 'semi-transparent body geometry must fail the contract');
  const env = makeEnv(true), E = env.els;
  // the contract used by the CI browser smoke: hero loaded, start enabled, click hides #start, canvas has a size
  assert.ok(!E.play.disabled && E['asset-status'].textContent.includes('загружен'), E['asset-status'].textContent);
  assert.ok(env.hero.naturalWidth > 0 && env.canvas.width === Math.round(1138 * 2.4) && env.canvas.height > 0);
  assert.equal(E.start.style.display, undefined);
  E.play.click();
  assert.equal(E.start.style.display, 'none');
  assert.ok(E.toggle.textContent.includes('Пауза') && !E.prev.disabled && !E['pose-3'].disabled && !E['var-0'].disabled && !E['var-1'].disabled);
  assert.equal(E['var-0'].attrs['aria-pressed'], 'true'); assert.equal(E['var-1'].attrs['aria-pressed'], 'false');
  let now = 1000; env.tick(now);
  for (let i = 0; i < 24; i++) { now += 1000 / 60; env.tick(now); }
  near(env.time(), .4, .02, 'readout after 24 frames');
  // pause really stops
  E.toggle.click(); assert.ok(E.toggle.textContent.includes('Играть'));
  const frozen = env.time();
  for (let i = 0; i < 10; i++) { now += 1000 / 60; env.tick(now); }
  assert.equal(env.time(), frozen);
  E.toggle.click(); for (let i = 0; i < 6; i++) { now += 1000 / 60; env.tick(now); }
  assert.ok(env.time() !== frozen, 'resumed');
  // pose buttons stop exactly on the key pose and render the same picture whenever the frame is drawn
  const shots = [];
  M.VARIANTS.forEach((V, v) => {
    E['var-' + v].click();
    M.VARIANTS.forEach((_, n) => assert.equal(E['var-' + n].attrs['aria-pressed'], n === v ? 'true' : 'false'));
    assert.ok(E['var-' + v].classes.has('on'));
    V.keys.forEach((k, i) => {
      E['pose-' + i].click();
      assert.ok(E.readout.textContent.startsWith(V.short + ' · ' + k.name + ' · ' + k.t.toFixed(2)), E.readout.textContent);
      V.keys.forEach((kk, n) => { assert.equal(E['pose-' + n].attrs['aria-pressed'], n === i ? 'true' : 'false'); assert.equal(E['pose-' + n].textContent, kk.name); });
      assert.ok(E['pose-' + i].classes.has('on') && E.toggle.textContent.includes('Играть'));
      now += 16.7; const a = env.tick(now); now += 733; const b = env.tick(now);
      assert.equal(JSON.stringify(a), JSON.stringify(b), V.id + ' pose ' + k.id + ' does not flicker or move');
      assert.equal(env.time(), k.t);
      shots.push(JSON.stringify(a));
      const names = a.map(c => c[0]);
      assert.equal(names[0], 'setTransform');
      assert.ok(!names.some(n => /text|Gradient|Shadow|LineDash/i.test(n)), 'no text or effects on the canvas');
      assert.ok(!names.includes('set:globalAlpha') && !names.includes('set:shadowBlur'));
      assertOnlyShadowsAreTranslucent(a);
      const imgs = a.filter(c => c[0] === 'drawImage');
      assert.equal(imgs.length, 1); assert.equal(imgs[0][1], env.hero);
      near(imgs[0][4], 208 * M.HERO.scale, 1e-9); near(imgs[0][5], 256 * M.HERO.scale, 1e-9);
      // game scale: the viewer never scales the world (only the hero mirror -1,1 and the canvas density)
      const scales = a.filter(c => c[0] === 'scale'); assert.equal(scales.length, 1); assert.deepEqual(scales[0].slice(1), [-1, 1]);
      const st = a.find(c => c[0] === 'setTransform'); assert.equal(st[1], st[4]); assert.equal(st[1], 2.4); assert.equal(st[2], 0); assert.equal(st[3], 0);
      for (const c of a) for (const x of c.slice(1)) if (typeof x === 'number') assert.ok(Number.isFinite(x), c[0] + ' got a non-finite number');
    });
  });
  assert.equal(new Set(shots).size, 8, 'eight different pictures for four poses of two attacks');
  // previous/next with wrap, through the buttons and the keyboard (variant B is current)
  E['pose-1'].click(); E.prev.click(); assert.ok(E.readout.textContent.startsWith('Колющий · Стойка · 0.00'));
  E.next.click(); assert.ok(E.readout.textContent.startsWith('Колющий · Отвод · 0.24'));
  E['pose-3'].click(); E.next.click(); assert.ok(E.readout.textContent.startsWith('Колющий · Стойка · 0.00'));
  E.prev.click(); assert.ok(E.readout.textContent.startsWith('Колющий · Возврат · 0.56'));
  env.docListeners.keydown({key: '3'}); assert.ok(E.readout.textContent.startsWith('Колющий · Выпад · 0.36'));
  env.docListeners.keydown({key: 'a'}); assert.ok(E.readout.textContent.startsWith('Рубящий · Удар · 0.36'), E.readout.textContent);
  assert.equal(E['pose-1'].textContent, 'Занос'); assert.equal(E['var-0'].attrs['aria-pressed'], 'true');
  env.docListeners.keydown({key: 'ArrowRight'}); assert.ok(E.readout.textContent.startsWith('Рубящий · Возврат · 0.56'));
  env.docListeners.keydown({key: 'B'}); assert.ok(E.readout.textContent.startsWith('Колющий · Возврат · 0.56'));
  // variant buttons keep the moment of the cycle
  E['pose-2'].click(); E['var-0'].click(); assert.ok(E.readout.textContent.startsWith('Рубящий · Удар · 0.36'));
  // from a stop on the strike, resume plays on past the impact
  E.toggle.click(); for (let i = 0; i < 6; i++) { now += 1000 / 60; env.tick(now); }
  near(env.time(), .46, .02);
  // the return -> stance joint through the viewer: from the return the loop wraps and keeps going
  E['pose-3'].click(); E.toggle.click(); for (let i = 0; i < 24; i++) { now += 1000 / 60; env.tick(now); }
  assert.ok(env.time() < .2 || env.time() > .76, 'wrapped to the stance: ' + env.time());
  // a missing hero image keeps the viewer usable but is reported (and would fail the smoke contract)
  const bad = makeEnv(false);
  assert.ok(!bad.els.play.disabled && !bad.els['asset-status'].textContent.includes('загружен') && bad.els['asset-status'].textContent.includes('недоступно'));
  bad.els.play.click(); const frame = bad.tick(1000);
  assert.ok(!frame.some(c => c[0] === 'drawImage') && frame.length > 50);
  console.log('PASS: cultist-attack-study: fake-DOM viewer (smoke contract, A/B choice, play/pause, exact pose stops, step wrap, 1:1 scale, no text/effects, stable frames).');
}

async function run() {
  staticPage();
  const M = loadModel();
  realValues(M); timing(M); bodyLanguage(M); smoothness(M); playerControls(M); viewerBehaviour(M);
  console.log('PASS: cultist-attack-study contract (viewer logic only; art judgement, game timing and tablet QA stay with the owner).');
}
module.exports = {run};
if (require.main === module) run().catch(error => { console.error(error); process.exitCode = 1; });
