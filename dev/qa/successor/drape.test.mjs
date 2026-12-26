// Every garment that hangs from the hips (skirts, dresses and gowns, kilts, long coats, robes: any piece that reaches below the hips, now and later)
// moves on the one cloth rig in src/play/player/drape.js, on Lad and on Lass. Played through the moves that move cloth most, each must stay one
// piece of cloth (no seam pulled long, no point lost, no separate pieces round the legs) and move smoothly (no pops from one frame to the next).
// A new garment needs no check of its own: it is found here by itself. Run: node dev/qa/successor/drape.test.mjs
import * as THREE from 'three';
import { engine, log } from '../lib.mjs';
const { kit } = await engine(), { PlayerModel } = await import('../../../src/play/PlayerModel.js'), { WARDROBE } = await import('../../../src/successor/models/wardrobe/index.js');
const { SLOTS } = await import('../../../src/play/player/ladwear.js');
let bad = 0, n = 0; const ok = (what, yes, extra = '') => { n++; if (!yes) bad++; log(`  ${yes ? 'ok  ' : 'FAIL'} ${what}${extra ? '  (' + extra + ')' : ''}`); };
const MOVES = [['idle', 0, 0, 30], ['run', 0, 9, 50], ['run', 0, 13, 50], ['skid', 0, 4, 20], ['jump', 8, 7, 30], ['fall', -10, 5, 30], ['crouch', 0, 0, 40], ['idle', 0, 0, 30], ['spin', 0, 0, 30], ['hurt', 3, -4, 30], ['idle', 0, 0, 30]];
const STRETCH = 1.6, AROUND = 2.5, JERK = 0.3; // the longest an edge down the cloth may get (times its length as made; one round it may get AROUND times longer again: a hem lifted out goes round further), and the most a point may speed up or slow down from one frame to the next (units of her size)
function play(m, wear) {
  m.setOutfit(wear ? { wear } : null); const own = new Set(); m.legs.forEach((g) => g.traverse((x) => { if (x.isMesh) own.add(x); }));
  const p = { pos: new THREE.Vector3(), vel: new THREE.Vector3(), yaw: 0, state: 'idle', stateTime: 0, grounded: true, scale: 1, iframes: 0, model: null };
  const S = (m.cloth || m.hem)?.S || 1, hist = new Map(), out = { drapes: 0, stretch: 0, jerk: 0, at: '', lost: 0 };
  for (const [state, vy, vz, frames] of MOVES) {
    p.state = state; p.stateTime = 0; p.vel.set(0, vy, vz); p.grounded = !vy;
    for (let i = 0; i < frames; i++) {
      p.stateTime += 1 / 60; if (vy) p.vel.y -= 40 / 60; p.pos.addScaledVector(p.vel, 1 / 60); if (p.pos.y < 0) { p.pos.y = 0; p.vel.y = 0; } m.update(1 / 60, p);
      for (const d of (m.cloth || m.hem)?.drapes || []) {
        if (!d.mesh.visible) continue; const P = d.mesh.geometry.attributes.position.array, cur = Float32Array.from(P), h = hist.get(d) || {}; hist.set(d, h);
        if (cur.some((x) => !Number.isFinite(x))) out.lost++;
        if (h.a && h.b) for (let k = 0; k < P.length; k += 3) { const j = Math.hypot(cur[k] - 2 * h.a[k] + h.b[k], cur[k + 1] - 2 * h.a[k + 1] + h.b[k + 1], cur[k + 2] - 2 * h.a[k + 2] + h.b[k + 2]) / S; if (j > out.jerk) { out.jerk = j; out.at = `${state} ${i}`; } }
        h.b = h.a; h.a = cur;
        const idx = d.mesh.geometry.index?.array, p0 = d.p0; if (idx) for (let t = 0; t < idx.length; t += 3) for (const [x, y] of [[idx[t], idx[t + 1]], [idx[t + 1], idx[t + 2]], [idx[t + 2], idx[t]]]) { const r = Math.hypot(p0[x * 3] - p0[y * 3], p0[x * 3 + 1] - p0[y * 3 + 1], p0[x * 3 + 2] - p0[y * 3 + 2]); if (r > 1e-4) { const e = Math.hypot(cur[x * 3] - cur[y * 3], cur[x * 3 + 1] - cur[y * 3 + 1], cur[x * 3 + 2] - cur[y * 3 + 2]) / r / (Math.abs(p0[x * 3 + 1] - p0[y * 3 + 1]) > 0.5 * r ? 1 : AROUND); if (e > out.stretch) { out.stretch = e; out.where = `${state} ${i}` + (process.env.DBG ? ` ${d.mesh.name || d.mesh.uuid.slice(0, 4)} ${[x, y].map((v) => [0, 1, 2].map((q) => p0[v * 3 + q].toFixed(3)) + '->' + [0, 1, 2].map((q) => cur[v * 3 + q].toFixed(3))).join(' / ')}` : ''); } } }
      }
    }
  }
  out.drapes = hist.size; out.extra = m.legs.some((g) => { let x = false; g.traverse((o) => { if (o.isMesh && !own.has(o) && o.visible && !(m.limbs.leg.some((L) => L.worn?.some((w) => w.mesh === o)))) x = true; }); return x; }) || 'lap' in m;
  m.setOutfit(null); return out;
}
const fails = { split: [], broken: [], jerk: [], none: [] }; let tried = 0;
for (const who of ['lass', 'lad']) {
  const m = new PlayerModel(kit, {}, who), wears = [[null, who === 'lass' ? 'her own skirt' : null]];
  for (const slot of SLOTS) for (const id in WARDROBE[slot]) { m.setOutfit({ wear: { [slot]: [id] } }); if (((m.cloth || m.hem)?.drapes || []).some((d) => d.mesh.visible && !(who === 'lass' && d.mesh === m.skirt))) wears.push([{ [slot]: [id] }, id]); m.setOutfit(null); }
  for (const [wear, name] of wears) {
    if (!name) continue; tried++; const r = play(m, wear), tag = `${who} ${name}`;
    if (!r.drapes) fails.none.push(tag);
    if (r.extra) fails.split.push(tag);
    if (r.lost || r.stretch > STRETCH) fails.broken.push(`${tag} ${r.lost ? 'lost points' : 'x' + r.stretch.toFixed(2) + ' in ' + r.where}`);
    if (r.jerk > JERK) fails.jerk.push(`${tag} ${r.jerk.toFixed(3)} in ${r.at}`);
  }
  m.dispose?.();
}
ok(`every hanging garment (${tried}) moves on the cloth rig`, tried > 3 && !fails.none.length, fails.none.join());
ok('each is one piece of cloth: nothing separate goes round the legs', !fails.split.length, fails.split.join());
ok(`none tears or loses a point (edges at most x${STRETCH})`, !fails.broken.length, fails.broken.join());
ok(`none pops: no point speeds up or slows down by more than ${JERK} from one frame to the next`, !fails.jerk.length, fails.jerk.join());
{ // the moves never look for a skirt, a coat or a robe to pose differently in it (that is how the old skirt fixes went wrong): the only thing a
  // pose may ask is whether something hangs from the hips, and the rig's own stride limit (underRoof) answers it the same way for every garment
  const fs = await import('fs'), path = await import('path'), dir = new URL('../../../src/play/player/', import.meta.url).pathname, found = [];
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.js') && !['lass.js', 'drape.js', 'ladkit.js', 'ladwear.js'].includes(x))) fs.readFileSync(path.join(dir, f), 'utf8').split('\n').forEach((l, i) => { if (/\b(cloth|hem)\b(?!\?\.roof\(\))/.test(l.replace(/\/\/.*$/, '')) && /\bm\.(cloth|hem)|this\.m\.(cloth|hem)|pm\.(cloth|hem)/.test(l)) found.push(`${f}:${i + 1}`); });
  ok('no move poses differently for one garment: a pose only asks whether something hangs (roof)', !found.length, found.join()); }
log(bad ? `${bad} of ${n} FAILED` : `All ${n} checks passed.`); process.exit(bad ? 1 : 0);
