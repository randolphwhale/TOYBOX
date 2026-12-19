import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { openGame } from '../../lib_game.mjs';
import { getLevel } from '../../../../src/game/GameProject.js';

const G = await openGame('tb-gauntlet', { fresh: true, seed: 1 });
let peak = 0;
try {
  assert.equal(Object.keys(G.game.levels).length, 60);
  for (const id of Object.keys(G.game.levels)) {
    const level = getLevel(G.game, id), staff = level.ext.ghosts.staff;
    const gold = JSON.parse(readFileSync(new URL('../../replays/games/tb-gauntlet/' + id + '.json', import.meta.url)));
    const trace = gold.segments.flatMap(s => s.trace || []);
    const { pts, dt } = staff;
    assert.equal(staff.course, level.parts.find(p => p.type === 'ch_start_gate').props.course);
    assert(Math.abs((pts.length - 1) * dt - trace.length / 60) < 1e-6);
    for (let k = 0; k < trace.length; k++) {
      const u = (k + 1) / 60 / dt, i = Math.min(pts.length - 2, Math.floor(u));
      const d = trace[k].map((v, j) => v - (pts[i][j] + (pts[i + 1][j] - pts[i][j]) * (u - i)));
      peak = Math.max(peak, Math.hypot(...d));
    }
  }
  assert(peak < 0.25, 'largest position error ' + peak);
  G.travel('s6c7b');
  const world = G.world(), kit = world.ctx.kits.challenge;
  const C = kit.courses.all().find(c => c.start);
  assert.equal(C.ghostMode, 'staff');
  const before = JSON.stringify(G.save.data.challengeRecords);
  for (let i = 0; i < 30; i++) { G.step(1 / 60); kit.courses.frame(); }
  assert(C.ghost.obj.visible && C.ghost.obj.position.z > C.staff[3] + 1);
  assert.equal(JSON.stringify(G.save.data.challengeRecords), before);
  assert.equal(C.cycleGhost(), 'medal');
  assert.equal(C.cycleGhost(), 'off');
  kit.courses.frame();
  assert(!C.ghost.obj.visible);
  assert.equal(C.cycleGhost(), 'staff');
  const rec = G.save.data.challengeRecords[C.key];
  assert(!rec.ghost && !rec.staff && !rec.best);
  assert(JSON.stringify(rec).length < 200);
} finally {
  G.close();
}
console.log('PASS 60 staff ghosts, max error', peak.toFixed(3), 'm, lamp and save isolation');
