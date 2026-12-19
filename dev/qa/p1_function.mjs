// p1_function (v3 polish, docs/V3_POLISH.md): every hazard / mechanism / obstacle / trap / platform part does what its label and
// description promise, for every actor it plausibly applies to. Enumerates EVERY registered def in the mechanism categories
// (contraptions, obstacles, logic, water, sports, land, mechanisms, decor, magic) plus every kart hazard (def.hazard), parses the
// label + description for promised verbs and simulates each one headless in a real World (flat floor, the part at the origin):
//   crush   (crush / squash / flatten / slam down / ...)   hero on foot under it is hurt + flattened (event playerCrushed or a
//           crush hurt); a walking enemy under it is hit; a kart under it gets a 'squash' result
//   harm    (spin out / tumble / burn / scorch / shock / zap / ...) on a kart hazard: the hero on foot is hurt or stunned
//   launch  (launch / bounce / fling / catapult / geyser / ...) the hero on foot (standing on / in it) is thrown up (vy > 6)
//   push    (push / shove / blow / knock back / conveyor ...) the hero standing still is moved > 0.3 m
//   kart    every def.hazard piece answers kartHit with an effect for a kart somewhere in its footprint during its cycle
// The hero is swept over a grid of points in the footprint (floor level and on top of the part), held 0.12 s per point, for at
// least two cycles of the part's period prop (default 4 s). Same World code runs in the editor test-play and the game, and in
// every view (views only change camera / input), so one pass covers those contexts.
// Use --list-conditional for an inventory and p5_effects.mjs to exercise those scenarios.
// Usage: node dev/qa/p1_function.mjs [filter] [--only <franchise|id prefix>,...] [--json] [--verbose]
import { finish, log, flag, FILTER, onlyTokens, defMatches, heavySlot } from './lib.mjs';
heavySlot('p1_function');
import { mkWorld, P, flat, registry, quiet, THREE } from '../A/movement.lib.mjs';

await registry.ensureAll?.();
const ONLY = onlyTokens();
const VERBOSE = flag('verbose');
const CATS = new Set(['contraptions', 'obstacles', 'logic', 'water', 'sports', 'land', 'mechanisms', 'decor', 'magic']);
// promised verbs (label + description), clause by clause. The sweep tests what a hero who just stands / walks there must get;
// a clause that needs something else first (a channel, an element, a ground-pound, winding, momentum, a carried / thrown prop,
// a monster / suit / spell) is counted as conditional (metrics.conditional) and left to the part's own tests.
const COND = /\b(if|while|after|until|once|unless|channel|signal|wire|wind (it|its)|winds?|wound|overwound|press(ed|es)?|pound|ground-pound|hit (it|again)|any hit|shock it|zap it|strike it|lights?|heat|plug|kick|throw|thrown|carry|grab|swing|grind|run (up|off)|run-up|(at )?a full run|at speed|pump|jump (into|onto|to|over)|hold|pedal|ability|spell|suit|monsters?|kaiju|carts?|skiers|sledders|mode|state|wing pack|lands? on|landing on|in the bucket|climb into|ramp|quarter-pipe|curve[ds]?|swimmers|fizz|recipe|kart items?|against (a |the )?walls?|ablaze|burning|(pushes|pulls) you (down|up))\b|\(E|\bE at\b/i;
const VERBS = {
  crush: /\b(crush|squash|flatten)(es|s)? (you|anything|everything|whoever|whatever|karts?|racers?|walkers?)\b|\b(you|karts?|racers?|anyone|anything)\b[^.;:]{0,40}\b(are|is|get|gets|be)\s+(crushed|squashed|flattened)|squashed if caught|flattening everything|slams? down when you|squashed flat|\bslams? (it )?down\b|\bslams? the\b(?! deck)|\bdrops? (straight )?down\b|\bplunges?\b|\bits \w+ flattens\b/i, // 'slams the deck' = a shockwave; 'stomp flattens it' / 'flattens cars' are not promises to the hero
  launch: /\b(launch(es)?|flings?|bounces?|catapults?|throws?|shoots?) (you|whoever|anyone|riders|walkers)\b(?! back to)/i, // 'throws you back to the start' is a reset, not a launch
  push: /\b(push(es)?|shoves?|blows?|knocks?) (you|whoever|anyone|walkers|swimmers)\b/i,
  harm: /\b(burns?|scorch(es)?|shocks?|zaps?|hurts?|stings?|cuts?) (you|whoever|anyone|walkers)\b/i,
};
const LABEL_CRUSH = /\b(crusher|thwomp\w*|stamper|press(?! (box|booth|gallery|room)))\b/i; // INT-P1: a Press Box is a commentators' booth
const text = (d) => `${d.label || ''}. ${d.description || ''}`;
let conditional = 0;
const promised = (d) => {
  const out = new Set();
  for (const cl of String(d.description || '').split(/[.;!?]/)) for (const [v, re] of Object.entries(VERBS)) if (re.test(cl)) { if (COND.test(cl)) { conditional++; if (flag("list-conditional")) log([d.id,v,cl.trim()].join("|")); } else out.add(v === 'launch' && /\bforward\b/i.test(cl) ? 'push' : v); }
  if (LABEL_CRUSH.test(d.label || '') && !/\bagainst (a |the )?walls?\b/i.test(d.description || '')) out.add('crush'); // a side piston only squashes you against a wall: conditional
  return [...out];
};

// only parts whose runtime acts on actors: a part with no create() and no hazard / zone data cannot promise a verb
const KH = (d) => !!(d.hazard || d.kartHazard);
const acts = (d) => typeof d.create === 'function' || KH(d) || d.kartZone || d.colliders;
// clockwork hazards (cw_*) and crusher-shaped foes are registered as enemies but are mechanisms: a slab that slams, a stamp, a press
const MECH_FOE = (d) => d.category === 'enemies' && (/(^|_)cw_/.test(d.id) || /\b(slams?|press|stamp|crush\w*|flatten\w*|plunges?)\b/i.test(d.description || ''));
const defs = registry.allDefs().filter((d) => (CATS.has(d.category) || KH(d) || MECH_FOE(d)) && !d.hidden && acts(d) && !/^Kart Item\b/.test(d.label || '') && (!FILTER || d.id.includes(FILTER)) && defMatches(d, ONLY));
const props0 = (d) => { const p = {}; if (d.props) for (const k in d.props) if (d.props[k]?.default !== undefined) p[k] = structuredClone(d.props[k].default); return p; };

const offenders = []; const metrics = { checked: 0, verbs: 0, fail: 0, byVerb: {} };
const bad = (id, verb, msg) => { offenders.push(`${id} [${verb}]: ${msg}`); metrics.fail++; (metrics.byVerb[verb] ||= { checked: 0, fail: 0 }).fail++; };
const _v = new THREE.Vector3();

function footprint(ent, coarse = false) {
  // the built part's world bounds (part at the origin, yaw 0: world = local), clipped to 60 m
  const b = new THREE.Box3().setFromObject(ent.object3D); if (b.isEmpty()) b.set(new THREE.Vector3(-1, 0, -1), new THREE.Vector3(1, 2, 1));
  const cx = (b.min.x + b.max.x) / 2, cz = (b.min.z + b.max.z) / 2;
  const hx = Math.min(30, Math.max(0.6, (b.max.x - b.min.x) / 2)), hz = Math.min(30, Math.max(0.6, (b.max.z - b.min.z) / 2));
  const pts = []; const f = [0, -0.25, 0.25, -0.5, 0.5, -0.8, 0.8]; const fz = hz > 6 ? [0, -0.15, 0.15, -0.3, 0.3, -0.45, 0.45, -0.6, 0.6, -0.8, 0.8] : f;
  if (coarse) { for (const a of [0, -0.4, 0.4, -0.8, 0.8]) for (const c of [0, -0.25, 0.25, -0.5, 0.5, -0.75, 0.75]) pts.push([cx + a * hx, cz + c * hz]); return pts; }
  for (const a of f.slice(0, hx > 3 ? 7 : 5)) for (const c of fz) pts.push([cx + a * hx, cz + c * hz]);
  return pts;
}
function simulate(d, verbs, walk = false, long = false, lift = 0) {
  const props = props0(d);
  const part = P(d.id, [0, lift, 0], { props });
  let s; try { s = mkWorld([...flat(120), part], [40, 0.05, 40], 0, { silent: true }); } catch (e) { return { err: 'construct ' + e.message }; }
  const { w, p } = s; const ent = w.entities.find((e) => e.part?.id === part.id);
  if (!ent) { quiet(() => w.dispose()); return { err: 'no entity' }; }
  const seen = { slide: 0, kartG: new Set(), foe: 0, hurt: 0, crush: 0, stun: 0, launch: 0, push: 0, slow: 0, boost: 0, kart: new Set(), enemy: 0 };
  const inp = s.inp; if (walk) inp.move.z = -1; // camera yaw 0: forward input walks toward -Z? measured, not assumed (baseline below)
  const g = w.ctx.game; if (g) g.hearts = 999;
  p.hurt = (n, o = {}) => { seen.hurt++; if (o.knockback !== false && o.knockback !== 0) seen.push++; if (o.reason === 'crush') seen.crush++; return true; };
  p.kill = (r) => { seen.hurt++; if (r === 'crush') seen.crush++; };
  const st = p.stun.bind(p); p.stun = (x) => { seen.stun++; return st(x); };
  const bo = p.bounce.bind(p); p.bounce = (v, o) => { if (v > 6) seen.launch++; return bo(v, o); };
  const la = p.launch.bind(p); p.launch = (v, o) => { const vy = Array.isArray(v) ? v[1] : v?.y; if (vy > 6) seen.launch++; return la(v, o); };
  w.ctx.events?.on?.('playerCrushed', () => { seen.crush++; });
  // a kart-shaped body for kartHit (the fields kart hazards read)
  const kart = { isKart: true, speed: 14, topSpeed: 20, boostT: 0, airborne: false, traits: {}, pos: new THREE.Vector3(), fwd: new THREE.Vector3(0, 0, 1), yaw: 0, jump() { seen.kart.add('launch'); if (!kart.airborne) seen.kartG.add('launch'); }, boost() { seen.kart.add('boost'); if (!kart.airborne) seen.kartG.add('boost'); return true; }, hitReact(k) { seen.kart.add(k); if (!kart.airborne) seen.kartG.add(k); return true; }, coins: 0, invulnT: 0, mode: 'free' };
  const pts = footprint(ent, long);
  // the mock kart is also visible to pieces that look karts up themselves (entitiesInRadius: fern / fold / frost pull-style pieces)
  kart.alive = true; const eir = w.entitiesInRadius.bind(w); w.entitiesInRadius = (pos, r, fn) => { const out = eir(pos, r, fn); try { if (kart.pos.distanceTo(pos) <= r + 1 && (!fn || fn(kart))) out.push(kart); } catch (e) { /* */ } return out; };
  // a walking enemy swept over the same points (crushers must flatten foes as well as the hero)
  let foe = null; if (verbs.includes('crush')) { try { foe = w.ctx.spawn?.('enemy_walker', { pos: [40, 0.05, 44], yaw: 0, props: {} }); } catch (e) { foe = null; } }
  const foeHit = () => { if (!foe || foe._p1) return; foe._p1 = true; const oh = foe.onHit?.bind(foe); foe.onHit = (h, c) => { if (h?.kind === 'crush') seen.enemy++; return oh?.(h, c); }; foe.hp = 999; foe.contactDamage = 0; };
  // floor: the walkable surface a little above the ground (a ribbon road deck, not a tunnel roof); tops: standing ON the part
  const gAt = (x, z, from, drop) => { let gy = null; try { gy = w.ctx.world.groundAt?.(x, z, from, drop)?.y; } catch (e) { gy = null; } return Number.isFinite(gy) ? gy : null; };
  // every walkable layer at each point, top down (a tunnel roof, the road in the tunnel, the floor under a bridge ...)
  const layers = pts.map(([x, z]) => { const out = []; let from = 14; for (let n = 0; n < 4; n++) { const y = gAt(x, z, from, 26); if (y == null) break; out.push(y); from = y - 1.7; } return out.length ? out : [0]; });
  const floorY = layers.map((L) => L[L.length - 1]);
  const per = Math.max(1, +props.period || +props.cycle || 4);
  // long: a pull-style piece (no kartHit to find its live spots) holds the hero one full cycle on each of a coarse grid
  const hold = long ? Math.ceil((long === true ? per : long) * 60) + 1 : 7; let k = 0;
  const total = long ? (pts.length * hold) / 60 : Math.max(2 * per + 1, 6, (pts.length * 2 * hold / 60) * 1.5 + 1) + (walk ? 1 : 0);
  const frames = Math.ceil(total * 60);
  // hot points: where the kart probe found the hazard live; the hero is sent there next (a mole / strike mark / slab), so
  // short live windows on a big piece are not missed by the plain sweep
  const hot = []; const hotAdd = (j) => { if (!hot.includes(j)) hot.push(j); if (hot.length > 12) hot.shift(); };
  // fine kart grid (1 m across, 0.5 m along): kart hit windows are often a metre wide; probed 12 points a frame
  const kb = new THREE.Box3().setFromObject(ent.object3D); const kp = [];
  if (!kb.isEmpty()) for (let x = Math.max(-30, kb.min.x); x <= Math.min(30, kb.max.x); x += 1) for (let z = Math.max(-40, kb.min.z); z <= Math.min(40, kb.max.z); z += 0.5) kp.push([x, z]);
  const kLay = new Map(); const kLayers = (i) => { let L = kLay.get(i); if (!L) { const [x, z] = kp[i]; L = []; let from = 14; for (let n = 0; n < 4; n++) { const y = gAt(x, z, from, 26); if (y == null) break; L.push(y); from = y - 1.7; } if (!L.length) L.push(0); kLay.set(i, L); } return L; };
  // walk pass modes per hold: run +Z, run -Z, let go at a run (ice keeps you sliding); baselines measured on the bare floor
  const base = { 0: 0, 1: 0, 2: 0 }; let mode = 0;
  let start = null, hk = 0, kc = 0;
  s.run(frames, (f) => {
    if (walk && f < hold * 7) { // baselines: walking / letting go on the bare floor far from the part
      if (f % hold === 0) { const m0 = (f / hold - 1) % 3; if (start && f >= hold) base[m0] = Math.max(base[m0], Math.hypot(p.pos.x - start.x, p.pos.z - start.z)); const m = (f / hold) % 3; const dir = m === 1 ? 1 : -1; inp.move.z = m === 2 ? 0 : dir; p.teleport(_v.set(40, 0.02, 40), 0); p.vel.set(0, 0, 8.5 * dir); start = p.pos.clone(); }
      return;
    }
    if (f % hold === 0) {
      if (start && f > 0) { const dx = p.pos.x - start.x, dz = p.pos.z - start.z, dd = Math.hypot(dx, dz); if (!walk && dd > 0.3 && !p.state?.startsWith?.('hurt')) seen.push++;
        if (walk && p.grounded && base[mode] > 0.05) { if (mode < 2 && dd < base[mode] * 0.75) seen.slow++; if (mode < 2 && dd > base[mode] * 1.15) seen.boost++; if (mode === 2 && dd > base[2] * 1.25) seen.slide++; } }
      let j, onTop = false;
      if (hot.length && (hk++ % 2 === 0)) j = hot[(hk >> 1) % hot.length];
      else if (long) j = (k++) % pts.length;
      else { const i = (k++) % (pts.length * 2); j = i % pts.length; onTop = i >= pts.length; }
      const L = layers[j]; const [x, z] = pts[j]; const y = onTop ? (L.length > 1 ? L[(k >> 1) % (L.length - 1)] : null) : L[L.length - 1]; if (y == null) { start = null; return; }
      p.dead = false; p.iframes = 0; p.stunT = 0; p.mounted = null;
      mode = walk ? (f / hold) % 3 : 0; const dir = mode === 1 ? 1 : -1; if (walk) inp.move.z = mode === 2 ? 0 : dir; // both ways along the road + let go
      p.teleport(_v.set(x, y + 0.02, z), 0); p.vel.set(0, 0, walk ? 8.5 * dir : 0); start = p.pos.clone();
      if (foe && foe.alive !== false && !onTop) { foeHit(); foe.pos.set(x + 0.45, floorY[j] + 0.05, z); if (foe.body?.vel) foe.body.vel.set(0, 0, 0); foe.hp = 999; } // beside the hero: what crushes one must crush the other
      if (long) { kart.pos.set(x - 0.5, y + 0.3, z); kart.speed = 14; kart.airborne = false; } // pull-style pieces: a kart rides along beside the hero
    }
    if (p.vel.y > 6.5) seen.launch++;
    if (long && kart.speed < 13.9) { seen.kart.add('slow'); seen.kartG.add('slow'); kart.speed = 14; }
    if (!long && kp.length && (typeof ent.kartHit === 'function' || KH(d))) for (let q = 0; q < 12; q++) {
      const i = (kc++) % kp.length; const [x, z] = kp[i]; const L = kLayers(i); const air = ((kc / kp.length) | 0) % 3 === 2; const lay = L[(((kc / kp.length) | 0) >> 1) % L.length];
      const y = lay + (air ? 2.6 : 0.3); kart.pos.set(x, y, z); kart.speed = 14; kart.airborne = air;
      let r = null; if (typeof ent.kartHit === 'function') { try { r = ent.kartHit({ x, y, z }, kart); } catch (e) { r = null; } }
      const jj = (() => { let best = 0, bd = 1e9; for (let t = 0; t < pts.length; t++) { const e2 = (pts[t][0] - x) ** 2 + (pts[t][1] - z) ** 2; if (e2 < bd) { bd = e2; best = t; } } return best; });
      if (r) { seen.kart.add(typeof r === 'object' ? 'launch' : r); if (!air) { seen.kartG.add(typeof r === 'object' ? 'launch' : r); hotAdd(jj()); } }
      if (kart.speed < 13.9) { seen.kart.add('slow'); if (!air) { seen.kartG.add('slow'); hotAdd(jj()); } }
    }
  });
  quiet(() => w.dispose());
  const machine = typeof ent.kartHit === 'function' && (!!d.hazard || (Array.isArray(ent.rigs) && ent.rigs.some((r) => typeof r?.kartHit === 'function')));
  const ownFoot = typeof ent.onFoot === 'function' || (Array.isArray(ent.rigs) && ent.rigs.some((q) => typeof q?.onFoot === 'function'));
  return { seen, errs: s.errs, machine, foe: !!foe, ownFoot };
}

const t0 = Date.now();
for (const d of defs) {
  const verbs = promised(d);
  if (flag('list-conditional')) {
    if (KH(d) && /\b(in order|chain|one after another)\b/i.test(d.description || '') && /boost/i.test(d.description)) {
      log([d.id, 'boost', d.description].join('|'));
      conditional++;
    }
    continue;
  }
  // a kart piece promises karts an effect when its text names one (scenery / start gantries / plain roads promise none)
  const KART_FX = /\b(spin|spins|spun|squash\w*|flatten\w*|boost\w*|launch\w*|bump\w*|drag\w*|slow\w*|tumble\w*|wobble\w*|lift\w*|hop|sinks?|stuck|shove\w*|push\w*|flings?|bounce\w*|catapult\w*)\b/i;
  // (ramps, gaps, kickers and verges act on karts through the road shape / zones, which the kart kit's own tests drive)
  if (KH(d) && KART_FX.test(d.description || '') && !/\b(jump|hop|kicker|ramp|verge|gap)\b/i.test(d.label || '')) verbs.push('kart');
  if (!verbs.length) continue;
  metrics.checked++;
  let r; try { r = simulate(d, verbs); } catch (e) { r = { err: (e.stack || String(e)).slice(0, 200) }; }
  if (r.err) { bad(d.id, 'sim', r.err); continue; }
  const S = r.seen;
  // a non-kart crusher that never crushed a hero passing a few frames under it: hold the hero 1.5 s per spot (drop-on-you
  // crushers wait for you), with the part on the floor and hung 4 m up (a Crusher Block is placed in the air)
  const okv = (v) => (v === 'crush' ? S.crush > 0 : v === 'harm' ? S.hurt + S.stun > 0 : v === 'launch' ? S.launch > 0 : v === 'push' ? S.push > 0 : true);
  const miss = verbs.filter((v) => ['crush', 'harm', 'launch', 'push'].includes(v) && !okv(v));
  if (miss.length && !KH(d)) for (const lift of [0, 4]) { const r4 = simulate(d, miss, false, 1.5, lift); if (r4.seen) { for (const k2 of ['hurt', 'crush', 'stun', 'enemy', 'launch', 'push']) S[k2] = Math.max(S[k2], r4.seen[k2]); r.foe = r.foe || r4.foe; } if (miss.every(okv)) break; }
  if (KH(d) && !r.machine) {
    // a pull-style kart piece (it finds the karts near it itself, no kartHit to probe): what its text promises karts, walkers get
    const t = String(d.description || ''); const add = (v) => { if (!verbs.includes(v)) verbs.push(v); };
    if (/\b(squash(ed)?|flatten(ed)?|crush(ed)?)\b/i.test(t)) add('crush'); else if (/\bspins? out|spin-out|tumbles?\b/i.test(t)) add('harm');
    const hv = verbs.filter((v) => v === 'crush' || v === 'harm');
    if (hv.length || verbs.includes('kart')) { const r3 = simulate(d, hv.length ? hv : ['kart'], false, true); if (r3.seen) { for (const k2 of ['hurt', 'crush', 'stun', 'enemy']) S[k2] = Math.max(S[k2], r3.seen[k2]); for (const x of r3.seen.kart) S.kart.add(x); for (const x of r3.seen.kartG) S.kartG.add(x); } r.foe = r.foe || r3.foe; }
  }
  // a kart hazard promises walkers what it does to karts (the description talks to drivers): squash -> crush, launch, spin /
  // tumble -> harm, slow / wobble -> slow, boost -> boost (the last two need the hero walking through: a second pass)
  if (KH(d)) {
    // (only effects a kart gets ON the road count: a ring hung for gliders / jumps promises walkers nothing). A piece whose entity
    // or retro rig has its own onFoot() decides its walker effect itself: then it must just do SOMETHING to a walker ('any').
    const need = []; const K = S.kartG; const add = (v) => { if (!verbs.includes(v)) need.push(v); };
    if (K.has('squash')) add('crush'); if (K.has('launch')) add('launch'); if (K.has('spin') || K.has('tumble')) add('harm');
    if ((K.has('slow') || K.has('wobble') || K.has('stuck')) && !K.has('squash') && !K.has('spin') && !K.has('tumble') && !K.has('launch')) add('slow'); if (K.has('boost') && !K.has('launch')) add('boost');
    // a chain / in-order mechanic (each rib after the last) cannot be met by a hero teleported spot to spot: left to the piece tests
    if (/\b(in order|chain|one after another)\b/i.test(d.description || '')) { const i = need.indexOf('boost'); if (i >= 0) { need.splice(i, 1); conditional++; } }
    if (r.ownFoot && need.length) { need.length = 0; if (!verbs.includes('crush')) need.push('any'); }
    verbs.push(...need);
    // karts meet these pieces at speed: so does the walker pass (run both ways along the road, let go at a run); merged in
    { const r2 = simulate(d, ['slow', 'boost'], true); if (r2.seen) for (const k2 of ['hurt', 'crush', 'stun', 'launch', 'push', 'slow', 'boost', 'slide']) S[k2] = Math.max(S[k2], r2.seen[k2]); }
  }
  for (const v of verbs) {
    if (!v) continue;
    metrics.verbs++; (metrics.byVerb[v] ||= { checked: 0, fail: 0 }).checked++;
    const ok = v === 'crush' ? S.crush > 0 : v === 'harm' ? S.hurt + S.stun > 0 : v === 'launch' ? S.launch > 0 : v === 'push' ? S.push > 0 : v === 'kart' ? S.kart.size > 0 : v === 'slow' ? S.slow > 0 : v === 'boost' ? S.boost > 0 : v === 'any' ? S.hurt + S.stun + S.launch + S.push + S.slow + S.boost + S.crush + S.slide > 0 : true;
    if (v === 'crush' && ok && r.foe && !S.enemy && (d.category !== 'enemies' || d.structural)) bad(d.id, 'crush-foe', `${d.label}: crushes the hero but a Wobbler swept under it is never crushed`);
    if (!ok) bad(d.id, v, `${d.label}: promised "${v}" never happened to the ${v === 'kart' ? 'kart' : 'hero on foot'} (seen hurt ${S.hurt}, crush ${S.crush}, stun ${S.stun}, launch ${S.launch}, push ${S.push}, slow ${S.slow}, boost ${S.boost}, slide ${S.slide}, kart ${[...S.kart].join('/') || '-'})`);
  }
  if (VERBOSE) log(`${d.id} ${verbs.join(',')} -> hurt ${S.hurt} crush ${S.crush} stun ${S.stun} launch ${S.launch} push ${S.push} slow ${S.slow} boost ${S.boost} kart ${[...S.kart].join('/')}`);
}
if (flag('list-conditional')) {
  log('Inventory only. ' + conditional + ' clauses. Run node dev/qa/p5_effects.mjs for the focused checks.');
  process.exit(0);
}
metrics.conditional = conditional;
log(`p1_function: ${metrics.checked} defs with promised verbs (${conditional} conditional clauses for p5_effects.mjs), ${metrics.verbs} verb checks in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
for (const [v, m] of Object.entries(metrics.byVerb)) log(`  ${v.padEnd(7)} ${m.checked} checked, ${m.fail} fail`);
finish({ name: 'p1_function', status: offenders.length ? 'FAIL' : 'PASS', summary: `${metrics.checked} defs, ${metrics.verbs} verb checks, ${offenders.length} broken promises`, metrics, offenders });
if (!flag('json')) for (const o of offenders.slice(15)) log('  - ' + o);
