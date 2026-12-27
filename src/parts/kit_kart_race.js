// Wave 3 stream W3-03 (Kart race rules): palette parts of the kart race layer (CONTRACTS3 section 17, docs/design/kart.md 4-9).
// Always loaded (app.js); the engine lives in src/kits/kart/race/** (chunk kit-kart) and is reached ONLY through ctx.kits.kart at
// run time (never a static import of src/kits/**).
//
// Parts (prefix kart_):
//   kart_race_controller  start gate + race rules (mode race / Grand Prix / time trial / balloon / coins / elimination, laps, racers,
//                         speed class, item set, rubber band, difficulty, win place, cup + round, next level, rival, ghost)
//   kart_battle_controller / kart_time_trial_gate / kart_gp_gate   the same controller with battle / time-trial / cup defaults
//   kart_rival            AI racer: one of 12 personalities, difficulty 1-10, name, colour (12 original kart bodies)
//   kart_checkpoint       numbered gate: the race centreline when there is no track (also width per gate); optional posts
//   kart_item_box / kart_item_row / kart_item_double      item boxes (random by position, or one fixed item)
//   kart_coin / kart_coin_line                            race coins (+1% top speed each, max 10; lost on hits)
//   kart_lap_board / kart_grandstand / kart_podium / kart_cup_kiosk   race furniture (lap board, cheering crowd, podium, cup sign)
//   kart_item_<id> x24    one pickup per item: gives that item to whoever drives through it, on any kart, in any level
// Rule vocabulary: triggers kartRaceStart, kartCountdown, kartLap, kartFinalLap, kartFinish, kartPlace, kartItemUsed, kartHit, kartCoins,
//   kartBalloon, kartBattleOver, kartEliminated; actions kartGiveItem, kartBoost, kartSlow, kartCoins, kartSetLaps, kartEndRace,
//   kartRestart, kartTow, kartSetDifficulty (plus the core startRace). Registered at module load (see docs/HOOKS3.md W3-03).
// Showcases: export `showcase` (the Acorn Cup Grand Prix: 4 tracks in one level) and `showcases` (+ single race, battle, time trial).
import { pressHere } from '../input/pressPrompt.js';
import { fillFit } from '../gfx/signText.js';
import * as THREE from 'three';
import { Entity } from '../play/Entity.js';
import { box, surface } from '../collision/shapes.js';
import { KART_TRIGGERS, KART_ACTIONS, registerKartVocab } from '../packs/heads/kart.js';
import { showcase as ktShowcase, pieceGeom, localToWorld as ktWorld, dirToWorld as ktDir } from './kit_kart_track.js';
import { rideBodyFields } from '../play/bouncy.js';

const _a = new THREE.Vector3();
const sfx = (ctx, n, o) => { try { ctx?.audio?.play?.(n, o || {}); } catch (e) {} };
const burst = (ctx, k, p, o) => { try { ctx?.particles?.burst?.(k, p, o || {}); } catch (e) {} };
const num = (part, k, d) => { const v = +part?.props?.[k]; return Number.isFinite(v) ? v : d; };
const str = (part, k, d = '') => { const v = part?.props?.[k]; return typeof v === 'string' ? v : d; };
const hex = (c, d) => { if (typeof c === 'number') return c; const n = parseInt(String(c || '').replace('#', ''), 16); return Number.isFinite(n) ? n : d; };
const raceOf = (ctx) => ctx?.kits?.kart?.race || null;
const G = {};
const shared = (k, mk) => { let g = G[k]; if (!g) { g = mk(); g.userData.shared = true; G[k] = g; } return g; };

// ================================================================== data mirrored for the editor (no kit import)
// (ids and labels match src/kits/kart/race/data.js; the kit is the source of behaviour)
export const KART_ITEM_LIST = [
  ['fizz_bottle', 'Fizz Bottle', '#3fc6ff', 'One big boost (+40% for 1.6 s).'], ['fizz_crate', 'Fizz Crate', '#1fa3ff', 'Three Fizz Bottles, one per press.'],
  ['golden_fizz', 'Golden Fizz', '#ffc61a', 'Unlimited boosts for 7 s.'], ['bonk_nut', 'Bonk Nut', '#b0703a', 'Bouncing shot that spins whoever it hits. Hold to trail it as a shield.'],
  ['bonk_trio', 'Bonk Trio', '#8a5a2e', 'Three orbiting nuts that block hits; fire one per press.'], ['seeker_wasp', 'Seeker Wasp', '#ffb000', 'Homes in on the racer ahead and tumbles them.'],
  ['tax_collector', 'Tax Collector', '#ff7ab8', 'A flying piggy bank that slams whoever leads and spills their coins.'], ['soap_bar', 'Soap Bar', '#a8f0ff', 'A slippery trap: drop it behind or lob it ahead.'],
  ['jack_box', 'Jack-in-the-Box', '#ff5a8a', 'A fake item box that springs racers into the air.'], ['gum_glob', 'Gum Glob', '#ff8ad8', 'A sticky puddle that slows everything for 20 s.'],
  ['pop_keg', 'Pop Keg', '#ff4d3d', 'A bomb with a 2.5 s fuse: tumble up close, spin further out.'], ['bubble_shield', 'Bubble Shield', '#7fe8ff', 'Blocks one hit within 12 s.'],
  ['starburst', 'Starburst', '#ffd23f', '7.5 s invincible and faster; tumbles anyone you touch.'], ['wobble_gong', 'Wobble Gong', '#c99bff', 'Everyone ahead wobbles and drops their item.'],
  ['jumbo_juice', 'Jumbo Juice', '#5fd35f', '8 s giant: squash karts, crush traps.'], ['tow_kite', 'Tow Kite', '#ff9e3d', 'Autopilot along the racing line at 1.6x.'],
  ['fog_horn', 'Fog Horn', '#9aa6c2', 'Fogs up the racers ahead for 5 s.'], ['coin_purse', 'Coin Purse', '#ffcf3a', '+3 coins and a coin magnet.'],
  ['grapple_hook', 'Grapple Hook', '#6f86ff', 'Latch the racer ahead and sling past.'], ['magpie', 'Magpie', '#3a4258', 'Steals the item of the racer ahead (or 2 coins).'],
  ['pogo_spring', 'Pogo Spring', '#38d6a0', 'A 4 m jump on demand.'], ['wingding', 'Wingding', '#ff6a3d', 'A boomerang that hits on the way out and back. Three throws.'],
  ['honk_blast', 'Honk Blast', '#ff4f9a', 'Shockwave that wipes out shots and traps nearby. Two uses.'], ['ice_tray', 'Ice Tray', '#bfefff', 'Freezes the road behind you for 15 s.'],
];
const ITEM_IDS = KART_ITEM_LIST.map((i) => i[0]);
const PERS = [ // id, name, colour, body
  ['pacer', 'Metronome Mabel', '#4d8dff', 'sprocket'], ['bully', 'Bash Brannigan', '#ff5a3d', 'brick'], ['drifter', 'Slidey Sol', '#ff9e3d', 'tub'], ['sniper', 'Deadeye Dot', '#38d6a0', 'needle'],
  ['hoarder', 'Pocket Percy', '#b0703a', 'soapbox'], ['rabbit', 'Flash Fenna', '#ffd23f', 'pipsqueak'], ['closer', 'Slowburn Bo', '#9b6bff', 'roller'], ['shortcut', 'Cutty Quill', '#5fd35f', 'buggy'],
  ['clown', 'Wobbles McGee', '#ff6ab8', 'trolley'], ['leech', 'Shadow Shay', '#3a4258', 'dart'], ['showboat', 'Flip Fizzwick', '#2ec4b6', 'cycle'], ['blocker', 'Gatekeeper Gru', '#c03a5a', 'coach'],
];
const PERS_IDS = PERS.map((p) => p[0]);
const PERS_TIP = 'Pacer (clean laps), Bully (shoves), Drifter (always top-tier drifts), Sniper (aimed shots), Hoarder (shields), Rabbit (fast start, fades), Closer (gains every lap), Shortcutter (risky lines), Clown (soft, silly), Leech (slipstreams you), Showboat (tricks), Blocker (guards the line)';
const MODES = ['race', 'gp', 'timetrial', 'balloon', 'coins', 'tag', 'elimination'];
const CLASS_KEYS = ['breezy', 'brisk', 'blazing', 'mirror', 'bonkers'];
const ITEM_SETS = ['all', 'skill', 'boosts', 'traps', 'shooters', 'chaos', 'none', 'custom'];
const CUP_NAMES = ['', 'Acorn Cup', 'Clover Cup', 'Brass Cup', 'Lantern Cup', 'Comet Cup', 'Crown Cup'];

// ================================================================== rule vocabulary (runtime registration; HOOKS3 asks for an API)
export { registerKartVocab };

// ================================================================== meshes
function checker(kit, w, d, n, y = 0.02, h = 0.03) {
  const g = kit.group(); const cw = w / n;
  for (let r = 0; r < 2; r++) for (let i = 0; i < n; i++) { const b = kit.box(cw, h, d / 2, (i + r) % 2 ? 0x1f2438 : 0xffffff); b.position.set(-w / 2 + cw * (i + 0.5), y, -d / 2 + (d / 2) * (r + 0.5)); g.add(b); }
  return kit.shadowless(g);
}
// ---- 12 kart bodies (one per AI personality; all original shapes) + helmeted driver
const DARK = 0x2a2e3a, TRIM = 0x2a3252, METAL = 0xc8cfdc;
function wheelMesh(kit, r, w, hubCol) {
  const spin = kit.group();
  const t = new THREE.Mesh(shared('kw' + r + '_' + w, () => { const g = new THREE.CylinderGeometry(r, r, w, 16); g.rotateZ(Math.PI / 2); return g; }), kit.mat(DARK)); t.castShadow = true; spin.add(t);
  const h = new THREE.Mesh(shared('kh' + r + '_' + w, () => { const g = new THREE.CylinderGeometry(r * 0.48, r * 0.48, w + 0.03, 10); g.rotateZ(Math.PI / 2); return g; }), kit.mat(hubCol)); spin.add(h);
  for (let i = 0; i < 4; i++) { const b = new THREE.Mesh(shared('kt' + r + '_' + w, () => new THREE.BoxGeometry(w * 1.02, r * 0.2, r * 0.32)), kit.mat(0x3a3f4e)); const a = (i / 4) * Math.PI * 2; b.position.set(0, Math.cos(a) * r * 0.92, Math.sin(a) * r * 0.92); b.rotation.x = -a; spin.add(b); }
  return spin;
}
function driverMesh(kit, c, a) {
  const g = kit.group(); g.name = 'driver';
  g.add(kit.roundedBox(0.52, 0.5, 0.38, 0.15, c));
  const collar = kit.roundedBox(0.4, 0.08, 0.3, 0.04, a); collar.position.y = 0.46; g.add(collar);
  for (const s of [-1, 1]) { const arm = kit.capsule(0.08, 0.3, c); arm.rotation.x = -1.2; arm.position.set(s * 0.3, 0.38, 0.05); g.add(arm); const glove = kit.sphere(0.09, 0xffffff); glove.position.set(s * 0.24, 0.24, 0.42); g.add(glove); }
  const helm = kit.sphere(0.3, a); helm.scale.set(1, 0.96, 1.06); helm.position.y = 0.48; g.add(helm);
  const stripe = kit.box(0.1, 0.05, 0.64, c); stripe.position.set(0, 1.04, 0); g.add(stripe);
  const visor = kit.roundedBox(0.44, 0.17, 0.14, 0.06, 0x1c2238, { emissive: 0x2a5adf, emissiveIntensity: 0.35 }); visor.position.set(0, 0.68, 0.22); g.add(visor);
  return g;
}
const BODIES = {
  sprocket(kit, b, c, a) {
    const ch = kit.roundedBox(1.3, 0.3, 2.1, 0.12, c); ch.position.y = 0.22; b.add(ch);
    const nose = kit.roundedBox(1.0, 0.26, 0.7, 0.12, c); nose.position.set(0, 0.32, 0.86); b.add(nose);
    for (const s of [-1, 1]) { const pod = kit.roundedBox(0.3, 0.26, 0.9, 0.1, a); pod.position.set(s * 0.62, 0.3, 0); b.add(pod); }
    const bump = kit.roundedBox(1.42, 0.16, 0.2, 0.06, TRIM); bump.position.set(0, 0.18, 1.18); b.add(bump);
    const wing = kit.roundedBox(1.45, 0.07, 0.36, 0.03, a); wing.position.set(0, 0.92, -0.98); b.add(wing);
    for (const s of [-0.5, 0.5]) { const st = kit.box(0.06, 0.42, 0.06, TRIM); st.position.set(s, 0.5, -0.98); b.add(st); }
    return { seat: [0, 0.42, -0.35], wheels: [[-0.74, 0.72, 0.26, 0.26, 1], [0.74, 0.72, 0.26, 0.26, 1], [-0.76, -0.7, 0.3, 0.34, 0], [0.76, -0.7, 0.3, 0.34, 0]] };
  },
  brick(kit, b, c, a) {
    const ch = kit.roundedBox(1.6, 0.6, 2.2, 0.14, c); ch.position.y = 0.2; b.add(ch);
    const top = kit.roundedBox(1.3, 0.22, 1.0, 0.08, a); top.position.set(0, 0.8, 0.45); b.add(top);
    const bar = kit.roundedBox(1.7, 0.36, 0.18, 0.08, METAL); bar.position.set(0, 0.24, 1.2); b.add(bar);
    for (const s of [-0.45, 0.45]) { const ex = kit.cyl(0.08, 0.1, 0.5, METAL, 10); ex.position.set(s, 0.7, -1.0); b.add(ex); }
    return { seat: [0, 0.74, -0.45], wheels: [[-0.86, 0.75, 0.32, 0.36, 1], [0.86, 0.75, 0.32, 0.36, 1], [-0.86, -0.75, 0.36, 0.4, 0], [0.86, -0.75, 0.36, 0.4, 0]] };
  },
  tub(kit, b, c, a) {
    const tub = kit.roundedBox(1.25, 0.62, 2.0, 0.3, c); tub.position.y = 0.26; b.add(tub);
    const rim = kit.roundedBox(1.35, 0.1, 2.1, 0.05, 0xffffff); rim.position.y = 0.86; b.add(rim);
    const water = kit.roundedBox(1.05, 0.04, 1.75, 0.02, 0x9fe4ff, { emissive: 0x2a8acf, emissiveIntensity: 0.2 }); water.position.y = 0.8; b.add(water);
    const tap = kit.cyl(0.05, 0.05, 0.42, METAL, 8); tap.position.set(0, 0.88, 0.9); b.add(tap);
    const spout = kit.cyl(0.04, 0.04, 0.25, METAL, 8); spout.rotation.x = Math.PI / 2; spout.position.set(0, 1.28, 0.85); b.add(spout);
    const duck = kit.sphere(0.13, 0xffd23f); duck.position.set(0.38, 0.8, 0.6); b.add(duck); const bill = kit.cone(0.05, 0.1, 0xff8a1f, 6); bill.rotation.x = Math.PI / 2; bill.position.set(0.38, 0.97, 0.75); b.add(bill);
    return { seat: [0, 0.55, -0.35], wheels: [[-0.66, 0.75, 0.24, 0.22, 1], [0.66, 0.75, 0.24, 0.22, 1], [-0.66, -0.75, 0.24, 0.22, 0], [0.66, -0.75, 0.24, 0.22, 0]] };
  },
  needle(kit, b, c, a) {
    const ch = kit.roundedBox(0.9, 0.3, 2.3, 0.12, c); ch.position.y = 0.22; b.add(ch);
    const nose = kit.cone(0.3, 1.0, c, 12); nose.rotation.x = Math.PI / 2; nose.position.set(0, 0.37, 1.15); b.add(nose);
    const fin = kit.box(0.06, 0.55, 0.6, a); fin.position.set(0, 0.5, -0.95); b.add(fin);
    const wing = kit.roundedBox(1.5, 0.06, 0.4, 0.03, a); wing.position.set(0, 0.36, 1.45); b.add(wing);
    return { seat: [0, 0.42, -0.4], wheels: [[-0.66, 0.9, 0.24, 0.24, 1], [0.66, 0.9, 0.24, 0.24, 1], [-0.72, -0.78, 0.3, 0.36, 0], [0.72, -0.78, 0.3, 0.36, 0]] };
  },
  soapbox(kit, b, c, a) {
    const crate = kit.roundedBox(1.1, 0.5, 1.9, 0.04, 0xd8a76a); crate.position.y = 0.24; b.add(crate);
    for (const z of [-0.6, 0, 0.6]) { const sl = kit.box(1.12, 0.05, 0.05, 0xb5824a); sl.position.set(0, 0.5, z); b.add(sl); }
    const band = kit.box(1.13, 0.16, 0.6, c); band.position.set(0, 0.36, 0.55); b.add(band);
    const rope = kit.torus(0.18, 0.025, a); rope.position.set(0, 0.6, 0.95); rope.rotation.x = -0.4; b.add(rope);
    return { seat: [0, 0.5, -0.35], wheels: [[-0.66, 0.72, 0.25, 0.14, 1], [0.66, 0.72, 0.25, 0.14, 1], [-0.66, -0.7, 0.28, 0.14, 0], [0.66, -0.7, 0.28, 0.14, 0]] };
  },
  pipsqueak(kit, b, c, a) {
    const shell = kit.sphere(0.62, c); shell.scale.set(1, 0.55, 1.3); shell.position.y = 0.08; b.add(shell);
    const stripe = kit.torus(0.6, 0.04, a); stripe.rotation.x = Math.PI / 2; stripe.scale.set(1, 1.3, 1); stripe.position.y = 0.36; b.add(stripe);
    const ant = kit.cyl(0.02, 0.02, 0.6, TRIM, 6); ant.position.set(0.3, 0.5, -0.5); b.add(ant);
    const ball = kit.sphere(0.07, a, { emissive: hex(a, 0xffffff), emissiveIntensity: 0.4 }); ball.position.set(0.3, 1.08, -0.5); b.add(ball);
    return { seat: [0, 0.38, -0.2], wheels: [[-0.56, 0.55, 0.2, 0.2, 1], [0.56, 0.55, 0.2, 0.2, 1], [-0.56, -0.55, 0.2, 0.2, 0], [0.56, -0.55, 0.2, 0.2, 0]] };
  },
  roller(kit, b, c, a) {
    const drum = new THREE.Mesh(shared('rollerDrum', () => { const g = new THREE.CylinderGeometry(0.42, 0.42, 1.5, 20); g.rotateZ(Math.PI / 2); return g; }), kit.mat(METAL)); drum.castShadow = true; drum.position.set(0, 0.42, 0.95); drum.name = 'drum'; b.add(drum);
    const frame = kit.roundedBox(1.3, 0.5, 1.5, 0.1, c); frame.position.set(0, 0.3, -0.35); b.add(frame);
    const boil = new THREE.Mesh(shared('rollerBoil', () => { const g = new THREE.CylinderGeometry(0.3, 0.3, 0.9, 16); g.rotateX(Math.PI / 2); return g; }), kit.mat(a)); boil.position.set(0, 1.05, 0.0); boil.castShadow = true; b.add(boil);
    const chim = kit.cyl(0.11, 0.14, 0.6, TRIM, 10); chim.position.set(0, 1.15, 0.3); b.add(chim);
    return { seat: [0, 0.8, -0.55], wheels: [[-0.76, -0.75, 0.36, 0.3, 0], [0.76, -0.75, 0.36, 0.3, 0]] };
  },
  buggy(kit, b, c, a) {
    const ch = kit.roundedBox(1.2, 0.28, 1.9, 0.1, c); ch.position.y = 0.5; b.add(ch);
    const cm = kit.mat(a);
    for (const s of [-1, 1]) { const bar = new THREE.Mesh(shared('cageBar', () => new THREE.TorusGeometry(0.5, 0.04, 6, 14, Math.PI)), cm); bar.rotation.y = Math.PI / 2; bar.position.set(s * 0.5, 0.78, -0.35); b.add(bar); }
    const top = kit.box(1.04, 0.05, 0.08, a); top.position.set(0, 1.27, -0.35); b.add(top);
    const lamp = kit.roundedBox(0.9, 0.14, 0.1, 0.04, 0xfff3b0, { emissive: 0xffe680, emissiveIntensity: 0.6 }); lamp.position.set(0, 1.18, -0.2); b.add(lamp);
    return { seat: [0, 0.7, -0.35], wheels: [[-0.8, 0.72, 0.38, 0.34, 1], [0.8, 0.72, 0.38, 0.34, 1], [-0.8, -0.72, 0.4, 0.38, 0], [0.8, -0.72, 0.4, 0.38, 0]] };
  },
  trolley(kit, b, c, a) {
    const wire = kit.mat(METAL); const bar = shared('wireV', () => new THREE.BoxGeometry(0.03, 0.6, 0.03));
    for (let i = 0; i < 6; i++) for (const z of [0.6, -0.7]) { const m = new THREE.Mesh(bar, wire); m.position.set(-0.6 + i * 0.24, 0.85, z); b.add(m); }
    for (let i = 0; i < 7; i++) for (const s of [-1, 1]) { const m = new THREE.Mesh(bar, wire); m.position.set(s * 0.6, 0.85, -0.7 + i * 0.216); b.add(m); }
    for (const y of [0.55, 1.15]) { const ring = kit.box(1.24, 0.03, 1.33, METAL); ring.position.set(0, y, -0.05); b.add(kit.shadowless(ring)); }
    const handle = kit.cyl(0.04, 0.04, 1.3, c, 8); handle.rotation.z = Math.PI / 2; handle.position.set(0.65, 1.35, -0.9); b.add(handle);
    const plate = kit.box(1.2, 0.1, 1.3, c); plate.position.set(0, 0.42, -0.05); b.add(plate);
    return { seat: [0, 0.55, -0.25], wheels: [[-0.55, 0.6, 0.17, 0.1, 1], [0.55, 0.6, 0.17, 0.1, 1], [-0.55, -0.7, 0.17, 0.1, 0], [0.55, -0.7, 0.17, 0.1, 0]] };
  },
  dart(kit, b, c, a) {
    const wing = new THREE.Mesh(shared('dartWing', () => { const s = new THREE.Shape(); s.moveTo(0, 1.4); s.lineTo(0.9, -1.0); s.lineTo(0, -0.7); s.lineTo(-0.9, -1.0); s.closePath(); const g = new THREE.ExtrudeGeometry(s, { depth: 0.12, bevelEnabled: false }); g.rotateX(-Math.PI / 2); return g; }), kit.mat(c));
    wing.position.y = 0.3; wing.castShadow = true; b.add(wing);
    const keel = kit.box(0.14, 0.32, 2.0, a); keel.position.set(0, 0.1, 0.1); b.add(keel);
    const fold = kit.box(0.04, 0.02, 2.2, 0xffffff); fold.position.set(0, 0.43, 0.1); b.add(fold);
    return { seat: [0, 0.44, -0.3], wheels: [[-0.5, 0.75, 0.2, 0.18, 1], [0.5, 0.75, 0.2, 0.18, 1], [-0.7, -0.7, 0.24, 0.24, 0], [0.7, -0.7, 0.24, 0.24, 0]] };
  },
  cycle(kit, b, c, a) {
    const frame = kit.roundedBox(0.36, 0.4, 1.7, 0.12, c); frame.position.y = 0.42; b.add(frame);
    const fair = kit.roundedBox(0.6, 0.45, 0.5, 0.18, a); fair.position.set(0, 0.62, 0.62); b.add(fair);
    const scr = kit.roundedBox(0.5, 0.3, 0.06, 0.06, 0xbfe6ff, { transparent: true, opacity: 0.6 }); scr.position.set(0, 1.0, 0.75); scr.rotation.x = -0.4; b.add(scr);
    const bars = kit.cyl(0.03, 0.03, 0.9, TRIM, 6); bars.rotation.z = Math.PI / 2; bars.position.set(0.45, 0.95, 0.5); b.add(bars);
    return { seat: [0, 0.62, -0.3], wheels: [[0, 0.82, 0.36, 0.2, 1], [0, -0.82, 0.38, 0.26, 0]], bike: true };
  },
  coach(kit, b, c, a) {
    const base = kit.roundedBox(1.5, 0.3, 2.2, 0.1, TRIM); base.position.y = 0.26; b.add(base);
    const cab = kit.roundedBox(1.3, 0.7, 1.0, 0.3, c); cab.position.set(0, 0.56, -0.45); b.add(cab);
    for (const s of [-1, 1]) { const win = kit.roundedBox(0.04, 0.3, 0.5, 0.06, 0xbfe6ff, { emissive: 0x335577, emissiveIntensity: 0.25 }); win.position.set(s * 0.66, 0.84, -0.45); b.add(win); }
    const trim = kit.box(1.34, 0.06, 1.04, 0xffc61a); trim.position.set(0, 1.25, -0.45); b.add(trim);
    for (let i = 0; i < 5; i++) { const sp = kit.cone(0.06, 0.18, 0xffc61a, 6); sp.position.set(-0.4 + i * 0.2, 1.3, -0.45); b.add(sp); }
    return { seat: [0, 0.5, 0.45], wheels: [[-0.8, 0.75, 0.3, 0.2, 1], [0.8, 0.75, 0.3, 0.2, 1], [-0.8, -0.75, 0.38, 0.22, 0], [0.8, -0.75, 0.38, 0.22, 0]] };
  },
};
export const KART_BODY_STYLES = Object.keys(BODIES);
export function makeKartMesh(kit, o = {}) {
  const c = hex(o.color, 0xff5a5a), a = hex(o.accent, 0xffffff);
  const g = kit.group(); const vis = kit.group(); vis.name = 'vis'; g.add(vis);
  const body = kit.group(); body.name = 'body'; vis.add(body);
  const spec = (BODIES[o.body] || BODIES.sprocket)(kit, body, c, a);
  const wheels = [], fronts = [];
  for (const [x, z, r, w, f] of spec.wheels) { const piv = kit.group(); piv.position.set(x, r, z); vis.add(piv); const sp = wheelMesh(kit, r, w, a); piv.add(sp); wheels.push(sp); if (f) fronts.push(piv); }
  const drv = driverMesh(kit, c, a); drv.position.set(...spec.seat); body.add(drv);
  g.userData.refs = { vis, body, wheels, fronts, driver: drv, bike: !!spec.bike, drum: body.getObjectByName('drum') || null };
  return g;
}

// ---- item icon models (pickups; small and readable)
function itemModel(kit, id, color) {
  const g = kit.group(); const c = hex(color, 0xffffff);
  const bottle = (col, gold) => { const b = kit.group(); const body = kit.roundedBox(0.34, 0.6, 0.34, 0.12, col, { emissive: gold ? 0xb08000 : 0x103050, emissiveIntensity: 0.25 }); b.add(body); const neck = kit.cyl(0.08, 0.12, 0.2, col, 10); neck.position.y = 0.6; b.add(neck); const cap = kit.cyl(0.1, 0.1, 0.08, 0xff4d4d, 10); cap.position.y = 0.8; b.add(cap); const lab = kit.box(0.36, 0.2, 0.36, 0xffffff); lab.position.y = 0.2; b.add(lab); return b; };
  const nut = () => { const n = kit.group(); const s = kit.sphere(0.28, 0xb0703a); n.add(s); const cap = kit.sphere(0.25, 0x6e4426); cap.scale.set(1.1, 0.5, 1.1); cap.position.y = 0.36; n.add(cap); return n; };
  switch (id) {
    case 'fizz_bottle': g.add(bottle(c)); break;
    case 'fizz_crate': { const cr = kit.box(0.9, 0.3, 0.5, 0xb5824a); g.add(cr); for (let i = 0; i < 3; i++) { const b = bottle(c); b.scale.setScalar(0.7); b.position.set(-0.28 + i * 0.28, 0.15, 0); g.add(b); } break; }
    case 'golden_fizz': { const b = bottle(0xffc61a, true); g.add(b); const st = kit.cone(0.12, 0.25, 0xffffff, 5); st.position.set(0.25, 0.75, 0); g.add(st); break; }
    case 'bonk_nut': g.add(nut()); break;
    case 'bonk_trio': for (let i = 0; i < 3; i++) { const n = nut(); n.scale.setScalar(0.7); const a = i * 2.1; n.position.set(Math.cos(a) * 0.35, 0, Math.sin(a) * 0.35); g.add(n); } break;
    case 'seeker_wasp': { const bd = kit.sphere(0.24, 0xffb000); bd.scale.set(0.8, 0.8, 1.5); g.add(bd); for (const z of [-0.1, 0.12]) { const b = kit.cyl(0.21, 0.21, 0.07, 0x1c1c1c, 12); b.rotation.x = Math.PI / 2; b.position.set(0, 0.2, z); g.add(b); } for (const s of [-1, 1]) { const w = kit.roundedBox(0.44, 0.03, 0.22, 0.03, 0xe6f7ff, { transparent: true, opacity: 0.75 }); w.position.set(s * 0.28, 0.45, 0); g.add(w); } break; }
    case 'tax_collector': { const bd = kit.sphere(0.36, 0xff9ac8); bd.scale.set(1, 0.85, 1.2); g.add(bd); const sn = kit.cyl(0.13, 0.13, 0.1, 0xff7ab8, 12); sn.rotation.x = Math.PI / 2; sn.position.set(0, 0.3, 0.42); g.add(sn); for (const s of [-1, 1]) { const w = kit.roundedBox(0.36, 0.04, 0.2, 0.03, 0xffffff); w.position.set(s * 0.45, 0.4, 0); w.rotation.z = s * 0.4; g.add(w); } const coin = kit.cyl(0.12, 0.12, 0.04, 0xffd23f, 12); coin.rotation.z = Math.PI / 2; coin.position.y = 0.62; g.add(coin); break; }
    case 'soap_bar': { g.add(kit.roundedBox(0.8, 0.26, 0.5, 0.12, c)); for (let i = 0; i < 3; i++) { const b = kit.sphere(0.08 + i * 0.02, 0xffffff, { transparent: true, opacity: 0.75 }); b.position.set(-0.2 + i * 0.2, 0.28, 0); g.add(b); } break; }
    case 'jack_box': { const cb = kit.roundedBox(0.7, 0.7, 0.7, 0.12, 0xff5a8a, { emissive: 0xff5a8a, emissiveIntensity: 0.25 }); g.add(cb); const sp = kit.cyl(0.1, 0.1, 0.25, METAL, 8); sp.position.y = 0.7; g.add(sp); const head = kit.sphere(0.18, 0xffd9b0); head.position.y = 0.9; g.add(head); break; }
    case 'gum_glob': { const d = kit.sphere(0.4, c); d.scale.y = 0.5; g.add(d); const bub = kit.sphere(0.2, 0xffb0e8, { transparent: true, opacity: 0.8 }); bub.position.set(0.15, 0.3, 0.1); g.add(bub); break; }
    case 'pop_keg': { const b = kit.cyl(0.3, 0.3, 0.6, c, 14); g.add(b); for (const y of [0.1, 0.5]) { const h = kit.cyl(0.32, 0.32, 0.05, DARK, 14); h.position.y = y; g.add(h); } const fu = kit.cyl(0.025, 0.025, 0.22, DARK, 6); fu.position.y = 0.6; g.add(fu); const sp = kit.sphere(0.06, 0xffd23f, { emissive: 0xffa000, emissiveIntensity: 1 }); sp.position.y = 0.8; g.add(sp); break; }
    case 'bubble_shield': { const s = kit.sphere(0.45, c, { transparent: true, opacity: 0.45, emissive: 0x2ab8ff, emissiveIntensity: 0.4 }); g.add(kit.shadowless(s)); const h = kit.sphere(0.1, 0xffffff); h.position.set(-0.15, 0.6, 0.3); g.add(h); break; }
    case 'starburst': { for (let i = 0; i < 5; i++) { const p = kit.cone(0.16, 0.42, c, 4, { emissive: 0xffa000, emissiveIntensity: 0.5 }); const a = (i / 5) * Math.PI * 2; p.position.set(Math.sin(a) * 0.12, 0.4 + Math.cos(a) * 0.12, 0); p.rotation.z = -a; g.add(p); } const core = kit.sphere(0.2, c, { emissive: 0xffa000, emissiveIntensity: 0.5 }); core.position.y = 0.2; g.add(core); break; }
    case 'wobble_gong': { const d = kit.cyl(0.4, 0.4, 0.06, 0xd8a02a, 20); d.rotation.x = Math.PI / 2; d.position.y = 0.55; g.add(d); const boss = kit.sphere(0.1, 0xf0c050); boss.position.set(0, 0.45, 0.04); g.add(boss); for (const s of [-1, 1]) { const p = kit.cyl(0.035, 0.035, 1.0, 0x6e4426, 6); p.position.set(s * 0.45, 0, 0); g.add(p); } const top = kit.box(0.96, 0.06, 0.06, 0x6e4426); top.position.y = 0.98; g.add(top); break; }
    case 'jumbo_juice': { const j = kit.roundedBox(0.5, 0.7, 0.5, 0.15, c, { transparent: true, opacity: 0.85 }); g.add(j); const lid = kit.cyl(0.22, 0.22, 0.1, 0xff4d4d, 12); lid.position.y = 0.7; g.add(lid); const arrow = kit.cone(0.16, 0.25, 0xffffff, 3); arrow.position.set(0, 0.25, 0.27); arrow.rotation.x = Math.PI / 2; g.add(arrow); break; }
    case 'tow_kite': { const k = new THREE.Mesh(shared('kiteDiamond', () => { const s = new THREE.Shape(); s.moveTo(0, 0.55); s.lineTo(0.35, 0.05); s.lineTo(0, -0.4); s.lineTo(-0.35, 0.05); s.closePath(); return new THREE.ExtrudeGeometry(s, { depth: 0.04, bevelEnabled: false }); }), kit.mat(c)); k.position.y = 0.45; g.add(k); const tail = kit.cyl(0.015, 0.015, 0.5, 0xffffff, 4); tail.position.y = -0.1; g.add(tail); break; }
    case 'fog_horn': { const h = kit.cone(0.3, 0.6, c, 14); h.rotation.x = -Math.PI / 2; h.position.set(0, 0.35, 0.3); g.add(h); const bulb = kit.sphere(0.18, 0x2a2e3a); bulb.position.set(0, 0.17, -0.2); g.add(bulb); break; }
    case 'coin_purse': { const p = kit.sphere(0.36, 0x8a4a2a); p.scale.y = 0.9; g.add(p); const t = kit.torus(0.14, 0.04, 0xffd23f); t.position.y = 0.6; g.add(t); const coin = kit.cyl(0.14, 0.14, 0.04, 0xffd23f, 12); coin.rotation.x = Math.PI / 2; coin.position.set(0.25, 0.65, 0.1); g.add(coin); break; }
    case 'grapple_hook': { const sh = kit.cyl(0.05, 0.05, 0.6, METAL, 8); sh.position.y = 0.2; g.add(sh); for (let i = 0; i < 3; i++) { const p = kit.torus(0.16, 0.035, METAL); p.rotation.y = (i / 3) * Math.PI * 2; p.rotation.x = Math.PI / 2; p.position.y = 0.05; g.add(p); } const r = kit.torus(0.08, 0.03, c); r.position.y = 0.78; g.add(r); break; }
    case 'magpie': { const bd = kit.sphere(0.26, 0x2a3044); bd.scale.set(0.8, 0.8, 1.3); g.add(bd); const bel = kit.sphere(0.17, 0xffffff); bel.position.set(0, 0.05, 0.1); g.add(bel); const bk = kit.cone(0.07, 0.22, 0xffc61a, 6); bk.rotation.x = Math.PI / 2; bk.position.set(0, 0.28, 0.35); g.add(bk); break; }
    case 'pogo_spring': { for (let i = 0; i < 4; i++) { const t = kit.torus(0.2, 0.04, c); t.rotation.x = Math.PI / 2; t.position.y = i * 0.14; g.add(t); } const pad = kit.cyl(0.25, 0.25, 0.08, 0xff4d4d, 14); pad.position.y = 0.62; g.add(pad); break; }
    case 'wingding': { const m = new THREE.Mesh(shared('wingIcon', () => { const s = new THREE.Shape(); s.moveTo(-0.5, 0); s.quadraticCurveTo(0, 0.45, 0.5, 0); s.lineTo(0.38, -0.05); s.quadraticCurveTo(0, 0.26, -0.38, -0.05); s.closePath(); const geo = new THREE.ExtrudeGeometry(s, { depth: 0.07, bevelEnabled: false }); return geo; }), kit.mat(c)); m.position.y = 0.3; g.add(m); break; }
    case 'honk_blast': { const h = kit.cone(0.32, 0.5, c, 14); h.rotation.x = -Math.PI / 2; h.position.set(0, 0.35, 0.2); g.add(h); for (const r of [0.45, 0.62]) { const t = kit.torus(r, 0.025, 0xffffff); t.position.set(0, 0.35 - r, 0.55); g.add(t); } break; }
    case 'ice_tray': { const t = kit.roundedBox(0.8, 0.12, 0.5, 0.04, 0x9fd8ff); g.add(t); for (let i = 0; i < 6; i++) { const cu = kit.roundedBox(0.2, 0.2, 0.2, 0.05, 0xe6fbff, { transparent: true, opacity: 0.85 }); cu.position.set(-0.25 + (i % 3) * 0.25, 0.12, i < 3 ? -0.11 : 0.11); g.add(cu); } break; }
    default: g.add(kit.sphere(0.3, c));
  }
  return g;
}

// ================================================================== entities
// ---- race controller (start gate + lights + board)
class RaceController extends Entity {
  constructor(part, ctx) {
    super(part, ctx); this.alwaysActive = true; this.noSlow = true; this.t = 0; this.isKartController = true;
    this.lamps = [0, 1, 2].map((i) => this.object3D.getObjectByName('lamp' + i)).filter(Boolean);
    const kit = ctx.kit; this.mats = kit ? { off: kit.mat(0x30343c), red: kit.mat(0xff3b3b, { emissive: 0xff2020, emissiveIntensity: 1 }), green: kit.mat(0x4dff7a, { emissive: 0x20ff50, emissiveIntensity: 1 }) } : null;
    this._sig = ''; this.race = raceOf(ctx); this.race?.attach(this);
    this.flag = this.object3D.getObjectByName('flag');
  }
  update(dt, ctx) {
    this.t += dt; const R = this.race; if (!R || !this.mats) return;
    if (this.flag) this.flag.rotation.x = Math.sin(this.t * 2.4) * 0.08;
    let sig = 'off';
    if (R.ctrl === this) { if (R.state === 'countdown') sig = 'r' + Math.max(0, Math.min(3, 4 - Math.ceil(R.cd))); else if (R.state === 'racing' || R.state === 'done') sig = 'go'; }
    if (sig !== this._sig) { this._sig = sig; const n = sig[0] === 'r' ? +sig[1] : 0; this.lamps.forEach((l, i) => { l.material = sig === 'go' ? this.mats.green : i < n ? this.mats.red : this.mats.off; }); }
  }
  onSignal(ch, on) { const c = str(this.part, 'channel'); if (on && c && ch === c && this.race) { if (this.race.ctrl !== this && this.race.state === 'grid') this.race._use(this); this.race.start(); } }
  onRuleAction(verb, args) {
    const R = this.race; if (!R) return false;
    if (verb === 'startRace' || verb === 'open') { if (R.ctrl !== this && (R.state === 'grid' || R.state === 'idle')) { R._use(this); } R.start(); return true; }
    return R.ruleAction(verb, args || {});
  }
  partRules() { return []; }
  dispose() { this.race?.detach(this); }
}
function gateMesh(part, kit) {
  const W = Math.max(6, Math.min(40, num(part, 'width', 12))), g = kit.group(); const mode = str(part, 'mode', 'race');
  const col = mode === 'balloon' || mode === 'coins' || mode === 'tag' ? 0xff5a8a : mode === 'timetrial' ? 0x38d6a0 : mode === 'gp' || str(part, 'cup') ? 0xffc61a : 0xff4d4d;
  for (const s of [-1, 1]) {
    const post = kit.roundedBox(0.6, 5.2, 0.6, 0.12, TRIM); post.position.set(s * (W / 2 + 0.4), 0, 0); post.name = 'post' + s; g.add(post);
    for (let i = 0; i < 6; i++) { const b = kit.box(0.64, 0.32, 0.64, i % 2 ? 0xffffff : col); b.position.set(s * (W / 2 + 0.4), 0.3 + i * 0.62, 0); g.add(b); }
    const cap = kit.sphere(0.42, col); cap.position.set(s * (W / 2 + 0.4), 5.05, 0); g.add(cap);
  }
  const beam = kit.roundedBox(W + 1.4, 1.1, 0.7, 0.14, TRIM); beam.position.y = 4.9; g.add(beam);
  const flag = kit.group(); flag.name = 'flag'; flag.position.y = 6.0; const ban = checker(kit, W * 0.9, 0.7, Math.max(8, Math.round(W * 1.2)), 0, 0.5); ban.rotation.x = Math.PI / 2; ban.position.z = 0.35; flag.add(ban); g.add(flag);
  for (let i = 0; i < 3; i++) {
    const hood = kit.cyl(0.36, 0.36, 0.28, 0x1a1d2a, 16); hood.rotation.x = Math.PI / 2; hood.position.set((i - 1) * 1.0, 5.45, -0.48); g.add(hood);
    const l = kit.sphere(0.28, 0x30343c); l.name = 'lamp' + i; l.position.set((i - 1) * 1.0, 5.17, -0.5); l.castShadow = false; g.add(l);
  }
  const line = checker(kit, W, 1.0, Math.max(8, Math.round(W * 1.5))); line.name = 'line'; g.add(line);
  // grid slot marks behind the line; when the race is built they move onto the road, round its bend and up its bank (_gridMarks in kits/kart/race/race.js)
  for (let k = 0; k < 6; k++) for (const s of [-1, 1]) { const m = kit.box(1.6, 0.03, 0.14, 0xffffff); m.position.set(s * Math.min(W * 0.2, 2.6), 0.02, -5 - k * 4.2 - (s > 0 ? 2.1 : 0)); m.name = 'slot' + (k * 2 + (s > 0 ? 1 : 0)); g.add(kit.shadowless(m)); }
  return g;
}
const gateColliders = (part) => { const W = Math.max(6, Math.min(40, num(part, 'width', 12))); return [box(0.6, 5.2, 0.6, [-(W / 2 + 0.4), 0, 0]), box(0.6, 5.2, 0.6, [W / 2 + 0.4, 0, 0]), box(W + 1.4, 1.1, 0.7, [0, 4.9, 0])]; };
const T = (tip) => tip; // tips are plain sentences
const controllerProps = (d = {}) => ({
  mode: { type: 'select', label: 'Mode', options: MODES, default: d.mode || 'race', tip: T('race: one race. gp: a Grand Prix round (points carry over). timetrial: solo with a ghost. balloon / coins: battles. tag: bump the crown holder to take it. elimination: last place is towed every 25 s') },
  trackName: { type: 'text', label: 'Track name', default: d.trackName || '', tip: T('Shown in the intro fly-by and results; also picks a named kit track or ribbon') },
  laps: { type: 'number', label: 'Laps', default: d.laps ?? 3, min: 1, max: 9, step: 1, tip: T('Laps to finish (point-to-point tracks always use 1)') },
  racers: { type: 'number', label: 'Racers (with you)', default: d.racers ?? 8, min: 1, max: 12, step: 1, tip: T('Missing rivals are filled in automatically from the 12 personalities') },
  cls: { type: 'select', label: 'Speed class', options: CLASS_KEYS, default: d.cls || 'brisk', tip: T('breezy 0.8x (no Tax Collector), brisk 1x, blazing 1.25x, mirror (flipped track), bonkers 1.5x') },
  items: { type: 'select', label: 'Items', options: ITEM_SETS, default: d.items || 'all', tip: T('Which items boxes give; custom uses the list below. Odds always depend on your position') },
  itemList: { type: 'text', label: 'Custom items', default: '', tip: T('Item ids separated by commas, e.g. soap_bar, bonk_nut (used when Items is custom)'), showIf: (p) => p?.props?.items === 'custom' },
  difficulty: { type: 'number', label: 'Rival skill', default: d.difficulty ?? 5, min: 1, max: 10, step: 1, tip: T('Shifts every rival\'s skills (1 = gentle, 10 = ruthless)') },
  rubber: { type: 'number', label: 'Catch-up (rubber band %)', default: d.rubber ?? 50, min: 0, max: 100, step: 5, tip: T('How much rivals far behind speed up (and leaders ease off). 0 = pure racing') },
  winPlace: { type: 'number', label: 'Win if you finish in top', default: d.winPlace ?? 3, min: 1, max: 12, step: 1 },
  rival: { type: 'select', label: 'Your rival', options: ['', ...PERS_IDS], default: '', tip: T('One personality gets +1 skill, a star on the board and always races') },
  width: { type: 'number', label: 'Track width (no kit track)', default: d.width ?? 12, min: 4, max: 40, step: 1, tip: T('Road width used when the race follows checkpoints, a path or the fallback oval') },
  path: { type: 'text', label: 'Path / ribbon name', default: '', tip: T('Follow a named Path Track or Ribbon instead of checkpoints') },
  cup: { type: 'select', label: 'Cup', options: CUP_NAMES, default: d.cup || '', tip: T('Controllers sharing a cup are its rounds; points add up across them') },
  round: { type: 'number', label: 'Cup round', default: d.round ?? 1, min: 1, max: 4, step: 1, tip: T('Round 1 races first; the results card offers Next race') },
  next: { type: 'level', label: 'Next race level', default: '', tip: T('A cup across levels: travel here after this round') },
  time: { type: 'number', label: 'Battle time (s)', default: d.time ?? 150, min: 30, max: 600, step: 10, showIf: (p) => ['balloon', 'coins', 'tag'].includes(p?.props?.mode) },
  balloons: { type: 'number', label: 'Balloons each', default: d.balloons ?? 3, min: 1, max: 5, step: 1, showIf: (p) => p?.props?.mode === 'balloon' },
  autoStart: { type: 'bool', label: 'Start when you line up', default: d.autoStart ?? true, tip: T('Off: start with the channel or a "start the race" rule card') },
  playerKart: { type: 'bool', label: 'Give the hero a kart', default: true, tip: T('Seat the hero in a kart on the grid if they are not driving one') },
  intro: { type: 'bool', label: 'Intro fly-by', default: d.intro ?? true },
  gridSpot: { type: 'select', label: 'Your grid spot', options: ['back', 'middle', 'front'], default: d.gridSpot || 'back' },
  startBoost: { type: 'bool', label: 'Rocket starts', default: true, tip: T('Holding throttle as the 2 shows gives a boost; too early stalls') },
  ghost: { type: 'bool', label: 'Ghost (time trial)', default: true },
  staffGhost: { type: 'text', label: 'Staff ghost code', default: '', tip: T('Paste a ghost code from a time-trial results card to race it'), showIf: (p) => p?.props?.mode === 'timetrial' },
  channel: { type: 'channel', label: 'Start on channel', default: '' },
  winChannel: { type: 'channel', label: 'Channel ON when you win', default: '' },
});
const controllerDef = (id, label, desc, defaults, tags) => ({
  id, category: 'sports', label, tags: ['kart', 'race', 'racing', 'controller', ...tags], description: desc,
  size: [13, 6.5, 1], scaleMode: 'none', measures: { x: 'width' }, kits: ['kart'],
  emits: Object.keys(KART_TRIGGERS), accepts: ['startRace', ...KART_ACTIONS],
  props: controllerProps(defaults),
  buildMesh: (part, kit) => gateMesh({ ...part, props: { ...defaults, ...(part.props || {}) } }, kit),
  colliders: (part) => gateColliders(part),
  create: (part, ctx) => new RaceController({ ...part, props: { ...defaults, ...(part.props || {}) } }, ctx),
});

// ---- rival (engine entity from the kit)
const rivalDef = {
  id: 'kart_rival', category: 'sports', label: 'Kart Rival', tags: ['kart', 'race', 'rival', 'ai', 'driver', 'opponent', 'racer'], kits: ['kart'],
  description: 'AI kart racer for a Kart Race Controller: pick one of 12 personalities (each with its own kart and driving style) and a skill.',
  size: [1.6, 1.6, 2.4], scaleMode: 'none',
  props: {
    personality: { type: 'select', label: 'Personality', options: PERS_IDS, default: 'pacer', tip: PERS_TIP },
    difficulty: { type: 'number', label: 'Skill', default: 5, min: 1, max: 10, step: 1, tip: 'Shifts all the personality\'s skills' },
    name: { type: 'text', label: 'Name (blank = personality)', default: '' },
    color: { type: 'color', label: 'Colour (blank = personality)', default: '' },
    controller: { type: 'text', label: 'Controller name', default: '', tip: 'Only race for the controller with this track name (blank = any)' },
    ...rideBodyFields(),
  },
  buildMesh: (part, kit) => { const p = PERS.find((x) => x[0] === part.props?.personality) || PERS[0]; return makeKartMesh(kit, { color: part.props?.color || p[2], body: p[3], accent: '#ffffff' }); },
  create: (part, ctx) => ctx.kits?.kart?.make?.('rival', part, ctx) || new Entity(part, ctx),
};

// ---- checkpoint gate
class Checkpoint extends Entity {
  constructor(part, ctx) { super(part, ctx); if (part.props?.show === false) this.object3D.visible = false; this.flag = this.object3D.getObjectByName('flag'); this.t = Math.random() * 3; }
  update(dt) { this.t += dt; if (this.flag) this.flag.rotation.y = Math.sin(this.t * 2) * 0.2; }
}
const checkpointDef = {
  id: 'kart_checkpoint', category: 'sports', label: 'Kart Checkpoint', tags: ['kart', 'race', 'checkpoint', 'gate', 'track', 'path'], kits: ['kart'],
  description: 'Numbered gate: with no track pieces, the race runs from the controller through checkpoints 1, 2, 3... in order (each sets the road width there).',
  size: [12, 3, 1], scaleMode: 'none',
  props: {
    index: { type: 'number', label: 'Order', default: 1, min: 1, max: 99, step: 1, tip: 'Racers pass checkpoints in this order, then return to the controller' },
    width: { type: 'number', label: 'Road width here', default: 12, min: 4, max: 40, step: 1 },
    show: { type: 'bool', label: 'Show posts in play', default: true },
  },
  buildMesh: (part, kit) => {
    const W = Math.max(4, Math.min(40, num(part, 'width', 12))), g = kit.group();
    for (const s of [-1, 1]) { const p = kit.cyl(0.12, 0.14, 2.6, 0xffffff, 10); p.position.set(s * W / 2, 0, 0); g.add(p); for (let i = 0; i < 3; i++) { const band = kit.cyl(0.15, 0.15, 0.3, 0xff4d4d, 10); band.position.set(s * W / 2, 0.4 + i * 0.8, 0); g.add(band); } }
    const fl = kit.group(); fl.name = 'flag'; fl.position.set(W / 2, 2.6, 0); const cloth = kit.box(0.04, 0.6, 0.9, 0xffd23f); cloth.position.set(0, -0.6, 0.45); fl.add(cloth); g.add(fl);
    const n = Math.max(1, Math.round(num(part, 'index', 1)));
    // number disc
    const disc = kit.cyl(0.42, 0.42, 0.06, 0x2a3252, 18); disc.rotation.x = Math.PI / 2; disc.position.set(-W / 2, 2.9, 0); g.add(disc);
    for (let i = 0; i < Math.min(n, 9); i++) { const dot = kit.sphere(0.06, 0xffd23f); const a = (i / Math.min(n, 9)) * Math.PI * 2; dot.position.set(-W / 2 + Math.cos(a) * 0.25, 2.84 + Math.sin(a) * 0.25, 0.05); g.add(dot); }
    const arrow = kit.cone(0.5, 1.0, 0xffffff, 3, { transparent: true, opacity: 0.55 }); arrow.rotation.x = Math.PI / 2; arrow.position.set(0, 0.05, 0); arrow.scale.y = 0.06; g.add(kit.shadowless(arrow));
    return g;
  },
  create: (part, ctx) => new Checkpoint(part, ctx),
};

// ---- item boxes
const QMARK = ['111', '001', '011', '000', '010'];
const BOX_COLS = [0xff5a8a, 0xffc61a, 0x34c768, 0x4d8dff, 0x9b6bff];
function boxMesh(kit, double = false) {
  const g = kit.group(); const spin = kit.group(); spin.name = 'spin'; spin.position.y = 1.2;
  const mk = (ox) => {
    const cube = kit.roundedBox(1, 1, 1, 0.18, 0xff5a8a, { emissive: 0xff5a8a, emissiveIntensity: 0.35, transparent: true, opacity: 0.86 }); cube.name = 'cube'; cube.position.set(ox, -0.5, 0); spin.add(cube);
    for (const ry of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      const q = kit.group(); q.rotation.y = ry; q.position.x = ox;
      QMARK.forEach((row, r) => [...row].forEach((ch, c) => { if (ch !== '1') return; const px = kit.box(0.14, 0.14, 0.05, 0xffffff, { emissive: 0xffffff, emissiveIntensity: 0.5 }); px.position.set((c - 1) * 0.15, 0.3 - r * 0.15 - 0.07, 0.52); q.add(px); }));
      spin.add(q);
    }
  };
  if (double) { mk(-0.55); mk(0.55); } else mk(0);
  g.add(spin);
  const sh = kit.cyl(double ? 0.9 : 0.55, double ? 0.9 : 0.55, 0.02, 0x000000, 16, { transparent: true, opacity: 0.16 }); g.add(kit.shadowless(sh));
  return g;
}
class ItemBox extends Entity {
  constructor(part, ctx, o = {}) {
    super(part, ctx); this.alwaysActive = true; this.ready = true; this.cd = 0; this.t = (this.pos.x * 0.37 + this.pos.z * 0.11) % 5; this.isKartBox = true; this.double = !!o.double;
    this.spin = this.object3D.getObjectByName('spin'); this.cubes = []; this.object3D.traverse((m) => { if (m.name === 'cube') this.cubes.push(m); });
    this.mats = ctx.kit ? BOX_COLS.map((c) => ctx.kit.mat(c, { emissive: c, emissiveIntensity: 0.35, transparent: true, opacity: 0.86 })) : []; this.ci = 0; this.cT = 0;
    const k = ctx.kits?.kart; if (k?.boxes) k.boxes.push(this);
  }
  update(dt, ctx) {
    this.t += dt;
    if (!this.ready) { this.cd -= dt; if (this.cd <= 0) { this.ready = true; if (this.spin) { this.spin.visible = true; this.spin.scale.setScalar(0.1); } } return; }
    if (this.spin) { this.spin.rotation.y += dt * 1.6; this.spin.rotation.x = Math.sin(this.t * 1.3) * 0.25; this.spin.position.y = 1.2 + Math.sin(this.t * 2.4) * 0.14; const s = Math.min(1, this.spin.scale.x + dt * 4); this.spin.scale.setScalar(s); }
    if ((this.cT -= dt) <= 0 && this.mats.length) { this.cT = 0.35; this.ci = (this.ci + 1) % this.mats.length; for (const c of this.cubes) c.material = this.mats[this.ci]; }
    const R = raceOf(ctx); if (!R) return;
    if (R.ctrl && (R.state === 'grid' || R.state === 'countdown' || R.state === 'intro')) return;
    const rad = 1.9 * (this.double ? 1.3 : 1) * (this.scale.x || 1);
    for (const r of R.racers) {
      const h = r.handle; if (!h?.pos || (r.isPlayer && !r.ent && R.ctrl)) continue;
      const dx = h.pos.x - this.pos.x, dz = h.pos.z - this.pos.z, dy = h.pos.y - this.pos.y;
      if (dx * dx + dz * dz < rad * rad && dy > -1.2 && dy < 2.6) { this.take(r, R); break; }
    }
  }
  take(r, R) {
    this.ready = false; this.cd = Math.max(1, num(this.part, 'respawn', 2.5)); if (this.spin) this.spin.visible = false;
    const c = this.pos.clone().setY(this.pos.y + 1.2); burst(this.ctx, 'confetti', c, { count: 20 }); burst(this.ctx, 'sparkle', c, { count: 10 });
    if (r.isPlayer) sfx(this.ctx, 'pickup', { pos: c, pitch: 1.2 });
    const fixed = str(this.part, 'item', ''); const id = fixed && fixed !== 'random' ? fixed : null;
    if (R.mode === 'timetrial' && R.ctrl) return;
    if (this.double && !r.item && !r.roulette) { R.items.startRoulette(r, id); r._second = true; return; }
    R.items.startRoulette(r, id);
  }
  dispose() { const k = this.ctx.kits?.kart; if (k?.boxes) { const i = k.boxes.indexOf(this); if (i >= 0) k.boxes.splice(i, 1); } }
}
const boxProps = { respawn: { type: 'number', label: 'Respawn (s)', default: 2.5, min: 1, max: 30, step: 0.5 }, item: { type: 'select', label: 'Item', options: ['random', ...ITEM_IDS], default: 'random', tip: 'random: rolled by race position (the controller\'s item set); or always this item' } };
const itemBoxDef = {
  id: 'kart_item_box', category: 'sports', label: 'Kart Item Box', tags: ['kart', 'race', 'item', 'box', 'mystery', 'powerup', 'random'], kits: ['kart'],
  description: 'Floating ? box: drive through it for an item (odds depend on your race position). Works on any kart, in a race or not.',
  size: [1.2, 2, 1.2], scaleMode: 'uniform', props: boxProps,
  buildMesh: (part, kit) => boxMesh(kit), create: (part, ctx) => new ItemBox(part, ctx),
};
const itemDoubleDef = {
  id: 'kart_item_double', category: 'sports', label: 'Kart Double Item Box', tags: ['kart', 'race', 'item', 'box', 'double'], kits: ['kart'],
  description: 'A wider twin box: same item odds, easier to hit at speed (place on wide straights).',
  size: [2.3, 2, 1.2], scaleMode: 'uniform', props: boxProps,
  buildMesh: (part, kit) => boxMesh(kit, true), create: (part, ctx) => new ItemBox(part, ctx, { double: true }),
};
// a row of boxes: one part, N child boxes (each its own pickup)
class ItemRow extends Entity {
  constructor(part, ctx) {
    super(part, ctx); this.alwaysActive = true; this.kids = [];
    const n = Math.max(2, Math.min(8, Math.round(num(part, 'count', 4)))), gap = num(part, 'spacing', 3);
    if (ctx.spawn) setTimeout0(() => {
      for (let i = 0; i < n; i++) {
        const off = (i - (n - 1) / 2) * gap; const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
        try { const e = ctx.spawn('kart_item_box', { pos: [this.pos.x + off * c, this.pos.y, this.pos.z - off * s], props: { respawn: num(part, 'respawn', 2.5), item: str(part, 'item', 'random') } }); if (e) this.kids.push(e); } catch (err) {}
      }
    }, this);
    this.object3D.visible = false;
  }
  update() {}
  dispose() { for (const k of this.kids) { try { if (k.alive !== false) this.ctx.despawn?.(k); } catch (e) {} } this.kids = []; }
}
// spawn children at the first update (ctx.spawn during construction is allowed but the row's own pose is final only after World places it)
function setTimeout0(fn, ent) { ent._pending = fn; const up = ent.update; ent.update = function (dt, ctx) { if (this._pending) { const f = this._pending; this._pending = null; f(); } this.update = up; up.call(this, dt, ctx); }; }
const itemRowDef = {
  id: 'kart_item_row', category: 'sports', label: 'Kart Item Box Row', tags: ['kart', 'race', 'item', 'box', 'row'], kits: ['kart'],
  description: 'A line of item boxes across the road (2-8, spacing in metres). Place it across a straight.',
  size: [12, 2, 1.2], scaleMode: 'none',
  props: { count: { type: 'number', label: 'Boxes', default: 4, min: 2, max: 8, step: 1 }, spacing: { type: 'number', label: 'Spacing (m)', default: 3, min: 1.5, max: 8, step: 0.5 }, ...boxProps },
  buildMesh: (part, kit) => { const n = Math.max(2, Math.min(8, Math.round(num(part, 'count', 4)))), gap = num(part, 'spacing', 3); const g = kit.group(); for (let i = 0; i < n; i++) { const b = boxMesh(kit); b.position.x = (i - (n - 1) / 2) * gap; g.add(b); } return g; },
  create: (part, ctx) => new ItemRow(part, ctx),
};

function racePickupFields(){
  return {
    pickupMode:{type:'select',label:'Drivers',options:['everyone','player','rivals'],default:'everyone'},
    activationChannel:{type:'channel',label:'Available while on',default:''},
    pickupSignal:{type:'channel',label:'Pulse on pickup',default:''}
  };
}
// ---- race coins
class RaceCoin extends Entity {
  constructor(part, ctx) { super(part, ctx); this.alwaysActive = true; this.ready = true; this.cd = 0; this.spin = this.object3D.getObjectByName('spin'); this.t = (this.pos.x + this.pos.z) * 0.3; }
  update(dt, ctx) {
    this.t += dt; if (this.spin) { this.spin.rotation.y = this.t * 3; this.spin.position.y = 0.75 + Math.sin(this.t * 3) * 0.08; }
    if (!this.ready) { this.cd -= dt; if (this.cd <= 0) { this.ready = true; this.object3D.visible = true; } return; }
    const {pickupMode,activationChannel}=this.part.props||{};
    if(activationChannel&&!ctx.signals?.get(activationChannel)){this.object3D.visible=false;this.gated=true;return}
    if(this.gated){this.object3D.visible=true;this.gated=false}
    const R = raceOf(ctx); if (!R) return;
    for (const r of R.racers) {
      if((pickupMode==='player'&&!r.isPlayer)||(pickupMode==='rivals'&&r.isPlayer))continue;
      const h = r.handle; if (!h?.pos || (r.isPlayer && !r.ent)) continue;
      const rad = r.fx.magnet > 0 ? 6 : 1+.4*this.scale.x; const dx = h.pos.x - this.pos.x, dz = h.pos.z - this.pos.z, dy = h.pos.y - this.pos.y;
      if (dx * dx + dz * dz < rad * rad && dy > -1.2 && dy < 1.2+1.2*this.scale.y) {
        this.ready = false;
        if(this.part.props?.pickupSignal)ctx.signals?.pulse(this.part.props.pickupSignal); this.cd = num(this.part, 'respawn', 8); this.object3D.visible = false; R.addCoins(r, Math.max(1,Math.min(10,Math.round(num(this.part,'worth',1)))));
        if (r.isPlayer) { sfx(ctx, 'coin', { pos: this.pos }); burst(ctx, 'sparkle', this.pos.clone().setY(this.pos.y + 0.8), { count: 6, color: 0xffd23f }); }
        break;
      }
    }
  }
}
function coinMesh(kit) {
  const g = kit.group(); const sp = kit.group(); sp.name = 'spin'; sp.position.y = 0.75;
  const c = new THREE.Mesh(shared('kcoin', () => { const geo = new THREE.CylinderGeometry(0.34, 0.34, 0.09, 20); geo.rotateX(Math.PI / 2); return geo; }), kit.mat(0xffd23f, { emissive: 0xb08000, emissiveIntensity: 0.35 })); c.castShadow = true; sp.add(c);
  const rim = new THREE.Mesh(shared('kcoinRim', () => { const geo = new THREE.TorusGeometry(0.34, 0.035, 6, 20); return geo; }), kit.mat(0xffe680)); sp.add(rim);
  const mark = kit.box(0.08, 0.32, 0.11, 0xffe680); mark.position.y = -0.16; sp.add(mark);
  g.add(sp); return g;
}
const coinDef = {
  id: 'kart_coin', category: 'sports', label: 'Kart Coin', tags: ['kart', 'race', 'coin', 'speed', 'pickup'], kits: ['kart'],
  description: 'Race coin: each one held is +1% top speed (max 10); hits knock 3 loose. In Coin Scramble battles, the most coins wins.',
  size: [0.8, 1.2, 0.3], scaleMode: 'uniform',scaleLimits:[.4,5], props: { ...racePickupFields(),worth:{type:'number',label:'Coins awarded',default:1,min:1,max:10,step:1}, respawn: { type: 'number', label: 'Respawn (s)', default: 8, min: 2, max: 60, step: 1 } },
  buildMesh: (part, kit) => coinMesh(kit), create: (part, ctx) => new RaceCoin(part, ctx),
};
class CoinLine extends Entity {
  constructor(part, ctx) {
    super(part, ctx); this.kids = []; this.object3D.visible = false;
    setTimeout0(() => { for (const p of coinLinePts(part)) { const c = Math.cos(this.yaw), s = Math.sin(this.yaw); try { const e = ctx.spawn?.('kart_coin', { pos: [this.pos.x + p[0] * c + p[2] * s, this.pos.y + p[1], this.pos.z - p[0] * s + p[2] * c], props: { respawn: num(part, 'respawn', 8) } }); if (e) this.kids.push(e); } catch (err) {} } }, this);
  }
  update() {}
  dispose() { for (const k of this.kids) { try { if (k.alive !== false) this.ctx.despawn?.(k); } catch (e) {} } this.kids = []; }
}
function coinLinePts(part) {
  const n = Math.max(2, Math.min(24, Math.round(num(part, 'count', 6)))), gap = num(part, 'spacing', 2.5), shape = str(part, 'shape', 'line'); const out = [];
  for (let i = 0; i < n; i++) { const z = (i - (n - 1) / 2) * gap; let x = 0, y = 0; if (shape === 'zigzag') x = (i % 2 ? 1 : -1) * 1.2; else if (shape === 'arc') y = Math.sin((i / (n - 1)) * Math.PI) * 2.2; else if (shape === 'wave') x = Math.sin(i * 0.9) * 1.8; out.push([x, y, z]); }
  return out;
}
const coinLineDef = {
  id: 'kart_coin_line', category: 'sports', label: 'Kart Coin Line', tags: ['kart', 'race', 'coin', 'line', 'arc', 'zigzag'], kits: ['kart'],
  description: 'A run of race coins along the road: line, zigzag, wave or a jump arc.',
  size: [3, 1.5, 15], scaleMode: 'none',
  props: { count: { type: 'number', label: 'Coins', default: 6, min: 2, max: 24, step: 1 }, spacing: { type: 'number', label: 'Spacing (m)', default: 2.5, min: 1, max: 8, step: 0.5 }, shape: { type: 'select', label: 'Shape', options: ['line', 'zigzag', 'wave', 'arc'], default: 'line' }, respawn: { type: 'number', label: 'Respawn (s)', default: 8, min: 2, max: 60, step: 1 } },
  buildMesh: (part, kit) => { const g = kit.group(); for (const p of coinLinePts(part)) { const c = coinMesh(kit); c.position.set(...p); g.add(c); } return g; },
  create: (part, ctx) => new CoinLine(part, ctx),
};

// ---- lap board: a tall sign showing lap / position / final lap
function makeBoard(w = 256, h = 128) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas'); c.width = w; c.height = h; const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });
  return { c, g: c.getContext('2d'), tex, mat, sig: '' };
}
class LapBoard extends Entity {
  constructor(part, ctx) { super(part, ctx); this.alwaysActive = true; this.board = makeBoard(256, 128); if (this.board) this.object3D.traverse((o) => { if (o.name === 'screen') o.material = this.board.mat; }); }
  update(dt, ctx) {
    const B = this.board; if (!B) return; const R = raceOf(ctx); const pr = R?.playerRec;
    const txt = !R || !R.ctrl ? 'READY' : R.state === 'grid' || R.state === 'countdown' || R.state === 'intro' ? (R.isBattle ? 'BATTLE' : `${R.laps} LAPS`) : R.isBattle ? `${Math.max(0, Math.ceil(R.battleT ?? 0))}s` : pr.finished ? `${pr.place}${['st', 'nd', 'rd'][pr.place - 1] || 'th'}!` : pr.lap >= R.laps ? 'FINAL LAP' : `LAP ${pr.lap}/${R.laps}`;
    if (B.sig === txt) return; B.sig = txt; const g = B.g;
    g.fillStyle = '#141826'; g.fillRect(0, 0, 256, 128); g.strokeStyle = '#ffd23f'; g.lineWidth = 8; g.strokeRect(6, 6, 244, 116);
    g.fillStyle = txt === 'FINAL LAP' ? '#ff6b6b' : '#ffd23f'; g.textAlign = 'center'; g.textBaseline = 'middle'; fillFit(g, txt, 128, 66, 236, { size: 56, min: 20, weight: 900 }); // fx_signs
    B.tex.needsUpdate = true;
  }
  dispose() { if (this.board) { this.board.tex.dispose(); this.board.mat.dispose(); } }
}
const lapBoardDef = {
  id: 'kart_lap_board', category: 'sports', label: 'Kart Lap Board', tags: ['kart', 'race', 'lap', 'board', 'sign', 'scoreboard'], kits: ['kart'],
  description: 'A big trackside screen showing the lap count, FINAL LAP, the battle clock and your finishing place.',
  size: [4.4, 7, 0.8], scaleMode: 'uniform',
  buildMesh: (part, kit) => {
    const g = kit.group(); const pole = kit.cyl(0.18, 0.22, 4.6, TRIM, 12); g.add(pole);
    const frame = kit.roundedBox(4.4, 2.4, 0.4, 0.14, TRIM); frame.position.y = 4.4; g.add(frame);
    for (const z of [0.21, -0.21]) { const scr = new THREE.Mesh(shared('kLapScreen', () => new THREE.PlaneGeometry(4.0, 2.0)), kit.mat(0x141826, { emissive: 0x2a2a10 })); scr.name = 'screen'; scr.position.set(0, 5.6, z); if (z < 0) scr.rotation.y = Math.PI; g.add(scr); }
    const base = kit.cyl(0.7, 0.8, 0.3, 0x5b6488, 16); g.add(base);
    for (const s of [-1, 1]) { const lamp = kit.sphere(0.16, 0xffd23f, { emissive: 0xffa000, emissiveIntensity: 0.8 }); lamp.position.set(s * 2.0, 6.75, 0); g.add(lamp); }
    return g;
  },
  colliders: () => [box(0.5, 4.6, 0.5, [0, 0, 0])],
  create: (part, ctx) => new LapBoard(part, ctx),
};

// ---- grandstand: a crowd that cheers when racers pass and goes wild at the finish
class Grandstand extends Entity {
  constructor(part, ctx) { super(part, ctx); this.fans = []; this.object3D.traverse((o) => { if (o.name === 'fan') this.fans.push({ o, y: o.position.y, ph: Math.random() * 6 }); }); this.t = 0; this.exc = 0; this.cheerCd = 0; }
  update(dt, ctx) {
    this.t += dt; const R = raceOf(ctx); let near = 0;
    if (R) for (const r of R.racers) { const h = r.handle; if (h?.pos && h.pos.distanceToSquared(this.pos) < 900) near++; }
    const want = R?.state === 'done' ? 1 : Math.min(1, near * 0.35) * (R?.state === 'racing' ? 1 : 0.3);
    this.exc += (want - this.exc) * Math.min(1, dt * 3);
    if (this.cheerCd > 0) this.cheerCd -= dt; else if (this.exc > 0.6 && ctx.player?.pos?.distanceToSquared(this.pos) < 1600) { this.cheerCd = 4; sfx(ctx, 'cheer', { pos: this.pos, volume: 0.35 }); }
    for (const f of this.fans) f.o.position.y = f.y + Math.max(0, Math.sin(this.t * (6 + this.exc * 6) + f.ph)) * (0.04 + this.exc * 0.28);
  }
}
const grandstandDef = {
  id: 'kart_grandstand', category: 'sports', label: 'Kart Grandstand', tags: ['kart', 'race', 'crowd', 'stands', 'bleachers', 'scenery'], kits: ['kart'],
  description: 'Covered stands with a crowd that bounces as racers go by and erupts at the finish.',
  size: [12, 6, 6], scaleMode: 'uniform', props: { color: { type: 'color', label: 'Roof colour', default: '#ff4d4d' } },
  buildMesh: (part, kit) => {
    const g = kit.group(); const roof = hex(part.props?.color, 0xff4d4d);
    for (let r = 0; r < 4; r++) { const step = kit.box(12, 0.5, 1.4, r % 2 ? 0xd8dde8 : 0xc4cad8); step.position.set(0, r * 0.7, -r * 1.3); g.add(step); const riser = kit.box(11.9, r * 0.7 + 0.01, 1.3, 0x9aa3b8); riser.position.set(0, 0, -r * 1.3); g.add(riser); }
    const cols = [0xff5a5a, 0x4d8dff, 0xffc61a, 0x34c768, 0x9b6bff, 0xff8a1f, 0x2ec4b6, 0xff6ab8];
    let k = 0; for (let r = 0; r < 4; r++) for (let i = 0; i < 9; i++) { const f = kit.group(); f.name = 'fan'; const c = cols[(k++ * 5 + r) % cols.length]; const b = new THREE.Mesh(shared('kfanBody', () => new THREE.CylinderGeometry(0.17, 0.24, 0.6, 7).translate(0, 0.3, 0)), kit.mat(c)); b.castShadow = true; f.add(b); const head = new THREE.Mesh(shared('kfanHead', () => new THREE.IcosahedronGeometry(0.19, 1).translate(0, 0.19, 0)), kit.mat(0xffd9b0)); head.position.y = 0.6; f.add(head); f.position.set(-5.2 + i * 1.3 + (r % 2) * 0.5, r * 0.7 + 0.5, -r * 1.3); g.add(f); }
    for (const s of [-1, 1]) { const p = kit.cyl(0.14, 0.14, 5.6, TRIM, 8); p.position.set(s * 5.9, 0, -4.2); g.add(p); const p2 = kit.cyl(0.12, 0.12, 4.4, TRIM, 8); p2.position.set(s * 5.9, 0, 0.6); g.add(p2); }
    const rf = kit.box(12.6, 0.18, 6.0, roof); rf.position.set(0, 5.0, -1.8); rf.rotation.x = 0.18; g.add(rf);
    for (let i = 0; i < 6; i++) { const st = kit.box(2.1, 0.19, 6.02, 0xffffff); st.position.set(-5.25 + i * 2.1, 5.01, -1.8); st.rotation.x = 0.18; if (i % 2) g.add(st); }
    return g;
  },
  // p1_collide: + the tilted roof (a height field following its slope, open underneath)
  colliders: () => { const k = Math.tan(0.18), top = (v) => 5.18 - v * 2.95 * k - 4.4; return [box(12, 2.8, 5.6, [0, 0, -2.0]), surface(12.6, 1.5, 5.9, (u, v) => top(v) / 1.5, [0, 4.4, -1.8], {}, (u, v) => Math.max(0, top(v) - 0.2) / 1.5)]; },
  create: (part, ctx) => new Grandstand(part, ctx),
};

// ---- podium (top three rise after a race)
const podiumDef = {
  id: 'kart_podium', category: 'sports', label: 'Kart Podium', tags: ['kart', 'race', 'podium', 'winner', 'trophy', 'scenery'], kits: ['kart'],
  description: 'Winners\' podium with 1-2-3 steps, a trophy and banners. Glows after a race ends.',
  size: [6, 3, 2.4], scaleMode: 'uniform',
  buildMesh: (part, kit) => {
    const g = kit.group();
    const steps = [[0, 1.6, 0xffc61a, 1], [-2, 1.1, 0xc8cfdc, 2], [2, 0.7, 0xd08a4a, 3]];
    for (const [x, h, c, n] of steps) { const s = kit.roundedBox(1.9, h, 2.2, 0.08, c); s.position.x = x; g.add(s); for (let i = 0; i < n; i++) { const d = kit.box(0.14, 0.36, 0.05, 0xffffff); d.position.set(x - (n - 1) * 0.12 + i * 0.24, h * 0.5 - 0.18, 1.11); g.add(d); } }
    const cup = kit.group(); cup.position.set(0, 1.6, 0); const base = kit.cyl(0.2, 0.25, 0.15, 0x6e4426, 12); cup.add(base); const stem = kit.cyl(0.05, 0.08, 0.3, 0xffc61a, 8); stem.position.y = 0.15; cup.add(stem); const bowl = kit.cyl(0.28, 0.12, 0.35, 0xffc61a, 16, { emissive: 0xb08000, emissiveIntensity: 0.3 }); bowl.position.y = 0.45; cup.add(bowl); for (const s of [-1, 1]) { const h = kit.torus(0.09, 0.025, 0xffc61a); h.rotation.y = Math.PI / 2; h.position.set(s * 0.32, 0.55, 0); cup.add(h); } g.add(cup);
    for (const s of [-1, 1]) { const p = kit.cyl(0.06, 0.06, 3.2, TRIM, 8); p.position.set(s * 3.1, 0, -0.9); g.add(p); const fl = checker(kit, 0.9, 0.06, 4, 0, 0.6); fl.rotation.x = Math.PI / 2; fl.position.set(s * 3.1 + s * 0.45, 3.0, -0.9); g.add(fl); }
    return g;
  },
  colliders: () => [box(1.9, 1.6, 2.2, [0, 0, 0]), box(1.9, 1.1, 2.2, [-2, 0, 0]), box(1.9, 0.7, 2.2, [2, 0, 0])],
};

// ---- cup kiosk: walk up and press interact to start a cup (travels to its first level, or starts the nearest controller)
class CupKiosk extends Entity {
  constructor(part, ctx) { super(part, ctx); this.alwaysActive = true; this.t = 0; this.sign = this.object3D.getObjectByName('sign'); this.told = false; }
  update(dt, ctx) {
    this.t += dt; if (this.sign) this.sign.rotation.y = Math.sin(this.t * 0.8) * 0.15;
    const P = ctx.player; if (!P?.pos || P.dead) return;
    const near = P.pos.distanceToSquared(this.pos) < 9;
    if (near && !this.told) { this.told = true; try { ctx.game?.toast?.(str(this.part, 'cup') || 'Grand Prix'); } catch (e) {} }
    this.told &&= near; if (near) pressHere(ctx, this, 'Race', 3);
    if (near && ctx.input?.action?.pressed) {
      const link = str(this.part, 'link');
      if (link) { import('../systems/hub.js').then((m) => m.travelVia(ctx, link, { title: str(this.part, 'cup') || 'Grand Prix' })).catch(() => {}); return; }
      const R = raceOf(ctx); if (R) { const c = R.ctrls.find((x) => String(x.part.props?.cup || '') === str(this.part, 'cup') && (+x.part.props?.round || 1) === 1) || R.ctrls[0]; if (c) { if (R.ctrl !== c) R._use(c); R.start(); } }
    }
  }
}
const kioskDef = {
  id: 'kart_cup_kiosk', category: 'sports', label: 'Kart Cup Kiosk', tags: ['kart', 'race', 'cup', 'grand prix', 'hub', 'sign', 'start'], kits: ['kart'],
  description: 'A paddock booth with a cup sign: press interact next to it to start that cup here, or travel to its first race level.',
  size: [3, 4.4, 2.4], scaleMode: 'uniform',
  props: { cup: { type: 'select', label: 'Cup', options: CUP_NAMES, default: 'Acorn Cup' }, link: { type: 'level', label: 'First race level', default: '', tip: 'Blank: start the cup\'s round-1 controller in this level' }, color: { type: 'color', label: 'Colour', default: '#c98a3a' } },
  buildMesh: (part, kit) => {
    const g = kit.group(); const c = hex(part.props?.color, 0xc98a3a);
    const booth = kit.roundedBox(2.6, 2.2, 2.0, 0.12, 0xf3ead8); g.add(booth);
    const counter = kit.roundedBox(2.8, 0.2, 0.6, 0.06, c); counter.position.set(0, 1.1, 1.0); g.add(counter);
    const awning = kit.box(3.0, 0.16, 1.2, c); awning.position.set(0, 2.3, 0.7); awning.rotation.x = 0.25; g.add(awning);
    for (let i = 0; i < 5; i++) if (i % 2) { const st = kit.box(0.6, 0.17, 1.21, 0xffffff); st.position.set(-1.2 + i * 0.6, 2.31, 0.7); st.rotation.x = 0.25; g.add(st); }
    const sign = kit.group(); sign.name = 'sign'; sign.position.y = 2.6;
    const pole = kit.cyl(0.06, 0.06, 1.0, TRIM, 8); sign.add(pole);
    const cupBowl = kit.cyl(0.45, 0.2, 0.55, 0xffc61a, 16, { emissive: 0xb08000, emissiveIntensity: 0.35 }); cupBowl.position.y = 1.0; sign.add(cupBowl);
    for (const s of [-1, 1]) { const h = kit.torus(0.15, 0.04, 0xffc61a); h.rotation.y = Math.PI / 2; h.position.set(s * 0.5, 1.25, 0); sign.add(h); }
    g.add(sign);
    return g;
  },
  colliders: () => [box(2.6, 2.2, 2.0, [0, 0, 0])],
  create: (part, ctx) => new CupKiosk(part, ctx),
};

// ---- 24 item pickups (one per item)
class ItemPickup extends Entity {
  constructor(part, ctx, id) { super(part, ctx); this.alwaysActive = true; this.itemId = id; this.ready = true; this.cd = 0; this.spin = this.object3D.getObjectByName('spin'); this.t = (this.pos.x + this.pos.z) % 4; }
  update(dt, ctx) {
    this.t += dt; if (this.spin) { this.spin.rotation.y += dt * 1.4; this.spin.position.y = 1.1 + Math.sin(this.t * 2.2) * 0.12; }
    if (!this.ready) { this.cd -= dt; if (this.cd <= 0) { this.ready = true; this.object3D.visible = true; } return; }
    const {pickupMode,activationChannel}=this.part.props||{};
    if(activationChannel&&!ctx.signals?.get(activationChannel)){this.object3D.visible=false;this.gated=true;return}
    if(this.gated){this.object3D.visible=true;this.gated=false}
    const R = raceOf(ctx); if (!R) return;
    for (const r of R.racers) {
      if((pickupMode==='player'&&!r.isPlayer)||(pickupMode==='rivals'&&r.isPlayer))continue;
      const h = r.handle; if (!h?.pos || (r.isPlayer && !r.ent)) continue;
      const dx = h.pos.x - this.pos.x, dz = h.pos.z - this.pos.z, dy = h.pos.y - this.pos.y;
      if (dx * dx + dz * dz < (Math.sqrt(2.6)+.7*(this.scale.x-1))**2 && dy > -1.2 && dy < 1.1+1.5*this.scale.y) {
        if (r.item || r.roulette || r.trail || r.orbit > 0) continue;
        R.giveItem(r, this.itemId); this.ready = false;
        if(this.part.props?.pickupSignal)ctx.signals?.pulse(this.part.props.pickupSignal); this.object3D.visible = false; this.cd = num(this.part, 'respawn', 6);
        if (r.isPlayer) { sfx(ctx, 'powerup', { pos: this.pos, pitch: 1.3 }); const it = KART_ITEM_LIST.find((x) => x[0] === this.itemId); try { ctx.game?.toast?.(`${it?.[1] || 'Item'}! (${it?.[3] || ''})`); } catch (e) {} }
        burst(ctx, 'sparkle', this.pos.clone().setY(this.pos.y + 1), { count: 12 }); break;
      }
    }
  }
}
const pickupDefs = KART_ITEM_LIST.map(([id, label, color, tip]) => ({
  id: 'kart_item_' + id, category: 'sports', label: `Kart Item: ${label}`, tags: ['kart', 'race', 'item', 'pickup', 'powerup', label.toLowerCase(), id], kits: ['kart'],
  description: `${tip} Drive any kart through this pickup to hold it; use it with the vehicle Use button.`,
  size: [1.6, 2.2, 1.6], scaleMode: 'uniform', props: { ...racePickupFields(), respawn: { type: 'number', label: 'Respawn (s)', default: 6, min: 1, max: 60, step: 1 } },
  buildMesh: (part, kit) => {
    const g = kit.group(); const sp = kit.group(); sp.name = 'spin'; sp.position.y = 1.1;
    const halo = kit.torus(0.62, 0.05, hex(color, 0xffffff), { emissive: hex(color, 0xffffff), emissiveIntensity: 0.5 }); halo.rotation.x = Math.PI / 2; halo.position.y = -0.7; sp.add(halo);
    const bub = kit.sphere(0.7, 0xffffff, { transparent: true, opacity: 0.18 }); bub.position.y = -0.7; sp.add(kit.shadowless(bub));
    const m = itemModel(kit, id, color); m.position.y = -0.45; sp.add(m); g.add(sp);
    const pad = kit.cyl(0.7, 0.8, 0.12, 0x2a3252, 18); g.add(pad); const glow = kit.cyl(0.55, 0.55, 0.02, hex(color, 0xffffff), 18, { emissive: hex(color, 0xffffff), emissiveIntensity: 0.6 }); glow.position.y = 0.12; g.add(kit.shadowless(glow));
    return g;
  },
  create: (part, ctx) => new ItemPickup(part, ctx, id),
}));

// ================================================================== defs
const defs = [
  controllerDef('kart_race_controller', 'Kart Race Controller', 'Start gate that runs a kart race: laps, rivals, items, countdown with rocket starts, positions, lap times and results. Races its kit track, numbered checkpoints, a named path or ribbon.', { mode: 'race' }, ['start', 'gate', 'laps', 'grand prix', 'countdown']),
  controllerDef('kart_gp_gate', 'Kart Grand Prix Gate', 'A race controller set up as a cup round: give 4 of them the same cup (rounds 1-4) in one level, or link levels with Next race level. Points 15-12-10-9-8-7-6-5-4-3-2-1, trophies.', { mode: 'gp', cup: 'Acorn Cup', round: 1 }, ['cup', 'gp', 'grand prix', 'points', 'trophy']),
  controllerDef('kart_time_trial_gate', 'Kart Time Trial Gate', 'Solo time trial with 3 Fizz Bottles, sector splits and your best ghost (shareable ghost codes; paste one as the staff ghost).', { mode: 'timetrial', laps: 3, racers: 1, intro: false }, ['time trial', 'ghost', 'record', 'solo']),
  controllerDef('kart_battle_controller', 'Kart Battle Controller', 'Battle arena rules: Balloon Bash (3 balloons each, hits pop one, popped karts haunt with traps) or Coin Scramble. Karts start in a ring around it.', { mode: 'balloon', racers: 6, intro: false, time: 150 }, ['battle', 'balloon', 'arena', 'coins']),
  rivalDef, checkpointDef, itemBoxDef, itemDoubleDef, itemRowDef, coinDef, coinLineDef, lapBoardDef, grandstandDef, podiumDef, kioskDef,
  ...pickupDefs,
];

// ================================================================== showcases (tracks from W3-02 pieces when present; else ribbons)
function showLevel(name, build, settings = {}) {
  const P = []; let n = 0;
  const add = (type, pos, o = {}) => { P.push({ id: 'kr' + ++n, type, pos: pos.map((v) => +(+v).toFixed(3)), rot: 0, yaw: +(o.yaw || 0).toFixed(2), scale: o.scale || [1, 1, 1], props: o.props || {} }); };
  build(add);
  return { version: 1, name, settings: { sky: 'day', killY: -30, timeLimit: 0, gravity: 1, ...settings }, parts: P };
}
// a closed track as a terrain_ribbon (profile 'track': kerbs + chequered line) through local points; returns world points
const DEG = 180 / Math.PI;
function ribbonTrack(add, at, pts, o = {}) {
  add('terrain_ribbon', at, { props: { profile: 'track', preset: 'custom', pts, closed: true, width: o.width ?? 12, thick: 0.6, autoBank: o.bank ?? 35, supports: o.supports || 'fill', style: o.style || 'auto', smooth: true, name: o.name || '' } });
  return pts.map((p) => [at[0] + p[0], at[1] + p[1], at[2] + p[2]]);
}
function scatter(add, cx, cz, r0, r1, n, types, y = 0.5, seed = 1) {
  let s = seed; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < n; i++) { const a = rnd() * Math.PI * 2, r = r0 + rnd() * (r1 - r0); add(types[i % types.length], [cx + Math.cos(a) * r, y, cz + Math.sin(a) * r], { yaw: rnd() * 360 }); }
}
// controller placed on the track's first point, facing the second
function gateAt(add, type, pts, props) { const a = pts[0], b = pts[1]; add(type, [a[0], a[1] + 0.05, a[2]], { yaw: Math.atan2(b[0] - a[0], b[2] - a[2]) * DEG, props }); }
const along = (pts, i, f) => { const a = pts[i % pts.length], b = pts[(i + 1) % pts.length]; return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f]; };
const yawAlong = (pts, i) => { const a = pts[i % pts.length], b = pts[(i + 1) % pts.length]; return Math.atan2(b[0] - a[0], b[2] - a[2]) * DEG; };
function trackDressing(add, pts, o = {}) {
  // item rows, coin lines, a lap board, grandstands at the start
  const N = pts.length;
  for (const k of o.boxes || [Math.floor(N * 0.3), Math.floor(N * 0.7)]) { const p = along(pts, k, 0.5); add('kart_item_row', [p[0], p[1] + 0.6, p[2]], { yaw: yawAlong(pts, k) + 90, props: { count: 4, spacing: 2.6 } }); }
  for (const k of o.coins || [Math.floor(N * 0.15), Math.floor(N * 0.5), Math.floor(N * 0.85)]) { const p = along(pts, k, 0.5); add('kart_coin_line', [p[0], p[1] + 0.6, p[2]], { yaw: yawAlong(pts, k), props: { count: 5, shape: k % 2 ? 'zigzag' : 'line' } }); }
  const a = pts[0], y0 = yawAlong(pts, 0);
  const side = (d) => [a[0] + Math.cos(-y0 / DEG) * d, GY, a[2] - Math.sin(-y0 / DEG) * d];
  add('kart_lap_board', side(-9), { yaw: y0 + 180 });
  const gs = side(14); add('kart_grandstand', gs, { yaw: y0 - 90, props: { color: o.color || '#ff4d4d' } });
}
// four Acorn Cup tracks (original layouts) around one meadow; each its own controller (rounds 1-4)
const GY = 1.0; // grass top of a ground_slab at y 0 (road decks sit on it, never under it)
// a banked corner leans about its middle, so its points stand high enough for the inner edge to clear the grass (dev/qa/successor/tracks.test.mjs)
const TRACKS = [
  { name: 'Clover Loop', at: [0, GY, 0], color: '#5fd35f', pts: [[0, 1.15, 0], [0, 0.55, 30], [6, 1.35, 52], [26, 1.15, 62], [48, 1.25, 54], [56, 0.8, 32], [52, 0.7, 8], [40, 1.25, -10], [24, 1.1, -14], [10, 1.2, -12]] },
  { name: 'Trophy Park', at: [-150, GY, 0], color: '#ffc61a', pts: [[0, 0.35, 0], [0, 0.75, 26], [-8, 2.05, 46], [-28, 4, 54], [-48, 4, 46], [-54, 2, 26], [-44, 0.7, 8], [-30, 1.65, -6], [-36, 2, -26], [-24, 4, -44], [-4, 2.15, -40], [2, 0.7, -20]] },
  { name: 'Picnic Run', at: [0, GY, -170], color: '#ff8ad8', pts: [[0, 1.15, 0], [0, 0.95, 24], [12, 1.6, 40], [32, 3, 40], [40, 5, 22], [56, 5, 10], [70, 3, 22], [78, 1.5, 44], [94, 1.35, 40], [100, 0.8, 14], [88, 1.05, -12], [62, 0.75, -22], [36, 0.4, -20], [14, 0.95, -14]] },
  { name: 'Sandal Coast', at: [-160, GY, -170], color: '#3fc6ff', pts: [[0, 0.45, 0], [0, 0.4, 30], [-4, 1.1, 56], [-20, 2.1, 72], [-44, 4, 70], [-58, 6, 52], [-52, 6, 28], [-36, 4, 18], [-44, 2, -4], [-60, 1.25, -20], [-50, 1.2, -42], [-26, 1.2, -44], [-8, 0.75, -26]] },
];
function cupLevel() {
  return showLevel('Kart Grand Prix: Acorn Cup', (add) => {
    add('ground_slab', [-57, 0, -65], { scale: [42, 1, 34] });
    TRACKS.forEach((t, i) => {
      const pts = ribbonTrack(add, t.at, t.pts, { width: 12, name: t.name, bank: 30 });
      gateAt(add, 'kart_gp_gate', pts, { cup: 'Acorn Cup', round: i + 1, trackName: t.name, laps: 3, racers: 8, mode: 'gp', difficulty: 4 + i, rival: i === 0 ? 'rabbit' : '', autoStart: i === 0 });
      trackDressing(add, pts, { color: t.color });
      const c = t.at; scatter(add, c[0] + 25, c[2] + 20, 4, 18, 8, ['tree', 'bush', 'flowers'], GY, 11 + i);
    });
    add('kart_podium', [-70, GY, -60]); add('kart_cup_kiosk', [-80, GY, -40], { props: { cup: 'Acorn Cup' } });
    add('start', [-2, 2.6, -2]); // on the road, in front of the karts
  }, { objectives: [{ type: 'race', label: 'Win a trophy in the Acorn Cup' }], objectiveMode: 'all' });
}
function raceLevel() {
  return showLevel('Kart Race: Clover Loop', (add) => {
    add('ground_slab', [24, 0, 24], { scale: [12, 1, 12] });
    const t = TRACKS[0]; const pts = ribbonTrack(add, t.at, t.pts, { width: 12, name: t.name, bank: 30 });
    gateAt(add, 'kart_race_controller', pts, { trackName: t.name, laps: 3, racers: 8, rival: 'rabbit' });
    trackDressing(add, pts, {});
    for (const [i, id] of [[2, 'starburst'], [5, 'seeker_wasp'], [7, 'pop_keg']].values()) { const p = along(pts, i, 0.3); add('kart_item_' + id, [p[0] + 3, p[1] + 0.6, p[2]]); }
    scatter(add, 28, 24, 3, 14, 10, ['tree', 'bush', 'flowers', 'rock'], GY, 5);
    add('start', [-2, 2.6, -2]); // on the road, in front of the karts
  }, { objectives: [{ type: 'race', label: 'Finish the race in the top 3' }], objectiveMode: 'all' });
}
function battleLevel() {
  return showLevel('Kart Battle: Bumper Bowl', (add) => {
    add('ground_slab', [0, 0, 0], { scale: [8, 1, 8] }); // 64 m square; the bumper ring (r 29) closes the bowl inside it
    for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; add('block', [Math.cos(a) * 29, 1, Math.sin(a) * 29], { yaw: -a * DEG + 90, scale: [4.1, 1.2, 0.6], props: { color: i % 2 ? '#ff5a8a' : '#ffffff', pattern: 'stone' } }); }
    for (const [x, z] of [[12, 0], [-12, 0], [0, 12], [0, -12]]) add('block', [x, 1, z], { scale: [2, 1.5, 2], props: { color: '#4d8dff' } });
    add('kart_battle_controller', [0, 1, -20], { props: { mode: 'balloon', racers: 6 } });
    for (const [x, z] of [[0, 0], [18, 18], [-18, 18], [18, -18], [-18, -18], [22, 0], [-22, 0]]) add('kart_item_box', [x, 1, z]);
    for (const [x, z] of [[6, 6], [-6, -6], [6, -6], [-6, 6]]) add('kart_coin', [x, 1, z]);
    add('start', [0, 1.2, -24]);
  });
}
function trialLevel() {
  return showLevel('Kart Time Trial: Trophy Park', (add) => {
    add('ground_slab', [-24, 0, 4], { scale: [14, 1, 14] });
    const t = TRACKS[1]; const pts = ribbonTrack(add, [0, GY, 0], t.pts, { width: 12, name: t.name, bank: 30 });
    gateAt(add, 'kart_time_trial_gate', pts, { trackName: t.name, laps: 3 });
    trackDressing(add, pts, { boxes: [] });
    add('start', [-2.5, 1.5, -10]);
  });
}
// a race on W3-02's piece-built track (kt_* pieces: loop, corkscrew, split / merge, kicker): its Pebble Ring with a race
// controller over the grid, item rows and coins on the straights; the rivals fill in from the 12 personalities
function pebbleLevel() {
  const src = structuredClone(ktShowcase());
  const parts = src.parts.filter((p) => p.type !== 'kart_racer' && p.type !== 'kt_banner_arch');
  let n = 0; const add = (type, pos, o = {}) => { parts.push({ id: 'krp' + ++n, type, pos: pos.map((v) => +(+v).toFixed(3)), rot: 0, yaw: +(o.yaw || 0).toFixed(2), scale: [1, 1, 1], props: o.props || {} }); };
  const on = (type, f, lat = 0, k = 0) => { const pc = parts.filter((p) => p.type === type)[k]; const sg = pc && pieceGeom(pc)?.segs?.[0]; if (!sg) return null; const i = Math.round(f * (sg.n - 1)); const q = [sg.P[i][0] + sg.L[i][0] * lat, sg.P[i][1] + sg.L[i][1] * lat, sg.P[i][2] + sg.L[i][2] * lat]; const t = ktDir(pc, sg.T[i]); return { pos: ktWorld(pc, q), yaw: Math.atan2(t[0], t[2]) * DEG }; };
  const g = on('kt_grid', 0.88); if (g) add('kart_race_controller', g.pos, { yaw: g.yaw, props: { trackName: 'Pebble Ring', laps: 3, racers: 8, width: 16, rival: 'closer' } });
  for (const [type, f, k] of [['kt_straight_long', 0.4, 0], ['kt_straight', 0.5, 2]]) { const q = on(type, f, 0, k); if (q) add('kart_item_row', [q.pos[0], q.pos[1] + 0.6, q.pos[2]], { yaw: q.yaw + 90, props: { count: 4, spacing: 2.6 } }); }
  for (const [type, f, k] of [['kt_straight_long', 0.75, 0], ['kt_straight', 0.5, 1]]) { const q = on(type, f, 0, k); if (q) add('kart_coin_line', [q.pos[0], q.pos[1] + 0.6, q.pos[2]], { yaw: q.yaw, props: { count: 5, shape: 'zigzag' } }); }
  const b = on('kt_grid', 0.7, -10); if (b) add('kart_lap_board', [b.pos[0], b.pos[1], b.pos[2]], { yaw: b.yaw + 90 });
  return { ...src, name: 'Kart Race: Pebble Ring', settings: { ...src.settings, objectives: [{ type: 'race', label: 'Finish in the top 3 on the Pebble Ring' }], objectiveMode: 'all' }, parts };
}
export const showcase = cupLevel();
export const showcases = [cupLevel, raceLevel, battleLevel, trialLevel, pebbleLevel];
// getSpecialShowcases (src/franchises/index.js): the five race levels, built once (the cup is `showcase`)
let _krs = null;
export const kartRaceShowcases = () => (_krs ||= [showcase, raceLevel(), battleLevel(), trialLevel(), pebbleLevel()]);
export { defs as kartRaceParts };
export default defs;
