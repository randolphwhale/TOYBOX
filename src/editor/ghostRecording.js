import { AddParts, Batch, SetExt } from './History.js';

const dt = 1 / 15;
const point = p => [p.x, p.y, p.z].map(v => Math.round(v * 1000) / 1000);

// Sample on simulation time. Pausing the editor preview cannot add idle frames.
export function captureGhost(ctx) {
  const pts = [point(ctx.player.pos)];
  const start = ctx.time;
  let last = pts[0], time = 0, stopped = false;
  return {
    get stopped() { return stopped; },
    stop() { stopped = true; },
    sample() {
      if (stopped) return;
      const now = ctx.time - start;
      if (now < time || ctx.player.dead) { stopped = true; return; }
      if (now === time) return;
      const next = point(ctx.player.pos);
      while (pts.length * dt <= now + 1e-8) {
        const f = Math.min(1, (pts.length * dt - time) / (now - time));
        pts.push(last.map((v,i) => Math.round((v + f * (next[i] - v)) * 1000) / 1000));
        if (pts.length >= 1801) { stopped = true; break; }
      }
      time = now; last = next;
    },
    save(ed) {
      stopped = true;
      if (pts.length < 2) return;
      const before = ed.store.level.ext?.ghosts;
      let n = 1;
      while (before?.['run' + n]) n++;
      const name = 'run' + n;
      const guide = { type: 'ghost_guide', pos: pts[0], rot: 0, yaw: 0, scale: [1,1,1], props: { ghost: name } };
      ed.history.push(new Batch([
        new SetExt('ghosts', before, { ...before, [name]: { dt, pts } }),
        new AddParts([guide]),
      ], 'Record Ghost Guide'));
      ed.ui?.toast?.('Ghost Guide added • ' + name, 'good', 2500);
    }
  };
}
