// Model from prototypes/brute-windup-study/index.html at f346f7c.
const BruteWindup = (() => {
  'use strict';
  /* Pure model: no DOM. Screen units are CSS pixels at game scale (1 px = 1 game pixel). +x points to the
     hero, +y is down, the origin is the brute's root on the floor. */
  const TAU = Math.PI * 2, CYCLE = 2, REST_AT = 1.85;
  // Values measured from the accepted ARCH-06.2 sources (cross-checked in tests/brute-windup-study-contract.cjs).
  const GAME = Object.freeze({
    windup: .75, bruteRadius: 20, reachBeyondRadius: 65, tile: 80,
    proj: Object.freeze({x: .78, y: .39}),
    heroDisplayHeight: 96, heroSourceWidth: 208, heroSourceHeight: 256,
    heroAnchor: Object.freeze({x: 96.76022099447513, y: 243.82046678635547}),
    heroShadow: Object.freeze({rx: 22, ry: 7, dy: 1}), bruteShadow: Object.freeze({rx: 17, ry: 6.4, dy: 3}),
    bruteSprite: Object.freeze({w: 96, h: 96, dx: -48, dy: -83, rows: 76})
  });
  const iso = (wx, wy) => ({x: (wx - wy) * GAME.proj.x, y: (wx + wy) * GAME.proj.y});
  const HERO = Object.freeze({
    world: Object.freeze({x: 59, y: -59}), scale: GAME.heroDisplayHeight / GAME.heroSourceHeight,
    bodyHalf: 24 // estimated half-width of the hero body (not rifle) in screen px
  });
  const PARAMS = ['hipX', 'hipY', 'lean', 'span', 'headX', 'headY', 'nA', 'nR', 'fFx', 'fFy'];
  const PERIOD = {nA: TAU};
  const polar = (x, y) => [Math.atan2(y, x), Math.hypot(x, y)];
  function key(id, name, t, o, fist, turns) {
    const [a, r] = polar(fist[0], fist[1]);
    return Object.freeze({id, name, t, pose: Object.freeze({...o, nA: a + turns * TAU, nR: r})});
  }
  // Near (punching) fist is given relative to the near shoulder; its angle only increases through the cycle:
  // hanging in front -> swung back and up behind the shoulder -> over the top and forward -> down and in.
  const KEYS = Object.freeze([
    key('stance', 'Стойка', 0, {hipX: 1.5, hipY: -23, lean: .05, span: 6, headX: 7, headY: -12, fFx: 10, fFy: 30}, [8, 30], 0),
    key('windup', 'Замах', .55, {hipX: -6, hipY: -21, lean: -.30, span: -16, headX: 4, headY: -12, fFx: 30, fFy: 8}, [-30, 0], 0),
    key('strike', 'Удар', .75, {hipX: 6, hipY: -22, lean: .26, span: 12, headX: 10, headY: -10, fFx: -8, fFy: 28}, [41, -2], 1),
    key('return', 'Возврат', 1.30, {hipX: 3.5, hipY: -23.5, lean: .12, span: 8, headX: 9, headY: -11, fFx: 18, fFy: 24}, [30, 20], 1)
  ]);
  const wrap = t => ((t % CYCLE) + CYCLE) % CYCLE;
  // Knots = four key poses + the end of the return, which settles into a short rest in the stance pose.
  const KNOTS = Object.freeze([
    ...KEYS.map(k => ({t: k.t, values: k.pose})),
    {t: REST_AT, values: Object.freeze(Object.fromEntries(PARAMS.map(p => [p, KEYS[0].pose[p] + (PERIOD[p] || 0)])))}
  ].map(k => Object.freeze(k)));
  const times = KNOTS.map(k => k.t), N = KNOTS.length;
  const hs = times.map((t, i) => (i === N - 1 ? CYCLE : times[i + 1]) - t);
  const spline = {};
  for (const name of PARAMS) { // shape-preserving cubic Hermite, periodic: no overshoot, continuous speed
    const per = PERIOD[name] || 0, v = KNOTS.map(k => k.values[name]), d = [], m = [];
    for (let i = 0; i < N; i++) d[i] = (v[(i + 1) % N] + (i === N - 1 ? per : 0) - v[i]) / hs[i];
    for (let i = 0; i < N; i++) {
      const p = (i + N - 1) % N;
      if (d[p] * d[i] <= 0) m[i] = 0;
      else { const w1 = 2 * hs[i] + hs[p], w2 = hs[i] + 2 * hs[p]; m[i] = (w1 + w2) / (w1 / d[p] + w2 / d[i]); }
    }
    spline[name] = {v, m, per};
  }
  function poseAt(time) {
    const t = wrap(time);
    let i = N - 1;
    while (i > 0 && t < times[i]) i--;
    const h = hs[i], s = (t - times[i]) / h, s2 = s * s, s3 = s2 * s, j = (i + 1) % N, out = {};
    for (const name of PARAMS) {
      const {v, m, per} = spline[name], vj = v[j] + (i === N - 1 ? per : 0);
      out[name] = (2 * s3 - 3 * s2 + 1) * v[i] + (s3 - 2 * s2 + s) * h * m[i] + (-2 * s3 + 3 * s2) * vj + (s3 - s2) * h * m[j];
    }
    return out;
  }
  const BODY = Object.freeze({torsoH: 32, hipHalf: 17, shoulderHalf: 25, leg: 15, arm: 23, shoulderR: 11, fistHalf: 8.5});
  const FEET = Object.freeze({back: Object.freeze({x: -12, y: 0}), front: Object.freeze({x: 14, y: 3})});
  const rot = (o, th, px, py) => {
    const c = Math.cos(th), s = Math.sin(th);
    return {x: o.x + px * c - py * s, y: o.y + px * s + py * c};
  };
  function arm(S, F) { // two equal bones, elbow always on the same side of the shoulder->fist line
    let dx = F.x - S.x, dy = F.y - S.y, d = Math.hypot(dx, dy);
    const L = BODY.arm, max = 2 * L * .999;
    if (d > max) { dx *= max / d; dy *= max / d; d = max; F = {x: S.x + dx, y: S.y + dy}; }
    const a = d / 2, h = Math.sqrt(Math.max(0, L * L - a * a)), ux = dx / d, uy = dy / d;
    const E = {x: S.x + ux * a - uy * h, y: S.y + uy * a + ux * h};
    return {shoulder: S, elbow: E, fist: F, angle: Math.atan2(F.y - E.y, F.x - E.x), reach: d / (2 * L)};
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
    const nS = {x: C.x + p.span / 2, y: C.y + 3}, fS = {x: C.x - p.span / 2, y: C.y - 3};
    return {
      hip, center: C, lean: p.lean, span: p.span, nearShoulder: nS, farShoulder: fS,
      nearArm: arm(nS, {x: nS.x + p.nR * Math.cos(p.nA), y: nS.y + p.nR * Math.sin(p.nA)}),
      farArm: arm(fS, {x: fS.x + p.fFx, y: fS.y + p.fFy}),
      backLeg: leg({x: hip.x - 3, y: hip.y}, FEET.back), frontLeg: leg({x: hip.x + 3, y: hip.y}, FEET.front),
      head: {x: C.x + p.headX, y: C.y + p.headY}
    };
  }
  const SEGMENT_TEXT = ['Стойка → Замах', 'Замах → Удар', 'Удар → Возврат', 'Возврат → Стойка'];
  function phaseAt(time) {
    const t = wrap(time), EPS = 1e-9;
    for (let i = 0; i < KEYS.length; i++) if (Math.abs(t - KEYS[i].t) < EPS) return {key: i, segment: -1, text: KEYS[i].name};
    let seg = KEYS.length - 1;
    while (seg > 0 && t < KEYS[seg].t) seg--;
    return {key: -1, segment: seg, text: SEGMENT_TEXT[seg]};
  }
  function createPlayer() {
    let t = 0, playing = false;
    const EPS = 1e-9, MAX_DT = .1;
    const player = {
      get time() { return t; },
      get playing() { return playing; },
      play() { playing = true; },
      pause() { playing = false; },
      toggle() { playing = !playing; return playing; },
      advance(dt) {
        if (playing && Number.isFinite(dt) && dt > 0) t = wrap(t + Math.min(dt, MAX_DT));
        return t;
      },
      select(i) { // real stop exactly on the key pose
        if (!Number.isInteger(i) || i < 0 || i >= KEYS.length) throw new RangeError('Unknown pose');
        t = KEYS[i].t; playing = false; return i;
      },
      step(dir) {
        let i;
        if (dir > 0) { i = KEYS.findIndex(k => k.t > t + EPS); if (i < 0) i = 0; }
        else { i = -1; KEYS.forEach((k, n) => { if (k.t < t - EPS) i = n; }); if (i < 0) i = KEYS.length - 1; }
        return player.select(i);
      },
      activeKey() { return phaseAt(t).key; }
    };
    return player;
  }

  const COLORS = Object.freeze({
    outline: '#1d2029', torso: '#61514e', plate: '#8c7165', belt: '#423e41', arm: '#78625a', armFar: '#5e4d49',
    wrap: '#a34b46', skin: '#ad8d78', skinFar: '#8d7261', band: '#c9a36d', head: '#79645b', eye: '#f66d48',
    mouth: '#3c252a', leg: '#665b56', legFar: '#4e4745', boot: '#272b33'
  });
  function pathLine(ctx, pts) { ctx.beginPath(); pts.forEach((p, i) => ctx[i ? 'lineTo' : 'moveTo'](p.x, p.y)); }
  function limb(ctx, pts, w, fill) {
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.strokeStyle = COLORS.outline; ctx.lineWidth = w + 4; pathLine(ctx, pts); ctx.stroke();
    ctx.strokeStyle = fill; ctx.lineWidth = w; pathLine(ctx, pts); ctx.stroke();
  }
  function poly(ctx, pts, fill, outline) {
    pathLine(ctx, pts); ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
    if (outline) { ctx.lineJoin = 'round'; ctx.strokeStyle = outline; ctx.lineWidth = 3; ctx.stroke(); }
  }
  function disc(ctx, p, r, fill) {
    ctx.fillStyle = COLORS.outline; ctx.beginPath(); ctx.arc(p.x, p.y, r + 2, 0, TAU); ctx.fill();
    ctx.fillStyle = fill; ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, TAU); ctx.fill();
  }
  function rrect(ctx, x, y, w, h, r, fill) {
    ctx.beginPath(); ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
    ctx.fillStyle = fill; ctx.fill();
  }
  const mix = (a, b, k) => ({x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k});
  function drawArm(ctx, a, far) {
    limb(ctx, [a.shoulder, a.elbow], 17, far ? COLORS.armFar : COLORS.arm);
    limb(ctx, [a.elbow, a.fist], 15, far ? COLORS.armFar : COLORS.arm);
    ctx.lineCap = 'butt'; ctx.strokeStyle = COLORS.wrap; ctx.lineWidth = 15;
    pathLine(ctx, [mix(a.elbow, a.fist, .45), mix(a.elbow, a.fist, .72)]); ctx.stroke();
    disc(ctx, a.elbow, 7.5, far ? COLORS.armFar : COLORS.arm);
    const f = BODY.fistHalf;
    ctx.save(); ctx.translate(a.fist.x, a.fist.y); ctx.rotate(a.angle);
    rrect(ctx, -f - 2, -f - 2, 2 * f + 4, 2 * f + 4, 6, COLORS.outline);
    rrect(ctx, -f, -f, 2 * f, 2 * f, 4.5, far ? COLORS.skinFar : COLORS.skin);
    rrect(ctx, f - 6, -f + 1.5, 4, 2 * f - 3, 2, COLORS.band);
    ctx.restore();
  }
  function drawLeg(ctx, l, fill) {
    limb(ctx, [l.hip, l.knee, l.foot], 15, fill);
    rrect(ctx, l.foot.x - 7, l.foot.y - 6, 19, 8, 3, COLORS.boot);
  }
  /* Draws the brute from a solved geometry using only simple shapes. Draw order: far leg, far arm, near leg,
     torso, head, near arm. No text, no gradients, no effects: the pose is carried by the body alone. */
  function drawBrute(ctx, g) {
    ctx.save();
    drawLeg(ctx, g.backLeg, COLORS.legFar);
    drawArm(ctx, g.farArm, true);
    drawLeg(ctx, g.frontLeg, COLORS.leg);
    const H = BODY.hipHalf, S = BODY.shoulderHalf, T = BODY.torsoH, yaw = g.span * .25;
    const at = (px, py) => rot(g.hip, g.lean, px, py);
    poly(ctx, [at(-H, 0), at(H, 0), at(S, -T), at(-S, -T)], COLORS.torso, COLORS.outline);
    poly(ctx, [at(-12 + yaw, -9), at(13 + yaw, -9), at(18 + yaw, -T + 5), at(-17 + yaw, -T + 5)], COLORS.plate, null);
    poly(ctx, [at(-H, -1), at(H, -1), at(H + .5, -8), at(-H - .5, -8)], COLORS.belt, COLORS.outline);
    disc(ctx, g.farShoulder, BODY.shoulderR - 1, COLORS.armFar);
    ctx.save(); ctx.translate(g.head.x, g.head.y); ctx.rotate(g.lean * .5);
    rrect(ctx, -15, -14, 30, 28, 8, COLORS.outline);
    rrect(ctx, -13, -12, 26, 24, 6, COLORS.head);
    rrect(ctx, -1, -6, 13, 16, 4, COLORS.skin);
    ctx.fillStyle = COLORS.eye; ctx.fillRect(1, -3, 4, 4); ctx.fillRect(7, -3, 4, 4);
    ctx.fillStyle = COLORS.mouth; ctx.fillRect(2, 6, 8, 3);
    ctx.restore();
    disc(ctx, g.nearShoulder, BODY.shoulderR, COLORS.arm);
    drawArm(ctx, g.nearArm, false);
    ctx.restore();
  }
  return Object.freeze({
    CYCLE, REST_AT, GAME, HERO, KEYS, KNOTS, PARAMS, BODY, FEET, COLORS, iso, wrap, poseAt, solve, phaseAt,
    createPlayer, drawBrute
  });
})();
