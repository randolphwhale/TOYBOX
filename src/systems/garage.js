// W7-03 Garage: vehicle customisation. Runtime system attached by the first garage part that spawns (ensureGarage(ctx)).
// W3-01: class vehicles (systems/vehicles, isClassVehicle) are rideKind "class": multipliers through e.setGarage, nitro through the
//   class boost, plus a 7th row "Class part" (CLASS_PARTS) whose parts add a handling trait the class controller implements.
// Rides: every mountable entity that is a vehicle: vehicles.js (kart, hoverboard, boat, hang glider, rocket cart), defineCraft
//   craft (all of category 'vehicles'), rail carts (gulch minecart / handcar) and defineMount mounts whose tags say "machine"
//   (kart, car, bike, sled, board, truck, mech, scooter, ... e.g. champ_race_kart, volt_monowheel, stomp_toy_scooter).
// Setup per vehicle DEF id (localStorage 'toybox.garage.v1', try/catch):
//   {paint, wheels, engine, exhaust, horn, nitro}; unlocked kit-only items; held = kits picked up on foot (fit the next ride).
//   Applied whenever a ride spawns (ctx.events 'entitySpawned') while the system exists (any level with a garage part or kit
//   pickup; see report for the one-line World hook that makes it global).
// Per-instance only (shared def records are never mutated):
//   paint   = material CLONES on the dominant-hue meshes (originals restored, clones disposed on removal / repaint)
//   wheels  = extra meshes ('garageKit' group on the ride's visual root), spun by speed; small stat modifiers
//   engine  = multipliers {top, accel, handling, boost} (x wheels), applied by a per-instance wrapper:
//             Mount / Craft: e.rec swapped for a cached scaled copy only DURING e.update (so the stable's perk copy still works)
//             vehicles.js Vehicle: e.max scaled, speed / yaw deltas scaled after step; kart drift boosts last longer
//             RocketCart: e.top + run acceleration; rail carts: e.cruise + pump acceleration
//   extras  = horn (B / whistle while driving), exhaust trail colour, nitro tank (G / cast: 1.2 s burst x boost, refills)
// Garage overlay (garage_bay part): drive in -> the ride parks on the turntable, W/S pick a row, A/D change (live preview),
//   E / Enter / Space / Esc = done (saved). HUD: src/ui/hud/garage.js (self-mounting, driven from frameUpdate).
// V1-12 Menus: panel navigation goes through ui/hud/menunav.js (input/MenuNav.js) once per RENDER frame from raw key state
//   (tap = 1 move; hold = 320 ms then one move per 110 ms; a held repeat stops at the ends). Number keys / horn stay per substep
//   press edges; the substep step only freezes the ride and the hero (lockInput) and frames the camera.
import * as THREE from 'three';
import { garageUI } from '../ui/hud/garage.js';
import { lockInput } from './npc.js';
import { panelNav, step as navStep } from '../ui/hud/menunav.js';
import { rewindKeep } from '../play/rewindOrder.js';

export const STORE_KEY = 'toybox.garage.v1';
export const NITRO_COST = 34, NITRO_REGEN = 7, NITRO_TIME = 1.2;

// ------------------------------------------------------------------ catalogues (kit: true = only after finding its kit pickup)
export const PAINTS = {
  stock: { label: 'Factory Finish', color: null },
  cherry: { label: 'Cherry Pop', color: 0xe8323c },
  ocean: { label: 'Ocean Blue', color: 0x2f7bff },
  lime: { label: 'Lime Fizz', color: 0x7ad83a },
  grape: { label: 'Grape Soda', color: 0x8a4ad8 },
  sunburst: { label: 'Sunburst', color: 0xffb020 },
  bubblegum: { label: 'Bubblegum', color: 0xff7ab8 },
  midnight: { label: 'Midnight', color: 0x2a3060 },
  chrome: { label: 'Mirror Chrome', color: 0xd4dce6, emissive: 0x23272e, kit: true },
  galaxy: { label: 'Galaxy Swirl', color: 0x4a2aa8, emissive: 0x220a50, kit: true },
  gold: { label: 'Solid Gold', color: 0xe6b62e, emissive: 0x2e1e00, kit: true },
  pearl: { label: 'Pearl Shimmer', color: 0xf6eefc, emissive: 0x1c1420, kit: true },
};
export const WHEELS = {
  stock: { label: 'Factory Wheels', stats: {} },
  chunky: { label: 'Chunky Treads', stats: { top: 0.96, accel: 1.05, handling: 1.12 }, blurb: 'grippy off-road tyres' },
  whitewall: { label: 'Whitewall Classics', stats: { handling: 1.04 }, blurb: 'timeless style' },
  slicks: { label: 'Racing Slicks', stats: { top: 1.06, accel: 1.04, handling: 0.95 }, blurb: 'fast, a bit slippy' },
  flame: { label: 'Flame Rims', stats: { top: 1.04, boost: 1.15 }, blurb: 'hot boosts', kit: true },
  neon: { label: 'Neon Skids', stats: { top: 1.02, handling: 1.15, boost: 1.05 }, blurb: 'glowing hover runners', kit: true },
  daisy: { label: 'Daisy Hubcaps', stats: { accel: 1.08, handling: 1.06 }, blurb: 'flower power', kit: true },
};
export const ENGINES = {
  stock: { label: 'Factory Motor', stats: {}, blurb: 'reliable all-rounder', pitch: 1 },
  torque: { label: 'Torque Box', stats: { top: 0.96, accel: 1.4, handling: 1.05, boost: 0.9 }, blurb: 'zippy off the line', pitch: 0.75 },
  turbo: { label: 'Turbo Twin', stats: { top: 1.22, accel: 1.08, handling: 0.88, boost: 1.1 }, blurb: 'top speed, wide turns', pitch: 1.25 },
  purr: { label: 'Purr Pedal', stats: { top: 0.9, accel: 1.15, handling: 1.25, boost: 0.85 }, blurb: 'gentle and nimble', pitch: 1.5 },
  rocket: { label: 'Rocket Heart', stats: { top: 1.3, accel: 1.15, handling: 0.85, boost: 1.5 }, blurb: 'huge boosts', pitch: 1.6, kit: true },
  gyro: { label: 'Gyro Core', stats: { top: 1.06, accel: 1.12, handling: 1.4, boost: 1.05 }, blurb: 'corners on rails', pitch: 1.1, kit: true },
  clockwork: { label: 'Clockwork Spring', stats: { top: 1.12, accel: 1.5, handling: 0.95, boost: 0.9 }, blurb: 'wind it up, let it rip', pitch: 0.9, kit: true },
};
export const EXHAUSTS = {
  none: { label: 'Clean Air', kind: null },
  smoke: { label: 'Puffy Smoke', kind: 'smoke', color: 0x9aa0aa, size: 0.5 },
  rainbow: { label: 'Rainbow Road', kind: 'sparkle', rainbow: true },
  flame: { label: 'Afterburner', kind: 'fire', color: null },
  bubbles: { label: 'Bubble Trouble', kind: 'bubble', color: 0x9ff3ff },
  stardust: { label: 'Stardust', kind: 'sparkle', color: 0xffe066 },
  confetti: { label: 'Party Popper', kind: 'confetti', color: null },
};
export const HORNS = {
  classic: { label: 'Beep Beep', notes: [['whistle', 0.55, 0], ['whistle', 0.55, 0.2]] },
  duck: { label: 'Squeaky Duck', notes: [['bounce', 1.9, 0], ['bounce', 2.2, 0.14]] },
  fanfare: { label: 'Fanfare', notes: [['ui', 1, 0], ['ui', 1.26, 0.1], ['ui', 1.5, 0.2], ['ui', 2, 0.32]] },
  boing: { label: 'Boing!', notes: [['spring', 1, 0]] },
  laser: { label: 'Laser Bleep', notes: [['laser', 1.4, 0], ['laser', 1.9, 0.12]] },
  moo: { label: 'Moo-ver', notes: [['roar', 0.5, 0]] },
  tune: { label: 'Ice Cream Tune', notes: [['coin', 1, 0], ['coin', 1.12, 0.13], ['coin', 1.26, 0.26], ['coin', 1.5, 0.39], ['coin', 1.26, 0.55]] },
};
export const NITRO = { off: { label: 'No Tank' }, on: { label: 'Nitro Tank' } };
// W3-01: class parts for the vehicle classes (systems/vehicles): each one ADDS a handling trait the class controller implements,
// so a part changes how the machine drives, not just a percentage. Listed only for rides of the matching class.
export const CLASS_PARTS = {
  none: { label: 'No class part', blurb: 'factory setup' },
  kite_wing: { label: 'Kite Wing', cls: ['kart'], trait: 'kite', blurb: 'hold Jump in the air to float down' },
  pontoons: { label: 'Float Pontoons', cls: ['kart'], trait: 'floats', blurb: 'drive across water' },
  blaze_coil: { label: 'Blaze Coil', cls: ['kart'], trait: 'blaze', blurb: 'mini-turbos charge 15% faster' },
  spring_hubs: { label: 'Spring Hubs', cls: ['bike', 'hover'], trait: 'hopper', blurb: 'much bigger hops' },
  preload_forks: { label: 'Preload Forks', cls: ['bike'], trait: 'preload', blurb: 'crouch before a bump to launch' },
  cruise_saddle: { label: 'Cruise Saddle', cls: ['bike'], trait: 'cruiser', blurb: 'wheelies never run out' },
  soft_springs: { label: 'Soft Springs', cls: ['buggy'], trait: 'soak', blurb: 'soaks huge drops' },
  rally_diff: { label: 'Rally Diff', cls: ['buggy'], trait: 'rally', blurb: 'handbrake drifts anywhere' },
  crusher_tyres: { label: 'Crusher Tyres', cls: ['buggy'], trait: 'crush', blurb: 'flatten small enemies and crates' },
  air_brakes: { label: 'Air-Brakes', cls: ['hover'], trait: 'airbrake', blurb: 'Crouch pivots on the spot' },
  snow_skis: { label: 'Snow Skis', cls: ['hover'], trait: 'skis', blurb: 'full grip on snow' },
  wake_fins: { label: 'Wake Fins', cls: ['boat'], trait: 'wakejump', blurb: 'jump wakes, porpoise under things' },
  shallow_hull: { label: 'Shallow Hull', cls: ['boat'], trait: 'shallows', blurb: 'crosses mud and sand bars' },
  deep_shell: { label: 'Deep Shell', cls: ['sub'], trait: 'deep', blurb: 'dive far deeper' },
  ink_sac: { label: 'Ink Sac', cls: ['sub'], trait: 'pulse', blurb: 'jet pulses and an ink cloud' },
  smoke_pod: { label: 'Smoke Pod', cls: ['plane', 'glider'], trait: 'smoke', blurb: 'draw in the sky (hold Aim)' },
  stol_flaps: { label: 'STOL Flaps', cls: ['plane'], trait: 'stol', blurb: 'short take-off, gentle stall' },
  afterburner: { label: 'Afterburner', cls: ['plane'], trait: 'afterburner', blurb: 'Special = burst of speed' },
  hover_assist: { label: 'Hover Assist', cls: ['heli'], trait: 'assist', blurb: 'holds a hover when you let go' },
  chin_gun: { label: 'Chin Gun', cls: ['heli'], trait: 'chingun', blurb: 'Attack fires where you look' },
  skim_keel: { label: 'Skim Keel', cls: ['glider'], trait: 'skim', blurb: 'lift from skimming waves' },
  water_cannon: { label: 'Water Cannon', cls: ['tank'], trait: 'douser', blurb: 'pushes, douses fires' },
  hop_jacks: { label: 'Hop Jacks', cls: ['tank'], trait: 'scout', blurb: 'pea shooter and a hop' },
  rocket_fist: { label: 'Rocket Fist', cls: ['mech'], trait: 'fist', blurb: 'Attack launches a fist' },
  ram_plough: { label: 'Ram Plough', cls: ['rail'], trait: 'ram', blurb: 'rams enemies off the rails' },
  carve_edges: { label: 'Carve Edges', cls: ['sled'], trait: 'carve', blurb: 'clean carves boost' },
  sandbags: { label: 'Sandbags', cls: ['airship'], trait: 'sandbags', blurb: 'Attack drops ballast to climb' },
  prop_engines: { label: 'Prop Engines', cls: ['airship'], trait: 'engines', blurb: 'real steering' },
  brake_petals: { label: 'Brake Petals', cls: ['rocket'], trait: 'petals', blurb: 'Crouch = air-brake' },
};
export const CATS = { paint: PAINTS, wheels: WHEELS, engine: ENGINES, exhaust: EXHAUSTS, horn: HORNS, nitro: NITRO, part: CLASS_PARTS };
export const ROWS = [
  { key: 'paint', label: 'Paint' }, { key: 'wheels', label: 'Wheels' }, { key: 'engine', label: 'Engine' },
  { key: 'exhaust', label: 'Exhaust' }, { key: 'horn', label: 'Horn' }, { key: 'nitro', label: 'Nitro' }, { key: 'part', label: 'Class' },
];
export const STATS = [['top', 'Top speed'], ['accel', 'Acceleration'], ['handling', 'Handling'], ['boost', 'Boost']];
const STAT_MAX = { top: 1.45, accel: 1.75, handling: 1.7, boost: 1.75 };
export const DEFAULT_SETUP = { paint: 'stock', wheels: 'stock', engine: 'stock', exhaust: 'none', horn: 'classic', nitro: 'off', part: 'none' };
const MACHINE_RE = /^(kart|car|bike|bmx|sled|board|vehicle|cart|wheel|truck|scooter|skate|zamboni|mech|robot|tank|wagon|carriage|coach|skiff|toboggan|loader|walker|bus|train|buggy|surf)$/;

// ------------------------------------------------------------------ persistence
const blank = () => ({ v: 1, cars: {}, unlocked: { paint: [], wheels: [], engine: [], nitro: false }, held: { paint: null, wheels: null, engine: null, nitro: false }, tuned: 0 });
const validKey = (cat, k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(CATS[cat], k);
export function cleanSetup(s) {
  const o = { ...DEFAULT_SETUP };
  if (s && typeof s === 'object') for (const c of Object.keys(DEFAULT_SETUP)) if (validKey(c, s[c])) o[c] = s[c];
  return o;
}
export function loadGarage() {
  try {
    const raw = globalThis.localStorage?.getItem(STORE_KEY); if (!raw) return blank();
    const d = JSON.parse(raw); if (!d || typeof d !== 'object') return blank();
    const out = blank();
    if (d.cars && typeof d.cars === 'object') { let n = 0; for (const id in d.cars) { if (++n > 400) break; if (/^[a-z0-9_]+$/.test(id)) out.cars[id] = cleanSetup(d.cars[id]); } }
    if (d.unlocked) { for (const c of ['paint', 'wheels', 'engine']) if (Array.isArray(d.unlocked[c])) out.unlocked[c] = d.unlocked[c].filter((k) => validKey(c, k)); out.unlocked.nitro = !!d.unlocked.nitro; }
    if (d.held) { for (const c of ['paint', 'wheels', 'engine']) out.held[c] = validKey(c, d.held[c]) ? d.held[c] : null; out.held.nitro = !!d.held.nitro; }
    out.tuned = Math.max(0, d.tuned | 0);
    return out;
  } catch (e) { return blank(); }
}
export function saveGarage(data) { try { globalThis.localStorage?.setItem(STORE_KEY, JSON.stringify(data)); } catch (e) {} }

// combined multipliers of a setup (engine x wheels), clamped
export function statsOf(setup) {
  const e = ENGINES[setup?.engine]?.stats || {}, w = WHEELS[setup?.wheels]?.stats || {};
  const o = {};
  for (const [k] of STATS) o[k] = Math.max(0.5, Math.min(STAT_MAX[k], (e[k] ?? 1) * (w[k] ?? 1)));
  return o;
}

// ------------------------------------------------------------------ helpers
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _box = new THREE.Box3(), _bb = new THREE.Box3(), _m = new THREE.Matrix4(), _inv = new THREE.Matrix4();
const _hsl = { h: 0, s: 0, l: 0 }, _thsl = { h: 0, s: 0, l: 0 }, _col = new THREE.Color();
const toast = (ctx, t) => { try { ctx.game?.toast?.(t); } catch (e) {} };
const sfx = (ctx, n, pos, o) => { try { ctx.audio?.play(n, { pos, ...(o || {}) }); } catch (e) {} };
const fx = (ctx, k, pos, o) => { try { ctx.particles?.burst(k, pos, o || {}); } catch (e) {} };
const wrapA = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
const defIdOf = (e) => e?.part?.type || e?.rec?.id || null;
const alive = (e) => !!e && e.alive !== false && !e._removed && !e.dead;
export function isRide(e, ctx) {
  if (!e || !e.mountable || !e.object3D || e.noGarage) return false; // noGarage: a ride with no place for a horn, wheels or a spoiler
  if (e.isCraft || e.isVehicle) return true;
  if (e.isMount) { const tags = e.rec?.tags || []; return tags.some((t) => MACHINE_RE.test(String(t))); }
  let def = null; try { def = ctx?.registry?.getDef?.(e.part?.type); } catch (er) {}
  return def?.category === 'vehicles';
}
export function rideKind(e) {
  if (e.isClassVehicle && typeof e.setGarage === 'function') return 'class'; // W3-01 vehicle classes: multipliers via setGarage
  if (e.isMount && e.rec) return 'mount';
  if (e.isCraft && e.rec) return 'craft';
  if (typeof e.step === 'function' && typeof e.max === 'number' && 'spd' in e) return 'vehicle';
  if (typeof e.step === 'function' && Object.prototype.hasOwnProperty.call(e, 'top') && 'state' in e && 'v' in e) return 'rocket';
  if (typeof e.step === 'function' && Object.prototype.hasOwnProperty.call(e, 'cruise') && 'v' in e) return 'rail';
  return 'other';
}
const speedOf = (e) => { const v = e.body?.vel || e.vel; return v ? Math.hypot(v.x, v.z) : 0; };
// rough visible surface of a mesh (bbox faces x world scale), so a big chassis outweighs four little hubcaps
const areaOf = (o) => { const g = o.geometry; if (!g.boundingBox) g.computeBoundingBox(); g.boundingBox.getSize(_v2); o.getWorldScale(_v); const x = _v2.x * _v.x, y = _v2.y * _v.y, z = _v2.z * _v.z; return x * y + y * z + x * z + 1e-4; };
const hostOf = (e) => e.refs?.vis || e.object3D.getObjectByName?.('vis') || e.object3D;
const skipNode = (o, root) => { for (let p = o; p && p !== root; p = p.parent) { const n = p.name; if (n === 'garageKit' || n === 'stableSaddle' || n === 'stableBadge' || n === 'tongueFx') return true; } return false; };

// shared geometries for kit meshes (never disposed)
const GEO = new Map();
function G(key, make) { let g = GEO.get(key); if (!g) { g = make(); g.userData.shared = true; GEO.set(key, g); } return g; }
const tyreG = (r, w) => G(`ty${r.toFixed(2)}_${w.toFixed(2)}`, () => { const g = new THREE.CylinderGeometry(r, r, w, 18); g.rotateZ(Math.PI / 2); return g; });
const torusG = (R, r) => G(`to${R.toFixed(2)}_${r.toFixed(3)}`, () => { const g = new THREE.TorusGeometry(R, r, 8, 22); g.rotateY(Math.PI / 2); return g; });
const sphereG = (r) => G(`sp${r.toFixed(3)}`, () => new THREE.SphereGeometry(r, 10, 8));
const boxG = (w, h, d) => G(`bx${w.toFixed(2)}_${h.toFixed(2)}_${d.toFixed(2)}`, () => new THREE.BoxGeometry(w, h, d));
const coneG = (r, h) => G(`co${r.toFixed(2)}_${h.toFixed(2)}`, () => { const g = new THREE.ConeGeometry(r, h, 8); g.rotateX(-Math.PI / 2); return g; });

// one wheel (axis X, centred), returns {g, spin}
function wheelMesh(kit, style, r, w, side) {
  const g = new THREE.Group(); const spin = new THREE.Group(); g.add(spin);
  const M = (geo, c, glow) => { const m = new THREE.Mesh(geo, glow ? kit.glow(c) : kit.mat(c)); m.castShadow = !glow; return m; };
  const cap = (geo, c, glow) => { const m = M(geo, c, glow); m.position.x = side * w * 0.5; spin.add(m); return m; };
  if (style === 'chunky') {
    spin.add(M(tyreG(r * 1.18, w * 1.35), 0x222428));
    for (let i = 0; i < 8; i++) { const lug = M(boxG(w * 1.4, r * 0.2, r * 0.32), 0x1a1b1e); const a = (i / 8) * Math.PI * 2; lug.position.set(0, Math.sin(a) * r * 1.17, Math.cos(a) * r * 1.17); lug.rotation.x = -a; spin.add(lug); }
    cap(tyreG(r * 0.55, w * 0.2), 0xffc61a);
  } else if (style === 'whitewall') {
    spin.add(M(tyreG(r, w), 0x1c1d22));
    cap(tyreG(r * 0.78, w * 0.12), 0xf6f3ea); cap(tyreG(r * 0.5, w * 0.16), 0xc8d0dc);
    cap(sphereG(r * 0.16), 0xffffff);
  } else if (style === 'slicks') {
    spin.add(M(tyreG(r * 0.92, w * 1.5), 0x15161a));
    cap(tyreG(r * 0.62, w * 0.18), 0xe8323c); cap(tyreG(r * 0.3, w * 0.22), 0xc8d0dc);
  } else if (style === 'flame') {
    spin.add(M(tyreG(r, w * 1.1), 0x1c1d22));
    cap(tyreG(r * 0.62, w * 0.16), 0xff7a1a, true);
    for (let i = 0; i < 5; i++) { const f = M(coneG(r * 0.13, r * 0.5), 0xffd23f, true); const a = (i / 5) * Math.PI * 2; f.position.set(side * w * 0.58, Math.sin(a) * r * 0.42, Math.cos(a) * r * 0.42); f.rotation.x = a; spin.add(f); }
  } else if (style === 'daisy') {
    spin.add(M(tyreG(r, w), 0x2a2b30));
    for (let i = 0; i < 6; i++) { const p = M(sphereG(r * 0.2), 0xffffff); const a = (i / 6) * Math.PI * 2; p.position.set(side * w * 0.55, Math.sin(a) * r * 0.38, Math.cos(a) * r * 0.38); p.scale.set(0.5, 1, 1); spin.add(p); }
    const c = M(sphereG(r * 0.2), 0xffd23f); c.position.x = side * w * 0.6; c.scale.set(0.6, 1, 1); spin.add(c);
  }
  return { g, spin };
}
// garage kit group for a ride: wheels (or skids) fitted to the ride's bounding box (host-local)
function buildKit(kit, style, bb) {
  const root = new THREE.Group(); root.name = 'garageKit'; const spins = [];
  if (!style || style === 'stock' || !kit) return { root, spins, r: 0.3 };
  const sx = Math.max(0.3, Math.min(1.6, Math.max(-bb.min.x, bb.max.x))), len = Math.max(0.8, bb.max.z - bb.min.z), h = Math.max(0.4, bb.max.y - bb.min.y);
  const r = Math.max(0.16, Math.min(0.42, Math.min(h * 0.3, len * 0.14)));
  const w = r * 0.8, y = bb.min.y + r * 0.55, zc = (bb.max.z + bb.min.z) / 2;
  if (style === 'neon') {
    for (const s of [-1, 1]) {
      const run = new THREE.Mesh(boxG(0.12, 0.08, len * 0.86), kit.glow(0x4dfcff)); run.position.set(s * sx * 0.82, bb.min.y + 0.05, zc); run.castShadow = false; root.add(run);
      const tipF = new THREE.Mesh(sphereG(0.08), kit.glow(0xff4dd8)); tipF.position.set(s * sx * 0.82, bb.min.y + 0.08, zc + len * 0.43); root.add(tipF);
      const tipB = tipF.clone(); tipB.position.z = zc - len * 0.43; root.add(tipB);
      for (const z of [-0.25, 0.25]) { const strut = new THREE.Mesh(boxG(0.06, 0.2, 0.06), kit.mat(0x3a3f4a)); strut.position.set(s * sx * 0.82, bb.min.y + 0.14, zc + z * len); root.add(strut); }
    }
    const under = new THREE.Mesh(boxG(sx * 1.4, 0.02, len * 0.7), kit.glow(0x4dfcff, { opacity: 0.35 })); under.position.set(0, bb.min.y + 0.02, zc); under.castShadow = false; root.add(under);
    return { root, spins, r };
  }
  for (const [s, zf] of [[-1, 0.62], [1, 0.62], [-1, -0.62], [1, -0.62]]) {
    const { g, spin } = wheelMesh(kit, style, r, w, s);
    g.position.set(s * (sx + w * 0.35), y, zc + zf * len * 0.5);
    root.add(g); spins.push(spin);
  }
  return { root, spins, r };
}

// ------------------------------------------------------------------ the system
export function ensureGarage(ctx) {
  if (!ctx) return null;
  if (ctx.garage && ctx.garage._gen === ctx.combat && !ctx.garage.disposed) return ctx.garage;
  try { ctx.garage?.dispose?.(); } catch (e) {}
  const S = createGarage(ctx);
  ctx.garage = S;
  try { ctx.registerSystem?.(S, { phase: 'pre', name: 'garage', pausable: false }); } catch (e) {}
  return S;
}

export function createGarage(ctx) {
  const data = rewindKeep(loadGarage());
  const field = new Set(); const offs = []; const ui = garageUI();
  const hornQ = []; let riding = null, panel = null, flashT = 0, flashText = '', clock = 0, hue = 0;
  const nav = panelNav({ input: () => ctx.input, id: 'garage' });
  const save = () => saveGarage(data);
  const flash = (t) => { flashText = t; flashT = 2.4; };
  const setupOf = (id) => data.cars[id] || DEFAULT_SETUP;
  const labelOf = (e) => { let d = null; try { d = ctx.registry?.getDef?.(e.part?.type); } catch (er) {} return e.rec?.label || d?.label || e.part?.type || 'Vehicle'; };
  const available = (cat, e) => Object.keys(CATS[cat]).filter((k) => {
    if (cat === 'nitro') return k === 'off' || data.unlocked.nitro;
    if (cat === 'part') return k === 'none' || (!!e?.isClassVehicle && CLASS_PARTS[k].cls.includes(e.rec?.class));
    return !CATS[cat][k].kit || data.unlocked[cat]?.includes(k);
  });
  const lockedCount = (cat) => (cat === 'nitro' ? (data.unlocked.nitro ? 0 : 1) : Object.keys(CATS[cat]).filter((k) => CATS[cat][k].kit && !data.unlocked[cat]?.includes(k)).length);

  // ---- per-instance state
  function attach(e) {
    if (e._ga || e._gaNo) return null;
    if (!isRide(e, ctx)) { e._gaNo = true; return null; }
    const kind = rideKind(e);
    const st = e._ga = { kind, id: defIdOf(e), mult: statsOf(DEFAULT_SETUP), setup: { ...DEFAULT_SETUP }, nitroT: 0, fuel: 100, recBase: null, recKey: '', recScaled: null, kit: null, spins: [], wheelR: 0.3, paint: null, bb: null, orig: {}, base: {} };
    // remember base fields (vehicles / carts)
    if (kind === 'vehicle') st.base.max = e.max;
    if (kind === 'rocket') st.base.top = e.top;
    if (kind === 'rail') st.base.cruise = e.cruise;
    installWrapper(e, st);
    field.add(e);
    applySetup(e, setupOf(st.id), false);
    return st;
  }
  // class part: add its trait (remember it so a swap or detach removes only what the garage added)
  function classPart(e, st, key) {
    const P = CLASS_PARTS[key]; const want = P && P.cls?.includes(e.rec?.class) ? P.trait : null;
    if (st.partTrait && st.partTrait !== want) { e.traits.delete(st.partTrait); st.partTrait = null; }
    if (want && !e.traits.has(want)) { e.traits.add(want); st.partTrait = want; }
  }
  function detach(e) {
    const st = e?._ga; if (!st) return;
    if (st.kind === 'class') { try { if (st.partTrait) e.traits.delete(st.partTrait); e.setGarage(null); } catch (er) {} }
    field.delete(e);
    try { clearPaint(e); } catch (er) {}
    try { clearKit(e); } catch (er) {}
    try { removeWrapper(e, st); } catch (er) {}
    if (st.kind === 'vehicle' && Number.isFinite(st.base.max)) e.max = st.base.max;
    if (st.kind === 'rocket' && Number.isFinite(st.base.top)) e.top = st.base.top;
    if (st.kind === 'rail' && Number.isFinite(st.base.cruise)) e.cruise = st.base.cruise;
    e._ga = null;
    if (riding === e) riding = null;
    if (panel?.ride === e) closePanel(false);
  }

  // ---- stat wrappers (own-property overrides, restored on detach)
  function scaledRec(e, st, nitro) {
    const base = e.rec, m = st.mult, key = `${m.top}|${m.accel}|${m.handling}|${m.boost}|${nitro ? 1 : 0}`;
    if (st.recBase === base && st.recKey === key && st.recScaled) return st.recScaled;
    const nT = nitro ? 1.5 : 1, nA = nitro ? 2.5 : 1;
    let r;
    if (st.kind === 'mount') {
      const g = base.gait || {};
      r = { ...base, gait: { ...g, walk: (g.walk ?? 5) * m.top * nT, run: (g.run ?? 11) * m.top * nT, accel: (g.accel ?? 30) * m.accel * nA, turn: (g.turn ?? 6) * m.handling, sprint: 1 + ((g.sprint ?? 1.45) - 1) * m.boost }, staminaDrain: (base.staminaDrain ?? 28) / m.boost };
    } else {
      const sp = base.speed || {}, tu = base.turn || {};
      r = { ...base, speed: { ...sp, cruise: (sp.cruise ?? 14) * m.top * nT, boost: (sp.boost ?? 24) * m.top * m.boost * (nitro ? 1.25 : 1), min: sp.min ?? 0 }, turn: { ...tu, yaw: (tu.yaw ?? 1.8) * m.handling, pitch: (tu.pitch ?? 1.2) * Math.sqrt(m.handling) }, accel: (base.accel ?? (base.water ? 14 : 16)) * m.accel * nA, fuelDrain: (base.fuelDrain ?? 22) / m.boost };
    }
    st.recBase = base; st.recKey = key; st.recScaled = r;
    return r;
  }
  function installWrapper(e, st) {
    const k = st.kind;
    if (k === 'class') { // multipliers go through e.setGarage (restat); nitro = a boost burst on the class's own boost
      const own = Object.prototype.hasOwnProperty.call(e, 'update'); const orig = e.update;
      st.orig = { name: 'update', own, fn: orig };
      e.update = function garageClassUpdate(dt, c) {
        const nitro = st.nitroT > 0 && this.ridden;
        if (nitro) this.boostT = Math.max(this.boostT || 0, 0.15);
        const m = st.mult, key = `${m.top}|${m.accel}|${m.handling}|${m.boost}|${nitro ? 1 : 0}`;
        if (st.classKey !== key) { st.classKey = key; this.setGarage({ top: m.top * (nitro ? 1.3 : 1), accel: m.accel * (nitro ? 2 : 1), handling: m.handling, boost: m.boost }); }
        return orig.call(this, dt, c);
      };
      return;
    }
    if (k === 'mount' || k === 'craft') {
      const own = Object.prototype.hasOwnProperty.call(e, 'update'); const orig = e.update;
      st.orig = { name: 'update', own, fn: orig };
      e.update = function garageUpdate(dt, c) {
        const base = this.rec; const nitro = st.nitroT > 0 && this.ridden;
        if (!base || (st.mult.top === 1 && st.mult.accel === 1 && st.mult.handling === 1 && st.mult.boost === 1 && !nitro)) return orig.call(this, dt, c);
        this.rec = scaledRec(this, st, nitro);
        try { return orig.call(this, dt, c); } finally { if (this.rec === st.recScaled) this.rec = base; }
      };
    } else if (k === 'vehicle' || k === 'rocket' || k === 'rail') {
      const own = Object.prototype.hasOwnProperty.call(e, 'step'); const orig = e.step;
      st.orig = { name: 'step', own, fn: orig };
      e.step = function garageStep(dt, c) {
        const m = st.mult; const nitro = st.nitroT > 0 && this.ridden; const nT = nitro ? 1.45 : 1;
        if (k === 'vehicle') {
          this.max = st.base.max * m.top * nT;
          const y0 = this.yaw, s0 = this.spd, b0 = this.boost;
          const r = orig.call(this, dt, c);
          const s1 = this.spd;
          if (m.accel !== 1 && Math.abs(s1) > Math.abs(s0) && Math.sign(s1 || 1) === Math.sign(s0 || s1 || 1)) {
            const cap = Math.max(this.max, Math.abs(s1)); this.spd = Math.max(-cap, Math.min(cap, s0 + (s1 - s0) * m.accel));
          }
          if (m.handling !== 1 && Number.isFinite(y0)) this.yaw = wrapA(y0 + wrapA(this.yaw - y0) * m.handling);
          if (typeof b0 === 'number' && this.boost > b0 + 0.05) this.boost *= m.boost; // fresh drift boost lasts longer
          if (nitro) this.spd = Math.max(this.spd, this.max * 0.95);
          return r;
        }
        if (k === 'rocket') {
          this.top = st.base.top * m.top * nT; const v0 = this.v;
          const r = orig.call(this, dt, c);
          if (this.state === 'run' && this.v > v0) this.v = Math.min(this.top, v0 + (this.v - v0) * m.accel * (nitro ? 2 : 1));
          return r;
        }
        // rail cart
        this.cruise = st.base.cruise * m.top * nT; const v0 = this.v;
        const r = orig.call(this, dt, c);
        if (this.v > v0 && this.ridden) this.v = v0 + (this.v - v0) * m.accel;
        if (nitro) this.v = Math.min(24 * m.top * 1.3, this.v + 14 * dt);
        return r;
      };
    }
  }
  function removeWrapper(e, st) {
    const o = st.orig; if (!o?.name) return;
    if (o.own) e[o.name] = o.fn; else delete e[o.name];
    if (st.kind === 'mount' || st.kind === 'craft') { if (st.recScaled && e.rec === st.recScaled) e.rec = st.recBase; }
  }

  // ---- cosmetics
  function bbOf(e, st) {
    if (st.bb) return st.bb;
    const host = hostOf(e); host.updateWorldMatrix(true, true); _inv.copy(host.matrixWorld).invert();
    _box.makeEmpty();
    host.traverse((o) => {
      if (!o.isMesh || !o.geometry || !o.visible || skipNode(o, host)) return;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      _bb.copy(o.geometry.boundingBox).applyMatrix4(_m.multiplyMatrices(_inv, o.matrixWorld)); _box.union(_bb);
    });
    if (_box.isEmpty()) _box.set(_v.set(-0.6, 0, -1), _v2.set(0.6, 0.8, 1));
    st.bb = { min: _box.min.clone(), max: _box.max.clone() };
    return st.bb;
  }
  function clearKit(e) {
    const st = e._ga; if (!st?.kit) return;
    st.kit.parent?.remove(st.kit); st.kit = null; st.spins = [];
  }
  function applyKit(e, style) {
    const st = e._ga; clearKit(e);
    if (!style || style === 'stock' || !ctx.kit) return;
    const bb = bbOf(e, st); const built = buildKit(ctx.kit, style, bb);
    hostOf(e).add(built.root); st.kit = built.root; st.spins = built.spins; st.wheelR = built.r;
  }
  function clearPaint(e) {
    const st = e._ga; const p = st?.paint; if (!p) return;
    for (const [mesh, orig, clone] of p.meshes) if (mesh.material === clone) mesh.material = orig;
    for (const c of p.clones.values()) { try { c.dispose(); } catch (er) {} }
    st.paint = null;
  }
  function applyPaint(e, key) {
    const st = e._ga; clearPaint(e);
    const t = PAINTS[key]; if (!t || t.color == null) return;
    const root = e.object3D; const cand = [];
    // candidates: lit, coloured, mid-lightness materials; pick the dominant hue bucket (by mesh count) as the body colour
    const buckets = new Map();
    root.traverse((o) => {
      if (!o.isMesh || !o.material || Array.isArray(o.material) || skipNode(o, root)) return;
      const mat = o.material; if (mat.isMeshBasicMaterial || !mat.color || mat.transparent) return;
      mat.color.getHSL(_hsl); if (_hsl.l < 0.12 || _hsl.l > 0.92 || _hsl.s < 0.18) return;
      if (mat.emissive && (mat.emissive.r + mat.emissive.g + mat.emissive.b) > 0.3) return; // lamps
      const b = Math.round(_hsl.h * 12) % 12; cand.push([o, mat, b]); buckets.set(b, (buckets.get(b) || 0) + areaOf(o));
    });
    if (!cand.length) { // monochrome ride: paint the most common mid-grey / white material instead
      root.traverse((o) => { if (!o.isMesh || !o.material || Array.isArray(o.material) || skipNode(o, root)) return; const mat = o.material; if (mat.isMeshBasicMaterial || !mat.color || mat.transparent) return; mat.color.getHSL(_hsl); if (_hsl.l < 0.25) return; cand.push([o, mat, 0]); buckets.set(0, (buckets.get(0) || 0) + areaOf(o)); });
    }
    let best = -1, bn = 0; for (const [b, n] of buckets) if (n > bn) { bn = n; best = b; }
    _col.setHex(t.color); _col.getHSL(_thsl);
    const clones = new Map(), meshes = [];
    for (const [o, mat, b] of cand) {
      if (b !== best) continue;
      let c = clones.get(mat);
      if (!c) {
        mat.color.getHSL(_hsl);
        c = mat.clone();
        c.color.setHSL(_thsl.h, _thsl.s, Math.max(0.08, Math.min(0.94, _thsl.l + (_hsl.l - 0.5) * 0.3)));
        if (t.emissive != null && c.emissive) c.emissive.setHex(t.emissive);
        clones.set(mat, c);
      }
      meshes.push([o, mat, c]); o.material = c;
    }
    st.paint = { key, clones, meshes };
  }
  // apply a whole setup to one instance (live preview too); fx = little celebration
  function applySetup(e, s, celebrate) {
    const st = e._ga; if (!st) return;
    const prevS = st.setup; const n = cleanSetup(s);
    st.setup = n; st.mult = statsOf(n); st.recKey = '';
    if ((st.paint?.key || 'stock') !== n.paint) { try { applyPaint(e, n.paint); } catch (er) { console.error('[garage paint]', er); } }
    if (prevS.wheels !== n.wheels || (n.wheels !== 'stock' && !st.kit)) { try { applyKit(e, n.wheels); } catch (er) { console.error('[garage wheels]', er); } }
    if (st.kind === 'class') { try { classPart(e, st, n.part); e.setGarage({ ...st.mult }); } catch (er) { console.error('[garage class]', er); } }
    if (celebrate) { const p = e.pos.clone(); p.y += 1.2; fx(ctx, 'sparkle', p, { count: 14, color: PAINTS[n.paint]?.color ?? 0xffd23f }); }
  }
  function saveFor(e) { const st = e._ga; if (!st?.id) return; data.cars[st.id] = { ...st.setup }; save(); for (const o of field) if (o !== e && o._ga?.id === st.id) applySetup(o, st.setup, false); }

  // ---- kits (pickups)
  function giveKit(kind, key) {
    // kind: paint | wheels | engine | nitro
    let unlockedNew = false;
    if (kind === 'nitro') { if (!data.unlocked.nitro) { data.unlocked.nitro = true; unlockedNew = true; } }
    else if (CATS[kind]?.[key]?.kit && !data.unlocked[kind].includes(key)) { data.unlocked[kind].push(key); unlockedNew = true; }
    const label = kind === 'nitro' ? 'Nitro Tank' : CATS[kind]?.[key]?.label || key;
    const e = riding;
    if (e && e._ga) {
      const n = { ...e._ga.setup }; if (kind === 'nitro') n.nitro = 'on'; else n[kind] = key;
      applySetup(e, n, true); if (kind === 'nitro') e._ga.fuel = 100; saveFor(e);
      toast(ctx, `${labelOf(e)}: ${label} fitted!${unlockedNew ? '  (now in every Garage)' : ''}`);
      flash(label + '!'); sfx(ctx, 'equip', e.pos); if (kind === 'engine') revPreview(e, key);
    } else {
      if (kind === 'nitro') data.held.nitro = true; else data.held[kind] = key;
      save(); toast(ctx, `${label} stowed: it fits the next vehicle you drive${unlockedNew ? ' (and is now in every Garage)' : ''}`);
    }
    if (unlockedNew) try { ctx.events?.emit('garageUnlock', { kind, key }); } catch (er) {}
    return true;
  }
  function onRideStart(e) {
    const st = e._ga; if (!st) return;
    const h = data.held; const fit = [];
    const n = { ...st.setup };
    for (const k of ['paint', 'wheels', 'engine']) if (h[k]) { n[k] = h[k]; fit.push(CATS[k][h[k]].label); h[k] = null; }
    if (h.nitro) { n.nitro = 'on'; st.fuel = 100; fit.push('Nitro Tank'); h.nitro = false; }
    if (fit.length) { applySetup(e, n, true); saveFor(e); toast(ctx, `Fitted ${fit.join(', ')} on your ${labelOf(e)}!`); sfx(ctx, 'equip', e.pos); flash('Kit fitted!'); }
    else if (n.nitro === 'on' || n.engine !== 'stock') flash(`${labelOf(e)}: ${ENGINES[n.engine].label}${n.nitro === 'on' ? ' + Nitro' : ''}`);
    try { ctx.events?.emit('garageRide', { entity: e, setup: { ...st.setup } }); } catch (er) {}
  }

  // ---- horn / nitro / exhaust
  function honk(e, key) {
    const h = HORNS[key] || HORNS.classic; const t = clock;
    for (const [s, p, d] of h.notes) hornQ.push({ at: t + d, s, p, e });
    const pos = e.pos.clone(); pos.y += 1;
    fx(ctx, 'ring', pos, { size: 1.4, color: 0xffe066 });
    // a honk makes nearby enemies flinch (a tiny hop, no damage)
    for (const en of ctx.world?.entitiesInRadius?.(e.pos, 4.5, (x) => x.isEnemy && !x.dead && !x.dying) || []) { const b = en.body; if (b?.vel && b.grounded && !en.isBoss && !en.heavy) { b.vel.y = Math.max(b.vel.y, 5); b.grounded = false; } }
    try { ctx.events?.emit('garageHorn', { entity: e, horn: key }); } catch (er) {}
  }
  function revPreview(e, key) { const p = ENGINES[key]?.pitch ?? 1; sfx(ctx, 'engine', e.pos, { pitch: p * 0.8 }); hornQ.push({ at: clock + 0.18, s: 'engine', p: p * 1.15, e }); hornQ.push({ at: clock + 0.36, s: 'thrust', p, e }); }
  function nitroFire(e) {
    const st = e._ga; if (!st || st.setup.nitro !== 'on') return false;
    if (st.nitroT > 0) return false;
    if (st.fuel < NITRO_COST) { sfx(ctx, 'empty', e.pos); flash('Nitro refilling...'); return false; }
    st.fuel -= NITRO_COST; st.nitroT = NITRO_TIME * st.mult.boost; st.recKey = '';
    sfx(ctx, 'thrust', e.pos, { pitch: 1.3 }); sfx(ctx, 'whoosh', e.pos, { pitch: 0.8 });
    try { ctx.camera?.shake?.(0.25, 220); } catch (er) {}
    const p = rearOf(e, _v); fx(ctx, 'fire', p.clone(), { count: 12, speed: 1.4 }); fx(ctx, 'ring', p.clone(), { size: 1.2, color: 0x4dfcff });
    try { ctx.events?.emit('garageNitro', { entity: e }); } catch (er) {}
    return true;
  }
  function rearOf(e, out) {
    const st = e._ga; const bb = bbOf(e, st); const host = hostOf(e);
    out.set(0, bb.min.y + (bb.max.y - bb.min.y) * 0.35, bb.min.z - 0.1); host.localToWorld(out); return out;
  }
  function exhaust(e, dt) {
    const st = e._ga; const ex = EXHAUSTS[st.setup.exhaust]; const nit = st.nitroT > 0;
    if (!ex?.kind && !nit) return;
    const sp = speedOf(e); if (sp < 1.5 && !nit) return;
    st.exT = (st.exT || 0) - dt; if (st.exT > 0) return;
    st.exT = nit ? 0.03 : Math.max(0.045, 0.16 - sp * 0.006);
    const p = rearOf(e, _v);
    if (nit) fx(ctx, 'fire', p, { count: 2, speed: 1.2, color: 0x4dfcff });
    if (!ex?.kind) return;
    let color = ex.color;
    if (ex.rainbow) { hue = (hue + 0.07) % 1; color = _col.setHSL(hue, 0.9, 0.6).getHex(); }
    fx(ctx, ex.kind, p, { count: ex.kind === 'confetti' ? 2 : 1, speed: 0.6, size: ex.size ?? 0.8, ...(color != null ? { color } : {}) });
  }

  // ---- garage panel
  function openPanel(bay, e) {
    if (panel || !e?._ga) return false;
    const st = e._ga;
    panel = { bay, ride: e, row: 0, saved: { ...st.setup }, t: 0, click: null, msg: '', msgT: 0, park: bay.parkPoint?.() || null };
    try { e.spd = 0; e.speed = 0; if (e.body?.vel) e.body.vel.set(0, e.body.vel.y, 0); } catch (er) {}
    try { ctx.events?.emit('dialogue', { open: true, kind: 'garage' }); } catch (er) {}
    sfx(ctx, 'door', bay.pos, { pitch: 0.9 }); sfx(ctx, 'switch', bay.pos, { pitch: 1.3 });
    honk(e, st.setup.horn);
    nav.open(); // the held throttle / the key that opened the bay must be released first
    return true;
  }
  function closePanel(ok = true) {
    const P = panel; if (!P) return; panel = null; nav.close();
    try { ctx.events?.emit('dialogue', { open: false, kind: 'garage' }); } catch (er) {}
    const e = P.ride;
    if (!e?._ga || !alive(e)) return;
    if (P.bay?.yaw != null && P.park && e._ga.kind !== 'rocket' && e._ga.kind !== 'rail') e.yaw = P.bay.yaw; // face out of the door
    if (ok) {
      saveFor(e); data.tuned++; save();
      const pos = e.pos.clone(); pos.y += 1.5;
      fx(ctx, 'confetti', pos, { count: 26 }); sfx(ctx, 'unlock', e.pos); honk(e, e._ga.setup.horn);
      toast(ctx, `${labelOf(e)} tuned up! Saved for every ${labelOf(e)}.`);
      try { ctx.events?.emit('garageTuned', { entity: e, id: e._ga.id, setup: { ...e._ga.setup } }); ctx.objectives?.report?.('garage', { tag: e._ga.id }); } catch (er) {}
    }
    P.bay?.onClosed?.();
  }
  function cycle(dir, repeat = false) {
    const P = panel; const e = P.ride; const st = e._ga; const row = ROWS[P.row].key;
    const opts = available(row, e); if (opts.length <= 1) { if (!repeat) { sfx(ctx, 'empty', e.pos); P.msg = row === 'nitro' ? 'Find a Nitro Tank to fit one!' : row === 'part' ? 'No class parts fit this ride' : 'Find kits out in the world for more!'; P.msgT = 2; } return; }
    const i0 = Math.max(0, opts.indexOf(st.setup[row])); const i = navStep(i0, dir, opts.length, repeat); if (i === i0) return; const key = opts[i];
    const n = { ...st.setup, [row]: key }; applySetup(e, n, false);
    const top = e.pos.clone(); top.y += 1.4;
    if (row === 'paint') { fx(ctx, 'splash', top, { count: 8, color: PAINTS[key].color ?? 0xffffff }); sfx(ctx, 'splash', e.pos, { pitch: 1.4, volume: 0.5 }); }
    else if (row === 'wheels') { fx(ctx, 'star', e.pos.clone().setY(e.pos.y + 0.3), { count: 4 }); sfx(ctx, 'clang', e.pos, { pitch: 1.2, volume: 0.6 }); }
    else if (row === 'engine') revPreview(e, key);
    else if (row === 'exhaust') { const ex = EXHAUSTS[key]; if (ex.kind) fx(ctx, ex.kind, rearOf(e, _v).clone(), { count: 8, ...(ex.color != null ? { color: ex.color } : {}) }); sfx(ctx, 'whoosh', e.pos, { pitch: 1.3, volume: 0.5 }); }
    else if (row === 'horn') honk(e, key);
    else if (row === 'nitro') { if (key === 'on') { st.fuel = 100; sfx(ctx, 'powerup', e.pos); } else sfx(ctx, 'switch', e.pos); }
  }
  function panelStep(dt) {
    const P = panel; const e = P.ride; const p = ctx.player; const inp = ctx.input;
    if (!alive(e) || !e._ga || !p || p.dead || p.mounted !== e) { closePanel(false); return; }
    P.t += dt; if (P.msgT > 0) P.msgT -= dt;
    // press edges (number keys, horn) then zero the controls (the ride and the hero stand still); W/S/A/D/E/Esc: panelFrame()
    const k = { done: false, digit: -1, horn: false };
    if (inp) {
      k.horn = !!inp.whistle?.pressed;
      k.digit = Number.isInteger(inp.spellSel) ? inp.spellSel : -1;
      lockInput(inp);
    }
    if (P.click) { const c = P.click; P.click = null; if (c.close) k.done = true; else if (Number.isInteger(c.row)) { if (P.row !== c.row && !c.dir) sfx(ctx, 'ui', null, { pitch: 1.2, volume: 0.35 }); P.row = c.row; if (c.dir) cycle(c.dir); } }
    if (k.digit >= 0 && k.digit < ROWS.length) { P.row = k.digit; sfx(ctx, 'ui', null, { pitch: 1.4, volume: 0.5 }); }
    if (k.horn) honk(e, e._ga.setup.horn);
    // park on the turntable and spin slowly (showroom)
    if (P.park && e._ga.kind !== 'rocket' && e._ga.kind !== 'rail') {
      const b = e.body; const pk = P.park;
      e.pos.x += (pk.x - e.pos.x) * Math.min(1, dt * 4); e.pos.z += (pk.z - e.pos.z) * Math.min(1, dt * 4);
      if (b?.vel) { b.vel.x = 0; b.vel.z = 0; }
      if ('spd' in e) e.spd = 0; if ('speed' in e && typeof e.speed === 'number') e.speed = 0;
      if (P.bay?.spin !== false) e.yaw = wrapA(e.yaw + dt * 0.55);
      if (e.isCraft && !e.water && P.bay?.pos) { const fy = P.bay.pos.y + 0.1; if (e.pos.y > fy + 0.05) { e.pos.y += (fy - e.pos.y) * Math.min(1, dt * 3); if (b?.vel && b.vel.y > 0) b.vel.y = 0; } } // flyers settle on the turntable
    }
    // frame the ride: the camera swings round to look into the bay from the open door (three-quarter view)
    const cam = ctx.camera;
    if (cam && Number.isFinite(cam.yaw) && P.bay && Number.isFinite(P.bay.yaw)) {
      const target = wrapA(P.bay.yaw + Math.PI + 0.5); const d = wrapA(target - cam.yaw); const mx = 3 * dt;
      cam.yaw = wrapA(cam.yaw + (d > mx ? mx : d < -mx ? -mx : d));
      if ('flyLookT' in cam) cam.flyLookT = 0.5; if ('idleT' in cam) cam.idleT = 0;
      if (Number.isFinite(cam.pitch)) cam.pitch += (0.1 - cam.pitch) * Math.min(1, dt * 3); // low enough to peek under the door header
    }
    if (k.done) closePanel(true);
  }
  // once per render frame (MenuNav): rows, values, done
  function panelFrame(dt) {
    const P = panel; if (!P || !P.ride?._ga) return;
    const k = nav.update(dt);
    if (k.dy) { const r = navStep(P.row, k.dy, ROWS.length, k.ry); if (r !== P.row) { P.row = r; sfx(ctx, 'ui', null, { pitch: 1.2, volume: 0.5 }); } }
    if (k.pick >= 0 && k.pick < ROWS.length && k.pick !== P.row) { P.row = k.pick; sfx(ctx, 'ui', null, { pitch: 1.4, volume: 0.5 }); }
    if (k.dx) cycle(k.dx, k.rx);
    if (nav.pressed('whistle', 'vehicle')) honk(P.ride, P.ride._ga.setup.horn);
    if (k.confirm || k.back) closePanel(true);
  }

  // ---- tracking
  offs.push(ctx.events?.on?.('entitySpawned', (e) => { try { if (e?.mountable && !e._ga) attach(e); } catch (er) { console.error('[garage attach]', er); } }));
  offs.push(ctx.events?.on?.('entityRemoved', (e) => { if (e?._ga) detach(e); }));
  for (const e of ctx.entities || []) { try { if (e?.mountable && !e._ga) attach(e); } catch (er) { console.error('[garage attach]', er); } }

  const S = {
    name: 'garage', _gen: ctx.combat, disposed: false, data,
    get riding() { return riding; }, get panel() { return panel; },
    attach, detach, applySetup, giveKit, honk, nitroFire, openPanel, closePanel, available, statsOf,
    setupFor: (id) => ({ ...setupOf(id) }),
    isRide: (e) => isRide(e, ctx),
    click(c) { if (panel) panel.click = c; },
    hudState() {
      const P = panel;
      const r = riding && riding._ga ? riding : null;
      const out = { flash: flashT > 0 ? flashText : null, held: data.held, panel: null, ride: null };
      if (r && !P) { const st = r._ga; out.ride = { kart: !!r.kb?.drive, label: labelOf(r), nitro: st.setup.nitro === 'on', fuel: st.fuel, nitroT: st.nitroT, horn: HORNS[st.setup.horn]?.label, engine: st.setup.engine !== 'stock' ? ENGINES[st.setup.engine].label : null }; }
      if (P && P.ride?._ga) {
        const st = P.ride._ga;
        out.panel = {
          title: labelOf(P.ride), row: P.row, msg: P.msgT > 0 ? P.msg : '', kind: st.kind, tuned: data.tuned,
          rows: ROWS.map((R) => { const opts = available(R.key, P.ride); const key = st.setup[R.key]; const c = CATS[R.key][key] || {}; return { key: R.key, label: R.label, value: c.label || key, blurb: c.blurb || '', idx: Math.max(0, opts.indexOf(key)), count: opts.length, locked: lockedCount(R.key), color: R.key === 'paint' ? c.color : null }; }),
          stats: STATS.map(([k, label]) => ({ k, label, v: st.mult[k], max: STAT_MAX[k] })),
          cosmetic: st.kind === 'other',
        };
      }
      return out;
    },
    update(dt) {
      if (this.disposed) return;
      clock += dt; if (flashT > 0) flashT -= dt;
      // horn notes
      for (let i = hornQ.length - 1; i >= 0; i--) { const n = hornQ[i]; if (n.at <= clock) { sfx(ctx, n.s, n.e?.pos, { pitch: n.p }); hornQ.splice(i, 1); } }
      const p = ctx.player; const m = p?.mounted;
      if (m && m.mountable && !m._ga && !m._gaNo) attach(m);
      const ride = m && m._ga ? m : null;
      if (ride !== riding) { riding = ride; if (ride) onRideStart(ride); }
      if (panel) { panelStep(dt); return; }
      if (ride) {
        const st = ride._ga; const inp = ctx.input;
        if (inp?.whistle?.pressed) { honk(ride, st.setup.horn); inp.whistle.pressed = false; }
        const able = !!inp?.kart?.ability, now = able && !st.wasAble; st.wasAble = able; // in a kart: the special ability button (the middle one)
        const nb = now ? { pressed: true } : inp?.trick?.pressed ? inp.trick : inp?.cast?.pressed ? inp.cast : null; // vehicle context: F / , / U are 'trick' (V1-02); cast kept as a fallback
        if (st.setup.nitro === 'on' && nb) { nitroFire(ride); nb.pressed = false; if (inp.cast) inp.cast.pressed = false; }
      }
      for (const e of field) {
        const st = e._ga; if (!st) continue;
        if (st.nitroT > 0) { st.nitroT -= dt; if (st.nitroT <= 0) { st.nitroT = 0; st.recKey = ''; } }
        else if (st.setup.nitro === 'on' && st.fuel < 100) st.fuel = Math.min(100, st.fuel + NITRO_REGEN * dt);
      }
    },
    frameUpdate(dt) {
      if (this.disposed) return;
      const d = Math.min(0.1, dt || 0.016);
      for (const e of field) {
        const st = e._ga; if (!st || !st.spins.length) continue;
        const sp = speedOf(e); if (sp < 0.05) continue;
        const f = Math.sin(e.yaw ?? 0) * (e.body?.vel?.x ?? e.vel?.x ?? 0) + Math.cos(e.yaw ?? 0) * (e.body?.vel?.z ?? e.vel?.z ?? 0);
        const w = (f >= 0 ? 1 : -1) * sp / Math.max(0.1, st.wheelR) * d;
        for (const s of st.spins) s.rotation.x += w;
      }
      if (panel) { try { panelFrame(dt || 0); } catch (er) { console.error('[garage panel]', er); } }
      if (riding && riding._ga && !panel) { try { exhaust(riding, d); } catch (er) {} }
      try { ui.update(S.hudState(), S); } catch (er) {}
    },
    dispose() {
      if (this.disposed) return; this.disposed = true;
      if (panel) { panel = null; try { ctx.events?.emit('dialogue', { open: false, kind: 'garage' }); } catch (er) {} }
      try { nav.dispose(); } catch (er) {}
      save();
      for (const off of offs) { try { off?.(); } catch (er) {} }
      for (const e of [...field]) { try { detach(e); } catch (er) {} }
      field.clear(); hornQ.length = 0;
      try { ui.hide(); } catch (er) {}
      try { ctx.worldRef?.unregisterSystem?.(S); } catch (er) {}
      if (ctx.garage === S) ctx.garage = null;
    },
  };
  ctx.rewind?.add({ name: 'garage', roots: [field, hornQ], get: () => [riding, panel, flashT, flashText, clock, hue], set: (v) => { [riding, panel, flashT, flashText, clock, hue] = v; } }); // checkpoint rewind (play/rewind.js)
  return S;
}
