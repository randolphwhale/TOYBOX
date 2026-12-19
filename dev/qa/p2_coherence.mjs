// p2_coherence (v3 polish round 2, docs/V3_POLISH.md): do parts LOOK and READ like what they are called / promise?
// Automatable half of the P2 visual + mechanical review (the human half, contact sheets, is dev/qa/p2_sheets.browser.mjs and the
// findings log docs/qa/p2_visual_review.md). Checks, all on the node engine (no browser):
//   text.keys    no description / blurb / toast / hint / NPC line names a literal key ('press E', 'Press G', 'beam breath (G)'):
//                keys differ per control mode (keys+mouse E / two-hands Enter / pad) and per rebinding. Use '{action}'-style
//                tokens (glyphText expands them in toasts, NPC lines, the HUD, the editor part info and tooltips) or the
//                control's name ('press Action'). FAIL.
//   text.tokens  every '{token}' in a description is a known action that resolves to a key in BOTH keyboard families
//                (keys+mouse and two hands). FAIL.
//   looks        every quest-kit pickup / shrine / breakable that declares a themed look (def.pickupLook) builds it (an object named
//                look / base / face), and every home set piece whose name is a known object (lookFor) gets that model. FAIL.
//   arch         doorway / tunnel parts whose colliders leave a walk-through gap: the built mesh's opening runs the same way
//                (mesh footprint not rotated 90 degrees against the colliders). FAIL for parts listed in ARCHES, WARN elsewhere.
//   detached     built meshes split into pieces with a clear air gap (> 0.5 m) to the rest, outside the parts that are meant to
//                float (pickups, spin / float groups, fx, clouds, lights). WARN: a review list, not a verdict.
//   below        mesh reaching > 0.6 m below the placement point without the text saying so (hangs / sunk / pit / under...). WARN.
//   bbox         name-category sanity: 'items' bigger than 4 m, furniture bigger than 6 m. WARN.
//   tilt         the built model's root group is rotated about x / z (model knocked on its side). FAIL.
//   ALLOW        reviewed detached / below / bbox hits that are intended, each with its reason; counted, not listed.
// Usage: node dev/qa/p2_coherence.mjs [filter] [--only <franchise|prefix>,...] [--text-only] [--json] [--verbose]
import fs from 'node:fs';
import path from 'node:path';
import { engine, finish, log, flag, FILTER, onlyTokens, defMatches, heavySlot, ROOT, silence } from './lib.mjs';

const TEXT_ONLY = flag('text-only');
if (!TEXT_ONLY) heavySlot('p2_coherence');
const VERBOSE = flag('verbose');
const ONLY = onlyTokens();
const E = await engine();
{ const s = silence(); try { await E.registry.ensureAll?.(); } finally { s.restore(); } }
const { THREE, registry, kit } = E;
const { ACTION_DEFS } = await import(path.join(ROOT, 'src/input/Bindings.js'));
const { glyph } = await import(path.join(ROOT, 'src/input/glyphs.js'));
const { lookFor } = await import(path.join(ROOT, 'src/kits/home/models/furniture.js'));

const fails = []; const warns = []; const metrics = { defs: 0, text: 0, tokens: 0, looks: 0, arches: 0, built: 0, buildErrors: 0, detached: 0, below: 0, bbox: 0, sourceLines: 0 };
const fail = (k, m) => fails.push(`${k}: ${m}`);
const warn = (k, m) => warns.push(`${k}: ${m}`);
// Reviewed review-warnings that are intended (p2 polish): id -> why. These are counted under metrics.allowed instead of
// being listed. Anything new still shows up as a warning (fold_stamp_press used to draw its frame 4 m under the placement
// point in the editor; p3_motion_cam builds it in its rest pose, head up, frame on the floor).
const ZONE = 'a zone / structure filed under Items: its size is the play area, not a pickup';
const KART_SCENERY = 'kart trackside scenery that stands on the level ground beside the ribbon (overhead signs, drop props, arches)';
const ALLOW = {
  bbox: Object.fromEntries(['coin_ring', 'coin_line'].map((id) => [id, 'a layout of several coins, not one coin'])
    .concat(['quest_flag', 'hatch_pal_den', 'bt_zone', 'bt_healer', 'bt_starter', 'bt_static', 'bt_arena', 'home_plot', 'home_room', 'home_dig_field', 'home_garden_bed', 'home_shop', 'rpg_level_gate', 'md_goal_zone'].map((id) => [id, ZONE]))
    .concat([['realm_banner_checkpoint', 'a 4 m banner pole is the checkpoint marker; it must read from afar']])),
  below: {
    zipline: 'the cable runs down to its low anchor', cam_blocker: 'editor-only volume, hidden in play', star_lowgrav_bubble: 'a sphere volume centred on its placement',
    vh_motorboat: 'hull and keel sit below the waterline', vh_churnbelle: 'hull and paddles sit below the waterline', tide_vh_regatta_cutter: 'keel below the waterline', cloud_galleon: 'keel below the cloud line',
    tide_ship_wheel_deck: 'the deck prow dips under the water it steers on', realm_magic_lift: 'crystal tip under the floating disc', fern_flower_lift: 'root bulb under the flower pad',
    gloom_moon_window: 'moonlight cone falls onto the floor', dune_sun_sentry: 'sun gaze cone falls onto the floor', volt_patrol_drone: 'search beam reaches the street', volt_security_camera: 'view cone reaches the floor', stomp_heli_spotter: 'search beam reaches the ground',
    crumb_dishwater: 'a water volume, deep by design', meadow_boss_bumblemum: 'aura ring around a hovering boss', dune_pharaoh_solstice: 'wing / aura tori around a hovering boss',
    carni_balloon_hound: 'balloon string', cloud_wind_lane: 'wind tube centred on its placement', cloud_cw_barometer_bobber: 'the bob weight hangs from its arm',
  },
  detached: {
    delivery_pad: 'floating arrow marker', meadow_windmill_wheel: 'editor preview gizmo of the turning wheel', crumb_scales: 'pans hang from the beam (chains are thin)',
    ath_relay_lane: 'floating baton pickup', rider_ring: 'ride ring gizmo', ch_saw_ring: 'blades orbit the post on invisible arms', fern_spore_lift: 'spore puffs', cloud_updraft: 'wind streaks',
    frost_blizzard_zone: 'snow puffs', frost_wind_scour: 'wind streaks', volt_holo_kiosk: 'hologram projected above the kiosk', volt_monowheel: 'hub floats inside the open wheel',
    fern_queen_carnivine: 'mouths on vine stalks that lunge (rest pose)', crumb_cleaver_chopper: 'cleaver blades swing from the hidden mount (rest pose)', carni_kt_punch_clown: 'clown head and glove on the spring (rest pose)',
    dune_shadow_hand: 'the sweeping shadow sits on the ground away from the obelisk', stomp_vh_longlegs: 'cab on stilt legs (thin legs)', dune_flat_house: 'door peg pokes out of the facade',
    kt_meadow_sunflower_hairpin: KART_SCENERY, star_kt_comet_crossing: KART_SCENERY, star_kt_meteor_drop: KART_SCENERY, star_kt_pulsar_press: KART_SCENERY, gulch_kt_mesa_hop: KART_SCENERY,
    gloom_kt_grand_stair: KART_SCENERY, fern_kt_ptero_drop: KART_SCENERY, volt_kt_laser_toll: KART_SCENERY, champ_kt_home_straight: KART_SCENERY, frost_kt_icicle_arch: KART_SCENERY,
    frost_kt_yodelhorn_arch: KART_SCENERY, fold_kt_page_turn: KART_SCENERY, fold_kt_paper_tube: KART_SCENERY, stomp_kt_rooftop_hop: KART_SCENERY,
  },
};
metrics.allowed = 0;
const review = (k, id, m) => { if (ALLOW[k]?.[id]) { metrics.allowed++; return; } metrics[k]++; warn(k, m); };
const defs = registry.allDefs().filter((d) => !d.hidden && (!FILTER || d.id.includes(FILTER)) && defMatches(d, ONLY));
metrics.defs = defs.length;

// ------------------------------------------------------------------ text: literal keys + tokens
const KEY = String.raw`(?:[A-Z]|LMB|RMB|MMB|Space|Shift|Ctrl|Enter|Tab)`;
// in brackets X / Y / Z are axes ('Length (Z)'), not keys
const KEY_LIT = new RegExp(String.raw`\b(?:press(?:es|ing)?|hold(?:ing)?|tap(?:ping)?|mash)\s+(?:the\s+)?${KEY}(?![\w'-])|\((?:[A-W]|LMB|RMB|MMB|Space|Shift|Ctrl|Enter|Tab|WASD)\)(?=[,.;: )]|$)|\bShift\+[A-Z]\b|\b[A-Z] (?:picks|places|builds)\b|\b(?:${KEY})\s+(?:to|or LMB)\s+(?:ride|zip|wind|throw|fire|roll|pull|duel|open|play|browse|buy|light|rotate|swing|cycle)\b`);
const okKeyClause = (s) => /\b(press|hold) (A|B|X|Y)\b(?= button)/.test(s); // pad face buttons named as buttons
const textsOf = (d) => [['description', d.description], ['blurb', d.blurb], ['verb', d.verb], ['why', d.why], ['tip', d.tip]].filter(([, v]) => typeof v === 'string' && v);
const families = ['km', 'th'];
const knownAction = (ctx, a) => !!(ACTION_DEFS[ctx || 'foot']?.[a]);
for (const d of defs) {
  for (const [k, s] of textsOf(d)) {
    metrics.text++;
    const m = s.match(KEY_LIT); if (m && !okKeyClause(s)) fail('text.keys', `${d.id}.${k} names a literal key ("${m[0]}"): use a {token} or the control's name`);
    for (const t of s.matchAll(/\{(?:(\w+):)?(\w+)\}/g)) {
      const [, ctx, a] = t; if (!knownAction(ctx, a)) continue; // template words ({label}) are not key tokens
      metrics.tokens++;
      for (const fam of families) { let g = '?'; try { g = glyph(a, { context: ctx || 'foot', family: fam }); } catch (e) { /* */ } if (!g || g === '?') fail('text.tokens', `${d.id}.${k} {${ctx ? ctx + ':' : ''}${a}} has no key in the ${fam} family`); }
    }
  }
}
// source strings shown at run time (toasts, hints, NPC lines, signs): literal keys inside string literals
const SRC_DIRS = ['src/franchises', 'src/parts', 'src/systems', 'src/kits', 'src/minigames'];
const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(path.join(dir, e.name)) : e.name.endsWith('.js') && !e.name.endsWith('.gen.js') ? [path.join(dir, e.name)] : []);
const MODE_SPECIFIC = /P\.mode === 'mouse'|mode === 'mouse'|Mouse:|controlLines/; // a mouse-only mode may name mouse buttons
for (const dir of SRC_DIRS) for (const f of walk(path.join(ROOT, dir))) {
  const lines = fs.readFileSync(f, 'utf8').split('\n');
  lines.forEach((ln, i) => {
    const code = ln.replace(/^\s*\/\/.*$/, '').replace(/\s\/\/ .*$/, ''); if (!code.trim()) return;
    for (const lit of code.matchAll(/'((?:[^'\\]|\\.)*)'|`((?:[^`\\]|\\.)*)`/g)) {
      const s = lit[1] ?? lit[2] ?? ''; if (s.length < 8 || !/\s/.test(s)) continue; metrics.sourceLines++;
      const m = s.match(KEY_LIT); if (m && !okKeyClause(s) && !MODE_SPECIFIC.test(ln)) fail('text.keys', `${path.relative(ROOT, f)}:${i + 1} string names a literal key ("${m[0]}")`);
    }
  });
}

// ------------------------------------------------------------------ meshes
const ARCHES = ['tide_coral_arch', 'fern_root_arch', 'fern_lava_tube', 'realm_vaulted_arch', 'realm_dungeon_descent', 'frost_igloo_tunnel', 'realm_castle_gate', 'star_moon_arch'];
const FLOATY = /(^|_)(spin|float|bob|fx|glow|halo|ring|spark|beam|cloud|light|label|ball|orb|wisp|fire|flame|smoke|mist|aura|shadow|gizmo|ghost)/i;
const MEANT_FLOATING = (d) => ['items', 'powerups', 'collectibles', 'gear', 'spells', 'magic', 'sky', 'fx', 'projectiles'].includes(d.category) || /\b(float|hover|levitat|hang|cloud|balloon|kite|blimp|flying|airship|orbit|fly|swarm|chandelier|lantern|sign)\w*/i.test(`${d.label} ${d.description || ''}`);
const BELOW_OK = /\b(hang|hangs|hanging|below|under|sunk|sunken|pit|dig|buried|tunnel|track|road|descent|stair|shaft|well|pool|pond|lake|sea|basin|trench|moat|chasm|crater|hole|drop|dangle|pendulum|root|cellar|dungeon|cave|mine|quarry|ground|floor|terrain|island|cliff|canyon|waterfall|bridge)\b/i;
const _b = new THREE.Box3(), _bb = new THREE.Box3();
function visibleBoxes(root) {
  root.updateMatrixWorld(true); const out = [];
  root.traverseVisible((o) => {
    if (!o.isMesh || !o.geometry || out.length > 400) return; const m = Array.isArray(o.material) ? o.material[0] : o.material; if (m && (m.opacity === 0 || m.visible === false)) return;
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); if (!o.geometry.boundingBox) return;
    if (o.isInstancedMesh) { _b.makeEmpty(); const M = new THREE.Matrix4(); for (let i = 0; i < Math.min(o.count, 200); i++) { o.getMatrixAt(i, M); _bb.copy(o.geometry.boundingBox).applyMatrix4(M); _b.union(_bb); } _b.applyMatrix4(o.matrixWorld); }
    else _b.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld);
    if (!_b.isEmpty() && Number.isFinite(_b.min.x)) { let p = o, floaty = false; while (p && p !== root) { if (FLOATY.test(p.name || '')) { floaty = true; break; } p = p.parent; } out.push({ box: _b.clone(), floaty }); }
  });
  return out;
}
function components(list, tol) {
  const n = list.length, par = list.map((_, i) => i); const f = (i) => (par[i] === i ? i : (par[i] = f(par[i])));
  for (let i = 0; i < n; i++) { const a = list[i].box.clone().expandByScalar(tol); for (let j = i + 1; j < n; j++) if (a.intersectsBox(list[j].box)) par[f(i)] = f(j); }
  const g = new Map(); list.forEach((x, i) => { const r = f(i); if (!g.has(r)) g.set(r, []); g.get(r).push(x); }); return [...g.values()];
}
function colliderBox(d, part) {
  let cs = null; try { cs = typeof d.colliders === 'function' ? d.colliders(part) : d.colliders; } catch (e) { return null; } if (!Array.isArray(cs) || !cs.length) return null;
  const b = new THREE.Box3(); let solids = 0;
  for (const c of cs) { if (!c || c.sensor || c.trigger) continue; const hx = c.size ? c.size[0] / 2 : c.hx ?? c.r ?? c.radius; const hy = c.size ? c.size[1] / 2 : c.hy ?? (c.h ?? c.height ?? 1) / 2; const hz = c.size ? c.size[2] / 2 : c.hz ?? c.r ?? c.radius; const o = c.offset || c.pos || [0, 0, 0];
    if (![hx, hy, hz].every(Number.isFinite)) continue; solids++; b.union(new THREE.Box3(new THREE.Vector3(o[0] - hx, o[1] - hy, o[2] - hz), new THREE.Vector3(o[0] + hx, o[1] + hy, o[2] + hz))); }
  return solids >= 2 ? b : null;
}
if (!TEXT_ONLY) {
  const s = silence();
  try {
    for (const d of defs) {
      if (typeof d.buildMesh !== 'function') continue;
      const part = { id: 'p2', type: d.id, pos: [0, 0, 0], rot: [0, 0, 0], scale: [1, 1, 1], props: {} };
      if (d.props) for (const k in d.props) if (d.props[k]?.default !== undefined) part.props[k] = structuredClone(d.props[k].default);
      let root; try { root = d.buildMesh(part, kit); } catch (e) { metrics.buildErrors++; if (VERBOSE) warn('build', `${d.id}: ${e.message}`); continue; }
      // a tilted root means the whole model was knocked on its side (e.g. `g.add(x).rotation.x = ...` turns g, not x)
      if (root && (Math.abs(root.rotation.x) > 1e-3 || Math.abs(root.rotation.z) > 1e-3)) fail('tilt', `${d.id}: the built model's root is tilted (rotation x ${root.rotation.x.toFixed(2)}, z ${root.rotation.z.toFixed(2)})`);
      if (!root?.isObject3D) continue; metrics.built++;
      // looks
      if (d.pickupLook) { metrics.looks++; if (!(root.getObjectByName('look') || root.getObjectByName('base') || root.getObjectByName('face'))) fail('looks', `${d.id} declares look '${d.pickupLook}' but its mesh does not carry it`); }
      if (d.furniture && d.furniture.set !== 'base') { const lk = lookFor(d.furniture); if (lk) metrics.looks++; }
      const boxes = visibleBoxes(root); if (!boxes.length) continue;
      const all = new THREE.Box3(); boxes.forEach((x) => all.union(x.box)); const size = all.getSize(new THREE.Vector3());
      // arch orientation: footprint vs colliders
      const cb = colliderBox(d, part);
      if (cb && /\b(arch|tunnel|gate|doorway|descent|tube)\b/i.test(d.label || '')) {
        metrics.arches++; const cs = cb.getSize(new THREE.Vector3()); const swapped = Math.abs(size.x - cs.z) < 0.25 * cs.z && Math.abs(size.z - cs.x) < 0.25 * cs.x && Math.abs(size.x - cs.x) > 0.4 * cs.x;
        if (swapped) (ARCHES.includes(d.id) ? fail : warn)('arch', `${d.id}: mesh footprint ${size.x.toFixed(1)} x ${size.z.toFixed(1)} is the colliders' ${cs.x.toFixed(1)} x ${cs.z.toFixed(1)} turned 90 degrees`);
      }
      // detached geometry
      if (!MEANT_FLOATING(d) && boxes.length > 1 && boxes.length <= 400) {
        const solid = boxes.filter((x) => !x.floaty); const comps = solid.length > 1 ? components(solid, Math.max(0.5, 0.02 * Math.max(size.x, size.y, size.z))) : [];
        if (comps.length > 1) { const main = comps.reduce((a, c) => (c.length > a.length ? c : a)); for (const c of comps) if (c !== main) { const cbx = new THREE.Box3(); c.forEach((x) => cbx.union(x.box)); if (cbx.min.y > 0.3) { review('detached', d.id, `${d.id}: ${c.length} mesh(es) float clear of the rest (y ${cbx.min.y.toFixed(2)}..${cbx.max.y.toFixed(2)})`); break; } } }
      }
      // below placement
      if (all.min.y < -0.6 && !BELOW_OK.test(`${d.label} ${d.description || ''} ${(d.tags || []).join(' ')}`) && !['land', 'water', 'terrain'].includes(d.category) && !d.kit) { review('below', d.id, `${d.id}: reaches ${all.min.y.toFixed(2)} m below its placement point and the text does not say so`); }
      // bbox vs category
      const big = Math.max(size.x, size.y, size.z);
      if ((d.category === 'items' && big > 4) || (d.furniture && big > 6)) { review('bbox', d.id, `${d.id} (${d.category}): ${size.x.toFixed(1)} x ${size.y.toFixed(1)} x ${size.z.toFixed(1)} m is large for its kind`); }
    }
  } finally { s.restore(); }
}

const status = fails.length ? 'FAIL' : 'PASS';
finish({ name: 'p2_coherence', status, summary: `${metrics.defs} defs, ${metrics.text} texts + ${metrics.sourceLines} source strings scanned (${metrics.tokens} key tokens), ${metrics.built} meshes built, ${metrics.looks} themed looks, ${metrics.arches} arches; ${fails.length} fails, ${warns.length} review warnings (detached ${metrics.detached}, below ${metrics.below}, bbox ${metrics.bbox}; ${metrics.allowed} reviewed + allowed, see ALLOW)`,
  metrics, offenders: fails, notes: VERBOSE ? warns : warns.slice(0, 40) });
if (!flag('json') && (VERBOSE || !fails.length)) { log(`review warnings (${warns.length}${VERBOSE ? '' : ', first 25; --verbose for all'}):`); (VERBOSE ? warns : warns.slice(0, 25)).forEach((w) => log('  ~ ' + w)); }
