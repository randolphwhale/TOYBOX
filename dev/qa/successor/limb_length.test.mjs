// Lad's arms and legs keep close to their natural length in everything he does (w: "his arms freakishly distort when he's shuffling
// around a large pole"). Every scene of the animation lab is played with real keys: on foot, in the air, climbing, hanging, going
// round thin, enlarged and huge things, carrying, riding, as a small and a big hero. Only a punch may stretch, and
// hanging from monkey bars a little less than that (w: "a *little* bit of stretch to his arms, expansion to his hands (no more than
// punching), and allowance of space between the hands and the monkey bars"). And he may not
// cheat by letting go: while he climbs or hangs, his mittens are where they hold on.
import { SCENES } from '../../lad/scenes.mjs';
import { play } from '../../lad/headless.mjs';
import { limbLengths, gripGaps } from '../../lad/limbs.mjs';
import * as THREE from 'three';
import { LIMB_MAX, SHRUG, BARS } from '../../../src/play/player/ladanim.js';
const _v = new THREE.Vector3();
let pass = 0, fail = 0;
const ok = (n, c, d = '') => { c ? pass++ : fail++; console.log(`  ${c ? 'PASS' : 'FAIL'} ${n}${d ? '  (' + d + ')' : ''}`); };
const size = (k, s) => ({ ...SCENES[k], setup: `p.scale=${s};p.model.growScale=${s};${SCENES[k].setup || ''}` });
const list = { ...SCENES }; for (const k of ['around_tree', 'around_bigpole', 'updown_ladder', 'bars', 'crawl']) { if (k !== 'bars') list[k + ' (small Lad)'] = size(k, 0.6); list[k + ' (big Lad)'] = size(k, 1.5); }
ok('the limits themselves are close to natural', LIMB_MAX <= 1.4 && SHRUG <= 0.06, `${LIMB_MAX} times, shoulder ${SHRUG} m`);
ok('on monkey bars he stretches less than in a punch, and his mittens grow no more', BARS.reach <= 2 && BARS.grow <= 0.55 && BARS.gap <= 0.32, `${BARS.reach} times, mittens ${1 + BARS.grow}, ${BARS.gap} m below the bar`);
let longest = 0, frames = 0, punched = 0;
for (const [name, o] of Object.entries(list)) {
  let arm = 0, leg = 0, shrug = 0, gap = 0, held = 0, off = 0, at = '', bars = 0, top = -9, wide = 9;
  await play(o, (p, f) => {
    const m = p.model, L = m.limbs, S = p.scale || 1; frames++; if (!m.lad) return;
    if (m.lad.punch || Math.max(...m.lad.loose) > 0.02) { punched = Math.max(punched, ...L.arm.map((l) => l.stretch)); leg = Math.max(leg, ...L.leg.map((l) => l.stretch)); return; }
    if (p.state === 'bars' || Math.max(...m.lad.long) > LIMB_MAX + 0.01) { // its own limits, and head and hat stay under the bars
      bars = Math.max(bars, ...L.arm.map((l) => l.stretch)); leg = Math.max(leg, ...L.leg.map((l) => l.stretch)); if (p.state !== 'bars' || p.climb.t < 0.3) return;
      const c = p.climb.collider, gy = c.maxY - (c.desc?.grip ?? 0.3); m.root.updateMatrixWorld(true);
      m.hat.traverse((o) => { if (!o.isMesh || !o.visible) return; const A = o.geometry.attributes.position; for (let i = 0; i < A.count; i += 3) top = Math.max(top, (_v.fromBufferAttribute(A, i).applyMatrix4(o.matrixWorld).y - gy) / S); });
      for (const j of [0, 1]) { m.mittens[j].getWorldPosition(_v); m.root.worldToLocal(_v); wide = Math.min(wide, _v.x * (j ? 1 : -1)); }
      const g = Math.max(...gripGaps(m, S)); held++; off += g; gap = Math.max(gap, g); return;
    }
    const a = Math.max(...L.arm.map((l) => l.stretch)); if (a > arm) { arm = a; at = `${p.state} f${f}`; } leg = Math.max(leg, ...L.leg.map((l) => l.stretch));
    for (const j of [0, 1]) shrug = Math.max(shrug, m.arms[j].position.distanceTo(m.lad.shoulder[j]));
    if (p.climb && !p.climb.top || p.state === 'ledge') { const g = Math.max(...gripGaps(m, S)); held++; off += g; gap = Math.max(gap, g); }
  });
  if (bars) ok(`${name}: arms within the limit for bars, hat under them, hands beside his head`, bars <= BARS.reach + 1e-3 && top < 0.28 && wide > 0.35, `arm ${bars.toFixed(2)}, hat ${top.toFixed(2)} m from the grip line, hands ${wide.toFixed(2)} out`);
  longest = Math.max(longest, arm, leg);
  const hung = !/^(bars|ledge|rope|pole|ladder|net|updown|around)/.test(name) || held > 20; ok(name, hung && arm <= LIMB_MAX + 1e-3 && leg <= LIMB_MAX + 1e-3 && shrug <= SHRUG + 1e-3 && (!held || off / held < 0.03), `arm ${arm.toFixed(2)} ${at}, leg ${leg.toFixed(2)}${held ? `, off its hold ${(off / held).toFixed(3)} on average, ${gap.toFixed(2)} at most` : ''}`);
}
ok('a punch still stretches', punched > 1.6, punched.toFixed(2));
console.log(`limb_length ${pass} passed, ${fail} failed: longest limb ${longest.toFixed(2)} of its length over ${frames} frames`); process.exit(fail ? 1 : 0);
