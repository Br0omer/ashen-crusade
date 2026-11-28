/* node tests/brute-windup-study-contract.cjs
 * Isolated viewer prototypes/brute-windup-study/. Pure model + fake DOM; no real browser, no bitmap decoding.
 * The artistic quality is NOT judged here (owner's decision). Called from tests/arch062-contract.cjs. */
'use strict';
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.resolve(__dirname, '..'), PAGE = 'prototypes/brute-windup-study/index.html';
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
const html = read(PAGE);
const near = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= eps, (msg || 'value') + ': expected ' + b + ' ± ' + eps + ', got ' + a);
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const TAU = Math.PI * 2;

function scriptText(id) {
  const m = new RegExp('<script id="' + id + '">([\\s\\S]*?)</script>').exec(html);
  assert.ok(m, 'script #' + id + ' is missing');
  return m[1];
}
function loadModel() {
  const ctx = vm.createContext({console});
  vm.runInContext(scriptText('model'), ctx, {filename: 'brute-model.js'});
  return vm.runInContext('BruteWindup', ctx);
}
function geometry(M, t) { return M.solve(M.poseAt(t)); }

function staticPage() {
  const ids = ['c', 'start', 'play', 'hero-preview', 'asset-status', 'readout', 'toggle', 'prev', 'next',
    'pose-0', 'pose-1', 'pose-2', 'pose-3'];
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
  console.log('PASS: brute-windup-study: standalone page, required ids, one approved image, no effects/text/blink APIs.');
}

function realValues(M) {
  const gameplay = read('arch062/js/gameplay.js'), render = read('arch062/js/render.js'), visual = read('arch062/js/composite-visual.js');
  assert.match(gameplay, /e\.windup=\.75/, 'brute windup of ARCH-06.2');
  assert.match(gameplay, /type==='brute'\?\[100,42,20,/, 'brute radius 20');
  assert.match(gameplay, /d<e\.r\+65/, 'brute reach r+65');
  assert.match(render, /drawImage\(bruteSheet,frame\*96,0,96,96,q\.x-48,q\.y-83,96,96\)/, 'brute 96x96 drawn 1:1');
  assert.match(render, /ellipse\(q\.x,q\.y\+3,e\.r\*\.85,e\.r\*\.32/, 'enemy shadow');
  assert.match(visual, /ellipse\(screenRoot\.x,screenRoot\.y\+1,22,7/, 'hero shadow');
  assert.match(render, /characterVisual\.render\(x,iso\(p\.x,p\.y\)\)/, 'hero drawn at 1:1 through the shared projection');
  const g = M.GAME;
  assert.equal(g.windup, .75);
  assert.equal(g.bruteRadius, 20);
  assert.equal(g.reachBeyondRadius, 65);
  near(g.bruteShadow.rx, g.bruteRadius * .85, 1e-12); near(g.bruteShadow.ry, g.bruteRadius * .32, 1e-12);
  assert.equal(g.bruteShadow.dy, 3);
  const sprite = fs.readFileSync(path.join(root, 'arch062/assets/brute-sprites.svg'), 'utf8');
  assert.match(sprite, /width="384" height="96"/);
  assert.equal(g.bruteSprite.w, 96); assert.equal(g.bruteSprite.h, 96);
  assert.equal(g.bruteSprite.dx, -48); assert.equal(g.bruteSprite.dy, -83);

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
  // the still hero stands inside the brute's real strike reach and on the same screen row (side view)
  const w = M.HERO.world, d = Math.hypot(w.x, w.y);
  assert.ok(d < g.bruteRadius + g.reachBeyondRadius, 'hero distance ' + d);
  assert.ok(d > g.bruteRadius + 40, 'not touching the brute');
  const h = M.iso(w.x, w.y);
  near(h.y, 0, 1e-12, 'hero on the brute screen row'); assert.ok(h.x > 60);
  // brute height is that of the 96x96 sprite (rows 10..86)
  const stance = geometry(M, 0);
  const height = -(stance.head.y - 14);
  assert.ok(Math.abs(height - g.bruteSprite.rows) <= 10, 'brute height ' + height + ' vs sprite ' + g.bruteSprite.rows);
  console.log('PASS: brute-windup-study: windup .75, radius/reach, sprite 1:1, projection .78/.39, hero scale .375 match ARCH-06.2 sources.');
}

function timing(M) {
  const k = M.KEYS;
  assert.deepEqual(Array.from(k, x => x.id), ['stance', 'windup', 'strike', 'return']);
  assert.deepEqual(Array.from(k, x => x.t), [0, .55, .75, 1.3]);
  assert.equal(M.CYCLE, 2);
  near(k[2].t - k[0].t, M.GAME.windup, 1e-12, 'whole preparation stance -> strike');
  near(k[1].t - k[0].t, .55, 1e-12); near(k[2].t - k[1].t, .2, 1e-12); near(k[3].t - k[2].t, .55, 1e-12);
  near(M.CYCLE - k[3].t, .7, 1e-12);
  assert.ok(M.REST_AT > k[3].t && M.REST_AT < M.CYCLE);
  for (const key of k) for (const name of M.PARAMS) near(M.poseAt(key.t)[name], key.pose[name], 1e-12, key.id + '.' + name);
  const eps = 1e-6, at = (t, field) => M.phaseAt(t)[field];
  assert.equal(at(0, 'key'), 0); assert.equal(at(M.CYCLE, 'key'), 0); assert.equal(at(-1e-4, 'segment'), 3);
  assert.equal(at(.55 - eps, 'segment'), 0); assert.equal(at(.55, 'key'), 1); assert.equal(at(.55 + eps, 'segment'), 1);
  assert.equal(at(.75 - eps, 'segment'), 1); assert.equal(at(.75, 'key'), 2); assert.equal(at(.75 + eps, 'segment'), 2);
  assert.equal(at(1.3 - eps, 'segment'), 2); assert.equal(at(1.3, 'key'), 3); assert.equal(at(1.3 + eps, 'segment'), 3);
  assert.equal(at(M.CYCLE - eps, 'segment'), 3);
  assert.equal(M.phaseAt(.3).text, 'Стойка → Замах'); assert.equal(M.phaseAt(1.9).text, 'Возврат → Стойка');
  assert.equal(M.phaseAt(.75).text, 'Удар');
  // stepping at 1 ms through a real player
  const player = M.createPlayer(); player.play();
  let steps = 0, crossed = {};
  for (; steps < 2000; steps++) {
    player.advance(.001);
    for (const key of k) if (key.t > 0 && crossed[key.id] === undefined && player.time >= key.t - 1e-9) crossed[key.id] = steps + 1;
  }
  assert.ok(Math.abs(crossed.windup - 550) <= 1 && Math.abs(crossed.strike - 750) <= 1 && Math.abs(crossed['return'] - 1300) <= 1, JSON.stringify(crossed));
  console.log('PASS: brute-windup-study: preparation 0.75 s, phases .55/.20/.55/.70, cycle 2.00 s, boundaries and wrap.');
}

function bodyLanguage(M) {
  const [g0, g1, g2, g3] = M.KEYS.map(k => geometry(M, k.t)), B = M.BODY, hx = M.iso(M.HERO.world.x, M.HERO.world.y).x;
  // windup: weight and torso go back, the fist is clear behind the shoulder outline, the body turns away from the hero
  assert.ok(g1.hip.x <= g0.hip.x - 5, 'hips back');
  assert.ok(g1.lean <= g0.lean - .3, 'torso leans back');
  assert.ok(g1.head.x <= g0.head.x - 15, 'head back');
  assert.ok(g1.nearShoulder.x < g1.farShoulder.x, 'punching shoulder turned back');
  const rear = g1.nearShoulder.x - B.shoulderR;
  assert.ok(g1.nearArm.fist.x + B.fistHalf * Math.SQRT2 <= rear - 4, 'fist (with rotation margin) behind the shoulder contour');
  assert.ok(g1.nearArm.fist.x < g1.hip.x - B.hipHalf, 'fist behind the hips');
  // strike: forward, through to the hero's body, arm nearly straight, at chest height
  assert.ok(g2.hip.x >= g0.hip.x + 3 && g2.lean >= g0.lean + .15 && g2.head.x >= g0.head.x + 10, 'weight forward');
  assert.ok(g2.nearShoulder.x > g2.farShoulder.x, 'punching shoulder forward');
  const front = g2.nearArm.fist.x + B.fistHalf, bodyNear = hx - M.HERO.bodyHalf;
  assert.ok(front >= bodyNear - 6 && front <= bodyNear + 8, 'fist front ' + front + ' at hero body ' + bodyNear);
  assert.ok(g2.nearArm.fist.x < hx, 'does not pass the hero root');
  assert.ok(g2.nearArm.reach >= .85 && g2.nearArm.reach < .98, 'reach ' + g2.nearArm.reach);
  assert.ok(g2.nearArm.fist.y < -30 && g2.nearArm.fist.y > -75, 'chest height');
  assert.ok(g2.nearArm.fist.x - g0.nearArm.fist.x > 40);
  assert.ok(g1.nearArm.fist.x + B.fistHalf + 6 < bodyNear - 30 && g0.nearArm.fist.x + B.fistHalf < bodyNear - 30);
  // return: a distinct pose, neither stance nor strike, fist coming back down
  assert.ok(g3.lean < g2.lean && g3.lean > g0.lean, 'return lean between');
  assert.ok(dist(g3.nearArm.fist, g2.nearArm.fist) > 20 && dist(g3.nearArm.fist, g0.nearArm.fist) > 20);
  assert.ok(g3.nearArm.fist.y > g2.nearArm.fist.y, 'fist dropped');
  // all four poses are mutually distinct by the main fist, the head and the hips
  const gs = [g0, g1, g2, g3];
  for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) {
    assert.ok(dist(gs[i].nearArm.fist, gs[j].nearArm.fist) >= 20, 'fist ' + i + '/' + j);
    assert.ok(dist(gs[i].head, gs[j].head) >= 5 || Math.abs(gs[i].hip.x - gs[j].hip.x) >= 2, 'body ' + i + '/' + j);
  }
  // monotone travel: back during preparation, forward in the strike, back after the impact
  const xs = (a, b) => { const out = []; for (let t = a; t <= b + 1e-9; t += .005) out.push(geometry(M, t).nearArm.fist.x); return out; };
  // 0.1 px per 5 ms tolerance: the fist swings on a circle, so right at a key it may creep by a hair
  const mono = (arr, sign) => arr.every((v, i) => i === 0 || sign * (v - arr[i - 1]) >= -.1);
  assert.ok(mono(xs(0, .55), -1), 'stance -> windup moves the fist back');
  assert.ok(mono(xs(.55, .75), 1), 'windup -> strike moves the fist toward the hero');
  assert.ok(mono(xs(.75, 1.3), -1), 'strike -> return pulls the fist back');
  assert.ok(geometry(M, .7).nearArm.fist.x + B.fistHalf < bodyNear - 6, 'no contact before the strike pose');
  // the strike is the fastest move
  const speed = (a, b) => { let m = 0; for (let t = a; t < b; t += .001) m = Math.max(m, dist(geometry(M, t).nearArm.fist, geometry(M, t + .001).nearArm.fist)); return m; };
  const sStrike = speed(.55, .75);
  for (const [a, b] of [[0, .55], [.75, 1.3], [1.3, 2]]) assert.ok(sStrike > 1.5 * speed(a, b), 'strike speed vs ' + a);
  console.log('PASS: brute-windup-study: weight back + fist behind the shoulder, forward strike to the hero, distinct return, fastest strike.');
}

function smoothness(M) {
  const B = M.BODY, joints = g => [g.nearArm.fist, g.nearArm.elbow, g.farArm.fist, g.farArm.elbow, g.head, g.nearShoulder,
    g.farShoulder, g.backLeg.knee, g.frontLeg.knee, g.hip, g.center];
  let worst = 0, minReach = 1, maxReach = 0, minFist = 99;
  for (let t = 0; t < M.CYCLE; t += .001) {
    const a = geometry(M, t), b = geometry(M, t + .001), ja = joints(a), jb = joints(b);
    ja.forEach((p, i) => { worst = Math.max(worst, dist(p, jb[i])); });
    assert.ok(!a.backLeg.clamped && !a.frontLeg.clamped, 'legs reach the planted feet at ' + t);
    near(a.backLeg.foot.x, M.FEET.back.x, 1e-12); near(a.frontLeg.foot.y, M.FEET.front.y, 1e-12);
    for (const arm of [a.nearArm, a.farArm]) { minReach = Math.min(minReach, arm.reach); maxReach = Math.max(maxReach, arm.reach); }
    minFist = Math.min(minFist, dist(a.nearArm.fist, a.nearShoulder));
    for (const p of joints(a)) assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y));
  }
  assert.ok(worst <= 1.5, 'max joint step per millisecond ' + worst);
  assert.ok(maxReach < .98, 'arms never lock out ' + maxReach);
  assert.ok(minFist >= B.shoulderR + B.fistHalf, 'fist never collapses into the shoulder ' + minFist);
  // loop closure: position and speed on both sides of the return -> stance joint
  const h = 1e-4, g0 = joints(geometry(M, 0)), gEnd = joints(geometry(M, M.CYCLE - 1e-9));
  g0.forEach((p, i) => near(dist(p, gEnd[i]), 0, 1e-6, 'wrap position of joint ' + i));
  const before = joints(geometry(M, -h)), after = joints(geometry(M, h));
  g0.forEach((p, i) => {
    const vb = dist(p, before[i]) / (h * 1000), va = dist(p, after[i]) / (h * 1000);
    assert.ok(vb < 1e-3 && va < 1e-3, 'joint ' + i + ' rests at the join: ' + vb + ' / ' + va);
  });
  // rest hold: the return settles exactly into the stance pose and stays there until the loop restarts
  const s = joints(geometry(M, 0));
  for (let t = M.REST_AT; t < M.CYCLE; t += .005) joints(geometry(M, t)).forEach((p, i) => near(dist(p, s[i]), 0, 1e-9, 'rest ' + t));
  // no overshoot between the neighbouring knots; the punching fist only rotates one way, once per cycle
  const knots = M.KNOTS;
  for (let t = 0; t < M.CYCLE; t += .0025) {
    let i = knots.length - 1; while (i > 0 && t < knots[i].t) i--;
    const j = (i + 1) % knots.length, p = M.poseAt(t);
    for (const name of M.PARAMS) {
      const per = name === 'nA' ? TAU : 0, a = knots[i].values[name], b = knots[j].values[name] + (i === knots.length - 1 ? per : 0);
      assert.ok(p[name] >= Math.min(a, b) - 1e-9 && p[name] <= Math.max(a, b) + 1e-9, name + ' overshoots at ' + t);
    }
  }
  let prev = M.poseAt(0).nA;
  for (let t = .001; t < M.CYCLE; t += .001) { const v = M.poseAt(t).nA; assert.ok(v >= prev - 1e-12, 'fist rotation reverses at ' + t); prev = v; }
  near(M.poseAt(M.CYCLE - 1e-9).nA - M.poseAt(0).nA, TAU, 1e-6, 'one full turn per cycle');
  console.log('PASS: brute-windup-study: continuous joints (≤1.5 px/ms), rest at the return -> stance join, no overshoot, no arm lock-out.');
}

function playerControls(M) {
  const p = M.createPlayer();
  assert.equal(p.time, 0); assert.equal(p.playing, false);
  assert.equal(p.advance(.5), 0, 'paused player does not move');
  p.play(); p.advance(.1); p.advance(.1); p.advance(.05); near(p.time, .25, 1e-12);
  p.toggle(); assert.equal(p.playing, false); p.advance(.3); near(p.time, .25, 1e-12, 'pause freezes the time');
  p.toggle(); p.advance(.1); near(p.time, .35, 1e-12, 'resume continues from the same time');
  p.advance(5); near(p.time, .45, 1e-12, 'a long frame is clamped to 0.1 s');
  p.advance(NaN); p.advance(-1); near(p.time, .45, 1e-12);
  assert.equal(p.select(2), 2); assert.equal(p.time, .75); assert.equal(p.playing, false, 'selecting a pose stops there');
  assert.equal(p.activeKey(), 2); p.advance(.1); assert.equal(p.time, .75);
  p.play(); assert.equal(p.select(3), 3); assert.equal(p.time, 1.3); assert.equal(p.playing, false);
  const rangeError = e => e && e.name === 'RangeError'; // the model runs in another vm realm
  assert.throws(() => p.select(4), rangeError); assert.throws(() => p.select(-1), rangeError); assert.throws(() => p.select(1.5), rangeError);
  p.select(0); assert.equal(p.step(1), 1); assert.equal(p.time, .55); assert.equal(p.step(1), 2); assert.equal(p.step(1), 3);
  assert.equal(p.step(1), 0); assert.equal(p.time, 0, 'next after the return wraps to the stance');
  assert.equal(p.step(-1), 3); assert.equal(p.time, 1.3, 'previous before the stance wraps to the return');
  assert.equal(p.step(-1), 2); assert.equal(p.step(-1), 1); assert.equal(p.step(-1), 0);
  p.play(); p.advance(.1); p.advance(.1); p.advance(.1); p.pause();
  const mid = p.time; near(mid, .3, 1e-12); assert.equal(p.step(1), 1); p.select(0); p.play(); p.advance(.1); p.advance(.1); p.advance(.1);
  assert.equal(p.step(-1), 0, 'previous from the middle of stance -> windup goes to the stance'); assert.equal(p.playing, false);
  p.select(0); p.play(); for (let i = 0; i < 19; i++) p.advance(.1); p.pause(); near(p.time, 1.9, 1e-9);
  assert.equal(p.step(1), 0); p.select(0); p.play(); for (let i = 0; i < 19; i++) p.advance(.1); p.pause();
  assert.equal(p.step(-1), 3, 'previous from the rest hold -> return');
  // 60 fps playback: key poses are reached on the expected frame and the loop closes
  const q = M.createPlayer(); q.play();
  const hit = {};
  for (let f = 1; f <= 120; f++) {
    q.advance(1 / 60);
    for (const k of M.KEYS) if (k.t > 0 && hit[k.id] === undefined && q.time >= k.t - 1e-9) hit[k.id] = f;
  }
  assert.equal(hit.windup, 33); assert.equal(hit.strike, 45); assert.equal(hit['return'], 78);
  assert.ok(Math.min(q.time, 2 - q.time) < 1e-6, 'after 120 frames the loop is back at the stance: ' + q.time);
  console.log('PASS: brute-windup-study: play/pause, 0.1 s frame clamp, exact stop on poses, step/wrap, 60 fps frame counts.');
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
  for (const id of ['start', 'play', 'asset-status', 'readout', 'toggle', 'prev', 'next', 'pose-0', 'pose-1', 'pose-2', 'pose-3']) el(id);
  els.play.disabled = true; els['asset-status'].textContent = 'Загружаем изображение героя…';
  for (const id of ['toggle', 'prev', 'next', 'pose-0', 'pose-1', 'pose-2', 'pose-3']) els[id].disabled = true;
  const document = {
    getElementById(id) { assert.ok(els[id], 'view asks for a missing #' + id); return els[id]; },
    addEventListener(type, fn) { docListeners[type] = fn; }
  };
  const sandbox = vm.createContext({console, document, innerWidth: 1138, innerHeight: 712, devicePixelRatio: 2.4,
    addEventListener() {}, requestAnimationFrame(fn) { raf.push(fn); }});
  vm.runInContext(scriptText('model'), sandbox, {filename: 'brute-model.js'});
  vm.runInContext(scriptText('view'), sandbox, {filename: 'brute-view.js'});
  return {
    els, canvas, hero, log, raf, docListeners,
    tick(ms) { const f = raf.shift(); assert.ok(f, 'a frame is always scheduled'); log.length = 0; f(ms); return log.slice(); },
    time() { const m = /(\d+\.\d\d) \/ 2\.00/.exec(els.readout.textContent); assert.ok(m, els.readout.textContent); return Number(m[1]); }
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
  assert.ok(E.toggle.textContent.includes('Пауза') && !E.prev.disabled && !E['pose-3'].disabled);
  let now = 1000; env.tick(now);
  for (let i = 0; i < 30; i++) { now += 1000 / 60; env.tick(now); }
  near(env.time(), .5, .02, 'readout after 30 frames');
  // pause really stops
  E.toggle.click(); assert.ok(E.toggle.textContent.includes('Играть'));
  const frozen = env.time();
  for (let i = 0; i < 10; i++) { now += 1000 / 60; env.tick(now); }
  assert.equal(env.time(), frozen);
  E.toggle.click(); for (let i = 0; i < 6; i++) { now += 1000 / 60; env.tick(now); }
  assert.ok(env.time() > frozen + .05, 'resumed');
  // pose buttons stop exactly on the key pose and render the same picture whenever the frame is drawn
  const shots = [];
  M.KEYS.forEach((k, i) => {
    E['pose-' + i].click();
    assert.ok(E.readout.textContent.startsWith(k.name + ' · ' + k.t.toFixed(2)), E.readout.textContent);
    M.KEYS.forEach((_, n) => assert.equal(E['pose-' + n].attrs['aria-pressed'], n === i ? 'true' : 'false'));
    assert.ok(E['pose-' + i].classes.has('on') && E.toggle.textContent.includes('Играть'));
    now += 16.7; const a = env.tick(now); now += 733; const b = env.tick(now);
    assert.equal(JSON.stringify(a), JSON.stringify(b), 'pose ' + k.id + ' does not flicker or move');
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
    for (const c of a) for (const v of c.slice(1)) if (typeof v === 'number') assert.ok(Number.isFinite(v), c[0] + ' got a non-finite number');
  });
  assert.equal(new Set(shots).size, 4, 'four different pictures for four poses');
  // previous/next with wrap, through the buttons and the keyboard
  E['pose-1'].click(); E.prev.click(); assert.ok(E.readout.textContent.startsWith('Стойка · 0.00'));
  E.next.click(); assert.ok(E.readout.textContent.startsWith('Замах · 0.55'));
  E['pose-3'].click(); E.next.click(); assert.ok(E.readout.textContent.startsWith('Стойка · 0.00'));
  E.prev.click(); assert.ok(E.readout.textContent.startsWith('Возврат · 1.30'));
  env.docListeners.keydown({key: '3'}); assert.ok(E.readout.textContent.startsWith('Удар · 0.75'));
  env.docListeners.keydown({key: 'ArrowRight'}); assert.ok(E.readout.textContent.startsWith('Возврат · 1.30'));
  // from a stop on the strike, resume plays on past the impact
  E['pose-2'].click(); E.toggle.click(); for (let i = 0; i < 12; i++) { now += 1000 / 60; env.tick(now); }
  near(env.time(), .95, .02);
  // the return -> stance joint through the viewer: from the return the loop wraps and keeps going
  E['pose-3'].click(); E.toggle.click(); for (let i = 0; i < 48; i++) { now += 1000 / 60; env.tick(now); }
  assert.ok(env.time() < .2 || env.time() > 1.95, 'wrapped to the stance: ' + env.time());
  // a missing hero image keeps the viewer usable but is reported (and would fail the smoke contract)
  const bad = makeEnv(false);
  assert.ok(!bad.els.play.disabled && !bad.els['asset-status'].textContent.includes('загружен') && bad.els['asset-status'].textContent.includes('недоступно'));
  bad.els.play.click(); const frame = bad.tick(1000);
  assert.ok(!frame.some(c => c[0] === 'drawImage') && frame.length > 50);
  console.log('PASS: brute-windup-study: fake-DOM viewer (smoke contract, play/pause, exact pose stops, step wrap, no text/effects, stable frames).');
}

async function run() {
  staticPage();
  const M = loadModel();
  realValues(M); timing(M); bodyLanguage(M); smoothness(M); playerControls(M); viewerBehaviour(M);
  console.log('PASS: brute-windup-study contract (viewer logic only; art judgement and tablet QA stay with the owner).');
}
module.exports = {run};
if (require.main === module) run().catch(error => { console.error(error); process.exitCode = 1; });
