// Lad's arms and legs keep close to their natural length in everything he does (w: "his arms freakishly distort when he's shuffling
// around a large pole"). Every scene of the animation lab is played with real keys: on foot, in the air, climbing, hanging, going
// round thin, enlarged and huge things, carrying, riding, as a small and a big hero. Only a punch may stretch. And he may not
// cheat by letting go: while he climbs or hangs, his mittens are where they hold on.
import { SCENES } from '../../lad/scenes.mjs';
import { play } from '../../lad/headless.mjs';
import { limbLengths, gripGaps } from '../../lad/limbs.mjs';
import { LIMB_MAX, SHRUG } from '../../../src/play/player/ladanim.js';
let pass = 0, fail = 0;
const ok = (n, c, d = '') => { c ? pass++ : fail++; console.log(`  ${c ? 'PASS' : 'FAIL'} ${n}${d ? '  (' + d + ')' : ''}`); };
const size = (k, s) => ({ ...SCENES[k], setup: `p.scale=${s};p.model.growScale=${s};${SCENES[k].setup || ''}` });
const list = { ...SCENES }; for (const k of ['around_tree', 'around_bigpole', 'updown_ladder', 'bars', 'crawl']) { if (k !== 'bars') list[k + ' (small Lad)'] = size(k, 0.6); list[k + ' (big Lad)'] = size(k, 1.5); }
ok('the limits themselves are close to natural', LIMB_MAX <= 1.4 && SHRUG <= 0.06, `${LIMB_MAX} times, shoulder ${SHRUG} m`);
let longest = 0, frames = 0, punched = 0;
for (const [name, o] of Object.entries(list)) {
  let arm = 0, leg = 0, shrug = 0, gap = 0, held = 0, off = 0, at = '';
  await play(o, (p, f) => {
    const m = p.model, L = m.limbs, S = p.scale || 1; frames++; if (!m.lad) return;
    if (m.lad.punch || Math.max(...m.lad.loose) > 0.02) { punched = Math.max(punched, ...L.arm.map((l) => l.stretch)); leg = Math.max(leg, ...L.leg.map((l) => l.stretch)); return; }
    const a = Math.max(...L.arm.map((l) => l.stretch)); if (a > arm) { arm = a; at = `${p.state} f${f}`; } leg = Math.max(leg, ...L.leg.map((l) => l.stretch));
    for (const j of [0, 1]) shrug = Math.max(shrug, m.arms[j].position.distanceTo(m.lad.shoulder[j]));
    if (p.climb && !p.climb.top || p.state === 'ledge') { const g = Math.max(...gripGaps(m, S)); held++; off += g; gap = Math.max(gap, g); }
  });
  longest = Math.max(longest, arm, leg);
  const hung = !/^(bars|ledge|rope|pole|ladder|net|updown|around)/.test(name) || held > 20; ok(name, hung && arm <= LIMB_MAX + 1e-3 && leg <= LIMB_MAX + 1e-3 && shrug <= SHRUG + 1e-3 && (!held || off / held < 0.03), `arm ${arm.toFixed(2)} ${at}, leg ${leg.toFixed(2)}${held ? `, off its hold ${(off / held).toFixed(3)} on average, ${gap.toFixed(2)} at most` : ''}`);
}
ok('a punch still stretches', punched > 1.6, punched.toFixed(2));
console.log(`limb_length ${pass} passed, ${fail} failed: longest limb ${longest.toFixed(2)} of its length over ${frames} frames`); process.exit(fail ? 1 : 0);
