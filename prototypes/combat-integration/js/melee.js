// Both study models face screen right. Lock this facing when a swing starts.
const meleeTiming = {
  brute: { impact: .75, recoveryEnd: 1.85, interval: 2.2, reach: 85, damage: 21, immunity: .55 },
  grunt: { impact: .36, recoveryEnd: .70, interval: .8, reach: 32, damage: 7, immunity: .4 },
};

function stepMelee(e, dt, distance, dx, dy) {
  const cfg = meleeTiming[e.type];
  if (e.swingTime == null) {
    e.facing = dx >= dy ? 1 : -1;
    if (distance > cfg.reach || e.attack > 0) {
      const step = Math.min(distance, e.speed * dt) - (e.knock > 0 ? 90 * dt : 0);
      e.x += dx * step;
      e.y += dy * step;
      e.walkPhase = (e.walkPhase || 0) + Math.abs(step) * .10;
      return;
    }
    e.swingTime = 0;
    e.attack = cfg.interval;
    e.variant = 1 - (e.variant ?? 1);
  }
  const previous = e.swingTime;
  e.swingTime += dt;
  if (previous < cfg.impact && e.swingTime >= cfg.impact && distance <= cfg.reach && p.inv <= 0) {
    p.hp -= cfg.damage;
    p.inv = cfg.immunity;
    burst(p.x, p.y, '#f5a464', 10);
  }
  if (e.swingTime >= cfg.recoveryEnd) e.swingTime = null;
}

function drawMelee(position, e) {
  const time = e.swingTime ?? 0;
  const walkLift = e.swingTime == null ? Math.abs(Math.sin(e.walkPhase || 0)) * 2 : 0;
  x.save();
  x.translate(position.x, position.y - walkLift);
  x.scale(e.facing || 1, 1);
  if (e.type === 'brute') {
    BruteWindup.drawBrute(x, BruteWindup.solve(BruteWindup.poseAt(time)));
  } else {
    CultistAttack.drawCultist(x, CultistAttack.solve(CultistAttack.poseAt(e.variant || 0, time)));
  }
  x.restore();
}

document.getElementById('play').onclick = () => {
  reset();
  for (const [type, dx, dy] of [['brute', -95, 75], ['grunt', 105, -55]]) {
    enemy(type);
    Object.assign(enemies[enemies.length - 1], { x: p.x + dx, y: p.y + dy });
  }
  spawn = 3;
};
