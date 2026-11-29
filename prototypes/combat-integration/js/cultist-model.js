// Model from prototypes/cultist-attack-study/index.html at f346f7c.
const CultistAttack = (() => {
  'use strict';
  /* Pure model: no DOM. Screen units are CSS pixels at game scale (1 px = 1 game pixel). +x points to the
     hero, +y is down, the origin is the cultist's root on the floor. */
  const TAU = Math.PI * 2, CYCLE = .8, REST_AT = .70;
  // Values measured from the accepted ARCH-06.2 sources (cross-checked in tests/cultist-attack-study-contract.cjs).
  const GAME = Object.freeze({
    cooldown: .8, cultistRadius: 12, reachBeyondRadius: 20, damage: 7, tile: 80,
    proj: Object.freeze({x: .78, y: .39}),
    heroDisplayHeight: 96, heroSourceWidth: 208, heroSourceHeight: 256,
    heroAnchor: Object.freeze({x: 96.76022099447513, y: 243.82046678635547}),
    heroShadow: Object.freeze({rx: 22, ry: 7, dy: 1}), cultistShadow: Object.freeze({rx: 12 * .85, ry: 12 * .32, dy: 3}),
    cultistSprite: Object.freeze({w: 64, h: 64, dx: -32, dy: -57, headTopRow: 11})
  });
  const iso = (wx, wy) => ({x: (wx - wy) * GAME.proj.x, y: (wx + wy) * GAME.proj.y});
  const HERO = Object.freeze({
    // inside the grunt strike trigger d < r + 20 = 32 (world distance 31.1), on the same screen row
    world: Object.freeze({x: 22, y: -22}), scale: GAME.heroDisplayHeight / GAME.heroSourceHeight,
    bodyHalf: 24 // estimated half-width of the hero body (not rifle) in screen px
  });
  const PARAMS = ['hipX', 'hipY', 'lean', 'span', 'headX', 'headY', 'hx', 'hy', 'wa', 'fx', 'fy'];
  const IDS = ['stance', 'windup', 'strike', 'return'], TIMES = [0, .24, .36, .56];
  /* Poses: hip centre, torso lean (rad, + = forward), shoulder span, head offset, near hand relative to the near
     shoulder (hx, hy), blade angle wa (rad, 0 = toward the hero, + = downward), far hand relative to the far shoulder. */
  const pose = o => Object.freeze({...o});
  const wrap = t => ((t % CYCLE) + CYCLE) % CYCLE;
  function variant(id, label, short, names, poses) {
    const keys = Object.freeze(poses.map((o, i) => Object.freeze({id: IDS[i], name: names[i], t: TIMES[i], pose: pose(o)})));
    // Knots = four key poses + the end of the return, which settles into a short rest in the stance pose.
    const knots = Object.freeze([...keys.map(k => Object.freeze({t: k.t, values: k.pose})),
      Object.freeze({t: REST_AT, values: pose(keys[0].pose)})]);
    const times = knots.map(k => k.t), N = knots.length, hs = times.map((t, i) => (i === N - 1 ? CYCLE : times[i + 1]) - t);
    const spline = {};
    for (const name of PARAMS) { // shape-preserving cubic Hermite, periodic: no overshoot, continuous speed
      const v = knots.map(k => k.values[name]), d = [], m = [];
      for (let i = 0; i < N; i++) d[i] = (v[(i + 1) % N] - v[i]) / hs[i];
      for (let i = 0; i < N; i++) {
        const p = (i + N - 1) % N;
        if (d[p] * d[i] <= 0) m[i] = 0;
        else { const w1 = 2 * hs[i] + hs[p], w2 = hs[i] + 2 * hs[p]; m[i] = (w1 + w2) / (w1 / d[p] + w2 / d[i]); }
      }
      spline[name] = {v, m};
    }
    function poseAt(time) {
      const t = wrap(time);
      let i = N - 1;
      while (i > 0 && t < times[i]) i--;
      const h = hs[i], s = (t - times[i]) / h, s2 = s * s, s3 = s2 * s, j = (i + 1) % N, out = {};
      for (const name of PARAMS) {
        const {v, m} = spline[name];
        out[name] = (2 * s3 - 3 * s2 + 1) * v[i] + (s3 - 2 * s2 + s) * h * m[i] + (-2 * s3 + 3 * s2) * v[j] + (s3 - s2) * h * m[j];
      }
      return out;
    }
    return Object.freeze({id, label, short, names: Object.freeze(names), keys, knots, poseAt});
  }
  const VARIANTS = Object.freeze([
    // A: overhead chop. The blade goes up and back over the head, then comes down and forward in front of the body.
    variant('chop', 'A · Рубящий сверху вниз', 'Рубящий', ['Стойка', 'Занос', 'Удар', 'Возврат'], [
      {hipX: 0, hipY: -11.5, lean: .04, span: 4, headX: 3, headY: -7, hx: 13, hy: 0, wa: -.3, fx: 5, fy: 13},
      {hipX: -3, hipY: -12, lean: -.26, span: -10, headX: 4, headY: -7.5, hx: -9, hy: -16, wa: -1.95, fx: 3, fy: 10},
      {hipX: 4, hipY: -11.5, lean: .32, span: 12, headX: 9, headY: -6, hx: 17, hy: 4, wa: .6, fx: 7, fy: 11},
      {hipX: 3, hipY: -11.8, lean: .16, span: 8, headX: 6, headY: -6.8, hx: 10, hy: 13, wa: .35, fx: 4, fy: 13}
    ]),
    // B: forward thrust. The blade is drawn back to the hip, then the whole body lunges along the blade.
    variant('thrust', 'B · Колющий выпад', 'Колющий', ['Стойка', 'Отвод', 'Выпад', 'Возврат'], [
      {hipX: 0, hipY: -11.5, lean: .04, span: 4, headX: 3, headY: -7, hx: 10, hy: 11, wa: -.2, fx: 5, fy: 13},
      {hipX: -5, hipY: -11.5, lean: -.2, span: -12, headX: 1, headY: -7, hx: -6, hy: 9, wa: -.05, fx: 6, fy: 6},
      {hipX: 4.5, hipY: -11, lean: .34, span: 12, headX: 10, headY: -6, hx: 17, hy: 2, wa: .08, fx: -3, fy: 9},
      {hipX: 3, hipY: -11.6, lean: .16, span: 8, headX: 6, headY: -6.8, hx: 11.5, hy: 6, wa: 0, fx: 3, fy: 12}
    ])
  ]);
  const poseAt = (v, time) => VARIANTS[v].poseAt(time);
  const BODY = Object.freeze({torsoH: 17, hipHalf: 13, shoulderHalf: 12.5, hemHalf: 17, hemY: -4, leg: 8.5, arm: 10,
    shoulderR: 5, handR: 4.5, headW: 22, headH: 21, blade: 16, guardAt: 3});
  const FEET = Object.freeze({back: Object.freeze({x: -7, y: 0}), front: Object.freeze({x: 7, y: 1.5})});
  const rot = (o, th, px, py) => {
    const c = Math.cos(th), s = Math.sin(th);
    return {x: o.x + px * c - py * s, y: o.y + px * s + py * c};
  };
  function arm(S, F) { // two equal bones, elbow always on the same side of the shoulder->hand line
    let dx = F.x - S.x, dy = F.y - S.y, d = Math.hypot(dx, dy);
    const L = BODY.arm, max = 2 * L * .999;
    if (d > max) { dx *= max / d; dy *= max / d; d = max; F = {x: S.x + dx, y: S.y + dy}; }
    const a = d / 2, h = Math.sqrt(Math.max(0, L * L - a * a)), ux = dx / d, uy = dy / d;
    return {shoulder: S, elbow: {x: S.x + ux * a - uy * h, y: S.y + uy * a + ux * h}, fist: F, reach: d / (2 * L)};
  }
  function leg(hip, foot) { // planted foot, knee bends toward the hero
    const L = BODY.leg, dx = foot.x - hip.x, dy = foot.y - hip.y;
    let d = Math.hypot(dx, dy);
    const max = 2 * L * .999, k = d > max ? max / d : 1, fx = hip.x + dx * k, fy = hip.y + dy * k;
    d = Math.min(d, max);
    const h = Math.sqrt(Math.max(0, L * L - d * d / 4)), nx = dy / d, ny = -dx / d;
    return {hip, knee: {x: (hip.x + fx) / 2 + nx * h, y: (hip.y + fy) / 2 + ny * h}, foot: {x: fx, y: fy}, clamped: k < 1};
  }
  function solve(p) {
    const hip = {x: p.hipX, y: p.hipY}, C = rot(hip, p.lean, 0, -BODY.torsoH);
    const nS = {x: C.x + p.span / 2, y: C.y + 2}, fS = {x: C.x - p.span / 2, y: C.y - 2};
    const nearArm = arm(nS, {x: nS.x + p.hx, y: nS.y + p.hy}), dir = {x: Math.cos(p.wa), y: Math.sin(p.wa)};
    const hemShift = p.hipX * .5;
    return {
      hip, center: C, lean: p.lean, span: p.span, nearShoulder: nS, farShoulder: fS, nearArm,
      farArm: arm(fS, {x: fS.x + p.fx, y: fS.y + p.fy}),
      angle: p.wa, dir, tip: {x: nearArm.fist.x + dir.x * BODY.blade, y: nearArm.fist.y + dir.y * BODY.blade},
      hem: {left: {x: hemShift - BODY.hemHalf, y: BODY.hemY}, right: {x: hemShift + BODY.hemHalf, y: BODY.hemY}},
      backLeg: leg({x: hip.x - 3, y: hip.y}, FEET.back), frontLeg: leg({x: hip.x + 3, y: hip.y}, FEET.front),
      head: {x: C.x + p.headX, y: C.y + p.headY}
    };
  }
  function phaseAt(v, time) {
    const t = wrap(time), keys = VARIANTS[v].keys, names = VARIANTS[v].names, EPS = 1e-9;
    for (let i = 0; i < keys.length; i++) if (Math.abs(t - keys[i].t) < EPS) return {key: i, segment: -1, text: keys[i].name};
    let seg = keys.length - 1;
    while (seg > 0 && t < keys[seg].t) seg--;
    return {key: -1, segment: seg, text: names[seg] + ' → ' + names[(seg + 1) % names.length]};
  }
  function createPlayer() {
    let t = 0, playing = false, variantIndex = 0;
    const EPS = 1e-9, MAX_DT = .1, keys = () => VARIANTS[variantIndex].keys;
    const player = {
      get time() { return t; },
      get playing() { return playing; },
      get variant() { return variantIndex; },
      play() { playing = true; },
      pause() { playing = false; },
      toggle() { playing = !playing; return playing; },
      setVariant(i) { // the other attack at the same moment of the cycle; playback state is kept
        if (!Number.isInteger(i) || i < 0 || i >= VARIANTS.length) throw new RangeError('Unknown variant');
        variantIndex = i; return i;
      },
      advance(dt) {
        if (playing && Number.isFinite(dt) && dt > 0) t = wrap(t + Math.min(dt, MAX_DT));
        return t;
      },
      select(i) { // real stop exactly on the key pose
        if (!Number.isInteger(i) || i < 0 || i >= keys().length) throw new RangeError('Unknown pose');
        t = keys()[i].t; playing = false; return i;
      },
      step(dir) {
        let i;
        if (dir > 0) { i = keys().findIndex(k => k.t > t + EPS); if (i < 0) i = 0; }
        else { i = -1; keys().forEach((k, n) => { if (k.t < t - EPS) i = n; }); if (i < 0) i = keys().length - 1; }
        return player.select(i);
      },
      activeKey() { return phaseAt(variantIndex, t).key; }
    };
    return player;
  }

  const COLORS = Object.freeze({
    outline: '#1d1a24', robe: '#702e3a', robeDark: '#4b2632', sash: '#b9a17c', sashMark: '#9b353d',
    sleeve: '#8a3d49', sleeveFar: '#5a2b36', hood: '#30232e', hoodEdge: '#1c1a25', skin: '#8b7467', skinFar: '#6f5c52',
    face: '#191a23', eye: '#e9655c', leg: '#4a3640', legFar: '#33232a', boot: '#272b33',
    grip: '#1b2029', steel: '#b6b4aa', gold: '#b49c6c'
  });
  function pathLine(ctx, pts) { ctx.beginPath(); pts.forEach((p, i) => ctx[i ? 'lineTo' : 'moveTo'](p.x, p.y)); }
  function limb(ctx, pts, w, fill) {
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.strokeStyle = COLORS.outline; ctx.lineWidth = w + 3; pathLine(ctx, pts); ctx.stroke();
    ctx.strokeStyle = fill; ctx.lineWidth = w; pathLine(ctx, pts); ctx.stroke();
  }
  function poly(ctx, pts, fill, outline) {
    pathLine(ctx, pts); ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
    if (outline) { ctx.lineJoin = 'round'; ctx.strokeStyle = outline; ctx.lineWidth = 2.5; ctx.stroke(); }
  }
  function disc(ctx, p, r, fill) {
    ctx.fillStyle = COLORS.outline; ctx.beginPath(); ctx.arc(p.x, p.y, r + 1.5, 0, TAU); ctx.fill();
    ctx.fillStyle = fill; ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, TAU); ctx.fill();
  }
  function rrect(ctx, x, y, w, h, r, fill) {
    ctx.beginPath(); ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
    ctx.fillStyle = fill; ctx.fill();
  }
  function drawLeg(ctx, l, fill) {
    limb(ctx, [l.hip, l.knee, l.foot], 8, fill);
    rrect(ctx, l.foot.x - 4, l.foot.y - 4, 11, 5, 2, COLORS.boot);
  }
  function drawBlade(ctx, hand, a) { // short knife: grip, guard, pointed steel
    const c = Math.cos(a), s = Math.sin(a), B = BODY.blade, G = BODY.guardAt;
    const P = (d, w) => ({x: hand.x + c * d - s * w, y: hand.y + s * d + c * w});
    limb(ctx, [P(-3, 0), P(G, 0)], 4, COLORS.grip);
    limb(ctx, [P(G, -5), P(G, 5)], 3, COLORS.gold);
    poly(ctx, [P(G, -2.6), P(B - 4, -2.2), P(B, 0), P(B - 4, 2.2), P(G, 2.6)], COLORS.steel, COLORS.outline);
  }
  function drawSleeve(ctx, a, far) {
    limb(ctx, [a.shoulder, a.elbow, a.fist], 8, far ? COLORS.sleeveFar : COLORS.sleeve);
    disc(ctx, a.fist, BODY.handR - .5, far ? COLORS.skinFar : COLORS.skin);
  }
  /* Draws the cultist from a solved geometry using only simple shapes. Draw order: far leg, far arm, near leg,
     robe, head, near arm with the blade. No text, no gradients, no effects: the pose is carried by the body alone. */
  function drawCultist(ctx, g) {
    ctx.save();
    drawLeg(ctx, g.backLeg, COLORS.legFar);
    drawSleeve(ctx, g.farArm, true);
    drawLeg(ctx, g.frontLeg, COLORS.leg);
    const H = BODY.hipHalf, S = BODY.shoulderHalf, T = BODY.torsoH, at = (px, py) => rot(g.hip, g.lean, px, py);
    poly(ctx, [g.hem.left, g.hem.right, at(H, 0), at(S, -T), at(-S, -T), at(-H, 0)], COLORS.robe, COLORS.outline);
    poly(ctx, [at(-8, -1), at(8, -1), at(6, -T + 3), at(-6, -T + 3)], COLORS.robeDark, null);
    poly(ctx, [at(-H, -3), at(H, -3), at(H, 2), at(-H, 2)], COLORS.sash, COLORS.outline);
    ctx.fillStyle = COLORS.sashMark; ctx.beginPath(); pathLine(ctx, [at(-2, -2), at(2, -2), at(2, 6), at(-2, 6)]); ctx.closePath(); ctx.fill();
    ctx.save(); ctx.translate(g.head.x, g.head.y); ctx.rotate(g.lean * .5);
    const hw = BODY.headW, hh = BODY.headH;
    rrect(ctx, -hw / 2 - 1.5, -hh / 2 - 1.5, hw + 3, hh + 3, 8, COLORS.outline);
    rrect(ctx, -hw / 2, -hh / 2, hw, hh, 7, COLORS.hood);
    rrect(ctx, -4, -5, 15, 12, 3, COLORS.skin);
    ctx.fillStyle = COLORS.face; ctx.fillRect(-4, -5, 15, 5);
    ctx.fillStyle = COLORS.eye; ctx.fillRect(-2, -3, 4, 2); ctx.fillRect(5, -3, 4, 2);
    ctx.restore();
    disc(ctx, g.nearShoulder, BODY.shoulderR, COLORS.sleeve);
    drawSleeve(ctx, g.nearArm, false);
    drawBlade(ctx, g.nearArm.fist, g.angle);
    ctx.fillStyle = COLORS.skin; ctx.beginPath(); ctx.arc(g.nearArm.fist.x, g.nearArm.fist.y, BODY.handR - 1.5, 0, TAU); ctx.fill();
    ctx.restore();
  }
  return Object.freeze({
    CYCLE, REST_AT, TIMES, IDS, GAME, HERO, VARIANTS, PARAMS, BODY, FEET, COLORS, iso, wrap, poseAt, solve, phaseAt,
    createPlayer, drawCultist
  });
})();
