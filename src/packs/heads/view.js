import {orchardPost} from '../../parts/orchardPost.js';
import {trials,trialLevel} from '../../parts/orbitTrials.js';
import {lookoutTour,borrowTour} from '../../parts/galleryTour.js';
import {galleryTour} from '../../parts/galleryTour.js';
// Wave 4K pack head (app chunk) of src/parts/kit_view.js (stream k1_view): everything the 'view' kit registers at module load, kept out of
// the lazy body so it works before kit-view.js loads. The body imports this file first (Node order unchanged). Never import
// src/kits/** or the body from here (kits/load.js only lazily: its Node @eager block imports every kit engine).
//
//   VIEW_PRESETS [[id, label, blurb]]         free (Free 3D), side (Side-scroller), top (Top-down), rooms (Fixed rooms)
//   viewConfig(rawExtView) -> cfg             level.ext.view normalised (absent = free, i.e. no change):
//     { preset, side: {axis deg (run direction; 90 = +X), depth (lane line offset along the camera side, null = through the Start),
//               layers 1..3, spacing m (each layer this much farther from the camera), lookAhead m, dist m, height m, wallJump, run},
//       top: {yaw deg (screen up), pitch deg, dist m, jump, eight (8-way), aim (aim cursor)},
//       rooms: {transition 'scroll'|'flip'|'cut', camera 'angled'|'top'|'side', reset (enemies reset when you come back)} }
//   Level Settings group 'view' (registerLevelSettingsGroup), rule vocabulary (viewChanged / layerChanged / roomEntered /
//   roomCleared; actions setView / setLayer), editor commands view.edit2d / view.edit2dLayer (2D editing plane lock: src/ui/view/edit2d.js,
//   loaded with the kit), level templates 'view_side' / 'view_dungeon' and game template 'view_duo' (registerLevelTemplate /
//   registerGameTemplate). buildSideLevel(o) / buildDungeonLevel(o) are the deterministic generators behind the templates and the
//   showcases (src/parts/kit_view.js viewShowcase).
import { registerLevelSettingsGroup } from '../../editor/levelSettingsRegistry.js';
import { registerLevelTemplate, registerGameTemplate } from '../../editor/game/templateRegistry.js';
import { registerCommand } from '../../editor/tools/registry.js';
import { registerTriggers } from '../../logic/vocab.js';
import { registerAction } from '../../logic/actions.js';
import { makeGame } from '../../game/GameProject.js';

export const VIEW_PRESETS = [
  ['free', 'Free 3D', 'The normal follow camera: run anywhere'],
  ['first', 'First person', 'Look through the hero’s eyes. Aim to focus and fire through the centre of the screen.'],
  ['side', 'Side-scroller', 'A side-on camera; the hero runs left and right on a lane (depth layers optional)'],
  ['top', 'Top-down', 'A camera above: 8-way movement, aim with the mouse or the look keys'],
  ['rooms', 'Fixed rooms', 'One camera per View Room; the screen flips or scrolls between rooms'],
];
const PRESET_IDS = VIEW_PRESETS.map((p) => p[0]);
const fin = (v, d, a, b) => { const x = v === '' || v == null ? NaN : +v; return Number.isFinite(x) ? Math.min(b, Math.max(a, x)) : d; };
const pick = (v, list, d) => (list.includes(v) ? v : d);
export function viewConfig(raw) {
  const v = raw && typeof raw === 'object' ? raw : {}, s = v.side || {}, t = v.top || {}, r = v.rooms || {};
  return {
    possession:v.possession===true,fov:fin(v.fov,76,55,100), injury:v.injury===true,tint:fin(v.tint,100,0,100),recovery:fin(v.recovery,6,2,30),
    preset: pick(v.preset, PRESET_IDS, 'free'),
    side: { flip: s.flip === true, rideFlip: s.rideFlip === true, steadyFlip: s.steadyFlip === true, flipPitch: fin(s.flipPitch, 50, 10, 75), flipTime: fin(s.flipTime, 0, 0, 120), axis: fin(s.axis, 90, -180, 180), depth: s.depth == null || s.depth === '' || !Number.isFinite(+s.depth) ? null : +s.depth, layers: Math.round(fin(s.layers, 1, 1, 3)),
      spacing: fin(s.spacing, 6, 2, 20), lookAhead: fin(s.lookAhead, 2.6, 0, 8), dist: fin(s.dist, 15, 6, 40), height: fin(s.height, 1.8, -4, 8), wallJump: s.wallJump !== false, run: s.run !== false },
    top: { yaw: fin(t.yaw, 0, -180, 180), pitch: fin(t.pitch, 58, 35, 85), dist: fin(t.dist, 18, 8, 45), jump: t.jump !== false, eight: t.eight !== false, aim: t.aim !== false },
    rooms: { transition: pick(r.transition, ['scroll', 'flip', 'cut'], 'scroll'), camera: pick(r.camera, ['angled', 'top', 'side'], 'angled'), reset: r.reset !== false },
  };
}
const norm = (s) => String(s ?? '').trim().toLowerCase();

// ================================================================================================================ rule vocabulary
(function installVocab() {
  try {
    registerTriggers({
      viewChanged: { fam: 'View', label: 'the view changes to GROUP (free, side, top, rooms)', slots: ['group'] },
      layerChanged: { fam: 'View', label: 'the hero steps onto depth layer GROUP (1 = front)', slots: ['group'] },
      roomEntered: { fam: 'Exploration', label: 'the hero enters room GROUP', slots: ['group'] },
      roomCleared: { fam: 'View', label: 'every enemy in room GROUP is defeated', slots: ['group'] },
    }, ['viewChanged', 'layerChanged', 'roomEntered']);
    const V = (X) => X?.ctx?.kits?.view || null;
    registerAction('setView', (X, a) => { V(X)?.setView?.(norm(a.value ?? a.view ?? 'level')); });
    registerAction('setLayer', (X, a) => { V(X)?.setLayer?.(a.value ?? a.layer ?? 'next'); });
  } catch (e) { /* vocab unavailable */ }
})();

// ================================================================================================================ editor (lazy kit)
let L = null; const loadL = () => import('../../kits/load.js').then((m) => (L = m));
const withKit = (fn) => loadL().then(() => L.ensureKits(['view'])).then(() => { const k = L.getKit('view'); if (k) fn(k); }).catch((e) => console.warn('[view] editor tools failed to load', e));
export const edit2dState = { on: false, layer: 0 }; // mirrored by src/ui/view/edit2d.js (the command's checkmark reads it)
const levelOf = (ed) => { try { return ed?.store?.getLevel?.() || null; } catch (e) { return null; } };
const hasSide = (ed) => { const l = levelOf(ed); if (!l) return false; return viewConfig(l.ext?.view).preset === 'side' || (l.parts || []).some((p) => p?.type === 'vw_view_zone' && (p.props?.view ?? 'side') === 'side'); };
try {
  registerCommand({ id: 'view.edit2d', label: '2D editing plane (side-on, snap to the lane)', group: 'View', icon: 'land', keywords: 'side scroller 2d plane lane ortho orthographic side view lock snap platformer',
    tip: 'Side-on, flat-looking editor camera locked to the level lane: new parts snap onto the lane', checked: () => edit2dState.on, run: (ed) => withKit((k) => k.edit2d?.toggle?.(ed)) });
  registerCommand({ id: 'view.edit2dLayer', label: '2D editing: next depth layer', group: 'View', icon: 'land', keywords: 'side scroller layer depth back front 2d', enabled: (ed) => edit2dState.on && hasSide(ed),
    run: (ed) => withKit((k) => k.edit2d?.nextLayer?.(ed)) });
} catch (e) { /* editor registries unavailable (headless) */ }

// ================================================================================================================ Level Settings
function settingsGroup(c) {
  const { h, row, level, setExt } = c; const raw = level.ext?.view && typeof level.ext.view === 'object' ? level.ext.view : {}; const cfg = viewConfig(raw);
  const put = (sub, key, val, label) => { const nx = structuredClone(raw); if (sub) nx[sub] = { ...(nx[sub] || {}), [key]: val }; else nx[key] = val; if (!sub && key === 'preset' && val === 'free' && Object.keys(nx).length === 1) setExt('view', null, label); else setExt('view', nx, label); };
  const num = (sub, key, val, min, max, step, label) => h('input', { class: 'tb-input', type: 'number', value: val, min, max, step, style: 'width:76px', onchange: (e) => put(sub, key, fin(e.target.value, val, min, max), label) });
  const tog = (sub, key, val, label) => h('input', { type: 'checkbox', checked: !!val, onchange: (e) => put(sub, key, !!e.target.checked, label) });
  const sel = (sub, key, val, opts, label) => h('select', { class: 'tb-select', onchange: (e) => put(sub, key, e.target.value, label) }, opts.map(([v, l]) => h('option', { value: v, selected: v === val }, l)));
  const out = [row('View', sel(null, 'preset', cfg.preset, VIEW_PRESETS.map(([v, l]) => [v, l]), 'View preset'))];
  const note = (t) => h('p', { class: 'tb-row-note' }, t);
  out.push(note(VIEW_PRESETS.find((p) => p[0] === cfg.preset)[2] + '. View Zones (vw) switch the view in one area, with a smooth blend.'));
  if (cfg.preset === 'free' || cfg.preset === 'side') {
    const paths = (level.parts || []).filter((p) => p?.type === 'vw_path'), go = (fn) => () => { const t = c.ed?.bandTool; if (t) fn(t); };
    out.push(row('2D along a line', h('button', { class: 'tb-btn', onclick: go((t) => (paths.length ? t.build(paths[0].id) : c.ed.setTool('band'))) }, paths.length ? 'Build along it' : 'Draw the line')));
    const can = c.ed?.bandTool?.canConvert?.();
    if (can?.level || can?.zones) out.push(row(can.level ? 'This 2D level' : `2D areas (${can.zones})`, h('button', { class: 'tb-btn', onclick: go((t) => t.convert()) }, 'Turn into a path you can bend')));
    if (!paths.length) out.push(note('The line can bend, loop and cross itself, and the camera swings round with Lad. It needs no other setting.'));
  }
  if(cfg.preset==='first')out.push(row('Field of view (°)',num(null,'fov',cfg.fov,55,100,1,'Field of view')));
  out.push(row('Enemy possession',tog(null,'possession',cfg.possession,'Enemy possession')));
  if(cfg.possession)out.push(note('Hold Crouch and tap Interact within 5 m of a visible enemy. Use Attack for its ability, Aim for its special move and Interact to hop out. Tune each enemy under Part → Behaviour → While borrowed.'));
  out.push(row('Two-hit recovery',tog(null,'injury',cfg.injury,'Two-hit recovery')));
  if(cfg.injury){
    out.push(row('Red tint (%)',num(null,'tint',cfg.tint,0,100,5,'Injury overlay strength')));
    out.push(row('Recovery (s)',num(null,'recovery',cfg.recovery,2,30,.5,'Injury recovery')));
    out.push(note('A second hit before recovery is fatal. A heart clears the injury. RPG health takes priority when enabled.'));
  }
  out.push(row('Flip 2D / 3D', tog('side','flip',cfg.side.flip,'Allow a 3D excursion')));
  if(cfg.side.flip){
    out.push(row('Return after (s)', num('side','flipTime',cfg.side.flipTime,0,120,1,'Return to 2D')));
    out.push(row('Steady 3D heading', tog('side','steadyFlip',cfg.side.steadyFlip,'Keep the camera facing the same way until the player turns it')));
    if(cfg.side.steadyFlip) {
      out.push(row('Look down (°)',num('side','flipPitch',cfg.side.flipPitch,10,75,5,'Camera angle on entering 3D')));
      out.push(note('Run behind scenery without turning the camera as you go. Set a steeper starting angle to see over rooftops. You can still look around and recentre.'));
    }
    out.push(row('Flip on tamed mounts', tog('side','rideFlip',cfg.side.rideFlip,'Allow tamed mounts to flip')));
    out.push(note('Flip to explore in 3D and back. Set 0 for manual return. The marker checks space for you and anything you carry. A ring marks the direct route, a diamond an alternate, and a cross a blocked lane. Watch for gaps.'));
    out.push(note(cfg.side.rideFlip ? 'On a tamed mount, steer left or right along the lane. Karts and vehicles pause the return timer.' : 'Riding pauses the return timer. Dismount to flip.'));
  }
  if (cfg.preset === 'side' || (level.parts || []).some((p) => p?.type === 'vw_path')) out.push(row('Wall jump', tog('side', 'wallJump', cfg.side.wallJump, 'Side wall jump')), row('Run builds speed', tog('side', 'run', cfg.side.run, 'Side run ramp')));
  if (cfg.preset === 'side') {
    const S = cfg.side;
    out.push(row('Run direction (°)', num('side', 'axis', S.axis, -180, 180, 15, 'Side run direction')));
    out.push(row('Depth layers', sel('side', 'layers', String(S.layers), [['1', '1 (one lane)'], ['2', '2 (front + back)'], ['3', '3 layers']], 'Depth layers')));
    if (S.layers > 1) out.push(row('Layer spacing (m)', num('side', 'spacing', S.spacing, 2, 20, 0.5, 'Layer spacing')));
    out.push(row('Look ahead (m)', num('side', 'lookAhead', S.lookAhead, 0, 8, 0.2, 'Side look-ahead')));
    out.push(row('Camera distance (m)', num('side', 'dist', S.dist, 6, 40, 0.5, 'Side camera distance')));
    out.push(row('Edit in 2D', h('button', { class: 'tb-btn', onclick: () => withKit((k) => k.edit2d?.toggle?.(c.ed)) }, edit2dState.on ? 'Leave 2D editing' : 'Side-on, snap to the lane')));
    out.push(note('The lane runs through the Start. Layer Doors move the hero between depth layers; 2D editing places parts on the current layer.'));
  } else if (cfg.preset === 'top') {
    const T = cfg.top;
    out.push(row('Camera pitch (°)', num('top', 'pitch', T.pitch, 35, 85, 1, 'Top-down pitch')));
    out.push(row('Camera distance (m)', num('top', 'dist', T.dist, 8, 45, 0.5, 'Top-down distance')));
    out.push(row('Screen up (°)', num('top', 'yaw', T.yaw, -180, 180, 15, 'Top-down direction')));
    out.push(row('Jumping', tog('top', 'jump', T.jump, 'Top-down jumping')));
    out.push(row('8-way movement', tog('top', 'eight', T.eight, 'Top-down 8-way')));
    out.push(row('Aim cursor', tog('top', 'aim', T.aim, 'Top-down aim cursor')));
    out.push(note('View Rooms keep the camera inside a room (soft bounds), can lock their Shutters until the room is cleared and reset their enemies.'));
  } else if (cfg.preset === 'rooms') {
    const R = cfg.rooms;
    out.push(row('Transition', sel('rooms', 'transition', R.transition, [['scroll', 'Scroll (slide over)'], ['flip', 'Flip (quick fade)'], ['cut', 'Cut']], 'Room transition')));
    out.push(row('Room camera', sel('rooms', 'camera', R.camera, [['angled', 'Angled from above'], ['top', 'Straight down'], ['side', 'Side-on']], 'Room camera')));
    out.push(row('Enemies reset', tog('rooms', 'reset', R.reset, 'Room enemies reset')));
    out.push(note('Scale a View Room over each room. Each room can override the transition and camera.'));
  }
  return out;
}
try { registerLevelSettingsGroup({ id: 'view', title: 'View', order: 40, build: settingsGroup }); } catch (e) { /* headless */ }

// ================================================================================================================ level generators
// Tiny deterministic builder (same part shape as the Game Board's): blocks are positioned by their TOP.
function builder(name, settings) {
  const parts = []; let n = 0; const r2 = (v) => Math.round(v * 100) / 100;
  const B = {
    parts,
    add(type, pos, o = {}) { const p = { id: 'v' + ++n, type, pos: pos.map(r2), rot: 0, yaw: o.yaw || 0, scale: o.scale || [1, 1, 1], props: o.props ? { ...o.props } : {} }; parts.push(p); return p; },
    // side block spanning x0..x1 along X with its top at `top`, `deep` m deep, `z` lane centre
    run(x0, x1, top, o = {}) { const hgt = o.h ?? Math.max(2, top + (o.floor ?? 6)); return B.add('vw_block', [(x0 + x1) / 2, top - hgt, o.z ?? 0], { scale: [(x1 - x0) / 2, hgt / 2, (o.deep ?? 3) / 3], props: { style: o.style || 'grass' } }); },
    coins(x0, x1, y, k = 3, z = 0, arc = 0) { for (let i = 0; i < k; i++) { const t = k === 1 ? 0.5 : i / (k - 1); B.add('coin', [x0 + (x1 - x0) * t, y + Math.sin(t * Math.PI) * arc, z]); } },
    level(ext) { return { version: 1, name, settings: { sky: 'day', killY: -14, timeLimit: 0, ...settings }, parts, ext: { v: 3, ...ext } }; },
  };
  return B;
}
const SIGN = (B, x, y, text, z = -1.9, yaw = 0) => B.add('signpost', [x, y, z], { yaw, props: { text } });

// Side-scroller (lane along +X through z = 0). o.showcase adds a top-down courtyard (View Zone), a key door and a free-3D finale.
export function buildSideLevel(o = {}) {
  const sc = !!o.showcase; const B = builder(o.name || (sc ? 'Lanterntail Run' : 'Sunset Scroll'), { sky: o.sky || 'sunset', killY: -12 });
  const st = o.style || 'grass';
  // 1. start meadow
  B.run(-6, 16, 0, { style: st }); B.add('start', [0, 0, 0], { yaw: 90 });
  SIGN(B, 3, 0, 'Run with {left} {right}, jump with {jump}. Hold a direction to build up speed!');
  B.coins(6, 13, 1.2, 4);
  B.add('vw_backdrop', [45, -4, -26], { scale: [4, 1.2, 1], props: { look: 'hills', parallax: 0.5 } });
  B.add('vw_backdrop', [125, -4, -30], { scale: [4, 1.4, 1], props: { look: sc ? 'castle' : 'forest', parallax: 0.6 } });
  // 2. first gap, a wind-up beetle and a bonk box
  B.run(19, 34, 0, { style: st }); B.coins(15.5, 19, 2.2, 3, 0, 1.2);
  B.add('cw_trundle', [28, 0, 0], { yaw: 90, props: { range: 5, speed: 2 } });
  B.add('mystery_box', [24, 3.4, 0]); B.add('vw_ledge', [30.5, 3, 0], { props: { legs: 0, look: 'wood' } }); B.coins(29.5, 31.5, 3.8, 3);
  // 3. steps up and jump-through ledges over a pit
  B.run(34, 38, 1.5, { style: st }); B.run(38, 42, 3, { style: st });
  B.add('vw_ledge', [46, 4.5, 0], { props: { legs: 6 } }); B.add('vw_ledge', [51, 6, 0], { props: { legs: 7.5 } });
  B.add('crumble_platform', [55.5, 5, 0], { scale: [1.2, 1, 1.4] }); B.coins(45, 56, 7.4, 5, 0, 1.4);
  B.add('cw_pogopod', [51, 6.4, 0], { props: { height: 2, air: 0.8, rest: 0.9 } });
  // 4. checkpoint plateau and a slamming weight
  B.run(58, 74, 2, { style: st }); B.add('checkpoint', [60, 2, 0]);
  B.add('cw_slamjack', [67, 2, 0], { props: { height: 4.2, period: 3.4, rest: 0.8 } }); B.coins(64, 70, 2.9, 4);
  // 5. wall-jump shaft: under the hanging wall, kick between the two walls up to the plateau
  B.run(70, 71.6, 10, { style: 'stone', h: 5 }); B.run(74, 76.5, 10, { style: 'stone' });
  SIGN(B, 72.8, 2, 'Wall kick: jump at a wall, then {jump} again as you touch it.');
  B.coins(72.8, 72.8, 5, 1); B.coins(72.8, 72.8, 8, 1);
  // 6. high plateau: a hopping frog, and a Layer Door to the back path
  B.run(76.5, 92, 8, { style: st, floor: 2 }); B.add('cw_leapfrog', [82, 8, 0], { yaw: 90, props: { hop: 2, length: 6, period: 1.1 } });
  B.add('vw_layer_door', [88, 8, 0], { props: { to: 'next' } });
  SIGN(B, 86, 8, 'Doors like this lead to the back path: press {action} (or {up}) in front of one.');
  // back layer (z = -6): a bonus star path, and a door back to the front
  B.run(84, 106, 8, { style: 'stone', z: -6, floor: 2 }); B.add('vw_layer_door', [88, 8, -6], { props: { to: 'next' } });
  B.coins(92, 100, 9.2, 5, -6); B.add('bonus_star', [100, 9.4, -6], { props: { label: 'Back Path Star', $pid: 'vw_side_star1' } });
  B.add('cw_sidler', [96, 8, -6], { props: { range: 3, period: 2.6 } }); B.add('vw_layer_door', [104, 8, -6], { props: { to: 'next' } });
  // 7. down to the goal
  B.add('vw_ledge', [95.5, 5.5, 0], { props: { legs: 3.5 } }); B.run(99, 118, 2, { style: st });
  B.add('cw_bounder', [108, 2, 0], { yaw: 90, props: { range: 6, height: 2.2, hopLen: 3 } }); B.coins(104, 112, 3.2, 5, 0, 1);
  if (!sc) { B.add('goal_star', [115, 2, 0]); return B.level({ view: { preset: 'side', side: { layers: 2 } } }); }
  // ---- showcase extras
  B.add('heart', [113, 3, 0]); B.add('checkpoint', [116, 2, 0]);
  // 8. the courtyard: a View Zone turns the camera top-down; find the key among the hedges (walls funnel you back onto the lane)
  B.run(118, 148, 2, { style: st, deep: 26 });
  B.add('vw_view_zone', [133, 0, 0], { scale: [1.75, 1, 1.5], props: { view: 'top', blend: 0.9, name: 'Courtyard' } });
  const hedge = (x, z, len, yaw) => B.add('vw_dungeon_wall', [x, 2, z], { yaw, scale: [len / 4, 0.8, 1], props: { look: 'hedge' } });
  hedge(133, 12.5, 31, 0); hedge(133, -12.5, 31, 0); for (const x of [117.5, 148.5]) { hedge(x, 7.25, 10.5, 90); hedge(x, -7.25, 10.5, 90); }
  for (const [x, z] of [[124, -6], [129, 5], [136, -4], [141, 6], [127, 8]]) B.add('bush', [x, 2, z]);
  B.add('enemy_walker', [131, 2, 5], { props: { patrol: 3, speed: 1.8 } }); B.add('enemy_walker', [138, 2, -6], { props: { patrol: 3, speed: 1.8 } });
  B.add('spikes', [141, 2, -8], { props: { mode: 'timed', onTime: 1.4, offTime: 1.6 } });
  B.add('key', [143, 2.6, -9.5]); B.coins(124, 142, 2.8, 6, 9); SIGN(B, 121, 2, 'The view turned top-down: explore the courtyard and find the key.', -4);
  // 9. back to the lane: a locked door across it
  B.run(148, 170, 2, { style: st }); B.add('locked_door', [154, 2, 0], { yaw: 90 });
  B.add('fire_bar', [162, 3.2, 0], { yaw: 90, props: { length: 3.5, speed: 70 } }); B.coins(158, 166, 3.4, 4);
  // 10. finale: a View Zone back to free 3D around the goal
  B.run(170, 190, 2, { style: st, deep: 18 }); B.add('vw_view_zone', [181, 0, 0], { scale: [1.2, 1, 1.1], props: { view: 'free', blend: 1.2, name: 'Finale' } });
  B.add('goal_star', [185, 2, 0]); B.add('flowers', [177, 2, -5]); B.add('flowers', [187, 2, 5]); B.add('lamp_post', [178, 2, 6]);
  return B.level({ view: { preset: 'side', side: { layers: 2 } } });
}

// Top-down dungeon. Rooms are View Rooms (soft camera bounds; the middle room locks its Shutters until it is cleared).
// o.showcase: preset 'rooms' (classic scrolling adventure screens), six rooms, a side-on room and quest map rooms.
const ROOM_W = 22, ROOM_D = 14;
export function buildDungeonLevel(o = {}) {
  const sc = !!o.showcase; const B = builder(o.name || (sc ? 'Hollowbell Keep' : 'Moss Keep'), { sky: o.sky || (sc ? 'dusk' : 'day'), killY: -10 });
  const rooms = new Map();
  // room at grid cell (i, j): centre (i * 24, j * 16); doors: 'n','s','e','w' gaps 4 m wide in the walls
  const room = (key, i, j, doors, props = {}) => {
    const cx = i * (ROOM_W + 2), cz = j * (ROOM_D + 2); rooms.set(key, { cx, cz });
    B.add('vw_block', [cx, -1, cz], { scale: [(ROOM_W + 2) / 2, 0.5, (ROOM_D + 2) / 3], props: { style: props.floor || 'tiles' } });
    B.add('vw_room_zone', [cx, -0.5, cz], { scale: [(ROOM_W + 2) / 20, 1, (ROOM_D + 2) / 14], props: { name: props.name || key, lock: props.lock || 'off', ...(props.cam ? { camera: props.cam } : {}) } });
    if (sc) B.add('mv_room', [cx, 0, cz], { scale: [(ROOM_W + 2) / 16, 0.75, (ROOM_D + 2) / 16], props: { name: props.name || key, area: 'Keep', view: props.cam === 'side' ? 'side' : 'free', sideYaw: 90 } });
    const wall = (x, z, len, along) => { if (len < 0.5) return; B.add('vw_dungeon_wall', [x, 0, z], { yaw: along === 'x' ? 0 : 90, scale: [len / 4, 1, 1] }); };
    const hw = ROOM_W / 2 + 0.5, hd = ROOM_D / 2 + 0.5, g = 2; // wall line, half gap
    for (const [side, along, fixed, half] of [['n', 'x', cz + hd, hw], ['s', 'x', cz - hd, hw], ['e', 'z', cx + hw, hd], ['w', 'z', cx - hw, hd]]) {
      const c = along === 'x' ? cx : cz; const L0 = half + 0.5; // runs past the corner by 0.5 to close it
      const put = (a, b) => (along === 'x' ? wall((a + b) / 2, fixed, b - a, 'x') : wall(fixed, (a + b) / 2, b - a, 'z'));
      if (doors.includes(side)) { put(c - L0, c - g); put(c + g, c + L0); } else put(c - L0, c + L0);
    }
    return { cx, cz };
  };
  const shutter = (x, z, yaw, name) => B.add('vw_shutter', [x, 0, z], { yaw, props: { mode: 'clear', name } });
  // 1. entry hall: the sword and some pots
  const A = room('Entry Hall', 0, 0, 'n', { name: 'Entry Hall' });
  B.add('start', [A.cx, 0, A.cz - 4]); B.add('gear_base_wooden_sword', [A.cx - 5, 0, A.cz + 1]);
  SIGN(B, A.cx + 3, 0, 'Take the sword, then {attack} to swing. Aim with the mouse (or the look keys).', A.cz - 5.5, 180);
  for (const [x, z] of [[7, 4], [8.5, 4.5], [8, 2.8], [-8, -4], [-8.8, -2.6]]) B.add('base_clay_pot', [A.cx + x, 0, A.cz + z]);
  B.add('coin', [A.cx + 9, 0.8, A.cz - 5]); B.add('coin', [A.cx - 9, 0.8, A.cz + 5]);
  // 2. guard room: shutters lock until every blob is down
  const G = room('Guard Room', 0, 1, 'nse', { name: 'Guard Room', lock: 'clear' });
  shutter(G.cx, G.cz - ROOM_D / 2 - 0.5, 0, 'Guard Room'); shutter(G.cx + ROOM_W / 2 + 0.5, G.cz, 90, 'Guard Room'); shutter(G.cx, G.cz + ROOM_D / 2 + 0.5, 0, 'Guard Room');
  for (const [x, z] of [[-6, 3], [5, -3], [7, 4]]) B.add('enemy_walker', [G.cx + x, 0, G.cz + z], { props: { patrol: 3, speed: 2, chase: true } });
  B.add('heart', [G.cx - 9, 0.6, G.cz - 5]);
  // 3. spike gallery (east): timed spikes, a pod turret and the key
  const S = room('Spike Gallery', 1, 1, 'w', { name: 'Spike Gallery', floor: 'stone' });
  for (let k = 0; k < 4; k++) B.add('spikes', [S.cx - 6 + k * 4, 0, S.cz + (k % 2 ? 2.5 : -2.5)], { scale: [1.4, 1, 2.4], props: { mode: 'timed', onTime: 1.2, offTime: 1.4, phase: k * 0.35 } });
  B.add('enemy_turret', [S.cx + 9, 0, S.cz + 5], { yaw: -135 }); B.add('key', [S.cx + 9, 0.8, S.cz - 4.5]);
  B.coins(S.cx - 8, S.cx + 4, 0.8, 4, S.cz);
  // 4. the locked hall and the goal
  const K = room('Star Vault', 0, 2, 's', { name: 'Star Vault', floor: 'checker' });
  B.add('locked_door', [K.cx, 0, K.cz - ROOM_D / 2 - 0.5], { scale: [4 / 3, 1, 1] });
  B.add('enemy_knight', [K.cx - 4, 0, K.cz + 2], { props: { patrol: 3, speed: 2 } });
  B.add('goal_star', [K.cx, 0, K.cz + 4]);
  if (!sc) return B.level({ view: { preset: 'top', top: { jump: false } } });
  // ---- showcase: two more rooms, a side-on climb and fixed-room screens
  const W = room('West Well', -1, 1, 'e', { name: 'West Well', floor: 'stone', cam: 'side' });
  // the west door of the guard room
  B.parts.splice(B.parts.findIndex((p) => p.type === 'vw_dungeon_wall' && Math.abs(p.pos[0] - (G.cx - ROOM_W / 2 - 0.5)) < 0.01 && Math.abs(p.pos[2] - G.cz) < 0.01), 1);
  const gwx = G.cx - ROOM_W / 2 - 0.5; B.add('vw_dungeon_wall', [gwx, 0, G.cz - 4.75], { yaw: 90, scale: [5.5 / 4, 1, 1] }); B.add('vw_dungeon_wall', [gwx, 0, G.cz + 4.75], { yaw: 90, scale: [5.5 / 4, 1, 1] });
  shutter(gwx, G.cz, 90, 'Guard Room');
  for (const [x, top] of [[-6, 1.5], [-2, 3], [2, 4.5], [6, 6]]) B.add('vw_ledge', [W.cx + x, top, W.cz], { props: { legs: top } });
  B.add('bonus_star', [W.cx + 6, 7.4, W.cz], { props: { label: 'Well Star', $pid: 'vw_dun_star1' } }); B.add('cw_pogopod', [W.cx - 2, 0, W.cz], { props: { height: 2.4 } });
  SIGN(B, W.cx - 8, 0, 'A side-on room: {left} {right} and {jump}.', W.cz - 2);
  return B.level({ view: { preset: 'rooms', rooms: { transition: 'scroll', camera: 'angled', reset: true }, top: { jump: true } } });
}

try {
  registerLevelTemplate({id:'view_lookout',label:'Crossfire Courtyard',icon:'enemies',blurb:'Dodge the sniper, hit the bullseye to silence both guards and race for the star.',build:lookoutTour});
  registerLevelTemplate({id:'view_borrow',label:'Borrowed Wings',icon:'enemies',blurb:'Take over Flit, fly the coin trail to the high garden and hop out to reach the star.',build:borrowTour});
  registerLevelTemplate({id:'view_range',label:'First-person range',icon:'enemies',blurb:'A shooting gallery with cover, weapon pickups, two-hit recovery and an exit star.',build:galleryTour});
  registerLevelTemplate({ id: 'view_side', label: 'Side-scroller', icon: 'flag', blurb: 'A 2D run on a lane: ledges, a wall-jump shaft, a back path through a Layer Door',
    build: (o = {}) => buildSideLevel({ name: o.name, sky: o.sky }) });
  registerLevelTemplate({ id: 'view_dungeon', label: 'Top-down dungeon', icon: 'enemies', blurb: 'Four rooms seen from above: a sword, a locked-in fight, spikes, a key and a vault',
    build: (o = {}) => buildDungeonLevel({ name: o.name, sky: o.sky }) });
  registerLevelTemplate({id:'view_orchard_post',label:'Orchard Post',icon:'flag',
    blurb:'Flip behind the post office, deliver a crate to unfold a bridge and ride the orchard trail. Includes editable Polygon Studio artwork.',
    build:orchardPost});
  registerGameTemplate({id:'view_orbit_trials',label:'Orbit Trials',icon:'enemies',color:'#6357ae',kits:['view'],
    blurb:trials.length+' first-person boss battles on moons and cylinders. Melt ice joints, dodge shock waves and fight a paper dragon.',
    build:(o={})=>{
      const levels=Object.fromEntries(trials.map(([type],i)=>['arena'+i,trialLevel(type)]));
      const game=makeGame({story:{intro:[{who:'The Observatory',text:'Each arena has a trick. Jump over sweeping attacks, collect supplies and claim the star after each victory.'}]},title:o.title||'Orbit Trials',author:o.author||'',levels,
        worlds:[{id:'w1',name:'The Observatory',levels:Object.keys(levels),select:'list',chain:true}],
        systems:{view:true},titleScreen:{bg:'arena0',logo:o.title||'Orbit Trials',style:'chunky',particles:'stars'},
        credits:{sections:[{title:'Course maker',names:[o.author||'You']}]}});
      trials.forEach((t,i)=>game.levels['arena'+i].blurb=t[3]);
      return game;
    }});
  registerGameTemplate({ id: 'view_duo', label: 'Side & Top', icon: 'flag', color: '#ff9a4d', kits: ['view'], blurb: 'Two genres in one game: a side-scrolling run, then a top-down dungeon',
    build: (o = {}) => makeGame({ title: o.title || 'Side & Top', author: o.author || '', levels: { s1: buildSideLevel({}), d1: buildDungeonLevel({}) },
      worlds: [{ id: 'w1', name: 'Two Views', levels: ['s1', 'd1'], select: 'list', chain: true }], systems: { view: true },
      titleScreen: { bg: 's1', logo: o.title || 'Side & Top', style: 'chunky', particles: 'stars' }, credits: { sections: [{ title: 'Made by', names: [o.author || 'You'] }] } }) });
} catch (e) { /* templates unavailable */ }
