import {fracture} from '../gfx/fracture.js';
// Wave 4 kit 'quest' palette parts + public data API (ability-gated exploration / Metroidvania). Owner: w4_quest (docs/V3_WAVE4.md).
// Always loaded (pre-wired in src/franchises/meadow/index.js). Every type starts with mv_, so a level using one loads the kit chunk
// (src/kits/quest/**); runtime behaviour lives there and is reached only through ctx.kits.quest (create() hands the part over).
// The franchise-facing API (defineAbility, defineKeyItem, registerGateStyle, parseNeed, mvGate / mvPickup / mvBreakable) is HERE,
// because franchise chunks must never import the kit chunk statically. The full API reference is the header of src/kits/quest/index.js.
//
// Parts (21):
//   pickups   mv_ability_shrine (grants an ability), mv_key_item, mv_heart_vessel (+1 max heart), mv_energy_cell (+1 energy),
//             mv_shard (area collectible)
//   gates     mv_gate (Ability Gate: door / barrier / portcullis / seal looks; any need: ability, item, boss, flag, suit, shards),
//             mv_crack_floor (Anvil Drop), mv_rush_panel (Comet Dash), mv_phase_veil (Veilstep), mv_mini_tunnel (small hero only),
//             mv_undertow (deep current: Tidefins), mv_hidden_ledge (Truesight Lantern), mv_secret_wall (breakable / fake wall)
//   helpers   mv_hook_anchor (Snaplash target), mv_updraft (lifts a gliding hero), mv_oneway_door (shortcut), mv_elevator (lift)
//   places    mv_save_station (save room), mv_warp_gate (warp network), mv_map_station (reveals an area), mv_room (map room volume)
// Editor: the floating 'quest' panel (Gate wizard, Abilities, Reachability doctor, Settings; lazy: loads the kit), a command, and
// the rule vocabulary below. Export questShowcase: "The Lanternroot Depths", a 5-area Metroidvania (see the bottom of this file).
import * as THREE from 'three';
import { box, cyl, ellipsoid, sensor, waterVolume, oneWay } from '../collision/shapes.js';
import { MB, signPanel, gLine } from './kit_challenge.js';
// kits/load.js is reached lazily (as kit_cards.js does): in Node its @eager block imports every kit engine, and those import
// registry.js -> franchises/index.js -> meadow -> this file, so a static import here made `import franchise X` (which imports
// this file first for defineAbility / mvGate) hit "Cannot access 'kit_quest' before initialization" in meadow/index.js.
import '../packs/heads/quest.js';

const TAU = Math.PI * 2;
const num = (part, k, d) => { const v = part?.props?.[k]; return v === '' || v == null || !Number.isFinite(+v) ? d : +v; };
const str = (part, k, d, allowed) => { const v = part?.props?.[k]; if (typeof v !== 'string') return d; return allowed && !allowed.includes(v) ? d : v; };
const bool = (part, k, d) => { const v = part?.props?.[k]; return v == null ? d : !!v; };
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const N = (label, def, min, max, step, tip) => ({ type: 'number', label, default: def, min, max, step, tip });
const S = (label, options, def, tip) => ({ type: 'select', label, options, default: def, tip });
const T = (label, def, tip) => ({ type: 'text', label, default: def, tip });
const B = (label, def, tip) => ({ type: 'bool', label, default: def, tip });
export const norm = (s) => String(s ?? '').trim().toLowerCase().replace(/\s+/g, '_');

// ================================================================================================================ icons (24x24 SVG paths)
// One source for DOM icons (questIconSVG) and 3D emblems (Path2D on a canvas). Filled with the even-odd rule.
export const QUEST_ICONS = {
  double_jump: 'M12 2.5l7.5 7.5h-4.8L12 7.3 9.3 10H4.5zM12 11.5l7.5 7.5h-4.8L12 16.3 9.3 19H4.5z',
  spring: 'M5 3h14v2.6H5zM5 18.4h14V21H5zM6.5 7.2L18 9.4v2.3L6.5 9.5zM6.5 11.9L18 14.1v2.3L6.5 14.2z',
  dash: 'M15.5 7.5a4.5 4.5 0 1 1 0 9 4.5 4.5 0 1 1 0-9zM1.5 8.6h9.5v2.2H1.5zM3.5 13.2h7.5v2.2H3.5zM6 10.9h5v2.2H6z',
  wall_kick: 'M2.5 2.5h4v19h-4zM9 12l6.5-6.5V9.6H22v4.8h-6.5v4.1z',
  ground_pound: 'M4 3h16v3.5h-4.5v3h-7v-3H4zM12 22l-7-7h4.5v-3.5h5V15H19z',
  swim: 'M2 16.2c3 0 3.3-2 6.6-2s3.5 2 6.6 2 3.4-2 6.8-2v3.1c-3 0-3.4 2-6.8 2s-3.5-2-6.6-2-3.6 2-6.6 2zM7 12.5C9 6.5 13.5 3 20.5 3c-2.3 3.5-2.4 6.7 0 9.5z',
  glide: 'M21 2.5C11.5 3.5 5 10 3.5 20.5l2.3 1C7 18 9 15.3 11.2 13.2h4.6l-2.1-2.1h4.6L16.2 9h3.5z',
  grapple: 'M10.8 1.5h2.4v10.8a5.6 5.6 0 0 1-11.2 0h3a2.6 2.6 0 0 0 5.2 0zM14 16.5l6-6V15h3l-6 6z',
  phase: 'M12 2.5a7.5 7.5 0 0 1 7.5 7.5v11.5L17 19.4l-2.5 2.1-2.5-2.1-2.5 2.1L7 19.4l-2.5 2.1V10A7.5 7.5 0 0 1 12 2.5zM8.6 8.5h2.3v3.6H8.6zM13.1 8.5h2.3v3.6h-2.3z',
  shrink: 'M2.5 2.5h19v19h-19zM5 5v14h14V5zM9 9h6v6H9z',
  reveal: 'M12 4.5c5.5 0 9.3 4.3 10.5 7.5-1.2 3.2-5 7.5-10.5 7.5S2.7 15.2 1.5 12C2.7 8.8 6.5 4.5 12 4.5zM12 7a5 5 0 1 0 0 10 5 5 0 1 0 0-10zM12 9.6a2.4 2.4 0 1 1 0 4.8 2.4 2.4 0 1 1 0-4.8z',
  key: 'M7.5 6a5.5 5.5 0 1 1 0 11 5.5 5.5 0 1 1 0-11zM7.5 9.3a2.2 2.2 0 1 0 0 4.4 2.2 2.2 0 1 0 0-4.4zM12.5 10.3H23v2.6h-2v2.6h-2.6v-2.6h-5.9z',
  boss: 'M2.5 7.5l5 3.6L12 3l4.5 8.1 5-3.6-2.2 12.5H4.7zM5.5 21h13v1.8h-13z',
  flag: 'M4.5 2.5h2.3v19H4.5zM6.8 3.5h13l-3.4 4.6 3.4 4.6h-13z',
  heart: 'M12 21.5l-8.6-8.6A5.2 5.2 0 0 1 12 5.6a5.2 5.2 0 0 1 8.6 7.3z',
  energy: 'M13.5 1.5L3.5 14h6.6l-1.3 8.5L19.5 10H13z',
  shard: 'M12 1.5l6.5 8.5L12 22.5 5.5 10zM12 5.5L9 10l3 7 3-7z',
  save: 'M4.5 2.5h12l3 3v16h-15zM8 2.5v6h8v-6zM7.5 13.5h9v6h-9z',
  warp: 'M12 2.5a9.5 9.5 0 1 1 0 19 9.5 9.5 0 1 1 0-19zM12 6.2a5.8 5.8 0 1 0 0 11.6 5.8 5.8 0 1 0 0-11.6zM12 9.6a2.4 2.4 0 1 1 0 4.8 2.4 2.4 0 1 1 0-4.8z',
  map: 'M2.5 5l6-2.3v16.6l-6 2.3zM9.8 2.7l4.6 2.3v16.6l-4.6-2.3zM15.7 5l5.8-2.3v16.6l-5.8 2.3z',
  suit: 'M8 2.5l4 2 4-2 5.5 4.2-3.2 3.5L16.5 9v12.5h-9V9l-1.8 1.2L2.5 6.7z',
  move: 'M12 1.5l3 6.8 7.4.7-5.6 4.9 1.7 7.3L12 17.4l-6.5 3.8 1.7-7.3L1.6 9l7.4-.7z',
  lift: 'M12 1.5l6 6.5h-4v8h4l-6 6.5L6 16h4V8H6z',
  oneway: 'M3 3h7v18H3zM5.3 5.3v13.4h2.4V5.3zM12 12l6-6v4h4v4h-4v4z',
  updraft: 'M4 21V11.5l-2.5 2.5L0 12.5 5.2 7.3l5.2 5.2-1.5 1.5-2.6-2.5V21zM13.5 21V6.5L11 9 9.5 7.5l5.2-5.2 5.2 5.2-1.5 1.5L15.8 6.5V21z',
  lock: 'M6 10V7.5a6 6 0 0 1 12 0V10h1.5v12h-15V10zM8.6 10h6.8V7.5a3.4 3.4 0 0 0-6.8 0zM11 14h2v4h-2z',
  room: 'M3 3h18v18H3zM5.2 5.2v13.6h13.6V5.2z',
  none: 'M12 3a9 9 0 1 1 0 18 9 9 0 1 1 0-18z',
};
export function questIconSVG(id, size = 18, color = 'currentColor') {
  const d = QUEST_ICONS[id] || QUEST_ICONS.move;
  return `<svg class="mv-ico" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true"><path fill="${color}" fill-rule="evenodd" d="${d}"/></svg>`;
}
export const MV_COLORS = { item: 0xf0b429, boss: 0xe5484d, flag: 0x8b95a8, suit: 0x3ccf8e, move: 0xffd23f, shards: 0x7fe3ff, none: 0x8fd4a0, heart: 0xff5d73, energy: 0x5ad8ff, save: 0x6fe0a0, warp: 0xb58cff, map: 0xf3c86b };
export const hexCss = (c) => '#' + (c >>> 0).toString(16).padStart(6, '0').slice(-6);

// ================================================================================================================ abilities
// def: { id, label, color, icon, verb (how to use; {action} tokens become key glyphs), blurb, moves [], tune(t, player), suit, cost,
//        kind, franchise, gateWord (what its gates are called) }
export const ABILITIES = {};
const ABILITY_ORDER = [];
export const ABILITY_OPTIONS = []; // live {value, label} list: select props read it at render time, so franchise abilities show up
export function defineAbility(spec) {
  if (!spec?.id) return null;
  const d = { label: spec.id, color: 0xffd23f, icon: QUEST_ICONS[spec.id] ? spec.id : 'move', verb: '', blurb: '', moves: [], cost: 0, kind: 'passive', franchise: '', gateWord: '', ...spec };
  if (!ABILITIES[d.id]) { ABILITY_ORDER.push(d.id); ABILITY_OPTIONS.push({ value: d.id, label: d.label }); }
  else { const o = ABILITY_OPTIONS.find((x) => x.value === d.id); if (o) o.label = d.label; }
  ABILITIES[d.id] = d;
  return d;
}
export const getAbility = (id) => ABILITIES[id] || null;
export const abilityIds = () => ABILITY_ORDER.slice();
// the moves a 'basic' start keeps off until an ability unlocks them (ledge grab, climbing and the spin stay)
export const GATED_MOVES = ['tripleJump', 'longJump', 'flips', 'dive', 'roll', 'groundPound', 'wallKick', 'swimDash', 'twirl'];
defineAbility({ id: 'double_jump', label: 'Cloudstep Boots', color: 0x5fc8ff, kind: 'tuning', verb: 'Press {jump} again in mid-air to jump once more', blurb: 'Boots that remember the shape of a cloud. One extra jump in mid-air, again after every landing.', tune: (t) => { t.airJumps += 1; }, gateWord: 'high ledges' });
defineAbility({ id: 'spring', label: 'Spring Heels', color: 0x9be15a, kind: 'move', moves: ['tripleJump', 'flips', 'longJump', 'twirl'], verb: 'Chain three jumps, crouch-jump to backflip, or crouch + jump while running to long jump', blurb: 'Coiled soles: triple jumps, flips, long jumps and the twirl.', gateWord: 'tall shelves' });
defineAbility({ id: 'dash', label: 'Comet Dash', color: 0xff8a2a, kind: 'active', moves: ['dive', 'roll'], cost: 1, verb: 'Press {action} in mid-air to dash straight ahead (1 energy). Dashing smashes Rush panels', blurb: 'A burst of comet-light: an air dash that shatters orange Rush panels. Dive and roll come with it.', gateWord: 'Rush panels and wide gaps' });
defineAbility({ id: 'wall_kick', label: 'Gripclaw Gloves', color: 0x2ec4a6, kind: 'move', moves: ['wallKick'], verb: 'Jump into a wall, then press {jump} to kick off it', blurb: 'Grippy gloves: slide down walls and kick off them to climb shafts.', gateWord: 'shafts' });
defineAbility({ id: 'ground_pound', label: 'Anvil Drop', color: 0xd8553a, kind: 'move', moves: ['groundPound'], verb: 'Press {crouch} in mid-air to slam down. Cracked floors break under it', blurb: 'Fall like an anvil: ground pound through cracked floors and press heavy switches.', gateWord: 'cracked floors' });
defineAbility({ id: 'swim', label: 'Tidefins', color: 0x3a7dff, kind: 'passive', moves: ['swimDash'], verb: 'Swim through deep water and undertows; {spin} dashes under water', blurb: 'Webbed fins: deep water and undertows no longer drag you back.', gateWord: 'deep water' });
defineAbility({ id: 'glide', label: 'Wisp Cape', color: 0xc8a8ff, kind: 'tuning', verb: 'Hold {jump} while falling to glide; ride updrafts up', blurb: 'A cape that catches the air. Glide over long gaps and ride updraft columns.', tune: (t) => { t.glide = true; }, gateWord: 'long gaps and updrafts' });
defineAbility({ id: 'grapple', label: 'Snaplash', color: 0x52d06a, kind: 'active', cost: 1, verb: 'Near a hook anchor, press {action} to zip to it (1 energy)', blurb: 'A springy vine-lash that snaps you to green hook anchors.', gateWord: 'hook anchors' });
defineAbility({ id: 'phase', label: 'Veilstep', color: 0xd05ae8, kind: 'passive', verb: 'Walk straight through violet phase veils', blurb: 'Step half out of the world: violet veils let you through.', gateWord: 'phase veils' });
defineAbility({ id: 'shrink', label: 'Pocket Charm', color: 0xff7ab8, kind: 'active', verb: 'Stand still and hold {crouch} to shrink or grow back. Small, you fit through mini tunnels', blurb: 'Shrink to a quarter of your size to slip through mini tunnels.', gateWord: 'mini tunnels' });
defineAbility({ id: 'reveal', label: 'Truesight Lantern', color: 0xffd23f, kind: 'passive', verb: 'Hidden ledges appear and secret walls glow while you carry it', blurb: 'A lantern that shows what is really there: hidden ledges and secret walls.', gateWord: 'hidden ledges' });

// ================================================================================================================ key items
export const KEY_ITEMS = {};
export const KEY_OPTIONS = [];
export function defineKeyItem(spec) {
  if (!spec?.id) return null;
  const d = { label: spec.id, color: MV_COLORS.item, icon: 'key', blurb: '', franchise: '', ...spec };
  if (!KEY_ITEMS[d.id]) KEY_OPTIONS.push({ value: d.id, label: d.label });
  KEY_ITEMS[d.id] = d; return d;
}
export const getKeyItem = (id) => KEY_ITEMS[id] || null;
defineKeyItem({ id: 'brass_key', label: 'Brass Key', color: 0xf0b429, blurb: 'Opens doors with a brass keyhole.' });
defineKeyItem({ id: 'moon_key', label: 'Moon Key', color: 0xaab8ff, blurb: 'A pale key that hums at night.' });
defineKeyItem({ id: 'ember_key', label: 'Ember Key', color: 0xff6a3d, blurb: 'Warm to the touch. Opens ember-sealed doors.' });
defineKeyItem({ id: 'root_key', label: 'Root Key', color: 0x8bc34a, blurb: 'Grown, not forged. Opens root-bound doors.' });
defineKeyItem({ id: 'star_chart', label: 'Star Chart', color: 0x7fe3ff, icon: 'map', blurb: 'Shows the way through sealed observatories.' });
// Clockwork relics are available to any maker in the Key Item palette.
for (const [id, label, color, blurb] of [
  ['ratchet', 'Ratchet', 0xf3b25c, 'Keeps the winding drum from running backwards.'],
  ['flywheel', 'Flywheel', 0xe47250, 'Still spinning after a hundred years.'],
  ['glass_eye', 'Glass Eye', 0x80ebeb, 'A lens for reading underwater.'],
  ['reed_pipe', 'Reed Pipe', 0xadce72, 'Its note carries over running water.'],
  ['silk_line', 'Silk Line', 0xf4aaff, 'Strong enough to hoist a clock tower.'],
  ['tuning_fork', 'Tuning Fork', 0xc4b0ff, 'It hums in sympathy with the chimes.'],
  ['last_tooth', 'Last Tooth', 0xffda50, 'The missing tooth of the midnight gear.'],
]) defineKeyItem({ id, label, color, blurb });


// ================================================================================================================ needs
// 'ability:dash + item:brass_key | boss:Warden'  ->  [[{kind:'ability', id:'dash'}, {kind:'item', id:'brass_key'}], [{kind:'boss', id:'Warden'}]]
const KINDS = ['calendar', 'ability', 'item', 'boss', 'flag', 'suit', 'move', 'shards', 'upgrades'];
export function parseNeed(text) {
  if (Array.isArray(text)) return text;
  const s = String(text ?? '').trim(); if (!s || s === 'none') return [];
  return s.split('|').map((g) => g.split('+').map((t) => t.trim()).filter(Boolean).map((t) => {
    const i = t.indexOf(':');
    if (i < 0) { const w = norm(t); if (ABILITIES[w]) return { kind: 'ability', id: w }; if (KEY_ITEMS[w]) return { kind: 'item', id: w }; return { kind: 'flag', id: t }; }
    const k = norm(t.slice(0, i)); const id = t.slice(i + 1).trim();
    return { kind: KINDS.includes(k) ? k : 'flag', id: k === 'ability' || k === 'item' ? norm(id) : id };
  })).filter((g) => g.length);
}
export const needTerms = (need) => parseNeed(need).flat();
export function termLabel(t) {
  if (!t) return '';
  switch (t.kind) {
    case 'ability': return ABILITIES[t.id]?.label || t.id;
    case 'item': return KEY_ITEMS[t.id]?.label || t.id.replace(/_/g, ' ');
    case 'boss': return 'defeat ' + t.id;
    case 'calendar': return 'a visit during ' + t.id;
    case 'flag': return '"' + t.id + '"';
    case 'suit': return 'the ' + t.id.replace(/_/g, ' ') + ' suit';
    case 'move': return 'the ' + t.id.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase();
    case 'shards': { const [a, n] = t.id.includes(':') ? t.id.split(':') : ['', t.id]; return `${n} shards${a ? ' of ' + a : ''}`; }
    case 'upgrades': return t.id + ' upgrades';
    default: return t.id;
  }
}
export function needLabel(need) {
  const g = parseNeed(need); if (!g.length) return 'Always open';
  return 'Needs ' + g.map((x) => x.map(termLabel).join(' + ')).join(' or ');
}
export function termColor(t) { if (!t) return MV_COLORS.none; if (t.kind === 'ability') return ABILITIES[t.id]?.color ?? MV_COLORS.move; if (t.kind === 'item') return KEY_ITEMS[t.id]?.color ?? MV_COLORS.item; return MV_COLORS[t.kind] ?? MV_COLORS.flag; }
export function termIcon(t) { if (!t) return 'none'; if (t.kind === 'ability') return ABILITIES[t.id]?.icon || 'move'; if (t.kind === 'item') return KEY_ITEMS[t.id]?.icon || 'key'; return { boss: 'boss', flag: 'flag', suit: 'suit', move: 'move', shards: 'shard', upgrades: 'energy' }[t.kind] || 'lock'; }
export const needColor = (need) => termColor(needTerms(need)[0]);
export const needIcon = (need) => termIcon(needTerms(need)[0]);

// ================================================================================================================ gate styles
// registerGateStyle(franchise, spec): the look of every gate a franchise (or a maker) picks through the Style prop.
export const GATE_STYLES = {};
export const STYLE_OPTIONS = [];
export function registerGateStyle(franchise, spec = {}) {
  if (!franchise) return null;
  const st = { id: franchise, label: spec.label || franchise, frame: 0x8d8478, trim: 0x5c554c, stone: 'stone', shape: 'arch', glow: null, breakFx: 'rubble', sound: 'thud', ...spec };
  if (!GATE_STYLES[franchise]) STYLE_OPTIONS.push({ value: franchise, label: st.label });
  GATE_STYLES[franchise] = st; return st;
}
export const gateStyle = (id) => GATE_STYLES[id] || GATE_STYLES.classic;
export const gateStyleIds = () => Object.keys(GATE_STYLES);
registerGateStyle('classic', { label: 'Ruin stone', frame: 0x9a9184, trim: 0x655d52, stone: 'stone', shape: 'arch', breakFx: 'rubble' });
registerGateStyle('iron', { label: 'Iron works', frame: 0x6f7886, trim: 0x3d434e, stone: 'metal', shape: 'portcullis', breakFx: 'sparks', sound: 'clank' });
registerGateStyle('grove', { label: 'Root grove', frame: 0x8a5a36, trim: 0x4f7d34, stone: 'wood', shape: 'round', breakFx: 'rubble' });
registerGateStyle('crystal', { label: 'Crystal vault', frame: 0xb9a6ff, trim: 0x6a55c8, stone: 'crystal', shape: 'slab', breakFx: 'shards', sound: 'chime' });
registerGateStyle('reef', { label: 'Coral reef', frame: 0xff9a8a, trim: 0x2f8f9a, stone: 'coral', shape: 'round', breakFx: 'bubbles' });
const STYLE_TIP = 'Look of the frame: Ruin stone, Iron works, Root grove, Crystal vault, Coral reef, or a franchise style';
const STONE = { stone: 'stone', metal: 'metal', wood: 'planks', crystal: 'ice', coral: 'dots', paper: 'paper', brick: 'brick', candy: 'candy', ice: 'ice' };

// ================================================================================================================ mesh helpers
const canDraw = () => { const d = globalThis.document; return !!(d?.createElement && !d.__qaStub); };
const TEX = new Map();
// round emblem: coloured disc, darker ring, white icon (and a small "+N" when a need has several terms)
export function emblemTexture(iconId, color, extra = '') {
  const key = iconId + '|' + color + '|' + extra; if (TEX.has(key)) return TEX.get(key);
  let tex = null;
  if (canDraw()) {
    try {
      const cv = globalThis.document.createElement('canvas'); cv.width = cv.height = 128; const g = cv.getContext('2d');
      if (g) {
        const c = new THREE.Color(color), dark = c.clone().multiplyScalar(0.45);
        g.beginPath(); g.arc(64, 64, 62, 0, TAU); g.fillStyle = '#' + dark.getHexString(); g.fill();
        g.beginPath(); g.arc(64, 64, 53, 0, TAU); g.fillStyle = '#' + c.getHexString(); g.fill();
        g.beginPath(); g.arc(64, 64, 53, 0, TAU); g.lineWidth = 3; g.strokeStyle = 'rgba(255,255,255,0.55)'; g.stroke();
        if (typeof Path2D !== 'undefined') {
          g.save(); g.translate(24, 24); g.scale(80 / 24, 80 / 24);
          const p = new Path2D(QUEST_ICONS[iconId] || QUEST_ICONS.move);
          g.fillStyle = 'rgba(0,0,0,0.35)'; g.translate(0.5, 0.6); g.fill(p, 'evenodd'); g.translate(-0.5, -0.6);
          g.fillStyle = '#ffffff'; g.fill(p, 'evenodd'); g.restore();
        }
        if (extra) { g.font = '900 30px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 6; g.strokeStyle = 'rgba(20,20,30,0.9)'; g.strokeText(extra, 100, 102); g.fillStyle = '#fff'; g.fillText(extra, 100, 102); }
        tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.userData.shared = true;
      }
    } catch (e) { tex = null; }
  }
  TEX.set(key, tex); return tex;
}
const EMB_GEO = new Map();
const discGeo = (r) => { let g = EMB_GEO.get(r); if (!g) { g = new THREE.CircleGeometry(r, 40); g.userData.shared = true; EMB_GEO.set(r, g); } return g; };
// a two-sided emblem plate (front +Z, back -Z) for a need
export function emblem(kit, need, r = 0.6, opts = {}) {
  const terms = needTerms(need); const t0 = terms[0] || null;
  const col = opts.color ?? termColor(t0), ic = opts.icon ?? termIcon(t0);
  const tex = emblemTexture(ic, col, terms.length > 1 ? '+' + (terms.length - 1) : '');
  const m = new THREE.MeshBasicMaterial({ color: tex ? 0xffffff : col, map: tex, toneMapped: false, transparent: !!tex, alphaTest: tex ? 0.2 : 0 });
  const g = new THREE.Group(); g.name = 'emblem';
  const f = new THREE.Mesh(discGeo(r), m); f.position.z = 0.012; g.add(f);
  if (opts.back !== false) { const b = new THREE.Mesh(discGeo(r), m); b.rotation.y = Math.PI; b.position.z = -0.012; g.add(b); }
  const ring = kit.mesh(new THREE.TorusGeometry(r * 1.02, r * 0.09, 8, 32), new THREE.Color(col).multiplyScalar(0.6).getHex()); g.add(ring);
  g.userData.mat = m; return g;
}
// floating icon that always faces the camera (pickups, stations)
export function iconSprite(iconId, color, size = 0.9) {
  const tex = emblemTexture(iconId, color);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: tex ? 0xffffff : color, toneMapped: false, depthWrite: false, transparent: true }));
  s.scale.set(size, size, size); s.name = 'icon'; return s;
}
const grp = (...c) => { const g = new THREE.Group(); for (const o of c) if (o) g.add(o); return g; };
const at = (o, x = 0, y = 0, z = 0, ry = 0) => { o.position.set(x, y, z); if (ry) o.rotation.y = ry; return o; };
const lighten = (c, k = 0.35) => new THREE.Color(c).lerp(new THREE.Color(0xffffff), k).getHex();
const darken = (c, k = 0.55) => new THREE.Color(c).multiplyScalar(k).getHex();
const glowO = (c, i = 0.9) => ({ emissive: c, emissiveIntensity: i });
const boxWire = (w, h, d, color, y0 = 0) => { const g = new THREE.BoxGeometry(w, h, d); g.translate(0, y0 + h / 2, 0); const l = new THREE.LineSegments(new THREE.EdgesGeometry(g), new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.9, depthTest: false })); g.dispose(); return l; };

// gate frame (posts + lintel) in a style, around an opening w x h, depth d; returns {group, posts:[[x,w]], top}
function gateFrame(kit, st, w, h, d = 0.9) {
  const mb = new MB(); const pw = 0.62, F = st.frame, Tr = st.trim;
  if (st.shape === 'round') {
    const R = Math.max(w, h) / 2; // a ring frame: posts below, arch on top
    for (const s of [-1, 1]) { mb.box(pw, h - w / 2 + 0.01, d, s * (w / 2 + pw / 2), (h - w / 2) / 2, 0, F); mb.box(pw + 0.2, 0.35, d + 0.2, s * (w / 2 + pw / 2), 0.175, 0, Tr); }
    mb.torus(w / 2 + pw / 2, pw / 2, 0, h - w / 2, 0, F, 0, 0, 0, 28, undefined, Math.PI);
    mb.torus(w / 2 + pw * 0.95, 0.12, 0, h - w / 2, 0, Tr, 0, 0, 0, 28, undefined, Math.PI);
  } else if (st.shape === 'portcullis') {
    for (const s of [-1, 1]) { mb.box(pw + 0.1, h + 0.9, d, s * (w / 2 + pw / 2 + 0.05), (h + 0.9) / 2, 0, F); for (let y = 0.6; y < h; y += 0.9) mb.box(pw + 0.24, 0.12, d + 0.12, s * (w / 2 + pw / 2 + 0.05), y, 0, Tr); }
    mb.box(w + 2 * pw + 0.5, 0.9, d + 0.3, 0, h + 0.45, 0, Tr); mb.box(w + 2 * pw + 0.2, 0.2, d + 0.4, 0, h + 0.95, 0, F);
    for (let i = -2; i <= 2; i++) mb.cyl(0.09, 0.09, 0.16, i * (w / 5), h + 0.45, d / 2 + 0.16, 0xd8dde6, 8, Math.PI / 2);
  } else if (st.shape === 'slab') {
    for (const s of [-1, 1]) { mb.box(pw + 0.2, h + 0.5, d, s * (w / 2 + pw / 2 + 0.1), (h + 0.5) / 2, 0, F); mb.box(pw - 0.1, h * 0.7, d + 0.18, s * (w / 2 + pw / 2 + 0.1), h * 0.45, 0, Tr, 0, 0, 0, glowO(Tr, 0.35)); }
    mb.box(w + 2 * pw + 0.6, 0.7, d + 0.2, 0, h + 0.35, 0, F); mb.cone(0.5, 0.9, 0, h + 1.15, 0, Tr, 4, 0, Math.PI / 4, 0, glowO(Tr, 0.4));
  } else { // arch (classic)
    for (const s of [-1, 1]) { mb.box(pw, h, d, s * (w / 2 + pw / 2), h / 2, 0, F); mb.box(pw + 0.24, 0.4, d + 0.24, s * (w / 2 + pw / 2), 0.2, 0, Tr); mb.box(pw + 0.2, 0.28, d + 0.2, s * (w / 2 + pw / 2), h - 0.14, 0, Tr); }
    mb.box(w + 2 * pw + 0.4, 0.75, d + 0.12, 0, h + 0.375, 0, F); mb.box(w + 2 * pw + 0.6, 0.18, d + 0.3, 0, h + 0.84, 0, Tr);
    mb.box(0.7, 0.95, d + 0.2, 0, h + 0.42, 0, lighten(F, 0.15));
  }
  const g = st.build ? st.build(kit, { w, h, d, color: F }) : mb.build(kit);
  return g;
}
const frameColliders = (w, h, d = 0.9, extra = 0.4) => [box(0.66, h + 0.2, d, [-(w / 2 + 0.33), 0, 0]), box(0.66, h + 0.2, d, [w / 2 + 0.33, 0, 0]), box(w + 1.4, 0.8 + extra, d, [0, h, 0])];

// ================================================================================================================ part defs
const kitCreate = (part, ctx) => { const k = ctx?.kits?.quest; return k?.create ? k.create(part, ctx) : undefined; };
const ACCEPTS = ['open', 'close', 'lock', 'unlock', 'appear', 'vanish', 'toggle'];
const MV = (o) => ({ category: 'logic', scaleMode: 'none', tier: 0, accepts: ACCEPTS, emits: [], create: kitCreate, ...o, tags: ['metroidvania', 'quest', 'exploration', ...(o.tags || [])], quest: true, kit: 'quest' });
const NEED_TIP = 'What opens it. calendar:winter dusk, calendar:18-06, ability:<id> (Comet Dash = ability:dash), item:<key id>, boss:<boss name>, flag:<rule flag>, suit:<suit id>, shards:<area>:<n>. Join with + (all) or | (any). The Gate wizard (Quest panel) fills this in';
const NAME_T = T('Name', '', 'Rules (gateOpened) and the map use this name');
const EXTRA_NEED = () => ({ need: T('Also needs', '', 'Optional, on top of its own move: what else it needs before it gives way (item:<key>, ability:<id>, boss:<name>, flag:<rule flag>...). Same syntax as an Ability Gate. Empty = only its move') });
const lookProps = (def) => ({ style: S('Style', STYLE_OPTIONS, def, STYLE_TIP) });
// pedestal (shrine base): round stepped stone with a coloured inlay
function pedestal(kit, col, st) {
  const mb = new MB();
  mb.cyl(1.05, 1.2, 0.3, 0, 0.15, 0, st.trim, 24); mb.cyl(0.8, 0.95, 0.45, 0, 0.52, 0, st.frame, 24); mb.cyl(0.62, 0.62, 0.08, 0, 0.78, 0, col, 24, 0, 0, 0, glowO(col, 0.6));
  for (let i = 0; i < 4; i++) { const a = i * TAU / 4 + Math.PI / 4; mb.box(0.18, 0.5, 0.18, Math.cos(a) * 0.9, 0.25, Math.sin(a) * 0.9, lighten(st.frame, 0.2)); }
  return mb.build(kit);
}
function floatOrb(kit, col, iconId, r = 0.42) {
  const spin = kit.group(); spin.name = 'spin';
  const orb = kit.mesh(new THREE.SphereGeometry(r, 24, 16), col, { emissive: col, emissiveIntensity: 0.55, transparent: true, opacity: 0.88 }); spin.add(orb);
  for (let i = 0; i < 2; i++) { const ring = kit.mesh(new THREE.TorusGeometry(r * 1.45, 0.035, 6, 36), lighten(col, 0.45), glowO(col, 0.8)); ring.rotation.set(Math.PI / 2 + (i ? 0.5 : -0.5), 0, i * 0.8); spin.add(ring); }
  const icon = iconSprite(iconId, col, r * 2.1); icon.position.set(0, 0, 0);
  return grp(spin, icon);
}
// ---- pickups
function shrineMesh(part, kit) {
  const a = getAbility(str(part, 'ability', 'double_jump')) || ABILITIES.double_jump; const st = gateStyle(str(part, 'style', 'classic'));
  const top = at(floatOrb(kit, a.color, a.icon, 0.46), 0, 1.75, 0); top.name = 'float';
  const root = grp(pedestal(kit, a.color, st), top); root.userData.refs = { float: top, spin: top.children[0] }; return root;
}
function keyMesh(part, kit) {
  const k = getKeyItem(str(part, 'item', 'brass_key')); const col = k?.color ?? MV_COLORS.item;
  const mb = new MB(); mb.torus(0.26, 0.07, 0, 0.42, 0, col, 0, 0, 0, 24, glowO(col, 0.35)); mb.box(0.1, 0.62, 0.1, 0, -0.07, 0, col, 0, 0, 0, glowO(col, 0.35));
  mb.box(0.20, 0.08, 0.078, 0.14, -0.3, 0, col); mb.box(0.14, 0.08, 0.078, 0.11, -0.15, 0, col); mb.ball(0.08, 0, 0.42, 0, lighten(col, 0.5), 10);
  const keyG = mb.build(kit); const spin = grp(keyG); spin.name = 'spin';
  const f = at(grp(spin, at(kit.mesh(new THREE.TorusGeometry(0.62, 0.03, 6, 40), lighten(col, 0.4), glowO(col, 0.9)), 0, 0, 0)), 0, 1.3, 0); f.children[1].rotation.x = Math.PI / 2; f.name = 'float';
  const base = kit.mesh(new THREE.CylinderGeometry(0.5, 0.6, 0.18, 20).translate(0, 0.09, 0), 0x5c554c);
  const root = grp(base, f); root.userData.refs = { float: f, spin }; return root;
}
function heartMesh(part, kit) {
  const h = kit.heart(0.55, MV_COLORS.heart, glowO(0xff3355, 0.35)); h.position.y = -0.25;
  const glass = kit.mesh(new THREE.SphereGeometry(0.62, 24, 16), 0xdff6ff, { transparent: true, opacity: 0.28 });
  const spin = grp(h); spin.name = 'spin';
  const f = at(grp(spin, glass), 0, 1.3, 0); f.name = 'float';
  const base = kit.mesh(new THREE.CylinderGeometry(0.45, 0.55, 0.18, 20).translate(0, 0.09, 0), 0x7a4a5a);
  const root = grp(base, f); root.userData.refs = { float: f, spin }; return root;
}
function cellMesh(part, kit) {
  const c = MV_COLORS.energy; const mb = new MB();
  mb.cyl(0.26, 0.26, 0.7, 0, 0, 0, c, 16, 0, 0, 0, { emissive: c, emissiveIntensity: 0.8, transparent: true, opacity: 0.85 });
  mb.cyl(0.3, 0.3, 0.12, 0, 0.38, 0, 0x2a3a52, 16); mb.cyl(0.3, 0.3, 0.12, 0, -0.38, 0, 0x2a3a52, 16); mb.cyl(0.12, 0.12, 0.1, 0, 0.48, 0, 0xc8d0da, 12);
  const spin = grp(mb.build(kit), at(iconSprite('energy', c, 0.5), 0, 0, 0.0)); spin.name = 'spin';
  const f = at(grp(spin), 0, 1.25, 0); f.name = 'float';
  const base = kit.mesh(new THREE.CylinderGeometry(0.45, 0.55, 0.18, 6).translate(0, 0.09, 0), 0x2a3a52);
  const root = grp(base, f); root.userData.refs = { float: f, spin }; return root;
}
const AREA_COL = [0x7fe3ff, 0x9be15a, 0xffb84d, 0xff7ab8, 0xb58cff, 0xffe066, 0x5ad8ff, 0xff8a5c];
export const areaColor = (area) => { const s = norm(area); if (!s) return AREA_COL[0]; let h = 0; for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return AREA_COL[h % AREA_COL.length]; };
function shardMesh(part, kit) {
  const c = areaColor(str(part, 'area', ''));
  const g = new THREE.OctahedronGeometry(0.34, 0); g.scale(0.8, 1.35, 0.8);
  const gem = kit.mesh(g, c, { emissive: c, emissiveIntensity: 0.5 }); const spin = grp(gem); spin.name = 'spin';
  const f = at(grp(spin), 0, 1.0, 0); f.name = 'float';
  const root = grp(f); root.userData.refs = { float: f, spin }; return root;
}
// ---- p2 coherence: franchise pickups read as what their label names (a "Cocoa Heart Mug" is a mug, a "Metro Card" a card,
// a "Skater Rig Locker" a locker). mvPickup({ look, base }) dresses the shared pickup: `look` replaces the floating object
// (heart in a bubble / key / gem / ability orb), `base` replaces the shrine pedestal (the ability orb floats above it).
// Looks are centred on the float origin, about 0.9 m across; bases stand on y 0 and report their top + footprint.
const HEART_C = 0xff5d73;
const heartAt = (mb, kit, s, x, y, z, c = HEART_C, o = glowO(0xff3355, 0.35)) => at(kit.heart(s, c, o), x, y, z);
export const PICKUP_LOOKS = {
  mug(kit, c) { const mb = new MB(); mb.cyl(0.3, 0.27, 0.58, 0, 0, 0, 0xf4efe6, 24); mb.cyl(0.26, 0.26, 0.02, 0, 0.27, 0, 0x6b3b22, 24); mb.torus(0.15, 0.045, 0.31, 0.02, 0, 0xf4efe6, 0, 0, 0, 16); for (const [x, z] of [[-0.08, 0.04], [0.07, -0.05], [0.02, 0.09]]) mb.box(0.08, 0.06, 0.08, x, 0.31, z, 0xfffaf2, 0.3, 0.5, 0); mb.cyl(0.305, 0.305, 0.07, 0, -0.2, 0, 0xc8403c, 24); const g = mb.build(kit); const h = heartAt(mb, kit, 0.15, 0, -0.14, 0.29); h.scale.z = 0.35; g.add(h); return g; },
  cup(kit, c) { const mb = new MB(); const G = 0xf0c54a; mb.cyl(0.3, 0.14, 0.42, 0, 0.12, 0, G, 24, 0, 0, 0, glowO(0x553300, 0.4)); mb.cyl(0.05, 0.05, 0.18, 0, -0.18, 0, G, 10); mb.cyl(0.2, 0.22, 0.08, 0, -0.3, 0, G, 20); for (const s of [-1, 1]) mb.torus(0.12, 0.03, s * 0.31, 0.14, 0, G, 0, 0, 0, 14); const g = mb.build(kit); g.add(heartAt(mb, kit, 0.2, 0, 0.03, 0.24)); return g; },
  heart_balloon(kit, c) { const g = grp(heartAt(null, kit, 0.62, 0, -0.02, 0, HEART_C, glowO(0xff3355, 0.25))); const mb = new MB(); for (const [x, z] of [[-0.1, -0.1], [0.1, -0.1], [-0.1, 0.1], [0.1, 0.1]]) mb.cyl(0.008, 0.008, 0.3, x, -0.17, z, 0x5a4632, 4); mb.box(0.26, 0.2, 0.26, 0, -0.42, 0, 0xb08a52); mb.box(0.28, 0.04, 0.28, 0, -0.32, 0, 0x7a5a32); g.add(mb.build(kit)); g.position.y = 0.05; return g; },
  loop_cross(kit, c) { const mb = new MB(); const G = 0xf0c54a, o = glowO(0x553300, 0.5); mb.torus(0.17, 0.06, 0, 0.25, 0, G, 0, 0, 0, 22, o); mb.box(0.12, 0.55, 0.1, 0, -0.17, 0, G, 0, 0, 0, o); mb.box(0.52, 0.11, 0.1, 0, 0.03, 0, G, 0, 0, 0, o); mb.ball(0.06, 0, 0.03, 0.06, 0xd23c4a, 10); return mb.build(kit); },
  amber(kit, c) { const h = heartAt(null, kit, 0.6, 0, -0.3, 0, 0xf2a43a, { emissive: 0xc25a10, emissiveIntensity: 0.45, transparent: true, opacity: 0.88 }); const mb = new MB(); mb.box(0.08, 0.03, 0.03, 0.02, 0.0, 0.0, 0x3a2a1a, 0, 0, 0.6); mb.ball(0.035, -0.04, 0.02, 0, 0x3a2a1a, 8); return grp(h, mb.build(kit)); },
  locket(kit, c) { const S = 0xd8dde6; const h = heartAt(null, kit, 0.42, 0, -0.32, 0, S, { emissive: 0x8a2030, emissiveIntensity: 0.3 }); h.scale.z = 0.55; const mb = new MB(); mb.torus(0.06, 0.018, 0, 0.14, 0, S, 0, 0, 0, 12); mb.torus(0.28, 0.012, 0, 0.42, 0, 0xc9ced8, Math.PI / 2 - 0.25, 0, 0, 32); mb.ball(0.04, 0, -0.08, 0.12, 0xff5d73, 10, 1, 1, 0.6, glowO(0xff3355, 0.6)); return grp(h, mb.build(kit)); },
  canteen(kit, c) { const mb = new MB(); mb.cyl(0.32, 0.32, 0.2, 0, 0, 0, 0x8a9aa0, 26, Math.PI / 2); mb.cyl(0.34, 0.34, 0.12, 0, 0, 0, 0x7a5a3a, 26, Math.PI / 2); mb.cyl(0.07, 0.08, 0.12, 0, 0.36, 0, 0x5a6266, 10); mb.cyl(0.09, 0.09, 0.05, 0, 0.43, 0, 0x3a2e26, 10); mb.torus(0.42, 0.025, 0, 0.02, 0, 0x6a4a2a, 0, 0, 0, 30, undefined, Math.PI * 1.15); const g = mb.build(kit); g.add(heartAt(mb, kit, 0.16, 0, -0.08, 0.11)); return g; },
  hotdog(kit, c) { const mb = new MB(); mb.cyl(0.13, 0.13, 0.9, 0, 0, 0, 0xc0563a, 14, 0, 0, Math.PI / 2); for (const s of [-1, 1]) mb.ball(0.13, s * 0.45, 0, 0, 0xc0563a, 10); for (const s of [-1, 1]) mb.box(0.78, 0.2, 0.14, 0, -0.06, s * 0.12, 0xe8b26a, 0, 0, 0); mb.box(0.8, 0.1, 0.26, 0, -0.16, 0, 0xd9a05a); for (let i = 0; i < 6; i++) mb.box(0.12, 0.025, 0.04, -0.3 + i * 0.12, 0.13, (i % 2 ? 1 : -1) * 0.03, 0xf2c81c, 0, i % 2 ? 0.7 : -0.7, 0); const g = mb.build(kit); g.add(at(heartAt(mb, kit, 0.2, 0, 0, 0), 0, 0.17, 0)); return g; },
  clam(kit, c) { const mb = new MB(); mb.ball(0.38, 0, -0.08, 0, 0xf2d6c8, 18, 1, 0.32, 0.85); const top = new MB(); top.ball(0.38, 0, 0, 0, 0xf6e2d6, 18, 1, 0.32, 0.85); const t = top.build(kit); t.position.z = 0.3; const hinge = grp(t); hinge.position.set(0, -0.04, -0.3); hinge.rotation.x = -0.75; const g = grp(mb.build(kit), hinge); g.add(at(kit.mesh(new THREE.SphereGeometry(0.14, 18, 12), 0xffa3b8, { emissive: 0xff5d73, emissiveIntensity: 0.5 }), 0, 0.06, 0.05)); return g; },
  battery(kit, c) { const mb = new MB(); mb.cyl(0.24, 0.24, 0.62, 0, -0.04, 0, 0x2f3540, 22); mb.cyl(0.245, 0.245, 0.2, 0, 0.16, 0, 0xff5d73, 22, 0, 0, 0, glowO(0xff3355, 0.3)); mb.cyl(0.09, 0.09, 0.08, 0, 0.31, 0, 0xc8d0da, 12); mb.cyl(0.25, 0.25, 0.03, 0, -0.35, 0, 0xc8d0da, 22); const g = mb.build(kit); g.add(heartAt(mb, kit, 0.2, 0, -0.22, 0.22, 0xffe066, glowO(0xffc61a, 0.6))); return g; },
  card(kit, c) { const mb = new MB(); mb.box(0.62, 0.4, 0.035, 0, 0, 0, lighten(c, 0.55)); mb.box(0.62, 0.1, 0.04, 0, 0.11, 0, c, 0, 0, 0, glowO(c, 0.35)); mb.box(0.13, 0.1, 0.045, -0.19, -0.05, 0, 0xe8c25a); for (let i = 0; i < 3; i++) mb.box(0.26, 0.025, 0.045, 0.1, -0.03 - i * 0.05, 0, 0x5a6270); mb.box(0.06, 0.06, 0.045, 0.24, 0.16, 0, 0xffffff); const g = mb.build(kit); g.scale.setScalar(1.35); return g; },
  ticket(kit, c) { const mb = new MB(); const P = lighten(c, 0.4); mb.box(0.68, 0.32, 0.025, 0, 0, 0, P); for (let i = 0; i < 6; i++) mb.box(0.012, 0.03, 0.03, 0.17, -0.13 + i * 0.052, 0, darken(c, 0.7)); mb.box(0.3, 0.05, 0.03, -0.08, 0.06, 0, darken(c, 0.6)); mb.box(0.22, 0.04, 0.03, -0.1, -0.04, 0, darken(c, 0.6)); mb.cyl(0.07, 0.07, 0.03, 0.26, 0, 0, c, 14, Math.PI / 2, 0, 0, glowO(c, 0.5)); return mb.build(kit); },
  wristband(kit, c) { const mb = new MB(); for (let i = 0; i < 8; i++) mb.add(new THREE.TorusGeometry(0.26, 0.045, 6, 5, TAU / 8).rotateZ((i * TAU) / 8).rotateX(Math.PI / 2 - 0.35), i % 2 ? 0xffffff : c, i % 2 ? undefined : glowO(c, 0.3)); mb.box(0.16, 0.09, 0.05, 0, -0.09, 0.25, 0xffe066, -0.35, 0, 0); return mb.build(kit); },
  scroll(kit, c) { const mb = new MB(); mb.cyl(0.13, 0.13, 0.62, 0, 0, 0, 0xf3e6c4, 18, 0, 0, Math.PI / 2); for (const s of [-1, 1]) mb.cyl(0.05, 0.05, 0.1, s * 0.36, 0, 0, 0x8a5a2a, 10, 0, 0, Math.PI / 2); mb.torus(0.135, 0.025, 0, 0, 0, c, 0, Math.PI / 2, 0, 18); mb.cyl(0.09, 0.09, 0.04, 0, -0.02, 0.15, 0xc8403c, 16, Math.PI / 2); mb.box(0.05, 0.22, 0.02, 0.04, -0.2, 0.13, c, 0, 0, -0.3); mb.box(0.05, 0.22, 0.02, -0.04, -0.2, 0.13, c, 0, 0, 0.3); return mb.build(kit); },
  compass(kit, c) { const mb = new MB(); const B = 0xc89a3a; mb.cyl(0.3, 0.3, 0.1, 0, 0, 0, B, 28, Math.PI / 2, 0, 0, glowO(0x553300, 0.3)); mb.cyl(0.25, 0.25, 0.11, 0, 0, 0.005, 0xf6eedc, 28, Math.PI / 2); mb.torus(0.07, 0.025, 0, 0.36, 0, B, 0, 0, 0, 12); mb.cone(0.05, 0.22, 0, 0.1, 0.07, 0xd23c4a, 4, 0, 0, 0); mb.cone(0.05, 0.22, 0, -0.1, 0.07, 0x5a6270, 4, Math.PI, 0, 0); mb.ball(0.03, 0, 0, 0.08, B, 8); mb.torus(0.36, 0.02, 0, 0, 0, lighten(c, 0.3), Math.PI / 2, 0, 0, 30, glowO(c, 0.6)); return mb.build(kit); },
  whisk(kit, c) { const mb = new MB(); const G = 0xf0c54a, o = glowO(0x553300, 0.45); mb.cyl(0.05, 0.06, 0.4, 0, -0.32, 0, G, 10, 0, 0, 0, o); for (let i = 0; i < 4; i++) { const t = new THREE.TorusGeometry(0.17, 0.014, 6, 20); t.scale(1, 1.9, 1); t.rotateY((i * Math.PI) / 4); t.translate(0, 0.17, 0); mb.add(t, G, o); } return mb.build(kit); },
  mitt(kit, c) { const mb = new MB(); mb.ball(0.27, 0, 0.04, 0, 0xd8503c, 16, 1, 1.25, 0.55); mb.ball(0.11, 0.24, 0.06, 0, 0xd8503c, 12, 1, 1.5, 0.6); mb.cyl(0.25, 0.25, 0.14, 0, -0.32, 0, 0xf4efe6, 16, 0, 0, 0, undefined); mb.torus(0.05, 0.015, 0, -0.42, 0, 0xf4efe6, 0, 0, 0, 10); for (let i = 0; i < 3; i++) mb.box(0.36, 0.03, 0.155, 0, -0.08 + i * 0.12, 0, 0xffe066); return mb.build(kit); },
  cartouche(kit, c) { const G = 0xf0c54a; const plate = kit.mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.06, 28).rotateX(Math.PI / 2).scale(1, 1.7, 1), G, glowO(0x553300, 0.4)); const rim = kit.mesh(new THREE.TorusGeometry(0.22, 0.025, 6, 28).scale(1, 1.7, 1), 0xb08a2a); rim.position.z = 0.03; const mb = new MB(); mb.box(0.36, 0.05, 0.06, 0, -0.4, 0, 0xb08a2a); mb.ball(0.06, 0, 0.2, 0.04, 0xe86a1a, 10, 1, 1, 0.5, glowO(0xffa020, 0.7)); for (let i = 0; i < 3; i++) mb.box(0.14 - i * 0.02, 0.03, 0.02, 0, 0.02 - i * 0.09, 0.04, 0x8a5a1a); return grp(plate, rim, mb.build(kit)); },
  lens(kit, c) { const mb = new MB(); const B = 0xc89a3a; mb.torus(0.24, 0.04, 0, 0.1, 0, B, 0, 0, 0, 28, glowO(0x553300, 0.3)); mb.cyl(0.04, 0.05, 0.36, 0, -0.32, 0, 0x6a4a2a, 10); mb.cyl(0.06, 0.06, 0.06, 0, -0.13, 0, B, 10); const g = mb.build(kit); g.add(at(kit.mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.03, 28).rotateX(Math.PI / 2), lighten(c, 0.5), { emissive: c, emissiveIntensity: 0.6, transparent: true, opacity: 0.55 }), 0, 0.1, 0)); return g; },
  sunstone(kit, c) { const mb = new MB(); mb.cyl(0.32, 0.32, 0.12, 0, 0, 0, 0xb8a888, 9, Math.PI / 2); mb.cyl(0.13, 0.13, 0.13, 0, 0, 0.01, 0xffb020, 16, Math.PI / 2, 0, 0, glowO(0xff9a20, 0.9)); for (let i = 0; i < 8; i++) { const a = (i * TAU) / 8; mb.box(0.04, 0.1, 0.13, Math.cos(a) * 0.21, Math.sin(a) * 0.21, 0.01, 0xffb020, 0, 0, a - Math.PI / 2, glowO(0xff9a20, 0.9)); } return mb.build(kit); },
  bone_folder(kit, c) { const mb = new MB(); mb.box(0.12, 0.72, 0.03, 0, 0, 0, 0xf1ead8); mb.cyl(0.06, 0.06, 0.03, 0, 0.36, 0, 0xf1ead8, 14, Math.PI / 2); mb.cone(0.06, 0.12, 0, -0.42, 0, 0xf1ead8, 8, Math.PI, 0, 0); mb.box(0.13, 0.05, 0.035, 0, 0.18, 0, c, 0, 0, 0, glowO(c, 0.3)); return mb.build(kit); },
  wax_seal(kit, c) { const mb = new MB(); mb.cyl(0.26, 0.27, 0.07, 0, 0, 0, 0xb02a34, 11, Math.PI / 2, 0, 0, glowO(0x600010, 0.3)); mb.cyl(0.17, 0.17, 0.08, 0, 0, 0.01, 0xc8363f, 20, Math.PI / 2); mb.cone(0.08, 0.12, 0, 0.02, 0.05, 0xf0c54a, 5, Math.PI / 2, 0, 0); for (const s of [-1, 1]) mb.box(0.09, 0.32, 0.02, s * 0.08, -0.3, -0.02, 0xf0c54a, 0, 0, s * 0.25); return mb.build(kit); },
  chest(kit, c) { const mb = new MB(); const W = 0x8a5a2a, G = 0xf0c54a; mb.box(0.7, 0.36, 0.46, 0, -0.12, 0, W); mb.cyl(0.23, 0.23, 0.7, 0, 0.06, 0, darken(W, 0.85), 16, 0, 0, Math.PI / 2, undefined); for (const x of [-0.25, 0.25]) mb.box(0.07, 0.62, 0.48, x, -0.04, 0, G); mb.box(0.12, 0.14, 0.05, 0, -0.02, 0.24, G, 0, 0, 0, glowO(0x553300, 0.6)); const g = mb.build(kit); const k = new MB(); k.torus(0.07, 0.02, 0.0, 0.42, 0, c, 0, 0, 0, 14, glowO(c, 0.6)); k.box(0.03, 0.16, 0.03, 0, 0.27, 0, c, 0, 0, 0, glowO(c, 0.6)); g.add(k.build(kit)); return g; },
  black_box(kit, c) { const mb = new MB(); mb.box(0.56, 0.4, 0.4, 0, 0, 0, 0xff7a1a, 0, 0, 0, glowO(0xa03a00, 0.3)); mb.stripes(0.58, 0.08, 0.42, 0, 0.12, 0, 6, 0xffffff, 0xff7a1a); mb.box(0.3, 0.05, 0.08, 0, 0.26, 0, 0x2a2a30); for (const s of [-1, 1]) mb.box(0.04, 0.08, 0.08, s * 0.15, 0.22, 0, 0x2a2a30); return mb.build(kit); },
  cassette(kit, c) { const mb = new MB(); mb.box(0.66, 0.42, 0.07, 0, 0, 0, 0x2a2a34); mb.box(0.54, 0.2, 0.075, 0, 0.07, 0, lighten(c, 0.3), 0, 0, 0, glowO(c, 0.35)); for (const s of [-1, 1]) { mb.cyl(0.06, 0.06, 0.08, s * 0.13, 0.07, 0, 0xffffff, 12, Math.PI / 2); mb.cyl(0.03, 0.03, 0.085, s * 0.13, 0.07, 0, 0x2a2a34, 8, Math.PI / 2); } mb.box(0.36, 0.1, 0.08, 0, -0.15, 0, 0x4a4a56); return mb.build(kit); },
  wind_key(kit, c) { const mb = new MB(); const G = 0xf0c54a, o = glowO(0x553300, 0.5); for (const s of [-1, 1]) { mb.torus(0.17, 0.05, s * 0.2, 0.3, 0, G, 0, 0, 0, 18, o); mb.cyl(0.13, 0.13, 0.06, s * 0.2, 0.3, 0, lighten(G, 0.3), 16, Math.PI / 2); } mb.cyl(0.06, 0.06, 0.12, 0, 0.3, 0, G, 10, 0, 0, Math.PI / 2, o); mb.cyl(0.045, 0.045, 0.7, 0, -0.08, 0, G, 10, 0, 0, 0, o); mb.box(0.16, 0.06, 0.06, 0.06, -0.4, 0, G); return mb.build(kit); },
  medal(kit, c) { const mb = new MB(); mb.box(0.14, 0.34, 0.025, -0.05, 0.25, 0, 0x3a6ad8, 0, 0, 0.25); mb.box(0.14, 0.34, 0.025, 0.05, 0.25, -0.01, 0xd23c4a, 0, 0, -0.25); mb.cyl(0.22, 0.22, 0.05, 0, -0.1, 0, c, 24, Math.PI / 2, 0, 0, glowO(c, 0.45)); mb.cyl(0.16, 0.16, 0.055, 0, -0.1, 0, lighten(c, 0.35), 5, Math.PI / 2); return mb.build(kit); },
  pearl(kit, c) { const g = grp(kit.mesh(new THREE.SphereGeometry(0.26, 24, 16), 0xf4f0fa, { emissive: c, emissiveIntensity: 0.35, roughness: 0.15, metalness: 0.2 })); const mb = new MB(); mb.torus(0.34, 0.02, 0, 0, 0, lighten(c, 0.4), Math.PI / 2, 0, 0, 30, glowO(c, 0.8)); g.add(mb.build(kit)); return g; },
  crane(kit, c) { const mb = new MB(); const P = 0xf6f2ea; mb.cone(0.2, 0.55, 0, 0, 0, P, 4, 0, Math.PI / 4, Math.PI / 2); for (const s of [-1, 1]) mb.cone(0.14, 0.5, 0, 0.05, s * 0.22, lighten(c, 0.5), 3, s * Math.PI / 2 - s * 0.5, 0, 0); mb.cone(0.04, 0.42, -0.36, 0.18, 0, P, 4, 0, 0, 0.9); mb.cone(0.04, 0.36, 0.34, 0.16, 0, P, 4, 0, 0, -0.9); mb.cone(0.035, 0.12, -0.52, 0.31, 0, c, 4, 0, 0, Math.PI / 2); const g = mb.build(kit); g.scale.setScalar(1.6); return g; },
};
// shrine bases: { obj, top, w, d } (obj stands on y 0, top = where the ability orb floats above, footprint w x d)
export const SHRINE_BASES = {
  trunk(kit, c, st) { const mb = new MB(); mb.box(1.5, 0.75, 0.9, 0, 0.375, 0, c); mb.cyl(0.45, 0.45, 1.5, 0, 0.75, 0, darken(c, 0.85), 18, 0, 0, Math.PI / 2, undefined); for (const x of [-0.5, 0.5]) mb.box(0.12, 1.25, 0.94, x, 0.62, 0, 0x8a5a2a); for (const x of [-0.72, 0.72]) for (const z of [-0.43, 0.43]) mb.box(0.1, 0.12, 0.1, x, 0.06, z, 0xf0c54a); mb.box(0.2, 0.22, 0.06, 0, 0.72, 0.46, 0xf0c54a, 0, 0, 0, glowO(0x553300, 0.5)); for (let i = 0; i < 6; i++) mb.ball(0.04, -0.6 + i * 0.24, 0.42, 0.455, 0xffe066, 6, 1, 1, 0.4, glowO(0xffc61a, 0.6)); return { obj: mb.build(kit), top: 1.2, w: 1.5, d: 0.9 }; },
  locker(kit, c, st) { const mb = new MB(); const M = lighten(c, 0.25); mb.box(1.0, 1.3, 0.7, 0, 0.65, 0, M); mb.box(0.9, 1.18, 0.04, 0, 0.66, 0.36, darken(M, 0.88)); for (let i = 0; i < 4; i++) mb.box(0.5, 0.035, 0.05, 0, 1.12 - i * 0.07, 0.38, darken(M, 0.6)); mb.box(0.06, 0.2, 0.06, 0.33, 0.66, 0.39, 0xc8d0da); mb.box(0.2, 0.08, 0.05, -0.2, 0.86, 0.39, 0xffffff); mb.box(1.06, 0.08, 0.76, 0, 1.3, 0, darken(M, 0.75)); return { obj: mb.build(kit), top: 1.35, w: 1.0, d: 0.7 }; },
  pod(kit, c, st) { const mb = new MB(); mb.cyl(0.95, 1.05, 0.35, 0, 0.175, 0, 0x5a6478, 28); mb.cyl(0.78, 0.78, 0.06, 0, 0.38, 0, c, 28, 0, 0, 0, glowO(c, 0.8)); for (let i = 0; i < 3; i++) { const a = (i * TAU) / 3; mb.box(0.12, 1.5, 0.12, Math.cos(a) * 0.82, 1.05, Math.sin(a) * 0.82, 0xc8d0da, 0, -a, Math.cos(a) * -0.08); } mb.torus(0.82, 0.06, 0, 1.8, 0, 0x8a94a8, Math.PI / 2, 0, 0, 30); const g = mb.build(kit); g.add(at(kit.mesh(new THREE.CylinderGeometry(0.8, 0.8, 1.4, 28, 1, true), lighten(c, 0.5), { transparent: true, opacity: 0.18, side: THREE.DoubleSide, emissive: c, emissiveIntensity: 0.2 }), 0, 1.1, 0)); return { obj: g, top: 0.85, w: 2.0, d: 2.0, open: true, rim: 0.4 }; },
  rack(kit, c, st) { const mb = new MB(); const W = 0x6a4a2a; for (const s of [-1, 1]) { mb.cyl(0.06, 0.07, 1.7, s * 0.6, 0.85, 0, W, 8); mb.box(0.5, 0.06, 0.12, s * 0.6, 0.03, 0, W); } mb.cyl(0.04, 0.04, 1.3, 0, 1.6, 0, W, 8, 0, 0, Math.PI / 2); mb.box(0.62, 0.07, 0.08, 0, 1.5, 0, 0x3a3a40); mb.box(0.56, 0.95, 0.16, 0, 1.0, 0, c); for (const s of [-1, 1]) mb.box(0.16, 0.7, 0.14, s * 0.36, 1.1, 0, darken(c, 0.85), 0, 0, s * 0.12); mb.box(0.1, 0.1, 0.17, 0, 1.3, 0.01, 0xf0c54a); return { obj: mb.build(kit), top: 1.75, w: 1.4, d: 0.5, open: true }; },
  stand(kit, c, st) { const mb = new MB(); const W = 0x6a4a2a; mb.cyl(0.42, 0.48, 0.1, 0, 0.05, 0, W, 18); mb.cyl(0.05, 0.05, 1.5, 0, 0.8, 0, W, 8); mb.box(0.7, 0.06, 0.08, 0, 1.45, 0, W); mb.ball(0.38, 0, 1.15, 0, c, 16, 1, 0.9, 0.62); mb.box(0.6, 0.5, 0.42, 0, 1.0, 0, c); for (const s of [-1, 1]) mb.ball(0.15, s * 0.36, 1.35, 0, lighten(c, 0.2), 10); mb.box(0.62, 0.08, 0.44, 0, 0.8, 0, darken(c, 0.6)); return { obj: mb.build(kit), top: 1.8, w: 1.0, d: 0.9, open: true }; },
  desk(kit, c, st) { const mb = new MB(); const W = 0x7a5232; mb.box(1.5, 0.1, 0.8, 0, 0.85, 0, W); for (const s of [-1, 1]) mb.box(0.42, 0.8, 0.74, s * 0.52, 0.4, 0, darken(W, 0.85)); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) mb.box(0.03, 0.03, 0.03, s * 0.52, 0.18 + i * 0.25, 0.38, 0xf0c54a); mb.box(0.5, 0.012, 0.36, -0.2, 0.91, 0.05, 0xf6eedc, 0, 0.2, 0); mb.cyl(0.07, 0.09, 0.16, 0.45, 0.98, 0, c, 10); mb.cyl(0.04, 0.04, 0.1, 0.45, 1.11, 0, 0x3a2a1a, 8); return { obj: mb.build(kit), top: 0.9, w: 1.5, d: 0.8 }; },
  perch(kit, c, st) { const mb = new MB(); const W = 0x4a3a2e; mb.cyl(0.4, 0.45, 0.12, 0, 0.06, 0, 0x5a5a62, 16); mb.cyl(0.06, 0.07, 1.4, 0, 0.75, 0, W, 8); mb.cyl(0.04, 0.04, 0.9, 0, 1.45, 0, W, 8, 0, 0, Math.PI / 2); mb.ball(0.16, 0.22, 1.62, 0, 0x22202a, 12, 1.4, 1, 1); mb.ball(0.1, 0.42, 1.74, 0, 0x22202a, 10); mb.cone(0.035, 0.12, 0.54, 1.73, 0, 0xc8a030, 6, 0, 0, -Math.PI / 2); mb.cone(0.08, 0.28, 0.0, 1.6, 0, 0x22202a, 4, 0, 0, Math.PI / 2 + 0.3); mb.ball(0.025, 0.47, 1.77, 0.06, c, 6, 1, 1, 1, glowO(c, 1.2)); return { obj: mb.build(kit), top: 1.95, w: 0.9, d: 0.9, open: true }; },
  terminal(kit, c, st) { const mb = new MB(); const M = 0x3a4252; mb.box(1.0, 1.0, 0.7, 0, 0.5, 0, M); mb.box(1.0, 0.55, 0.12, 0, 1.25, -0.2, M, -0.35, 0, 0); mb.box(0.86, 0.42, 0.13, 0, 1.25, -0.19, c, -0.35, 0, 0, glowO(c, 0.9)); mb.box(0.8, 0.06, 0.4, 0, 1.02, 0.08, darken(M, 0.7), 0.15, 0, 0); for (let i = 0; i < 4; i++) mb.box(0.6, 0.03, 0.03, 0, 0.3 + i * 0.12, 0.36, c, 0, 0, 0, glowO(c, 0.5)); return { obj: mb.build(kit), top: 1.55, w: 1.0, d: 0.8 }; },
  lectern(kit, c, st) { const mb = new MB(); const W = 0x6a4a2a; mb.box(0.6, 0.08, 0.5, 0, 0.04, 0, W); mb.box(0.22, 0.95, 0.22, 0, 0.5, 0, W); mb.box(0.8, 0.07, 0.6, 0, 1.02, 0, W, -0.35, 0, 0); mb.box(0.62, 0.12, 0.42, 0, 1.1, 0.0, c, -0.35, 0, 0); mb.box(0.62, 0.03, 0.08, 0, 1.12, 0.22, 0xf0c54a, -0.35, 0, 0); return { obj: mb.build(kit), top: 1.25, w: 0.8, d: 0.7 }; },
  linen_chest(kit, c, st) { const mb = new MB(); const W = 0x5a4a3e; mb.box(1.4, 0.7, 0.8, 0, 0.35, 0, W); mb.box(1.46, 0.1, 0.86, 0, 0.73, 0, darken(W, 0.8)); for (const x of [-0.45, 0.45]) mb.box(0.08, 0.72, 0.82, x, 0.36, 0, 0x8a8a92); mb.ball(0.5, 0.1, 0.78, 0.1, 0xf2f0fa, 14, 1.3, 0.35, 0.8); mb.box(0.5, 0.45, 0.04, 0.25, 0.55, 0.43, 0xf2f0fa, 0, 0, 0.12); return { obj: mb.build(kit), top: 1.0, w: 1.4, d: 0.8 }; },
  cake_stand(kit, c, st) { const mb = new MB(); mb.cyl(0.35, 0.45, 0.08, 0, 0.04, 0, 0xf6f2ea, 22); mb.cyl(0.07, 0.1, 0.7, 0, 0.42, 0, 0xf6f2ea, 12); mb.cyl(0.85, 0.75, 0.08, 0, 0.8, 0, 0xf6f2ea, 30); for (let i = 0; i < 16; i++) { const a = (i * TAU) / 16; mb.ball(0.06, Math.cos(a) * 0.84, 0.82, Math.sin(a) * 0.84, 0xf6f2ea, 6); } const g = mb.build(kit); for (let i = 0; i < 3; i++) g.add(at(kit.mesh(new THREE.CylinderGeometry(0.55 - i * 0.12, 0.62 - i * 0.12, 0.22, 24), c, { emissive: c, emissiveIntensity: 0.3, transparent: true, opacity: 0.82 }), 0, 0.95 + i * 0.22, 0)); return { obj: g, top: 1.75, w: 1.7, d: 1.7 }; },
  doily(kit, c, st) { const mb = new MB(); const W = 0x7a5232; mb.cyl(0.6, 0.6, 0.06, 0, 0.8, 0, W, 24); mb.cyl(0.08, 0.1, 0.78, 0, 0.39, 0, W, 10); mb.cyl(0.45, 0.5, 0.06, 0, 0.03, 0, W, 20); mb.cyl(0.52, 0.52, 0.01, 0, 0.835, 0, 0xffffff, 12); mb.cyl(0.13, 0.15, 0.5, 0, 1.09, 0, 0xd8301c, 16, 0, 0, 0, glowO(0xa01000, 0.3)); mb.cyl(0.05, 0.12, 0.16, 0, 1.42, 0, 0xd8301c, 12); mb.cyl(0.055, 0.055, 0.08, 0, 1.54, 0, 0x2a8a3a, 10); mb.box(0.2, 0.16, 0.01, 0, 1.1, 0.145, 0xfff2c8); return { obj: mb.build(kit), top: 1.85, w: 1.2, d: 1.2 }; },
};
// collision of each base (what you stand on / bump into): [w, h, d] box, or [0, h, 0, r] cylinder (open frames: just the post)
const BASE_SOLID = { trunk: [1.5, 1.2, 0.9], locker: [1.0, 1.35, 0.7], pod: [0, 0.4, 0, 1.0], rack: [1.3, 1.7, 0.2], stand: [0, 1.5, 0, 0.22], desk: [1.5, 0.9, 0.8], perch: [0, 1.45, 0, 0.12],
  terminal: [1.0, 1.0, 0.75], lectern: [0.6, 1.15, 0.5], linen_chest: [1.4, 0.8, 0.8], cake_stand: [0, 0.84, 0, 0.85], doily: [0, 0.84, 0, 0.6] };
// dress a built pickup root (refs.float / refs.spin) with a look and / or a base
function dressPickup(root, kit, spec, col, st) {
  const refs = root.userData.refs || {}; const f = refs.float, spin = refs.spin;
  const L = spec.look && PICKUP_LOOKS[spec.look]; const Bs = spec.base && SHRINE_BASES[spec.base];
  if (L && f && spin) { for (const c of [...f.children]) if (c !== spin) f.remove(c); spin.clear(); const m = L(kit, col); m.name = 'look'; spin.add(m); }
  if (Bs && f) { const b = Bs(kit, col, st); b.obj.name = 'base'; const old = root.children.find((c) => c !== f); if (old) root.remove(old); root.add(b.obj); f.position.y = b.top + 0.75; root.userData.baseTop = b.top; }
  return root;
}
const PICK_COMMON = {
  pickupReach:N('Extra reach (m)',0,0,5,.1,'Extra collection distance beyond this reward.'),
  motionSpeed:N('Hover and spin ×',1,0,3,.1,'Zero keeps the reward still.'),
  persist: B('Remember forever', true, 'Collected once per save (or per session outside a game)'), name: NAME_T };
const PICKUP_DEFS = [
  MV({ scaleMode:'uniform', scaleLimits:[.5,3], id: 'mv_ability_shrine', label: 'Ability Shrine', category: 'items', size: [2.4, 2.4, 2.4], tags: ['ability', 'pickup', 'upgrade', 'powerup', 'move'],
    description: 'A shrine holding an ability (Cloudstep Boots, Comet Dash, Anvil Drop, Tidefins, Snaplash...). Touch it: the hero learns it for good, sees how to use it, and every gate that needs it opens',
    props: { ability: S('Ability', ABILITY_OPTIONS, 'double_jump', 'What the hero learns. Franchise abilities show up here too'), style: S('Style', STYLE_OPTIONS, 'classic', STYLE_TIP), ...PICK_COMMON },
    buildMesh: shrineMesh, colliders: () => [cyl(1.0, 0.8, [0, 0, 0])], emits: ['abilityGained'] }),
  MV({ scaleMode:'uniform', scaleLimits:[.5,3], id: 'mv_key_item', label: 'Key Item', category: 'items', size: [1.3, 2, 1.3], tags: ['key', 'item', 'relic', 'pickup'],
    description: 'A key item for item: gates (Brass Key, Moon Key, Ember Key, Root Key, Star Chart, or franchise keys). Key items are never used up: one opens every matching gate',
    props: { item: S('Item', KEY_OPTIONS, 'brass_key', 'Which key item'), ...PICK_COMMON }, buildMesh: keyMesh, colliders: () => [] }),
  MV({ scaleMode:'uniform', scaleLimits:[.5,3], id: 'mv_heart_vessel', label: 'Heart Vessel', category: 'items', size: [1.4, 2, 1.4], tags: ['heart', 'health', 'upgrade', 'container'],
    description: 'A heart in a glass bubble: +1 maximum heart for the rest of the game, and a full heal. Counted on the map and the item tracker',
    props: { ...PICK_COMMON }, buildMesh: heartMesh, colliders: () => [] }),
  MV({ scaleMode:'uniform', scaleLimits:[.5,3], id: 'mv_energy_cell', label: 'Energy Cell', category: 'items', size: [1.2, 2, 1.2], tags: ['energy', 'upgrade', 'battery', 'stamina'],
    description: '+1 energy for good. Energy pays for Comet Dashes and Snaplash zips in the air and refills on the ground: more cells, longer chains',
    props: { ...PICK_COMMON }, buildMesh: cellMesh, colliders: () => [] }),
  MV({ scaleMode:'uniform', scaleLimits:[.5,3], id: 'mv_shard', label: 'Area Shard', category: 'items', size: [0.8, 1.5, 0.8], tags: ['collectible', 'shard', 'gem', 'secret', 'completion'],
    description: 'An area collectible. The map counts shards per area for the completion %, and shards:<area>:<n> gates open when you have enough',
    props: { area: T('Area', '', 'Which area it counts for (empty = the room\'s area)'), ...PICK_COMMON }, buildMesh: shardMesh, colliders: () => [] }),
];

// ---- gates
const LOOKS = ['door', 'barrier', 'portcullis', 'seal'];
function blockerMesh(kit, look, w, h, need, st) {
  const col = needColor(need); const g = kit.group(); g.name = 'door';
  const er = clamp(Math.min(w, h) * 0.22, 0.35, 1.4);
  if (look === 'barrier') {
    const field = kit.mesh(new THREE.PlaneGeometry(w, h).translate(0, h / 2, 0), col, { emissive: col, emissiveIntensity: 0.9, transparent: true, opacity: 0.42, side: THREE.DoubleSide }); field.name = 'field'; g.add(field);
    for (let y = 0.4; y < h; y += 0.55) g.add(at(kit.mesh(new THREE.BoxGeometry(w, 0.05, 0.05), lighten(col, 0.5), glowO(col, 1.2)), 0, y, 0));
    g.add(at(emblem(kit, need, er), 0, h * 0.55, 0));
  } else if (look === 'portcullis') {
    const mb = new MB(); const n = Math.max(3, Math.round(w / 0.42));
    for (let i = 0; i < n; i++) { const x = -w / 2 + (i + 0.5) * (w / n); mb.cyl(0.07, 0.07, h, x, h / 2, 0, darken(st.trim, 0.9), 8); mb.cone(0.11, 0.28, x, 0.0, 0, darken(st.trim, 0.9), 8, Math.PI); }
    for (let y = 0.55; y < h; y += 0.95) mb.box(w, 0.1, 0.12, 0, y, 0, st.trim);
    mb.box(er * 2.6, er * 2.6, 0.12, 0, h * 0.55, 0, darken(col, 0.6));
    g.add(mb.build(kit)); g.add(at(emblem(kit, need, er), 0, h * 0.55, 0.07));
  } else if (look === 'seal') {
    const R = Math.min(w, h) * 0.48; const mb = new MB();
    mb.cyl(R, R, 0.5, 0, R, 0, st.frame, 32, Math.PI / 2); mb.torus(R * 0.92, 0.07, 0, R, 0.26, col, 0, 0, 0, 40, glowO(col, 0.8)); mb.torus(R * 0.92, 0.07, 0, R, -0.26, col, 0, 0, 0, 40, glowO(col, 0.8));
    for (let i = 0; i < 8; i++) { const a = i * TAU / 8; mb.box(0.12, R * 0.22, 0.54, Math.cos(a) * R * 0.75, R + Math.sin(a) * R * 0.75, 0, darken(st.frame, 0.7), 0, 0, a + Math.PI / 2); }
    g.add(mb.build(kit)); const e = at(emblem(kit, need, R * 0.5), 0, R, 0); e.scale.z = 1; e.children.forEach((c) => { if (c.position.z > 0) c.position.z = 0.27; else if (c.position.z < 0) c.position.z = -0.27; }); g.add(e);
  } else { // door: a solid slab with glowing bands in the need colour
    const mb = new MB(); mb.box(w, h, 0.34, 0, h / 2, 0, lighten(st.trim, 0.12));
    for (const y of [0.35, h - 0.35]) mb.box(w + 0.02, 0.16, 0.38, 0, y, 0, col, 0, 0, 0, glowO(col, 0.7));
    for (const x of [-w / 2 + 0.25, w / 2 - 0.25]) mb.box(0.12, h - 0.9, 0.38, x, h / 2, 0, darken(st.trim, 0.7));
    g.add(mb.build(kit)); const e = at(emblem(kit, need, er), 0, h * 0.55, 0); e.children.forEach((c) => { if (c.position.z > 0) c.position.z = 0.18; else if (c.position.z < 0) c.position.z = -0.18; }); g.add(e);
  }
  return g;
}
function gateMesh(part, kit) {
  const w = clamp(num(part, 'width', 3), 1.5, 14), h = clamp(num(part, 'height', 3.6), 2, 12); const st = gateStyle(str(part, 'style', 'classic'));
  const look = str(part, 'look', 'door', LOOKS), need = str(part, 'need', 'ability:double_jump');
  const frame = gateFrame(kit, st, w, h); const door = blockerMesh(kit, look, w, h, need, st);
  if(['text','none'].includes(part.props?.hintStyle))door.traverse(n=>{if(n.name==='emblem')n.visible=false});
  const root = grp(frame, door); root.userData.refs = { door, frame }; return root;
}
const GATE_SIZE = (part) => [clamp(num(part, 'width', 3), 1.5, 14), clamp(num(part, 'height', 3.6), 2, 12)];
const sizeProps = (w = 3, h = 3.6) => ({ width: N('Width (m)', w, 1.5, 14, 0.5, 'Opening width'), height: N('Height (m)', h, 2, 12, 0.25, 'Opening height') });
// gate-type part def factory (used by the built-ins and by franchise mvGate)
function gateDef(o) {
  return MV({ category: 'logic', tags: ['gate', 'door', 'lock', 'ability gate', 'barrier'], emits: ['gateOpened'], ...o });
}
// crack floor
function crackMesh(part, kit) {
  const w = clamp(num(part, 'width', 4), 1, 16), d = clamp(num(part, 'depth', 4), 1, 16), st = gateStyle(str(part, 'style', 'classic')); const col = ABILITIES.ground_pound.color;
  const mb = new MB(); mb.box(w, 0.6, d, 0, 0.3, 0, st.frame);
  mb.box(w + 0.04, 0.12, 0.2, 0, 0.55, -d / 2 + 0.1, col, 0, 0, 0, glowO(col, 0.5)); mb.box(w + 0.04, 0.12, 0.2, 0, 0.55, d / 2 - 0.1, col, 0, 0, 0, glowO(col, 0.5));
  mb.box(0.2, 0.12, d, -w / 2 + 0.1, 0.55, 0, col, 0, 0, 0, glowO(col, 0.5)); mb.box(0.2, 0.12, d, w / 2 - 0.1, 0.55, 0, col, 0, 0, 0, glowO(col, 0.5));
  const slab=grp(mb.build(kit));slab.name='slab';
  const cue=str(part,'cracks','visible'),fine=cue==='subtle',r=Math.min(w,d);
  if(cue!=='none')for(const a of [.12,2.27,4.1]){
    const fault=fracture(kit,r*(fine?.31:.43),Math.min(.05,r*.012)*(fine?.45:1),darken(st.frame,fine?.22:.51),fine);
    fault.rotation.order='YXZ';fault.rotation.x=-Math.PI/2;fault.rotation.y=a;fault.position.y=.618;
    slab.add(fault);
  }
  const e = emblem(kit, 'ability:ground_pound', Math.min(w, d) * 0.18, { back: false }); e.rotation.x = -Math.PI / 2; e.position.y = 0.64; e.visible=part.props?.badge!==false;
  const root = grp(slab, e); root.userData.refs = { slab, emblem: e }; return root;
}
function panelMesh(part, kit) {
  const w = clamp(num(part, 'width', 3), 1, 14), h = clamp(num(part, 'height', 3.5), 1, 12); const col = ABILITIES.dash.color;
  const mb = new MB(); mb.box(w, h, 0.5, 0, h / 2, 0, col, 0, 0, 0, { emissive: col, emissiveIntensity: 0.35, transparent: true, opacity: 0.86 });
  mb.box(w + 0.1, 0.2, 0.6, 0, 0.1, 0, darken(col, 0.4)); mb.box(w + 0.1, 0.2, 0.6, 0, h - 0.1, 0, darken(col, 0.4)); mb.box(0.2, h, 0.6, -w / 2, h / 2, 0, darken(col, 0.4)); mb.box(0.2, h, 0.6, w / 2, h / 2, 0, darken(col, 0.4));
  for (let i = -2; i <= 2; i++) mb.box(0.08, h - 0.5, 0.54, i * w / 6, h / 2, 0, lighten(col, 0.4), 0, 0, 0.35);
  const g = mb.build(kit); g.name = 'slab';
  const e = at(emblem(kit, 'ability:dash', clamp(Math.min(w, h) * 0.22, 0.3, 1.2)), 0, h * 0.55, 0); e.children.forEach((c) => { if (c.position.z > 0) c.position.z = 0.27; else if (c.position.z < 0) c.position.z = -0.27; });
  const root = grp(g, e); root.userData.refs = { slab: g, emblem: e }; return root;
}
function veilMesh(part, kit) {
  const w = clamp(num(part, 'width', 3), 1, 14), h = clamp(num(part, 'height', 3.6), 2, 12); const col = ABILITIES.phase.color; const st = gateStyle(str(part, 'style', 'crystal'));
  const frame = gateFrame(kit, st, w, h, 0.6);
  const geo = new THREE.PlaneGeometry(w, h, 12, 6); const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setZ(i, Math.sin(pos.getX(i) * 2.2 + pos.getY(i)) * 0.08);
  geo.translate(0, h / 2, 0); geo.computeVertexNormals();
  const veil = kit.mesh(geo, col, { emissive: col, emissiveIntensity: 0.7, transparent: true, opacity: 0.5, side: THREE.DoubleSide }); veil.name = 'veil';
  const e = at(emblem(kit, 'ability:phase', clamp(Math.min(w, h) * 0.2, 0.3, 1.2)), 0, h * 0.55, 0);
  const door = grp(veil, e); door.name = 'door';
  const root = grp(frame, door); root.userData.refs = { door, veil }; return root;
}
// mini tunnel: a wall with a small arched hole at the floor (only a shrunk hero fits)
const HOLE_W = 0.9, HOLE_H = 0.8;
function tunnelMesh(part, kit) {
  const w = clamp(num(part, 'width', 4), 2, 16), h = clamp(num(part, 'height', 3), 1.5, 10), d = clamp(num(part, 'depth', 1.2), 0.4, 6); const st = gateStyle(str(part, 'style', 'classic'));
  const mb = new MB(); const sw = (w - HOLE_W) / 2;
  mb.box(sw, h, d, -(HOLE_W / 2 + sw / 2), h / 2, 0, st.frame); mb.box(sw, h, d, HOLE_W / 2 + sw / 2, h / 2, 0, st.frame);
  mb.box(HOLE_W, h - HOLE_H, d, 0, HOLE_H + (h - HOLE_H) / 2, 0, st.frame);
  mb.box(HOLE_W + 0.36, 0.16, d + 0.08, 0, HOLE_H + 0.08, 0, ABILITIES.shrink.color, 0, 0, 0, glowO(ABILITIES.shrink.color, 0.6));
  for (const s of [-1, 1]) mb.box(0.16, HOLE_H, d + 0.08, s * (HOLE_W / 2 + 0.08), HOLE_H / 2, 0, ABILITIES.shrink.color, 0, 0, 0, glowO(ABILITIES.shrink.color, 0.6));
  mb.box(w + 0.2, 0.2, d + 0.2, 0, h + 0.1, 0, st.trim);
  const e = at(emblem(kit, 'ability:shrink', clamp(Math.min(sw, h - HOLE_H) * 0.28, 0.25, 0.7)), 0, HOLE_H + Math.min(1.1, (h - HOLE_H) * 0.5), 0); e.children.forEach((c) => { if (c.position.z > 0) c.position.z = d / 2 + 0.02; else if (c.position.z < 0) c.position.z = -d / 2 - 0.02; });
  return grp(mb.build(kit), e);
}
const tunnelCols = (part) => { const w = clamp(num(part, 'width', 4), 2, 16), h = clamp(num(part, 'height', 3), 1.5, 10), d = clamp(num(part, 'depth', 1.2), 0.4, 6); const sw = (w - HOLE_W) / 2;
  return [box(sw, h, d, [-(HOLE_W / 2 + sw / 2), 0, 0]), box(sw, h, d, [HOLE_W / 2 + sw / 2, 0, 0]), box(HOLE_W, h - HOLE_H, d, [0, HOLE_H, 0])]; };
// undertow: deep churning water
function undertowMesh(part, kit) {
  const w = clamp(num(part, 'width', 6), 2, 40), dp = clamp(num(part, 'deep', 4), 1, 30), L = clamp(num(part, 'length', 8), 2, 60); const col = ABILITIES.swim.color;
  const body = kit.mesh(new THREE.BoxGeometry(w, dp, L).translate(0, dp / 2, 0), 0x1c4f9a, { transparent: true, opacity: 0.55, emissive: 0x0a2a66, emissiveIntensity: 0.4 });
  const sg = new THREE.PlaneGeometry(w, L, Math.max(2, Math.round(w)), Math.max(2, Math.round(L))); sg.rotateX(-Math.PI / 2); sg.translate(0, dp + 0.01, 0);
  const surf = kit.mesh(sg, 0x3a8cff, { transparent: true, opacity: 0.6, emissive: col, emissiveIntensity: 0.25 }); surf.name = 'surf';
  const g = grp(body, surf);
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const buoy = grp(kit.mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.5, 14).translate(0, 0.25, 0), 0xff5a3d), at(kit.mesh(new THREE.CylinderGeometry(0.29, 0.29, 0.14, 14), 0xffffff), 0, 0.28, 0), at(iconSprite('swim', col, 0.55), 0, 0.95, 0));
    g.add(at(buoy, sx * (w / 2 - 0.4), dp - 0.15, sz * (L / 2 - 0.4)));
  }
  // swirl marks: rings on the surface
  for (let i = 0; i < 3; i++) { const r = kit.mesh(new THREE.TorusGeometry(Math.min(w, L) * (0.12 + i * 0.07), 0.04, 6, 30), 0xbfe0ff, { transparent: true, opacity: 0.55 }); r.rotation.x = Math.PI / 2; r.position.set((i - 1) * w * 0.15, dp + 0.03, (1 - i) * L * 0.12); r.name = 'swirl'; g.add(r); }
  g.userData.refs = { surf }; return g;
}
function ledgeMesh(part, kit) {
  const w = clamp(num(part, 'width', 3), 0.5, 16), d = clamp(num(part, 'depth', 3), 0.5, 16); const col = ABILITIES.reveal.color;
  const slab = kit.mesh(new THREE.BoxGeometry(w, 0.5, d).translate(0, 0.25, 0), 0xfff2c0, { transparent: true, opacity: 0.45, emissive: col, emissiveIntensity: 0.45 }); slab.name = 'slab';
  const edge = boxWire(w, 0.5, d, col); edge.material.depthTest = true;
  const e = emblem(kit, 'ability:reveal', Math.min(w, d) * 0.2, { back: false }); e.rotation.x = -Math.PI / 2; e.position.y = 0.52;
  const root = grp(slab, edge, e); root.userData.refs = { slab, edge, emblem: e }; return root;
}
// secret wall: looks like terrain (soil style) with hairline cracks; breaks to a hit, or is fake
const SOIL_STYLES = ['stone', 'rock', 'moss', 'brick', 'castle', 'grass', 'sand', 'snow', 'dirt', 'wood', 'metal', 'crystal', 'jungle', 'sandstone', 'ice', 'lava'];
function secretMesh(part, kit) {
  const w = clamp(num(part, 'width', 3), 0.5, 20), h = clamp(num(part, 'height', 3), 0.5, 20), d = clamp(num(part, 'depth', 1), 0.3, 20); const style = str(part, 'look', 'stone', SOIL_STYLES);
  let wall; try { wall = kit.landBlock(w, h, d, style); } catch (e) { wall = kit.box(w, h, d, 0xa8a29a); }
  wall.name = 'wall';
  const cracks=kit.group();cracks.name='cracks';
  const hint=str(part,'cracks','visible'), subtle=hint==='subtle';
  if(hint!=='none')for(const side of [1,-1]){
    const radius=Math.min(w,h);
    const mark=fracture(kit,radius*(subtle?.23:.68),Math.min(.035,radius*.011)*(subtle?.46:1),subtle?0x73675b:0x423848,subtle);
    mark.position.set(side*w*.14,h*(subtle?.2:.12),side*(d/2+.012));
    if(side<0)mark.rotation.y=Math.PI;
    cracks.add(mark);
  }
  const glow = boxWire(w * 1.01, h * 1.01, d * 1.01, ABILITIES.reveal.color, -h * 0.005); glow.name = 'reveal'; glow.visible = false;
  const root = grp(wall, cracks, glow); root.userData.refs = { wall, cracks, reveal: glow }; return root;
}
function oneWayMesh(part, kit) {
  const w = clamp(num(part, 'width', 3), 1.5, 10), h = clamp(num(part, 'height', 3.6), 2, 10); const st = gateStyle(str(part, 'style', 'classic'));
  const frame = gateFrame(kit, st, w, h);
  const mb = new MB(); mb.box(w, h, 0.3, 0, h / 2, 0, lighten(st.trim, 0.18));
  mb.box(w * 0.5, 0.3, 0.36, -w * 0.05, h * 0.55, 0, 0x6fe0a0, 0, 0, 0, glowO(0x6fe0a0, 0.6)); mb.cone(0.45, 0.6, w * 0.3, h * 0.55, 0.0, 0x6fe0a0, 3, 0, 0, -Math.PI / 2, glowO(0x6fe0a0, 0.6));
  const panel = mb.build(kit);
  const lock = at(emblem(kit, '', 0.42, { icon: 'lock', color: 0x8b95a8, back: false }), 0, h * 0.55, -0.17); lock.rotation.y = Math.PI;
  const door = grp(panel, lock); door.name = 'door';
  const root = grp(frame, door); root.userData.refs = { door, frame }; return root;
}
const GATE_DEFS = [
  gateDef({ id: 'mv_gate', label: 'Ability Gate', size: [4.3, 4.6, 1.1], measures: { x: 'width', y: 'height' },
    description: 'A door, barrier, portcullis or seal that opens once the hero has what it needs: an ability, a key item, a defeated boss, a rule flag, a suit or enough shards. Its emblem shows what that is, so players can read the world',
    props: { need: T('Needs', 'ability:double_jump', NEED_TIP), hintStyle:S('Clues',['emblem and text','emblem','text','none'],'emblem and text','Choose which clues reveal the requirement.'),
      openRange:N('Open within (m)',9,1,25,.5,'Approach distance for item, ability, move and suit checks.'),
      openTime:N('Opening time (s)',.9,.1,4,.1,'Visual transition after unlocking.'),
      look: S('Look', LOOKS, 'door', 'Door: a slab that sinks. Barrier: a light field. Portcullis: bars that rise. Seal: a stone disc (boss seals)'), ...lookProps('classic'), ...sizeProps(),
      remember: B('Stays open', true, 'Once opened it stays open for the rest of the game'), name: NAME_T, channel: T('Open signal', '', 'Channel switched on when it opens') },
    buildMesh: gateMesh, colliders: (part) => { const [w, h] = GATE_SIZE(part); return [...frameColliders(w, h), box(w, h, 0.5, [0, 0, 0])]; },
    editorGizmo: (part) => gLine([[0, 0.1, -1.6], [0, 0.1, 1.6]], needColor(str(part, 'need', ''))) }),
  gateDef({ id: 'mv_crack_floor', label: 'Cracked Floor', size: [4, 0.6, 4], tags: ['floor', 'breakable', 'ground pound', 'secret'],
    description: 'A cracked slab with an anvil emblem: a ground pound (Anvil Drop) smashes straight through it. Use it to seal shafts and secret rooms below',
    sizeFor:part=>[clamp(num(part,'width',4),1,16),.6,clamp(num(part,'depth',4),1,16)],
    props: { cracks:S('Crack hint',['visible','subtle','none'],'visible'),badge:B('Anvil emblem',true),width: N('Width (m)', 4, 1, 16, 0.5, 'Size along X'), depth: N('Depth (m)', 4, 1, 16, 0.5, 'Size along Z'), ...lookProps('classic'), remember: B('Stays broken', true, 'Remembered for the rest of the game'), name: NAME_T, ...EXTRA_NEED() },
    buildMesh: crackMesh, colliders: (part) => [box(clamp(num(part, 'width', 4), 1, 16), 0.6, clamp(num(part, 'depth', 4), 1, 16))] }),
  gateDef({ id: 'mv_rush_panel', label: 'Rush Panel', size: [3.2, 3.5, 0.6], tags: ['wall', 'breakable', 'dash', 'glass'],
    description: 'An orange glassy panel with a comet emblem: only a Comet Dash shatters it. Stack them to make dash-only corridors',
    props: { width: N('Width (m)', 3, 1, 14, 0.5, 'Panel width'), height: N('Height (m)', 3.5, 1, 12, 0.25, 'Panel height'), remember: B('Stays broken', true, 'Remembered for the rest of the game'), name: NAME_T, ...EXTRA_NEED() },
    buildMesh: panelMesh, colliders: (part) => [box(clamp(num(part, 'width', 3), 1, 14), clamp(num(part, 'height', 3.5), 1, 12), 0.5)] }),
  gateDef({ id: 'mv_phase_veil', label: 'Phase Veil', size: [4.3, 4.6, 0.8], tags: ['veil', 'phase', 'ghost', 'barrier'],
    description: 'A violet shimmering veil: solid as stone until the hero carries Veilstep, then they walk straight through (enemies never do)',
    props: { ...lookProps('crystal'), ...sizeProps(), name: NAME_T, ...EXTRA_NEED() },
    buildMesh: veilMesh, colliders: (part) => { const [w, h] = GATE_SIZE(part); return [...frameColliders(w, h, 0.6), box(w, h, 0.4, [0, 0, 0])]; } }),
  gateDef({ id: 'mv_mini_tunnel', label: 'Mini Tunnel', size: [4, 3.2, 1.2], tags: ['tunnel', 'small', 'shrink', 'crawl', 'mouse hole'],
    description: 'A wall with a tiny arched hole at the floor (0.9 x 0.8 m): too low even to crawl through. A shrunk hero (Pocket Charm, or any small suit) walks right in',
    props: { width: N('Width (m)', 4, 2, 16, 0.5, 'Wall width'), height: N('Height (m)', 3, 1.5, 10, 0.25, 'Wall height'), depth: N('Depth (m)', 1.2, 0.4, 6, 0.1, 'Tunnel length'), ...lookProps('classic'), name: NAME_T, ...EXTRA_NEED() },
    buildMesh: tunnelMesh, colliders: tunnelCols }),
  gateDef({ id: 'mv_undertow', label: 'Undertow', size: [6, 4, 8], tags: ['water', 'deep', 'swim', 'current'],
    description: 'Deep churning water with fin buoys: without Tidefins the current drags the hero back to the shore. With them it is ordinary deep water to swim and dive through',
    props: { width: N('Width (m)', 6, 2, 40, 0.5, 'Size along X'), deep: N('Depth (m)', 4, 1, 30, 0.5, 'Water depth (the surface is at the top)'), length: N('Length (m)', 8, 2, 60, 0.5, 'Size along Z'), name: NAME_T, ...EXTRA_NEED() },
    buildMesh: undertowMesh, colliders: (part) => [waterVolume(clamp(num(part, 'width', 6), 2, 40), clamp(num(part, 'deep', 4), 1, 30), clamp(num(part, 'length', 8), 2, 60))] }),
  gateDef({ id: 'mv_hidden_ledge', label: 'Hidden Ledge', category: 'land', size: [3, 0.5, 3], tags: ['hidden', 'secret', 'platform', 'reveal', 'invisible'],
    passable: 'not solid until the hero carries the Truesight Lantern (its collider is disabled, by design)', // dev/qa/f4_walls: intentionally passable
    description: 'A hidden ledge: it is not there at all until the hero carries the Truesight Lantern. Golden in the editor',
    props: { width: N('Width (m)', 3, 0.5, 16, 0.5, 'Size along X'), depth: N('Depth (m)', 3, 0.5, 16, 0.5, 'Size along Z'), name: NAME_T },
    buildMesh: ledgeMesh, colliders: (part) => [box(clamp(num(part, 'width', 3), 0.5, 16), 0.5, clamp(num(part, 'depth', 3), 0.5, 16))] }),
  gateDef({ id: 'mv_secret_wall', label: 'Secret Wall', category: 'land', size: [3, 3, 1], tags: ['secret', 'breakable', 'fake', 'wall', 'hidden room'],
    description: 'Looks like any wall (pick the terrain look), but hairline cracks give it away: it crumbles to a spin, a ground pound or a dash, or is false and lets you walk through. The Truesight Lantern outlines it',
    props: { width: N('Width (m)', 3, 0.5, 20, 0.5, 'Size along X'), height: N('Height (m)', 3, 0.5, 20, 0.5, 'Size along Y'), depth: N('Depth (m)', 1, 0.3, 20, 0.25, 'Size along Z'),
      cracks:S('Crack hint',['visible','subtle','none'],'visible','Show a branching fissure, a hairline hint or a perfectly plain wall. Does not change what opens it.'),
      look: S('Looks like', SOIL_STYLES, 'stone', 'Match the walls around it'), by: S('Opens to', ['spin', 'pound', 'dash', 'any', 'fake'], 'any', 'spin: the spin attack; pound: a ground pound on or next to it; dash: Comet Dash; any: any hit; fake: a false wall, walk through it'),
      remember: B('Stays open', true, 'Remembered for the rest of the game'), name: NAME_T },
    sizeFor:part=>[clamp(num(part,"width",3),.5,20),clamp(num(part,"height",3),.5,20),clamp(num(part,"depth",1),.3,20)],
    buildMesh: secretMesh, colliders: (part) => [box(clamp(num(part, 'width', 3), 0.5, 20), clamp(num(part, 'height', 3), 0.5, 20), clamp(num(part, 'depth', 1), 0.3, 20))] }),
  gateDef({ id: 'mv_oneway_door', label: 'Shortcut Door', size: [4.3, 4.6, 1.1], tags: ['shortcut', 'one-way', 'backtrack', 'door'],
    description: 'Opens only from its front (the green arrow side) and then stays open: the classic shortcut back to an earlier room. From behind it shows a lock',
    props: { ...lookProps('classic'), width: N('Width (m)', 3, 1.5, 10, 0.5, 'Opening width'), height: N('Height (m)', 3.6, 2, 10, 0.25, 'Opening height'), name: NAME_T },
    buildMesh: oneWayMesh, colliders: (part) => { const w = clamp(num(part, 'width', 3), 1.5, 10), h = clamp(num(part, 'height', 3.6), 2, 10); return [...frameColliders(w, h), box(w, h, 0.4, [0, 0, 0])]; },
    editorGizmo: () => gLine([[0, 0.1, 0], [0, 0.1, 1.8], [-0.4, 0.1, 1.3], [0, 0.1, 1.8], [0.4, 0.1, 1.3]], 0x6fe0a0) }),
];

// ---- helpers (enablers and backtracking aids)
function anchorMesh(part, kit) {
  const col = ABILITIES.grapple.color; const mount = str(part, 'mount', 'hang', ['hang', 'post', 'float']);
  const mb = new MB();
  if (mount === 'post') { mb.cyl(0.14, 0.2, 2.6, 0, 1.3, 0, 0x6b4a2e, 10); mb.box(0.9, 0.16, 0.16, 0.35, 2.55, 0, 0x6b4a2e); mb.cyl(0.035, 0.035, 0.5, 0.72, 2.3, 0, 0xd8dde6, 6); }
  else if (mount === 'hang') { mb.box(1.1, 0.2, 1.1, 0, 3.2, 0, 0x5c554c); mb.cyl(0.035, 0.035, 0.75, 0, 2.8, 0, 0xd8dde6, 6); }
  const ringY = mount === 'post' ? 1.75 : mount === 'hang' ? 2.1 : 1.6, ringX = mount === 'post' ? 0.72 : 0;
  const ring = kit.mesh(new THREE.TorusGeometry(0.42, 0.09, 10, 32), col, glowO(col, 0.75)); ring.position.set(ringX, ringY, 0);
  const inner = kit.mesh(new THREE.TorusGeometry(0.42, 0.025, 6, 32), lighten(col, 0.6), glowO(col, 1.3)); inner.position.copy(ring.position); inner.rotation.y = Math.PI / 2;
  for (let i = 0; i < 4; i++) { const a = i * TAU / 4; mb.cone(0.12, 0.3, ringX + Math.cos(a) * 0.55, ringY + Math.sin(a) * 0.55, 0, 0x3f9a4a, 4, 0, 0, a - Math.PI / 2); }
  const root = grp(mb.build(kit), ring, inner); root.userData.refs = { ring, inner }; root.userData.ringAt = [ringX, ringY, 0]; return root;
}
export const anchorPoint = (part) => { const m = str(part, 'mount', 'hang', ['hang', 'post', 'float']); return m === 'post' ? [0.72, 1.75, 0] : m === 'hang' ? [0, 2.1, 0] : [0, 1.6, 0]; };
function updraftMesh(part, kit) {
  const r = clamp(num(part, 'radius', 1.5), 0.5, 8), h = clamp(num(part, 'height', 10), 2, 60); const col = ABILITIES.glide.color;
  const mb = new MB(); mb.cyl(r + 0.2, r + 0.35, 0.3, 0, 0.15, 0, 0x5c6273, 28); for (let i = 0; i < 6; i++) mb.box(r * 2, 0.06, 0.1, 0, 0.31, 0, 0x2b2f3a, 0, i * Math.PI / 6);
  mb.cyl(0.25, 0.25, 0.1, 0, 0.32, 0, col, 12, 0, 0, 0, glowO(col, 0.8));
  const colm = kit.mesh(new THREE.CylinderGeometry(r, r * 0.9, h, 24, 1, true).translate(0, h / 2 + 0.3, 0), col, { transparent: true, opacity: 0.16, emissive: col, emissiveIntensity: 0.5, side: THREE.DoubleSide, depthWrite: false });
  colm.name = 'column';
  const streaks = kit.group(); streaks.name = 'streaks';
  for (let i = 0; i < 9; i++) { const a = i * TAU / 9, y = (i * 0.37 % 1) * h; const s = kit.mesh(new THREE.BoxGeometry(0.05, 0.9, 0.05), 0xffffff, { transparent: true, opacity: 0.6, emissive: col, emissiveIntensity: 1 }); s.position.set(Math.cos(a) * r * 0.65, y + 0.6, Math.sin(a) * r * 0.65); streaks.add(s); }
  const root = grp(mb.build(kit), colm, streaks, at(iconSprite('glide', col, 0.7), 0, 1.2, 0)); root.userData.refs = { column: colm, streaks }; return root;
}
function elevatorMesh(part, kit) {
  const w = clamp(num(part, 'width', 3), 1.5, 10), rise = clamp(num(part, 'rise', 8), 1, 80); const st = gateStyle(str(part, 'style', 'iron'));
  const mb = new MB();
  for (const s of [-1, 1]) { mb.box(0.3, rise + 1.2, 0.3, s * (w / 2 + 0.3), (rise + 1.2) / 2, -w / 2 + 0.15, st.frame); mb.box(0.12, rise + 1.2, 0.12, s * (w / 2 + 0.3), (rise + 1.2) / 2, -w / 2 + 0.38, 0xffc61a); }
  mb.box(w + 1, 0.3, 0.4, 0, rise + 1.3, -w / 2 + 0.15, st.trim);
  const deckMb = new MB(); deckMb.box(w, 0.4, w, 0, 0.2, 0, st.trim); deckMb.box(w - 0.4, 0.06, w - 0.4, 0, 0.43, 0, lighten(st.frame, 0.25));
  deckMb.stripes(w, 0.12, 0.12, 0, 0.36, w / 2 - 0.06, 8); deckMb.stripes(w, 0.12, 0.12, 0, 0.36, -w / 2 + 0.06, 8);
  const deck = deckMb.build(kit); deck.name = 'deck';
  const arrow = at(iconSprite('lift', 0xffc61a, 0.7), 0, 1.4, 0); deck.add(arrow);
  const root = grp(mb.build(kit), deck); root.userData.refs = { deck }; return root;
}
// ---- places
function stationBase(kit, col, st) {
  const mb = new MB(); mb.cyl(1.5, 1.7, 0.25, 0, 0.125, 0, st.trim, 28); mb.cyl(1.2, 1.3, 0.2, 0, 0.35, 0, st.frame, 28);
  mb.torus(1.25, 0.05, 0, 0.46, 0, col, Math.PI / 2, 0, 0, 40, glowO(col, 0.8));
  return mb;
}
function saveMesh(part, kit) {
  const col = MV_COLORS.save, st = gateStyle(str(part, 'style', 'classic')); const mb = stationBase(kit, col, st);
  for (const s of [-1, 1]) { mb.cyl(0.12, 0.14, 2.6, s * 0.75, 1.75, 0, st.frame, 10); mb.ball(0.18, s * 0.75, 3.1, 0, st.trim, 10); }
  mb.box(1.8, 0.16, 0.3, 0, 2.95, 0, st.trim); mb.cyl(0.03, 0.03, 0.5, 0, 2.62, 0, 0x2a2a30, 6);
  const lamp = kit.group(); lamp.name = 'lamp';
  lamp.add(kit.mesh(new THREE.OctahedronGeometry(0.34, 0).scale(1, 1.4, 1), col, { emissive: col, emissiveIntensity: 1.1, transparent: true, opacity: 0.9 }));
  lamp.position.set(0, 2.05, 0);
  const root = grp(mb.build(kit), lamp, at(iconSprite('save', col, 0.75), 0, 3.75, 0)); root.userData.refs = { lamp }; return root;
}
function warpMesh(part, kit) {
  const col = MV_COLORS.warp, st = gateStyle(str(part, 'style', 'crystal')); const mb = stationBase(kit, col, st);
  mb.torus(1.25, 0.18, 0, 2.0, 0, st.frame, 0, 0, 0, 40); mb.torus(1.25, 0.06, 0, 2.0, 0.18, col, 0, 0, 0, 40, glowO(col, 1)); mb.torus(1.25, 0.06, 0, 2.0, -0.18, col, 0, 0, 0, 40, glowO(col, 1));
  for (const s of [-1, 1]) mb.box(0.3, 0.8, 0.4, s * 1.1, 0.75, 0, st.trim);
  const disc = kit.mesh(new THREE.CircleGeometry(1.12, 40), col, { emissive: col, emissiveIntensity: 0.6, transparent: true, opacity: 0.45, side: THREE.DoubleSide }); disc.position.y = 2.0; disc.name = 'disc';
  const swirl = kit.mesh(new THREE.TorusGeometry(0.7, 0.05, 6, 30, Math.PI * 1.4), 0xffffff, { emissive: col, emissiveIntensity: 1.2, transparent: true, opacity: 0.8 }); swirl.position.y = 2.0; swirl.name = 'swirl';
  const root = grp(mb.build(kit), disc, swirl, at(iconSprite('warp', col, 0.7), 0, 3.75, 0)); root.userData.refs = { disc, swirl }; return root;
}
function mapStationMesh(part, kit) {
  const col = MV_COLORS.map, st = gateStyle(str(part, 'style', 'classic')); const mb = stationBase(kit, col, st);
  mb.cyl(0.18, 0.28, 1.2, 0, 1.05, 0, st.frame, 10); mb.box(1.3, 0.1, 0.9, 0, 1.72, 0.1, st.trim, -0.45);
  const map = kit.mesh(new THREE.PlaneGeometry(1.15, 0.78), 0xf3e2b8, { emissive: col, emissiveIntensity: 0.25 }); map.position.set(0, 1.79, 0.12); map.rotation.x = -Math.PI / 2 + 0.45;
  const lines = new MB(); for (let i = 0; i < 4; i++) lines.box(0.3 + (i % 2) * 0.2, 0.02, 0.06, -0.2 + i * 0.14, 1.8, -0.1 + (i % 3) * 0.12, 0x6b4a2e, -0.45);
  const root = grp(mb.build(kit), map, lines.build(kit), at(iconSprite('map', col, 0.7), 0, 2.9, 0)); root.userData.refs = { map }; return root;
}
// a room: editor-only wire box (play: invisible). Scale it to cover the room; the map draws its footprint.
export const ROOM_SIZE = [16, 8, 16];
function roomMesh(part, kit) {
  const c = str(part, 'color', '') ? new THREE.Color(str(part, 'color', '#7fe3ff')).getHex() : areaColor(str(part, 'area', ''));
  const g = boxWire(ROOM_SIZE[0], ROOM_SIZE[1], ROOM_SIZE[2], c); g.material.opacity = 0.75;
  const fl = kit.mesh(new THREE.PlaneGeometry(ROOM_SIZE[0], ROOM_SIZE[2]).rotateX(-Math.PI / 2).translate(0, 0.03, 0), c, { transparent: true, opacity: 0.08, depthWrite: false });
  const root = grp(g, fl); root.userData.editorOnly = true; return root;
}
const HELPER_DEFS = [
  MV({ id: 'mv_hook_anchor', label: 'Hook Anchor', size: [1.2, 3.3, 1.2], tags: ['grapple', 'hook', 'anchor', 'swing', 'zip'],
    description: 'A green ring: with Snaplash, press the action key when it is in reach (up to Reach m, in front of you) and the hero zips to it. Chain anchors across chasms',
    props: { mount: S('Mount', ['hang', 'post', 'float'], 'hang', 'Hang from a ceiling bracket, stand on a post, or float on its own'), reach: N('Reach (m)', 11, 4, 24, 0.5, 'How far away it can be caught'), name: NAME_T },
    buildMesh: anchorMesh, colliders: (part) => (str(part, 'mount', 'hang') === 'post' ? [cyl(0.2, 2.6, [0, 0, 0])] : str(part, 'mount', 'hang') === 'hang' ? [box(1.1, 0.2, 1.1, [0, 3.1, 0])] : []),
    editorGizmo: (part) => { const r = clamp(num(part, 'reach', 11), 4, 24); const pts = []; for (let i = 0; i <= 48; i++) { const a = i / 48 * TAU; pts.push([Math.cos(a) * r, anchorPoint(part)[1], Math.sin(a) * r]); } return gLine(pts, ABILITIES.grapple.color); } }),
  MV({ id: 'mv_updraft', label: 'Updraft', size: [3.4, 10, 3.4], tags: ['wind', 'glide', 'fan', 'column', 'air'],
    description: 'A rising column of air: a gliding hero (Wisp Cape) rides it up to the top; anyone else only feels a breeze',
    props: { radius: N('Radius (m)', 1.5, 0.5, 8, 0.25, 'Column radius'), height: N('Height (m)', 10, 2, 60, 0.5, 'How high it lifts'), strength: N('Lift (m/s)', 9, 3, 20, 0.5, 'Upward speed while gliding inside'), name: NAME_T },
    buildMesh: updraftMesh, colliders: (part) => [cyl(clamp(num(part, 'radius', 1.5), 0.5, 8) + 0.3, 0.3, [0, 0, 0])] }),
  MV({ id: 'mv_elevator', label: 'Lift', category: 'mechanisms', size: [3.6, 9.5, 3.6], tags: ['elevator', 'lift', 'backtrack', 'platform'],
    description: 'A lift on rails: step on it and it rides to the other end; it comes back down (or up) for you when you wait at an empty end. Backtracking made quick',
    props: { width: N('Width (m)', 3, 1.5, 10, 0.5, 'Deck size'), rise: N('Rise (m)', 8, 1, 80, 0.5, 'Travel height'), speed: N('Speed (m/s)', 4, 1, 16, 0.5, 'Ride speed'), startTop: B('Starts at the top', false, 'Waits at the top end first'), ...lookProps('iron'), name: NAME_T },
    buildMesh: elevatorMesh, colliders: (part) => { const w = clamp(num(part, 'width', 3), 1.5, 10); return [box(w, 0.4, w, [0, 0, 0])]; },
    editorGizmo: (part) => { const r = clamp(num(part, 'rise', 8), 1, 80); return gLine([[0, 0.5, 0], [0, r + 0.5, 0]], 0xffc61a); } }),
  MV({ id: 'mv_save_station', label: 'Save Lantern', size: [3.4, 4.1, 3.4], tags: ['save', 'checkpoint', 'heal', 'save room', 'rest'],
    description: 'The heart of a save room: interact to heal fully, refill energy, set your respawn here and save the game (in a game project). Shows on the map',
    props: { ...lookProps('classic'), name: T('Name', '', 'Shown on the map and in the warp list') },
    buildMesh: saveMesh, colliders: () => [cyl(1.5, 0.45, [0, 0, 0])] }),
  MV({ id: 'mv_warp_gate', label: 'Warp Ring', size: [3.4, 4.1, 3.4], tags: ['warp', 'teleport', 'fast travel', 'portal'],
    description: 'Found once (touch it), it joins the warp network: interact with any found ring to travel to another. Shown on the map',
    props: { ...lookProps('crystal'), name: T('Name', '', 'Shown in the warp list (empty = its room name)') },
    buildMesh: warpMesh, colliders: () => [cyl(1.5, 0.45, [0, 0, 0])] }),
  MV({ id: 'mv_map_station', label: 'Map Lectern', size: [3.4, 3.2, 3.4], tags: ['map', 'reveal', 'atlas'],
    description: 'Interact to copy the area map: every room of its area shows on the map (unvisited rooms in outline) with their gates and items',
    props: { area: T('Area', '', 'The area it maps (empty = the area of its room; "all" = the whole level)'), ...lookProps('classic'), name: NAME_T },
    buildMesh: mapStationMesh, colliders: () => [cyl(1.5, 0.45, [0, 0, 0])] }),
  MV({ id: 'mv_room', label: 'Map Room', scaleMode: 'xyz', size: ROOM_SIZE, tags: ['room', 'map', 'area', 'region', 'volume', 'side view'],
    description: 'An invisible room for the auto-map: scale it over a room. Rooms show on the map once visited; give rooms an Area to group them (colour, name banner, % complete). Needs tells the Reachability doctor what this room\'s own terrain asks for (e.g. a high ledge: ability:double_jump). View: Side-on turns the camera into a 2.5D side view inside',
    props: { name: T('Room name', '', 'Shown on the map (empty = Area + number)'), area: T('Area', '', 'Area name: rooms of one area share a colour and count together'), color: T('Colour', '', 'Map colour (#rrggbb; empty = the area colour)'),
      needs: T('Needs (to enter)', '', 'What the room\'s own terrain asks for to get in (for the doctor), e.g. ability:double_jump'), view: S('View', ['free', 'side'], 'free', 'Side: a side-on 2.5D camera while the hero is inside (a Camera Volume side2d)'),
      sideYaw: N('Side view direction (deg)', 90, -180, 180, 5, 'Which way the side-on run goes') },
    buildMesh: roomMesh, colliders: () => [], accepts: [],
    editorGizmo: (part) => null }),
];

// ================================================================================================================ franchise factories
// mvGate({id, label, franchise, kind, need, style, look, size:[w,h], description, tags}) -> part def. kind picks the runtime:
//   door | barrier | portcullis | seal  (an Ability Gate with that look), crack_floor, rush_panel, phase_veil, mini_tunnel, undertow
// Franchise defs keep the built-in prop set (so the wizard and doctor understand them) with the franchise style and need as defaults.
const mvId = (id) => (String(id || '').startsWith('mv_') ? String(id) : 'mv_' + String(id || 'gate'));
const BASE_BY_KIND = { crack_floor: 'mv_crack_floor', rush_panel: 'mv_rush_panel', phase_veil: 'mv_phase_veil', mini_tunnel: 'mv_mini_tunnel', undertow: 'mv_undertow', hidden_ledge: 'mv_hidden_ledge', secret_wall: 'mv_secret_wall', oneway: 'mv_oneway_door' };
const baseDef = (id) => [...GATE_DEFS, ...PICKUP_DEFS, ...HELPER_DEFS].find((d) => d.id === id);
// a factory def's look reads ITS defaults for props the level leaves out (the kit's runtime does the same, kits/quest/parts.js)
const ownPart = (props, part) => { const pr = part?.props || {}; let o = null; for (const [k, sp] of Object.entries(props || {})) if (pr[k] == null && sp?.default != null) (o ||= { ...pr })[k] = sp.default; return o ? { ...part, props: o } : part; };
function ownLook(def) {
  const { props } = def, bm = def.buildMesh, co = def.colliders, gz = def.editorGizmo;
  if (bm) def.buildMesh = (part, kit) => bm(ownPart(props, part), kit);
  if (co) def.colliders = (part) => co(ownPart(props, part));
  if (gz) def.editorGizmo = (part) => gz(ownPart(props, part));
  return def;
}
function withDefaults(props, over) { const p = {}; for (const [k, v] of Object.entries(props || {})) p[k] = over && k in over ? { ...v, default: over[k] } : v; return p; }
export function mvGate(spec = {}) {
  const kind = spec.kind || 'door'; const base = baseDef(BASE_BY_KIND[kind] || 'mv_gate');
  const over = { style: spec.franchise && GATE_STYLES[spec.franchise] ? spec.franchise : spec.style || 'classic' };
  if (spec.need != null && 'need' in (base.props || {})) over.need = spec.need; // Ability Gate need, or the 'Also needs' of other kinds
  if (LOOKS.includes(kind)) over.look = kind; else if (spec.look) over.look = spec.look;
  if (Array.isArray(spec.size)) { over.width = spec.size[0]; if (spec.size[1] != null) over.height = spec.size[1]; }
  return ownLook({ ...base, id: mvId(spec.id), label: spec.label || base.label, franchise: spec.franchise || base.franchise, description: spec.description || base.description,
    tags: [...base.tags, ...(spec.tags || [])], props: withDefaults(base.props, over), questBase: base.id });
}
export function mvPickup(spec = {}) {
  const g = String(spec.grant || 'ability:double_jump'); const [kind, id] = g.includes(':') ? g.split(':') : [g, ''];
  const baseId = kind === 'ability' ? 'mv_ability_shrine' : kind === 'item' ? 'mv_key_item' : kind === 'heart' ? 'mv_heart_vessel' : kind === 'energy' ? 'mv_energy_cell' : 'mv_shard';
  const base = baseDef(baseId); const over = {};
  if (kind === 'ability') { over.ability = id; if (spec.franchise && GATE_STYLES[spec.franchise]) over.style = spec.franchise; }
  if (kind === 'item') over.item = id; if (kind === 'shard' && id) over.area = id;
  const def = { ...base, id: mvId(spec.id), label: spec.label || base.label, franchise: spec.franchise || base.franchise, description: spec.description || base.description,
    tags: [...base.tags, ...(spec.tags || [])], props: withDefaults(base.props, over), questBase: base.id };
  const dressed = (spec.look && PICKUP_LOOKS[spec.look]) || (spec.base && SHRINE_BASES[spec.base]); // unknown look words keep the stock pickup
  if (dressed) def.pickupLook = [spec.base, spec.look].filter(Boolean).join('+');
  if (dressed) { // p2: the pickup looks like what it is called (see PICKUP_LOOKS / SHRINE_BASES)
    const bm = base.buildMesh;
    def.buildMesh = (part, kit) => {
      const k = kind === 'item' ? getKeyItem(str(part, 'item', id || 'brass_key')) : null; const a = kind === 'ability' ? getAbility(str(part, 'ability', id || 'double_jump')) : null;
      const col = spec.color ?? k?.color ?? a?.color ?? (kind === 'heart' ? MV_COLORS.heart : kind === 'shard' ? areaColor(str(part, 'area', id || '')) : MV_COLORS.item);
      return dressPickup(bm(part, kit), kit, spec, col, gateStyle(str(part, 'style', 'classic')));
    };
    if (spec.base==='linen_chest') def.colliders=()=>[box(1.46,.78,.86),ellipsoid(.65,.175,.4,[.1,.605,.1])];
    else if (spec.base && BASE_SOLID[spec.base]) { const [w, h, d, r] = BASE_SOLID[spec.base]; def.colliders = () => [r ? cyl(r, h, [0, 0, 0]) : box(w, h, d, [0, 0, 0])]; }
  }
  return ownLook(def);
}
// p2 coherence: franchise breakable walls read as what they are called (a Vine Curtain has vines, a Banner Wall a banner).
// WALL_FACES[face](kit, w, h, d) -> Object3D dressing both faces of a w x h x d wall (it crumbles with the wall).
export const WALL_FACES = {
  vines(kit, w, h, d, kelp) {
    const mb = new MB(); const n = Math.max(3, Math.round(w / 0.32)); const C1 = kelp ? 0x4f7a32 : 0x3f8f3a, C2 = kelp ? 0x7a8a3a : 0x5fbf4a;
    for (const s of [-1, 1]) for (let i = 0; i < n; i++) { const x = -w / 2 + (i + 0.5) * (w / n); const len = h * (0.75 + ((i * 37) % 10) / 40); mb.box(0.07, len, 0.05, x, h - len / 2, s * (d / 2 + 0.04), i % 2 ? C1 : C2, 0, 0, ((i % 3) - 1) * 0.03);
      for (let y = h - 0.3; y > h - len + 0.1; y -= 0.38) mb.box(kelp ? 0.2 : 0.16, kelp ? 0.09 : 0.12, 0.04, x + ((y * 7) % 2 > 1 ? 0.08 : -0.08), y, s * (d / 2 + 0.06), C2, 0, 0, (y * 3) % 1.2 - 0.6); }
    mb.box(w + 0.1, 0.18, d + 0.2, 0, h - 0.09, 0, C1); return mb.build(kit);
  },
  kelp(kit, w, h, d) { return WALL_FACES.vines(kit, w, h, d, true); },
  banner(kit, w, h, d) {
    const mb = new MB(); const A = 0x2f5fd8, B = 0xffc61a;
    for (const s of [-1, 1]) { const z = s * (d / 2 + 0.04); mb.box(w * 0.92, h * 0.86, 0.03, 0, h * 0.5, z, A); for (let i = 0; i < 3; i++) mb.box(w * 0.92, h * 0.06, 0.035, 0, h * (0.2 + i * 0.25), z, B);
      mb.cyl(Math.min(w, h) * 0.17, Math.min(w, h) * 0.17, 0.04, 0, h * 0.55, z, 0xffffff, 24, Math.PI / 2); mb.cone(Math.min(w, h) * 0.1, Math.min(w, h) * 0.16, 0, h * 0.55, z + s * 0.02, 0xd23c4a, 5, s * Math.PI / 2, 0, 0);
      mb.cyl(0.06, 0.06, w + 0.2, 0, h * 0.95, z, 0x8a5a2a, 8, 0, 0, Math.PI / 2); }
    return mb.build(kit);
  },
  crates(kit, w, h, d) {
    const mb = new MB(); const nx = Math.max(1, Math.round(w / 1.0)), ny = Math.max(1, Math.round(h / 1.0)); const cw = w / nx, ch = h / ny;
    for (const s of [-1, 1]) for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const x = -w / 2 + (i + 0.5) * cw, y = (j + 0.5) * ch, z = s * (d / 2 + 0.02);
      mb.box(cw - 0.06, ch - 0.06, 0.04, x, y, z, (i + j) % 2 ? 0xc8843a : 0xb8743a); mb.box(cw - 0.1, 0.07, 0.05, x, y + ch * 0.3, z, 0x8a5a2a); mb.box(cw - 0.1, 0.07, 0.05, x, y - ch * 0.3, z, 0x8a5a2a); mb.box(Math.hypot(cw, ch) * 0.7, 0.07, 0.05, x, y, z, 0x8a5a2a, 0, 0, Math.atan2(ch, cw)); }
    return mb.build(kit);
  },
  biscuit(kit, w, h, d) {
    const mb = new MB(); const ny = Math.max(2, Math.round(h / 0.55)), rh = h / ny;
    for (let j = 0; j < ny; j++) { const off = j % 2 ? 0.5 : 0; const nx = Math.max(2, Math.round(w / 1.1)); const bw = w / nx;
      for (let i = -1; i <= nx; i++) { const x0 = -w / 2 + (i + off) * bw, x1 = x0 + bw; const a = Math.max(-w / 2, x0 + 0.03), b = Math.min(w / 2, x1 - 0.03); if (b - a < 0.1) continue;
        for (const s of [-1, 1]) { mb.box(b - a, rh - 0.06, 0.05, (a + b) / 2, (j + 0.5) * rh, s * (d / 2 + 0.02), 0xe9b866); for (let k = 0; k < 3; k++) mb.cyl(0.03, 0.03, 0.06, a + (b - a) * (0.25 + k * 0.25), (j + 0.5) * rh, s * (d / 2 + 0.04), 0xb8803a, 6, Math.PI / 2); } } }
    return mb.build(kit);
  },
  paper(kit, w, h, d) {
    const mb = new MB();
    for (const s of [-1, 1]) { const z = s * (d / 2 + 0.03); mb.box(w, h, 0.03, 0, h / 2, z, 0xf6f2ea); for (let i = 1; i < 4; i++) mb.box(0.015, h, 0.035, -w / 2 + (i * w) / 4, h / 2, z, 0xd8d0c0);
      for (let k = 0; k < 6; k++) mb.box(0.22, 0.04, 0.04, -0.1 + (k % 2 ? 0.08 : -0.08), h * 0.35 + k * 0.18, z, 0x5a5048, 0, 0, k % 2 ? 0.7 : -0.7); }
    return mb.build(kit);
  },
  rubble(kit, w, h, d) {
    const mb = new MB(); const n = Math.max(4, Math.round(w * 1.6));
    for (let i = 0; i < n; i++) { const x = -w / 2 + ((i + 0.5) * w) / n, s = 0.45 + ((i * 13) % 7) / 14; for (const z of [-1, 1]) mb.box(s, s * 0.6, s * 0.7, x, s * 0.25, z * (d / 2 + s * 0.05), i % 2 ? 0xd8b878 : 0xc8a868, 0.2 * z, i * 0.7, 0.15); } // p2_reds: a low heap hugging the face (it stands >= 0.3 m only where the wall's collider is)
    for (const z of [-1, 1]) for (let i = 0; i < 4; i++) mb.box(0.22, 0.06, 0.04, -w * 0.3 + i * w * 0.2, h * 0.62, z * (d / 2 + 0.03), 0x2f5fd8);
    return mb.build(kit);
  },
  planks(kit, w, h, d, rivets) {
    const mb = new MB(); const n = Math.max(2, Math.round((rivets ? h : w) / 0.45));
    for (const s of [-1, 1]) for (let i = 1; i < n; i++) { if (rivets) mb.box(w, 0.04, 0.04, 0, (i * h) / n, s * (d / 2 + 0.02), 0x4a3424); else mb.box(0.04, h, 0.04, -w / 2 + (i * w) / n, h / 2, s * (d / 2 + 0.02), 0x4a3424);
      if (rivets) for (let k = 0; k < Math.round(w / 0.5); k++) mb.ball(0.04, -w / 2 + 0.25 + k * 0.5, (i * h) / n + 0.12, s * (d / 2 + 0.03), 0x9aa0a8, 6); }
    return mb.build(kit);
  },
  hull(kit, w, h, d) { return WALL_FACES.planks(kit, w, h, d, true); },
  portrait(kit, w, h, d) {
    const mb = new MB(); const fw = Math.min(w * 0.55, 2.2), fh = Math.min(h * 0.6, 2.6), y = h * 0.55;
    for (const s of [-1, 1]) { const z = s * (d / 2 + 0.06); mb.box(fw + 0.24, fh + 0.24, 0.1, 0, y, z, 0xd8a83a); mb.box(fw, fh, 0.11, 0, y, z, 0x3a2a4a); mb.ball(fw * 0.2, 0, y + fh * 0.12, z + s * 0.05, 0xe8d8c0, 12, 1, 1.2, 0.3); mb.box(fw * 0.6, fh * 0.32, 0.12, 0, y - fh * 0.25, z, 0x5a3a7a); for (const e of [-1, 1]) mb.ball(fw * 0.035, e * fw * 0.07, y + fh * 0.15, z + s * 0.09, 0x1a1020, 6); }
    return mb.build(kit);
  },
  poster(kit, w, h, d) {
    const mb = new MB(); const cols = [0xd23c4a, 0x2f5fd8, 0xffc61a, 0x3ccf8e];
    for (const s of [-1, 1]) { const z = s * (d / 2 + 0.03); const n = Math.max(1, Math.round(w / 1.3)); for (let i = 0; i < n; i++) { const pw = w / n - 0.12, x = -w / 2 + (i + 0.5) * (w / n); mb.box(pw, h * 0.7, 0.03, x, h * 0.5, z, 0xf6f2ea); mb.box(pw * 0.8, h * 0.3, 0.035, x, h * 0.58, z, cols[i % 4]); mb.box(pw * 0.6, 0.08, 0.035, x, h * 0.3, z, 0x2a2a30); } }
    return mb.build(kit);
  },
};
export function mvBreakable(spec = {}) {
  const base = baseDef('mv_secret_wall'); const over = { by: spec.by || 'any' };
  if (spec.look) over.look = spec.look; if (Array.isArray(spec.size)) { [over.width, over.height, over.depth] = spec.size; }
  return ownLook({ ...base, id: mvId(spec.id), label: spec.label || base.label, franchise: spec.franchise || base.franchise, description: spec.description || base.description,
    tags: [...base.tags, ...(spec.tags || [])], props: withDefaults(base.props, over), buildMesh: spec.buildMesh || (spec.face && WALL_FACES[spec.face] ? faced(spec.face) : base.buildMesh), questBase: base.id, pickupLook: spec.face });
}
const faced = (face) => (part, kit) => { const root = secretMesh(part, kit); const w = clamp(num(part, 'width', 3), 0.5, 20), h = clamp(num(part, 'height', 3), 0.5, 20), d = clamp(num(part, 'depth', 1), 0.3, 20); const f = WALL_FACES[face](kit, w, h, d); f.name = 'face'; root.add(f); const cr = root.userData.refs?.cracks; if (cr) cr.scale.z = (d / 2 + 0.08) / (d / 2 + 0.012); return root; }; // the hairline cracks (the tell) stay in front of the dressing
// the built-in type a (franchise) def runs as
export const questBaseOf = (def) => def?.questBase || def?.id || '';


export default [...PICKUP_DEFS, ...GATE_DEFS, ...HELPER_DEFS];


// ================================================================================================================ showcase
// "The Lanternroot Depths": one large level, six areas, six abilities, eight gates of different kinds, a key door,
// a boss seal, a shortcut door + lift back to the hub, save lanterns, warp rings, map lecterns and shards.
// Route: Cloudstep (Rootwell) -> Anvil Drop (Cinder Works, side view) -> crack the hub floor -> Comet Dash (Drowned
// Gallery) -> rush panel -> Tidefins -> undertow -> Snaplash + Root Key (Sunken Grotto) -> lift + shortcut door ->
// key door -> grapple chasm -> the Hollow King -> boss seal -> Truesight Lantern (Skyreach) -> hidden ledges -> star.
function buildQuestShowcase() {
  const P = []; let n = 0;
  const add = (type, pos, o = {}) => { const p = { id: 'lr' + ++n, type, pos, rot: 0, yaw: o.yaw || 0, scale: o.scale || [1, 1, 1], props: o.props || {} }; P.push(p); return p; };
  const COL = { hub: '#6f7f6a', root: '#7a6a52', cinder: '#6b5048', deep: '#4c6273', sky: '#a8b4c8', floor: '#8a9a72' };
  // solid block spanning [x0,x1] x [y0,y1] x [z0,z1]
  const B = (x0, x1, y0, y1, z0, z1, color = COL.hub, pattern = 'stone') => add('block', [(x0 + x1) / 2, y0, (z0 + z1) / 2], { scale: [(x1 - x0) / 2, y1 - y0, (z1 - z0) / 2], props: { color, pattern } });
  const R = (name, area, x0, x1, y0, y1, z0, z1, props = {}) => add('mv_room', [(x0 + x1) / 2, y0, (z0 + z1) / 2], { scale: [(x1 - x0) / ROOM_SIZE[0], (y1 - y0) / ROOM_SIZE[1], (z1 - z0) / ROOM_SIZE[2]], props: { name, area, ...props } });

  // ---------------------------------------------------------------- Mossgate Hollow (hub), floor top 1, walls to 13
  B(-20, 6, 0, 1, -20, 20, COL.floor, 'checker'); B(10, 20, 0, 1, -20, 20, COL.floor, 'checker'); B(6, 10, 0, 1, -20, 6, COL.floor, 'checker'); B(6, 10, 0, 1, 10, 20, COL.floor, 'checker');
  add('mv_crack_floor', [8, 0.4, 8], { props: { width: 4, depth: 4, name: 'Hollow floor' } });
  // west wall: open to Rootwell (z -6..6), secret wall at z 10..14
  B(-21, -20, 1, 13, -21, -6); B(-21, -20, 1, 13, 6, 10); B(-21, -20, 1, 13, 14, 21); B(-21, -20, 5, 13, 10, 14);
  add('mv_secret_wall', [-20.5, 1, 12], { yaw: 90, props: { width: 4, height: 4, depth: 1, by: 'spin', look: 'stone', name: 'Mossy wall' } });
  // north wall: Cloudstep barrier to Cinder Works
  B(-20, -2.2, 1, 13, 20, 21); B(2.2, 20, 1, 13, 20, 21); B(-2.2, 2.2, 5.8, 13, 20, 21);
  add('mv_gate', [0, 1, 20.5], { props: { need: 'ability:double_jump', look: 'barrier', style: 'grove', name: 'Bramble arch' } });
  // east wall: the Hollow King's seal to Skyreach
  B(20, 21, 1, 13, -21, -2.2); B(20, 21, 1, 13, 2.2, 21); B(20, 21, 5.8, 13, -2.2, 2.2);
  add('mv_gate', [20.5, 1, 0], { yaw: 90, props: { need: 'boss:Hollow King', look: 'seal', style: 'crystal', name: 'Kingseal' } });
  // south wall: the shortcut door (opens from the lift landing only)
  B(-20, -6.2, 1, 13, -21, -20); B(-1.8, 20, 1, 13, -21, -20); B(-6.2, -1.8, 5.8, 13, -21, -20);
  add('mv_oneway_door', [-4, 1, -20.5], { yaw: 180, props: { name: 'Lift shortcut' } });
  add('start', [0, 1, -12]);
  add('mv_save_station', [-12, 1, -15], { props: { name: 'Hollow lantern' } });
  add('mv_warp_gate', [12, 1, -15], { props: { name: 'Mossgate Hollow' } });
  add('mv_map_station', [6, 1, -17], { props: { area: 'Mossgate' } });
  add('signpost', [-3.5, 1, -8], { yaw: 160, props: { text: 'Shrines teach moves. Gates show what they need.' } });
  add('mv_shard', [14, 1.2, 14], { props: { area: 'Mossgate' } }); add('crystal_cluster', [-16, 1, 16], { props: { color: '#9fe8b0' } }); add('crystal_cluster', [16, 1, -6], { props: { color: '#9fe8b0' } });
  R('Mossgate Hollow', 'Mossgate', -20, 20, 0, 14, -20, 20);
  // secret nook behind the mossy wall
  B(-27, -21, 0, 1, 9, 15, COL.floor, 'checker'); B(-28, -27, 1, 13, 8, 16); B(-27, -21, 1, 13, 8, 9); B(-27, -21, 1, 13, 15, 16);
  add('mv_heart_vessel', [-24, 1, 12]);
  R('Mossy Nook', 'Mossgate', -27, -21, 0, 14, 9, 15);

  // ---------------------------------------------------------------- Rootwell (west): Cloudstep Boots, a dash cache
  B(-60, -20, 0, 1, -7, 7, COL.root, 'checker'); B(-61, -60, 1, 13, -7, 7, COL.root);
  B(-60, -21, 1, 13, -7, -6, COL.root); B(-60, -46.5, 1, 13, 6, 7, COL.root); B(-43.5, -21, 1, 13, 6, 7, COL.root); B(-46.5, -43.5, 9, 13, 6, 7, COL.root);
  B(-34, -30, 1, 2.5, -6, 6, COL.root, 'checker'); B(-38, -34, 1, 4, -6, 6, COL.root, 'checker'); B(-60, -38, 1, 5.5, -6, 6, COL.root, 'checker');
  add('mv_ability_shrine', [-53, 5.5, 0], { yaw: 90, props: { ability: 'double_jump' } });
  add('mv_shard', [-32, 3.7, 3], { props: { area: 'Rootwell' } }); add('mv_shard', [-58, 6.7, -4.5], { props: { area: 'Rootwell' } });
  add('mv_rush_panel', [-45, 5.5, 6.5], { props: { width: 3, height: 3.5, name: 'Root cache' } });
  B(-50, -40, 0, 5.5, 7, 13, COL.root, 'checker'); B(-51, -50, 5.5, 13, 7, 14, COL.root); B(-40, -39, 5.5, 13, 7, 14, COL.root); B(-50, -40, 5.5, 13, 13, 14, COL.root);
  add('mv_energy_cell', [-45, 5.5, 10.5]); add('mv_shard', [-48, 6.7, 11], { props: { area: 'Rootwell' } });
  R('Rootwell', 'Rootwell', -60, -21, 0, 14, -6, 6); R('Root Cache', 'Rootwell', -50, -40, 5, 14, 7, 13);

  // ---------------------------------------------------------------- Cinder Works (north, side view): Anvil Drop, key door
  B(-5, 5, 0, 1, 21, 66, COL.cinder, 'metal'); B(4, 5, 1, 22, 21, 66, COL.cinder);
  // the forge bed: a lava pit along the west side keeps the side-view camera (11 m out) inside the hall
  B(-16, -5, -2, -1, 21, 66, COL.cinder, 'metal'); B(-17, -16, -2, 22, 20, 67, COL.cinder); B(-16, -5, -2, 1, 20, 21, COL.cinder);
  add('lava', [-10.5, -1, 43.5], { scale: [11 / 4, 1, 45 / 4] });
  B(-4, 4, 1, 6, 28, 36, COL.cinder, 'metal'); B(-4, 4, 1, 11, 36, 44, COL.cinder, 'metal');
  add('mv_ability_shrine', [0, 11, 41], { props: { ability: 'ground_pound' } });
  add('mv_shard', [0, 7.2, 30], { props: { area: 'Cinder' } }); add('mv_shard', [0, 2.2, 52], { props: { area: 'Cinder' } }); add('lamp_post', [3, 1, 48], { props: { color: '#ff9a5a' } });
  add('mv_save_station', [0, 1, 58], { props: { name: 'Forge lantern' } });
  B(-16, -2.2, -2, 22, 65.5, 66.5, COL.cinder); B(2.2, 4, 1, 22, 65.5, 66.5, COL.cinder); B(-2.2, 2.2, 5.8, 22, 65.5, 66.5, COL.cinder);
  add('mv_gate', [0, 1, 66], { props: { need: 'item:root_key', look: 'door', style: 'iron', name: 'Root door' } });
  R('Cinder Works', 'Cinder', -16, 4, -2, 23, 21, 66, { view: 'side', sideYaw: 0 });
  // Chain Chasm: three hook anchors over a pit
  B(-6, 6, 0, 1, 66, 70, COL.cinder, 'metal'); B(-6, 6, 0, 1, 96, 100, COL.cinder, 'metal');
  B(-7, -6, -8, 22, 66, 100, COL.cinder); B(6, 7, -8, 22, 66, 100, COL.cinder);
  for (const z of [76, 84, 92]) add('mv_hook_anchor', [0, 5.4, z], { props: { mount: 'float', reach: 12 } });
  add('mv_shard', [4.5, 2.2, 98], { props: { area: 'Cinder' } });
  R('Chain Chasm', 'Cinder', -6, 6, -8, 23, 66, 100, { needs: 'ability:grapple' });
  // Hollow Throne: the boss
  B(-14, 14, 0, 1, 100, 128, COL.cinder, 'metal'); B(-15, -14, 1, 16, 100, 129, COL.cinder); B(14, 15, 1, 16, 100, 129, COL.cinder); B(-14, 14, 1, 16, 128, 129, COL.cinder);
  B(-14, -6, 1, 16, 100, 101, COL.cinder); B(6, 14, 1, 16, 100, 101, COL.cinder);
  add('boss_core', [0, 1, 118], { yaw: 180, props: { name: 'Hollow King', pattern: 'duelist', phases: 2, hp: 18, arena: 12, dropStar: false, color: '#5a3a8a' } });
  add('mv_warp_gate', [-10, 1, 104], { props: { name: 'Hollow Throne' } });
  R('Hollow Throne', 'Cinder', -14, 14, 0, 16, 100, 128);

  // ---------------------------------------------------------------- Drowned Gallery (under the hub): Comet Dash
  B(-10, 20, -14, -13, -18, 20, COL.deep, 'checker');
  B(-11, -10, -13, 0, -19, -1.5, COL.deep); B(-11, -10, -13, 0, 1.5, 21, COL.deep); B(-11, -10, -9.5, 0, -1.5, 1.5, COL.deep);
  B(20, 21, -13, 0, -19, 21, COL.deep); B(-10, 20, -13, 0, 20, 21, COL.deep);
  B(-10, -6, -13, 0, -19, -18, COL.deep); B(-2, 4, -13, 0, -19, -18, COL.deep);
  add('mv_ability_shrine', [2, -13, 14], { yaw: 180, props: { ability: 'dash' } });
  add('mv_rush_panel', [-10.5, -13, 0], { yaw: 90, props: { width: 3, height: 3.5, name: 'Fin chamber' } });
  add('mv_shard', [16, -11.8, 16], { props: { area: 'Drowned' } }); add('crystal_cluster', [-6, -13, 16], { props: { color: '#7fc8ff' } }); add('crystal_cluster', [16, -13, -8], { props: { color: '#7fc8ff' } });
  add('mv_save_station', [-4, -13, -12], { props: { name: 'Gallery lantern' } });
  R('Drowned Gallery', 'Drowned', -10, 20, -14, 0, -18, 20);
  // Fin Chamber (behind the rush panel): Tidefins
  B(-22, -11, -14, -13, -7, 7, COL.deep, 'checker'); B(-23, -22, -13, 0, -7, 7, COL.deep); B(-22, -11, -13, 0, -7, -6, COL.deep); B(-22, -11, -13, 0, 6, 7, COL.deep);
  add('mv_ability_shrine', [-18, -13, 0], { yaw: 90, props: { ability: 'swim' } }); add('mv_shard', [-20, -11.8, 4.5], { props: { area: 'Drowned' } });
  R('Fin Chamber', 'Drowned', -22, -11, -14, 0, -6, 6);
  // the undertow sump: dive under the curtain wall
  B(4, 20, -21, -20, -30, -18, COL.deep); B(3, 4, -21, 0, -30, -18, COL.deep); B(20, 21, -21, 0, -30, -18, COL.deep); B(4, 20, -14.6, 0, -25, -23, COL.deep); B(4, 20, -21, -14, -31, -30, COL.deep);
  add('mv_undertow', [12, -20, -24], { props: { width: 16, length: 12, deep: 6.6, name: 'The Sump' } });
  B(3, 25, 0, 1, -47, -18, COL.deep);
  R('The Sump', 'Drowned', 4, 20, -21, 0, -24, -18);
  // Sunken Grotto: Snaplash, the Root Key on a high shelf
  B(0, 24, -14, -13, -46, -30, COL.deep, 'checker'); B(-1, 0, -13, 0, -47, -29, COL.deep); B(24, 25, -13, 0, -47, -29, COL.deep); B(0, 24, -13, 0, -47, -46, COL.deep);
  B(0, 4, -13, 0, -30, -29, COL.deep); B(20, 24, -13, 0, -30, -29, COL.deep);
  add('mv_ability_shrine', [12, -13, -42], { props: { ability: 'grapple' } });
  B(18, 24, -13, -8, -46, -40, COL.deep, 'checker'); add('mv_key_item', [21, -8, -43], { props: { item: 'root_key' } });
  add('mv_energy_cell', [3, -13, -44]); add('mv_shard', [6, -11.8, -33], { props: { area: 'Drowned' } });
  add('mv_map_station', [12, -13, -34], { yaw: 180, props: { area: 'Drowned' } });
  R('Sunken Grotto', 'Drowned', 0, 24, -21, 0, -46, -24);
  // lift corridor and shaft up to the shortcut door
  B(-7, -1, -9, 1, -21, -18, COL.deep); B(-7, -6, -13, -9, -21, -18, COL.deep); B(-2, -1, -13, -9, -21, -18, COL.deep);
  B(-7, -6, -14, 13, -26, -21, COL.deep); B(-2, -1, -14, 13, -26, -21, COL.deep); B(-7, -1, -14, 13, -27, -26, COL.deep); B(-6, -2, -14, -13.4, -26, -21, COL.deep, 'metal'); B(-6, -2, -14, -13, -21, -18, COL.deep, 'metal');
  add('mv_elevator', [-4, -13.4, -23.5], { props: { width: 4, rise: 14, speed: 4, name: 'Gallery lift' } });
  R('Lift Passage', 'Drowned', -6, -2, -14, -9, -21, -18); R('Lift Shaft', 'Drowned', -6, -2, -14, 14, -26, -21);

  // ---------------------------------------------------------------- Skyreach (east, after the boss): Truesight, hidden ledges
  B(21, 60, 0, 1, -9, 9, COL.sky, 'checker'); B(21, 60, 1, 20, -9, -8, COL.sky); B(21, 60, 1, 20, 8, 9, COL.sky); B(60, 61, 1, 20, -9, 9, COL.sky);
  add('mv_ability_shrine', [27, 1, -4], { yaw: -90, props: { ability: 'reveal' } });
  add('mv_warp_gate', [26, 1, 5], { yaw: 180, props: { name: 'Skyreach' } });
  B(52, 60, 1, 13, -8, 8, COL.sky, 'checker');
  add('mv_hidden_ledge', [36, 4.5, 0], { props: { width: 3, depth: 3 } }); add('mv_hidden_ledge', [42, 8.5, -3], { props: { width: 3, depth: 3 } }); add('mv_hidden_ledge', [48, 12.5, 0], { props: { width: 3, depth: 3 } });
  add('mv_hidden_ledge', [42, 8.5, 5], { props: { width: 2, depth: 2 } }); add('mv_heart_vessel', [42, 9, 5]);
  add('mv_shard', [56, 14.2, -5], { props: { area: 'Skyreach' } }); add('goal_star', [56, 13, 2]);
  R('Skyreach', 'Skyreach', 21, 60, 0, 21, -8, 8);

  return { version: 1, name: 'The Lanternroot Depths', franchise: 'meadow',
    settings: { sky: 'sunset', killY: -30, timeLimit: 0, gravity: 1, objectives: [{ type: 'reach_goal', label: 'Find six abilities, beat the Hollow King and climb Skyreach' }], objectiveMode: 'all' },
    ext: { quest: { start: 'basic', energy: 3, areaNames: { Mossgate: 'Mossgate Hollow', Rootwell: 'Rootwell', Cinder: 'Cinder Works', Drowned: 'Drowned Gallery', Skyreach: 'Skyreach' } } }, parts: P };
}
let _qShow = null;
export const questShowcase = () => (_qShow ||= buildQuestShowcase());
