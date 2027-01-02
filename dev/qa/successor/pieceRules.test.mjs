// w's general rules for pieces, tried on every piece of the successor's toysets. A piece from legacy is checked the moment it joins a toyset.
//   node dev/qa/successor/pieceRules.test.mjs [--only=coin,tree] [--rule=solid,bounce] [--list] [--write]
//
// pieceRules.known.json
//   known:   { rule: [ids] }          pieces that broke the rule before it was checked. The lists only get shorter: the check fails when a listed
//                                     piece passes (take it off the list), and when a list holds an id it did not hold on `successor`.
//   allowed: { rule: { id: reason } } pieces the rule is not for (a coin is not solid). Every one needs a reason.
// Never add a new piece to `known` to get it through: fix the piece, or ask w.
// It also reads docs/successor/PIECE-CHECKLIST.md: every rule there says how it is checked, [check: name] or [by eye].
// --list prints every finding, --write records today's findings as known (only the merging thread, and only for a new rule).
import { SPLITS } from '../../../src/systems/pieceEra.js';
import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
import { ROOT, engine, makeWorld, stubInput, setInput, silence, installDomStub, seedRandom, onlyTokens, defMatches, opt, flag, finish, log } from '../lib.mjs';

installDomStub(); seedRandom(5);
{ const doc = globalThis.document, make = doc.createElement, deep = (t) => { const e = make(t); e.querySelector = () => deep('div'); return e; }; // displays look for their own children; the stub has none
  doc.createElement = deep; doc.createElementNS = (ns, t) => deep(t); doc.head = deep('head'); doc.body = deep('body'); }
const { registry, THREE, kit } = await engine(); { const s = silence(); await registry.ensureAll(); s.restore(); }
const { hasFixedSizes, sizePatch, sizedName, SIZES } = await import(path.join(ROOT, 'src/parts/sizes.js'));
const { kitsFor } = await import(path.join(ROOT, 'src/kits/load.js'));
const { systemsIn, systemOfType } = await import(path.join(ROOT, 'src/game/systems.js'));
const { SYSTEM } = await import(path.join(ROOT, 'src/game/systemsList.js'));
const { tileToScale } = await import(path.join(ROOT, 'src/terrain/index.js'));
const { measuresOf, measuredProps } = await import(path.join(ROOT, 'src/parts/measures.js'));
const { TOYPACKS } = await import(path.join(ROOT, 'src/toypacks/index.js'));

const FILE = path.join(ROOT, 'dev/qa/successor/pieceRules.known.json'), LIST = path.join(ROOT, 'docs/successor/PIECE-CHECKLIST.md');
const book = fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, 'utf8')) : { known: {}, allowed: {} };
const ruleOnly = opt('rule', ''), wantRule = (r) => !ruleOnly || ruleOnly.split(',').includes(r);
const toks = onlyTokens(), whole = !toks?.length;
const ALL = registry.allDefs().filter((d) => registry.toypackOf(d.id) && !d.hidden), defs = ALL.filter((d) => defMatches(d, toks));
const found = {}; // rule -> Map id -> what is wrong
const wrong = (rule, id, why) => { const m = (found[rule] ??= new Map()); if (!m.has(id)) m.set(id, why); };
const rules = []; const rule = (id, f) => { if (wantRule(id)) { rules.push(id); found[id] ??= new Map(); f && f(); } };

// ---------------------------------------------------------------- one piece on a wide floor
const r2 = (v) => Math.round(v * 100) / 100;
const defaults = (d) => { const o = {}; for (const k in d.props || {}) if (d.props[k]?.default !== undefined) o[k] = structuredClone(d.props[k].default); return o; };
const part = (d, props = {}, scale = [1, 1, 1], pos = [0, 0, 0]) => ({ id: 'it', type: d.id, pos, props: { ...defaults(d), ...props }, scale, yaw: 0, rot: 0 });
const errors = [];
async function stage(d, p = part(d), { settings = {}, start = [0, 0, -45] } = {}) {
  const parts = [{ id: 'floor', type: 'block', pos: [0, -1, 0], scale: [120, 1, 120], props: {}, yaw: 0, rot: 0 }, { id: 's', type: 'start', pos: start, scale: [1, 1, 1], props: {}, yaw: 0, rot: 0 }, p];
  errors.length = 0; const mute = silence(), was = console.error; console.error = (...a) => errors.push(a.map((x) => x?.stack || String(x)).join(' ').split('\n').slice(0, 2).join(' '));
  try {
    const w = await makeWorld({ name: 'rules', version: 1, settings: { killY: -60, ...settings }, ext: {}, parts }, { noBatch: true }), input = stubInput(); setInput(w, input);
    const tick = (n, f) => { const m = silence(), c = console.error; console.error = (...a) => errors.push(a.map((x) => x?.stack || String(x)).join(' ').split('\n').slice(0, 2).join(' ')); try { for (let k = 0; k < n; k++) { w.update(1 / 60); if (f?.(k)) return k; } return n; } finally { console.error = c; m.restore(); } };
    return { w, input, p: w.player, tick, e: w.entities.find((e) => e.part?.id === 'it') };
  } finally { console.error = was; mute.restore(); }
}
const isCreature = (d) => d.id !== 'start' && ['enemies', 'characters', 'mounts'].includes(d.category); // Lad himself has one size
const pickup = (d) => !!d.props?.collectRadius || ['powerups', 'gear', 'spells'].includes(d.category); // collected, not bumped into. Enemies react to touch instead, and water is swum in
const showsNothing = (o) => { let n = 0; o?.traverse((m) => { if (m.isMesh && seen(m)) n++; }); return !n; };
function seen(m) { // drawn, and solid-looking: not glass-thin light, not the blades of grass on terrain, not a flat picture of light
  for (let o = m; o; o = o.parent) if (o.visible === false) return false;
  if (m.name === 'grass-blades' || m.isSprite || !m.geometry?.attributes?.position) return false;
  const mt = [].concat(m.material)[0]; return !!mt && mt.visible !== false && !(mt.transparent && (mt.opacity < 0.35 || mt.blending === THREE.AdditiveBlending));
}
const guard = async (id, f) => { try { await f(); } catch (err) { wrong('works', id, 'threw ' + (err.stack || err).toString().split('\n').slice(0, 2).join(' ')); } };

// ---------------------------------------------------------------- rules read from the definition
rule('sizes', () => { // creatures come in S, Normal, L and XL and change name; land and decoration keep the slider
  for (const d of defs) {
    if (isCreature(d)) {
      if (!hasFixedSizes(d)) { wrong('sizes', d.id, 'a creature without the four sizes'); continue; }
      const names = SIZES.map((s) => sizedName(d, { type: d.id, ...sizePatch(d, s.id) })); if (new Set(names).size < 4) wrong('sizes', d.id, 'the name does not follow the size: ' + names.join(', '));
    } else if (['land', 'decor', 'water'].includes(d.category) && (hasFixedSizes(d) || d.scaleMode === 'none')) wrong('sizes', d.id, 'cannot be resized freely');
  }
});
const LOOKS = /colou?r|paint|palette|theme|trim|\bstyle\b|\blook\b(?! (at|around|outward))|tint|landscape|\bcoat\b/i;
rule('looks', () => { // an option about looks is in Appearance: def.appearanceOptions (word toggles) or def.palette
  for (const d of defs) for (const [k, p] of Object.entries(d.props || {})) {
    if (k.startsWith('$') || d.appearanceOptions?.some((o) => o.key === k) || p.hidden || !p.label) continue;
    if (p.type === 'color' || (['select', 'bool'].includes(p.type) && LOOKS.test(p.label) && !/while locked|swim|weather/i.test(p.label))) wrong('looks', d.id + '.' + k, `"${p.label}" is in the piece's own settings, not in Appearance`);
  }
});
const WORDS = [[/\b(ghost(ly)?|fake|phantom|intangible|permeable|pass[- ]through|no collision|not solid|non[- ]solid)\b/i, 'False'], [/\b(unseen|cannot be seen|can't be seen)\b/i, 'Invisible'], [/\b(dormant|inactive until|absent until)\b/i, 'Hidden']];
rule('words', () => { // Invisible, Hidden and False each mean one thing, and have no other names
  for (const d of defs) for (const [k, p] of Object.entries(d.props || {})) {
    if (k.startsWith('$')) continue;
    const opts = (p.options || []).map((o) => (Array.isArray(o) ? o[1] : o?.label ?? o)).join(' | ');
    for (const [re, word] of WORDS) for (const t of [p.label, opts]) if (re.test(t || '')) wrong('words', d.id + '.' + k, `"${t.slice(0, 80)}": the word is ${word}`);
    if (/\bhid(e|den)\b/i.test(p.label || '') && /in play/i.test(p.label)) wrong('words', d.id + '.' + k, `"${p.label}": there but unseen is Invisible`);
  }
});
// w, of the Signpost: "it will not have legible text on it from now on; it will be more like just a squiggle and will have to be interacted with".
// Every piece is built with odd words in its text settings, on a canvas that writes down what is written on it.
rule('signs', () => {
  const WORD = 'Zebra Quiz', real = globalThis.document; let said = [];
  const paint = () => new Proxy({ font: '10px x', measureText: (t) => ({ width: String(t).length * 6 }), fillText: (t) => said.push(String(t)), strokeText: (t) => said.push(String(t)), createLinearGradient: () => ({ addColorStop() {} }), createRadialGradient: () => ({ addColorStop() {} }), createPattern: () => ({}),
    getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }), createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }) }, { get: (t, k) => (k in t ? t[k] : () => {}), set: (t, k, v) => { t[k] = v; return true; } });
  globalThis.document = { ...real, __qaStub: undefined, createElement: (t) => (t === 'canvas' ? { width: 1, height: 1, style: {}, getContext: paint, toDataURL: () => '' } : real.createElement(t)) };
  const mute = silence(); let read = 0, nth = 0; // new words for every piece: a label drawn once is kept, and a second piece with the same one would seem to write nothing
  try {
    for (const d of defs) {
      const words = Object.entries(d.props || {}).filter(([, p]) => p?.type === 'text').map(([k]) => k); if (!words.length || !d.buildMesh) continue;
      said = []; let g = null; try { g = d.buildMesh(part(d, Object.fromEntries(words.map((k) => [k, WORD + ' ' + d.id.replace(/\D/g, '') + ++nth]))), kit); } catch { continue; } // `works` tells of one that does not build
      const info = g?.userData?.signRead; if (info) read++;
      if (said.some((t) => /zebra|quiz/i.test(t))) wrong('signs', d.id, 'writes the maker\'s words on itself. Show a squiggle, and let Lad read it with the interact key');
      else if (info && info.read !== 'always') wrong('signs', d.id, 'shows no words, so it must always be readable: read: \'always\' in readInfo()');
    }
  } finally { globalThis.document = real; mute.restore(); }
  if (whole && !read) wrong('signs', 'wooden_signpost', 'no sign was found to check');
});
rule('choices', () => { // a drop-down list in the settings has a value and a name to read for every choice, and starts on one of them
  for (const d of defs) for (const [k, p] of Object.entries(d.props || {})) {
    if (p?.type !== 'select' || !Array.isArray(p.options)) continue;
    const vals = p.options.map((o) => (o && typeof o === 'object' ? o.value : o)), blank = p.options.findIndex((o, i) => vals[i] === undefined || (o && typeof o === 'object' && vals[i] !== '' && !String(o.label ?? '').trim()));
    if (blank >= 0) wrong('choices', d.id + '.' + k, `choice ${blank + 1} is blank: write {value, label}`);
    else if (p.default !== undefined && !vals.includes(p.default)) wrong('choices', d.id + '.' + k, `starts on "${p.default}", which is not in the list`);
  }
});
rule('camera', () => { // how the camera treats a piece is set in the Camera section only
  for (const d of defs) for (const [k, p] of Object.entries(d.props || {})) if (!k.startsWith('$') && /camera/i.test(p.label || '')) wrong('camera', d.id + '.' + k, `"${p.label}" is a camera setting among the piece's own`);
});
rule('systems', () => { // whatever a piece switches on has a row in Systems & displays that names it; plain furniture switches on nothing
  for (const d of defs) {
    const l = { settings: { furniture: 99 }, ext: {}, parts: [part(d)] }, kits = kitsFor(l, true, true), rows = systemsIn(l);
    for (const k of kits) if (!SYSTEM[k]) wrong('systems', d.id, `switches on "${k}", which has no row in src/game/systemsList.js`); else if (!rows.get(k)?.types.includes(d.id)) wrong('systems', d.id, `the row "${k}" does not name it`);
    if (/^home_f_/.test(d.id) && kits.length) wrong('systems', d.id, 'furniture switches on ' + kits.join(', '));
  }
  // a remade piece has a new id: the system its legacy piece belonged to must still know it, or it stands there and does nothing
  for (const { from, to } of SPLITS) if (systemOfType(from) !== systemOfType(to)) wrong('systems', to, `belongs to ${systemOfType(to) || 'no system'}, but ${from}, which it remakes, belongs to ${systemOfType(from) || 'none'}`);
});
rule('texture', () => { // the terrain block, and land shapes that wear its texture, keep the pattern's size in metres when resized.
  // Only those: w said it of the terrain blocks ("I may have been talking about texture blocks, a particular piece"). On any other piece the pattern may grow with it.
  const m4 = new THREE.Matrix4(), v = [0, 1, 2].map(() => new THREE.Vector3());
  const measure = (d, scale) => { // per picture: metres along each of its two directions, weighted by area
    const p = part(d, {}, scale), root = d.buildMesh(p, kit); if (!root) return new Map(); tileToScale(root, scale); root.updateMatrixWorld(true);
    const S = new THREE.Matrix4().makeScale(...scale), out = new Map(); let n = 0;
    root.traverse((m) => {
      if (!m.isMesh || !m.geometry.attributes.uv) return; const mt = [].concat(m.material)[0], map = mt?.map; if (!mt?.userData?.terrain) return; if (!map || map.wrapS !== THREE.RepeatWrapping) return;
      const g = m.geometry, P = g.attributes.position, U = g.attributes.uv, I = g.index, c = (I || P).count; m4.multiplyMatrices(S, m.matrixWorld); let A = 0, lo = 0, hi = 0;
      for (let i = 0; i < c; i += 3 * Math.max(1, (c / 3 / 600) | 0)) {
        const q = [0, 1, 2].map((k) => (I ? I.getX(i + k) : i + k)); q.forEach((x, k) => v[k].fromBufferAttribute(P, x).applyMatrix4(m4));
        const e1 = v[1].clone().sub(v[0]), e2 = v[2].clone().sub(v[0]), rx = map.repeat?.x ?? 1, ry = map.repeat?.y ?? 1;
        const a = (U.getX(q[1]) - U.getX(q[0])) * rx, b = (U.getY(q[1]) - U.getY(q[0])) * ry, e = (U.getX(q[2]) - U.getX(q[0])) * rx, f = (U.getY(q[2]) - U.getY(q[0])) * ry, det = a * f - b * e; if (Math.abs(det) < 1e-9) continue;
        const du = e1.clone().multiplyScalar(f).addScaledVector(e2, -b).divideScalar(det), dv = e1.clone().multiplyScalar(-e).addScaledVector(e2, a).divideScalar(det), area = e1.cross(e2).length();
        A += area; lo += area * Math.log(du.length()); hi += area * Math.log(dv.length());
      }
      if (A) out.set(n++, [Math.exp(lo / A), Math.exp(hi / A)]);
    });
    return out;
  };
  const land = [];
  for (const d of defs) {
    const free = d.scaleMode === 'xyz' || !['uniform', 'none', 'rot', undefined].includes(d.scaleMode); if (d.scaleMode === 'none' || (!free && !['land', 'decor'].includes(d.category))) continue;
    const mute = silence(); try {
      const a = measure(d, [1, 1, 1]); let worst = 1; if (!a.size) continue; land.push(d.id);
      for (const s of free ? [[3, 1, 1], [1, 3, 1], [1, 1, 3]] : [[3, 3, 3]]) { const b = measure(d, s); if (b.size === a.size) for (const [k, x] of a) for (const i of [0, 1]) worst = Math.max(worst, b.get(k)[i] / x[i], x[i] / b.get(k)[i]); }
      if (worst > 1.45) wrong('texture', d.id, `three times the size draws its pattern ${r2(worst)} times as large`);
    } catch (e) { wrong('texture', d.id, 'threw ' + e.message); } finally { mute.restore(); }
  }
  if (whole && !land.includes('terrain_block')) wrong('texture', 'terrain_block', 'the terrain block was not measured'); log(`texture: ${land.length} terrain pieces (${land.join(', ')})`);
});

// ---------------------------------------------------------------- rules that need the piece in a level
// cost: a performance limit, not a style rule (w wants no piece plainer than its legacy version). Twice the guide in remodel/DETAIL.md, as remodel/CRAFT.md allows
// pickups whose shape w approved as it is, in two draws each: the boot's thick bolts, and the cape's folded cloth with its lining (one cloth, worked out once for all of them)
// Two of the black and white endings: two whole poles, and a cloth of checks cut finely enough to wave
// The Updraft Fan: five twisted blades under a guard, and the strokes of air, which are longer the higher it blows
// The two karts w approved, a few to a level: a painted shell cut from cross-sections, round wheels, and the Lassmobile's four curved mudguards
const APPROVED = { pu_zoom_boots: 330, pu_gilded_cape: 1050, race_finish: 600, md_finish_zone: 700, updraft_fan: 700, ladmobile: 2350, lassmobile: 3300 };
const DRAWS = 12, LIMIT = (d, e) => (d.id === 'boss_core' ? 3500 : APPROVED[d.id] ? APPROVED[d.id] : e?.isKartRacer || e?.isKartBoard || /^kart_(racer|rival)$/.test(d.id) ? 2000 : isCreature(d) && d.category === 'mounts' || d.category === 'vehicles' ? 1500 : d.category === 'characters' && d.id !== 'bt_world_pet' ? 2300 : d.category === 'enemies' ? 900
  : ['items', 'powerups', 'spells'].includes(d.category) && !e?.colliders?.some((c) => c.solid) ? 250 : 500);
const triangles = (o) => { let n = 0; o?.traverse((m) => { if (m.isMesh && seen(m)) { const g = m.geometry; n += ((g.index || g.attributes.position).count / 3) * (m.isInstancedMesh ? m.count : 1); } }); return Math.round(n); };
const draws = (o) => { let n = 0; o?.traverse((m) => { if (m.isMesh && seen(m)) n += Array.isArray(m.material) ? Math.max(1, m.geometry.groups.length) : 1; }); return n; };
const solidOf = (S) => { // the ride's fitted boxes stand in for its colliders, which only wake up beside the hero
  if (S.e && S.w.rides?._rides().includes(S.e)) { const s = S.w.rides._shell(S.e); S.w.rides._enable(s, null); }
};
// rays from four sides and from above: where the model is, and where something solid is
const ray = new THREE.Raycaster();
function compare(S, { step = 0.2, max = 22, gap = 0.25 } = {}) {
  const root = S.e.object3D, box = new THREE.Box3(), list = [], b1 = new THREE.Box3(); root.updateMatrixWorld(true);
  root.traverse((m) => { if (m.isMesh && seen(m)) { list.push(m); m.geometry.computeBoundingBox(); if (m.isInstancedMesh) m.computeBoundingSphere?.(); b1.copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld); box.union(b1); } }); if (!list.length) return null;
  const size = box.getSize(new THREE.Vector3()), lo = box.min, hi = box.max, D = new THREE.Vector3(), O = new THREE.Vector3(), opts = { filter: (c) => c.owner?.part?.id !== 'floor' && c.solid !== false && c.enabled !== false };
  const cols = S.w.col.query(lo.x - 1, lo.z - 1, hi.x + 1, hi.z + 1).filter(opts.filter), near = (x, y, z) => { let d = Infinity; for (const c of cols) d = Math.min(d, c.sdf(x, y, z)); return d; },
    // (just past a round edge a collider only knows how far down the ground is, so the places beside it are asked as well)
    off = (p) => { let d = near(p.x, p.y, p.z); for (let i = 0; i < 8 && d > gap; i++) d = Math.min(d, Math.max(0, near(p.x + Math.cos(i * Math.PI / 4) * gap * 0.7, p.y, p.z + Math.sin(i * Math.PI / 4) * gap * 0.7)) + gap * 0.7); return d; };
  let area = 0; const shown = [], hard = [];
  const shoot = (len, cell) => {
    ray.set(O, D); ray.near = 0; ray.far = len + 4; const v = ray.intersectObjects(list, false)[0]?.distance ?? Infinity, floor = D.y < 0 ? O.y - 0.06 : Infinity, c = S.w.col.raycast(O, D, len + 4, undefined, opts)?.dist ?? Infinity;
    if (v < floor) shown.push([O.clone().addScaledVector(D, v), cell, c > v + gap]); if (c < floor) hard.push([O.clone().addScaledVector(D, c), cell]); if (v < floor || c < floor) area += cell;
  };
  const y0 = Math.max(lo.y, 0.12), H = Math.max(0, hi.y - y0), grid = (a, b) => { const n = Math.max(1, Math.min(max, Math.round((b - a) / step))); return [Array.from({ length: n }, (_, i) => a + ((i + 0.5) * (b - a)) / n), (b - a) / n]; };
  const [ys, dy] = grid(y0, y0 + H), [xs, dx] = grid(lo.x, hi.x), [zs, dz] = grid(lo.z, hi.z);
  if (H > 0.05) for (const s of [-1, 1]) { for (const y of ys) for (const x of xs) { O.set(x, y, s < 0 ? lo.z - 2 : hi.z + 2); D.set(0, 0, -s); shoot(size.z, dx * dy); } for (const y of ys) for (const z of zs) { O.set(s < 0 ? lo.x - 2 : hi.x + 2, y, z); D.set(-s, 0, 0); shoot(size.x, dz * dy); } }
  for (const x of xs) for (const z of zs) { O.set(x, hi.y + 2, z); D.set(0, -1, 0); shoot(size.y, dx * dz); }
  const far = (p) => { let d = Infinity; for (const [q] of shown) { d = Math.min(d, q.distanceToSquared(p)); if (d < gap * gap) return false; } return true; };
  const open = shown.filter(([p, , through]) => through && off(p) > gap), extra = hard.filter(([p]) => far(p)), sum = (a) => a.reduce((n, x) => n + x[1], 0), at = (a) => (a[0] ? a[0][0].toArray().map(r2).join(', ') : '');
  return { area, open: sum(open), extra: sum(extra), openAt: at(open), extraAt: at(extra) };
}
// the hero lands on the piece from above, dropping or pounding: the fastest he then goes up
function landing(S, pound) {
  const { p, w, tick, e } = S, box = new THREE.Box3().setFromObject(e.object3D), top = Math.min(box.max.y, e.pos.y + 12), y = top + 1.4, hp = w.game.hearts;
  p.pos.set(e.pos.x, y, e.pos.z); p.vel.set(0, pound ? -30 : 0, 0); p._apiMoved = true; p.setState(pound ? 'pound' : 'fall'); if (pound) p.poundPhase = 1; p.grounded = p.body.grounded = false; p.body.groundCollider = null;
  let up = 0; tick(90, () => { up = Math.max(up, p.vel.y); return up > 3 && p.vel.y < up - 1; }); return { up, hurt: w.game.hearts < hp };
}
const pose = (o) => { const a = []; o?.traverse((m) => { a.push(...m.position.toArray(), ...m.quaternion.toArray(), ...m.scale.toArray()); }); return a; };

if (['solid', 'bounce', 'reacts', 'cost', 'works', 'planet'].some(wantRule)) {
  for (const r of ['works', 'solid', 'bounce', 'reacts', 'cost', 'planet']) rule(r);
  for (const d of defs) await guard(d.id, async () => {
    let S = await stage(d); S.tick(30); if (!S.e?.object3D) { S.w.dispose?.(); return; }
    if (errors.length) wrong('works', d.id, errors[0].slice(0, 200));
    if (wantRule('cost')) {
      const checkCost = (obj, most, look = '', maxDraws = DRAWS) => {
        const n = triangles(obj), calls = draws(obj), why = [n > most && `${n} triangles, ${most} at most`, calls > maxDraws && `drawn in ${calls} parts, ${maxDraws} at most`].filter(Boolean);
        if (look) {
          if (!n) wrong('works', d.id, `no visible ${look} road`);
          if (flag('list')) log(`Road ${look}: ${n} triangles, ${calls} draws`);
        }
        if (why.length) wrong('cost', d.id, (look ? look + ' ' : '') + 'too heavy to draw: ' + why.join('; '));
      };
      if (d.id === 'land_road') {
        // The default bend includes kerbs. Keep checking all three finishes and the usual draw limit.
        checkCost(S.e.object3D, 1700, 'tarmac');
        for (const [look, limit] of [['path', 1700], ['rainbow', 2288]]) {
          const sample = await stage(d, part(d, { look }));
          try {
            sample.tick(30);
            if (errors.length) wrong('works', d.id, errors[0].slice(0, 200));
            checkCost(sample.e?.object3D, limit, look);
          } finally { sample.w.dispose(); }
        }
      } else if (d.id === 'party_member') {
        // The default party member uses the playable hero model. Guard both measured costs.
        checkCost(S.e.object3D, 9416, '', 32);
      } else checkCost(S.e.object3D, LIMIT(d, S.e) * 2);
    }
    if (wantRule('solid') && !pickup(d) && d.category !== 'enemies' && d.category !== 'water' && !showsNothing(S.e.object3D)) {
      solidOf(S); const c = compare(S);
      if (c && c.open > 0.08 && c.open > c.area * 0.04) wrong('solid', d.id, `${Math.round((c.open / c.area) * 100)}% of what you see can be walked through, first at ${c.openAt}`);
      else if (c && c.extra > 0.25 && c.extra > c.area * 0.08) wrong('solid', d.id, `${Math.round((c.extra / c.area) * 100)}% is solid air, first at ${c.extraAt}`);
    }
    S.w.dispose();
    if (wantRule('planet') && d.props?.planet) { // solid land only, and the solid shape keeps to the model at normal size and at eight times
      if (d.category !== 'land') wrong('planet', d.id, 'only land can be a planet');
      for (const k of [1, 8]) {
        S = await stage(d, part(d, { planet: true }, [k, k, k])); S.tick(5); const special = S.e.colliders.find((c) => ['oneWay', 'climb', 'water', 'hazard', 'conveyor', 'bouncy'].some((x) => c.flags?.[x]) || !c.solid);
        if (special) wrong('planet', d.id, 'a planet is plain and solid, and this is ' + Object.keys(special.flags).filter((x) => special.flags[x]).join(', '));
        const c = compare(S, { gap: 0.25 + 0.05 * k }); if (c && c.open + c.extra > c.area * 0.06) wrong('planet', d.id, `at ${k}x the solid shape leaves the model on ${Math.round(((c.open + c.extra) / c.area) * 100)}% of it, first at ${c.openAt || c.extraAt}`);
        S.w.dispose();
      }
    }
    if (wantRule('bounce') || wantRule('reacts')) {
      S = await stage(d); S.tick(20); const a = landing(S, false); let moved = false;
      const onlyPull = S.e.movesAir && !S.e.colliders?.length; // nothing to land on: a pull that turns him over in the air is no bounce
      if (a.up > 3 && !a.hurt && !onlyPull && S.e.alive !== false) {
        S.tick(4); const now = pose(S.e.object3D); S.w.dispose(); S = await stage(d); S.tick(20); const still = await stage(d); still.tick(20);
        landing(S, false); still.tick(1); for (let k = 0; k < 20 && !moved; k++) { S.tick(1); const x = pose(S.e.object3D); still.tick(1); const y = pose(still.e.object3D); moved = x.length !== y.length || x.some((v, i) => Math.abs(v - y[i]) > 0.01); }
        still.w.dispose(); if (!moved && now.length) wrong('reacts', d.id, 'bounces the hero and does not move itself');
        S.w.dispose(); S = await stage(d); S.tick(20); const b = landing(S, true);
        if (!b.hurt && b.up < a.up * 1.15) wrong('bounce', d.id, `a pound gives ${r2(b.up)} m/s, a landing ${r2(a.up)}`);
      }
      S.w.dispose();
    }
    if (wantRule('works')) { // every size, and with its system switched off
      const sys = systemOfType(d.id), more = [];
      if (hasFixedSizes(d)) for (const s of SIZES) if (s.id !== 'm') { const q = sizePatch(d, s.id); more.push(['size ' + s.label, part(d, q.props, q.scale), {}]); }
      if (!hasFixedSizes(d) && d.scaleMode !== 'none') more.push(['twice as large', part(d, {}, [2, 2, 2]), {}]);
      if (sys) more.push([sys + ' switched off', part(d), { systems: { [sys]: { on: false } } }]);
      for (const [name, p, settings] of more) { const T = await stage(d, p, { settings }); T.tick(12); if (errors.length) wrong('works', d.id, name + ': ' + errors[0].slice(0, 200)); T.w.dispose(); }
    }
  });
}

// ---------------------------------------------------------------- size: arrows, Placement and outline tell the same story
rule('measures', () => {
  // `<id>.<setting>` is what goes on a list. Whatever a setting does to the model, the outline in the editor does too. A setting that is a
  // length and changes the model is a size: it is named in def.measures (src/parts/measures.js), so it stands under Placement.
  const LENGTH = /\b(width|height|depth|length|radius|size|span|thickness|spread|wide|tall|long)\b|\(m\)/i;
  const modelOf = (p, d) => { const mute = silence(); try { const m = d.buildMesh?.(p, kit); if (!m) return null; m.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(m); return b.isEmpty() ? null : b.getSize(new THREE.Vector3()).toArray(); } catch { return null; } finally { mute.restore(); } };
  const outline = (p, d) => { const s = d.sizeFor?.(p); return Array.isArray(s) && s.length === 3 ? s : d.size; };
  const shown = (s, p) => { try { return !s.hidden && !(s.hideIf && s.hideIf(p)) && !(s.showIf && !s.showIf(p)); } catch { return true; } };
  for (const d of defs) {
    const base = part(d), ways = [{}];
    if (typeof d.measures === 'function') for (const [k, s] of Object.entries(d.props)) if (s.type === 'select') for (const o of s.options || []) { const v = o?.value ?? o, q = part(d, { [k]: v }); if (JSON.stringify(measuresOf(d, q)) !== JSON.stringify(measuresOf(d, base))) ways.push({ [k]: v }); }
    for (const way of ways) {
      const p0 = part(d, way), m0 = modelOf(p0, d), s0 = outline(p0, d), M = measuresOf(d, p0), name = Object.values(way)[0] ? ` (${Object.values(way)[0]})` : '';
      if (!m0) continue;
      for (const [k, s] of Object.entries(d.props || {})) {
        if ((s.type || 'number') !== 'number' || k[0] === '$' || k === 'sectionCount' || !shown(s, p0)) continue; // Sections puts copies side by side
        const now = p0.props[k] ?? s.default, [lo, hi] = s.soft || [s.min, s.max];
        for (const v of [now + (hi - now) * 0.5, now + (lo - now) * 0.5].map((v) => (s.step >= 1 ? Math.round(v) : v))) {
          const q = part(d, { ...way, [k]: v }), m1 = modelOf(q, d); if (!m1 || Math.abs(v - now) < 1e-6) continue; const s1 = outline(q, d);
          const grew = m1.map((x, i) => x - m0[i]), out = s1.map((x, i) => x - s0[i]), i = grew.findIndex((x, i) => Math.abs(x - out[i]) > 0.5 + 0.12 * Math.abs(x));
          if (i >= 0) wrong('measures', `${d.id}.${k}`, `at ${r2(v)}${name} the model grows by ${r2(grew[i])} m in ${'xyz'[i]} and the outline by ${r2(out[i])} m`);
          else if (LENGTH.test(s.label || k) && !M.keys.includes(k) && grew.some((x) => Math.abs(x) > 0.3)) wrong('measures', `${d.id}.${k}`, `"${s.label || k}"${name} is a size, so name it in def.measures: it belongs under Placement, with an arrow where one can show it`);
        }
      }
      for (const [i, a] of ['x', 'y', 'z'].entries()) if (M[a]) { // the arrow reaches what it is pulled to
        const props = measuredProps(d, p0, { [a]: s0[i] * 1.4 }), s1 = props && outline(part(d, { ...way, ...props }), d);
        if (!props) wrong('measures', `${d.id}.${M[a].prop}`, `the ${a} arrow${name} does nothing: "${M[a].prop}" does not change the outline on that side`);
        else if (Math.abs(s1[i] - s0[i] * 1.4) > (M[a].whole ? M[a].per * 4 : 0.1)) wrong('measures', `${d.id}.${M[a].prop}`, `the ${a} arrow${name} pulled to ${r2(s0[i] * 1.4)} m gives ${r2(s1[i])} m`);
      }
    }
  }
});

// ---------------------------------------------------------------- rules about the code, by file
const js = (dir) => fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? js(dir + '/' + e.name) : /\.js$/.test(e.name) && !/\.gen\.js$/.test(e.name) ? [dir + '/' + e.name] : []));
const PLAY = ['src/play', 'src/parts', 'src/systems', 'src/kits', 'src/franchises'];
const scan = (id, dirs, re, why, skip = /$^/) => rule(id, () => { if (whole) for (const f of dirs.flatMap(js)) if (!skip.test(f)) for (const [i, l] of fs.readFileSync(path.join(ROOT, f), 'utf8').split('\n').entries()) if (re.test(l.replace(/\/\/.*$/, ''))) { wrong(id, f, `line ${i + 1}: ${why}`); break; } });
scan('timers', PLAY, /\b(setTimeout|setInterval)\s*\(/, 'play counts game time, so pausing stops it: no setTimeout', /editor|\/ui\/|\/hud/);
scan('falling', PLAY, /settings\??\.killY/, 'ask world.killY or world.deathZones', /src\/play\/(deathZones|World)\.js/);
scan('strike', ['src/parts', 'src/franchises', 'src/kits'], /\.attack\??\.(pressed|held)/, 'read strikeBtn(input) from src/input/strike.js', /kits\/kart/);
scan('audio', ['src'], /new\s+\(?(window\.)?(webkit)?AudioContext/i, 'sound goes through sfx or the music engine', /src\/(audio|music|sfx)/);
rule('leaves', () => { // foliage is never solid: a tree's only solid part is its trunk, and a bush has none
  const leafy = (d) => d.foliage || /(^|_)(tree|bush|shrub)(_|$)/.test(d.id);
  for (const d of defs) if (leafy(d)) for (const props of [{}, ...Object.entries(d.props || {}).flatMap(([k, v]) => (v?.options || []).map((o) => ({ [k]: Array.isArray(o) ? o[0] : o }))), ...(d.props?.height ? [{ height: d.props.height.max }] : [])]) for (const k of [1, 4]) {
    const p = part(d, props, [k, k, k]), cs = (typeof d.colliders === 'function' ? d.colliders(p) : d.colliders) || [], wide = Math.min(...(d.sizeFor?.(p) || d.size).filter((x, i) => i !== 1));
    for (const c of cs) { const f = c.flags || {}; if (f.sensor || f.solid === false) continue;
      if (f.foliage || c.shape !== 'cyl' || c.radius > wide * 0.32 || Math.hypot(c.offset?.[0] || 0, c.offset?.[2] || 0) > 0.05) wrong('leaves', d.id, `${JSON.stringify(props)}: a solid ${c.shape} ${c.radius ? r2(c.radius) + ' m wide each way ' : ''}that is not a trunk`); }
  }
});
rule('approved', () => { // a new look or a new piece is in the game only after w approved it: docs/successor/approved.json holds w's words
  if (!whole) return; const yes = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs/successor/approved.json'), 'utf8'));
  // a model counts once the game imports it: drafts for the gallery may lie in the same folders. _foliage.js is the tree's, and other _files of the world set are shared parts
  const live = js('src').filter((f) => !f.startsWith('src/successor/models/')).flatMap((f) => [...fs.readFileSync(path.join(ROOT, f), 'utf8').matchAll(/successor\/models\/(world|pieces)\/(\w+)\.js['"]/g)].map((m) => (m[2] === '_foliage' ? 'tree' : m[1] === 'world' && m[2][0] === '_' ? null : m[2]))).filter(Boolean);
  const ids = [...live, ...TOYPACKS.flatMap((p) => p.defs || []).flat(9).filter((d) => d?.id && !d.hidden).map((d) => d.id)];
  for (const id of new Set(ids)) if (!yes[id]?.words || !yes[id]?.date) wrong('approved', id, 'no approval by w in docs/successor/approved.json');
});

// ---------------------------------------------------------------- the verdict
const bad = [], say = (m) => { bad.push(m); log('FAIL ' + m); };
const allowed = (r, id) => book.allowed[r]?.[id], ofDefs = (id) => whole || defs.some((d) => d.id === id || id.startsWith(d.id + '.'));
if (flag('list')) for (const r of rules) { log(`\n${r}: ${found[r].size}`); for (const [id, why] of found[r]) log(`  ${allowed(r, id) ? 'allowed ' : (book.known[r] || []).includes(id) ? 'known ' : ''}${id}: ${why}`); }
if (flag('write')) { for (const r of rules) if (!book.known[r]) book.known[r] = [...found[r].keys()].filter((id) => !allowed(r, id)).sort(); fs.writeFileSync(FILE, JSON.stringify(book, null, 1).replace(/\[\s+("[^\]]*")\s+\]/g, (m, x) => '[' + x.replace(/\s*\n\s*/g, ' ') + ']') + '\n'); }
for (const r of rules) {
  const known = book.known[r] || [];
  for (const [id, why] of found[r]) if (!known.includes(id) && !allowed(r, id)) say(`${r}: ${id}: ${why}`);
  for (const id of known) if (ofDefs(id) && !found[r].has(id)) say(`${r}: ${id} follows the rule now. Take it off the list in pieceRules.known.json`);
  if (whole) for (const id of Object.keys(book.allowed[r] || {})) if (!found[r].has(id)) say(`${r}: ${id} needs no exception any more. Take it out of "allowed" in pieceRules.known.json`);
}
for (const [r, m] of Object.entries(book.allowed)) for (const [id, why] of Object.entries(m)) if (!(why?.length > 9)) say(`allowed ${r}: ${id} has no reason`);
if (whole && !ruleOnly) {
  const oldName = (id) => { const s = SPLITS.find((x) => id === x.to || id.startsWith(x.to + '.')); return s ? s.from + id.slice(s.to.length) : id; }; // a remade piece that got its own id brings its known faults along
  let before = null; try { before = JSON.parse(execFileSync('git', ['show', 'origin/successor:dev/qa/successor/pieceRules.known.json'], { cwd: ROOT, stdio: ['ignore', 'pipe', 'ignore'] }).toString()); } catch { log('(no earlier list to compare with)'); }
  for (const [r, ids] of Object.entries(before?.known || {})) for (const id of book.known[r] || []) if (!ids.includes(id) && !ids.includes(oldName(id))) say(`${r}: ${id} was added to the known list. The lists only get shorter: fix the piece instead`);
  // every rule in the checklist says how it is checked
  const names = new Set([...rules, ...['dev/qa', 'dev/qa/successor', 'dev/A'].flatMap((d) => fs.readdirSync(path.join(ROOT, d)).filter((f) => f.endsWith('.mjs')).map((f) => f.replace(/(\.test)?\.mjs$/, '')))]);
  const lines = fs.readFileSync(LIST, 'utf8').split('\n').map((l, i) => [l, i + 1]).filter(([l]) => l.startsWith('- [ ] '));
  for (const [l, n] of lines) {
    const m = l.match(/\[(check: [^\]]+|by eye)\]\s*$/); if (!m) { say(`checklist line ${n} does not say how it is checked. End it with [check: name] or [by eye]: ${l.slice(6, 80)}`); continue; }
    if (m[1] !== 'by eye') for (const c of m[1].slice(7).split(',').map((x) => x.trim()).filter((x) => x !== 'by eye')) if (!names.has(c)) say(`checklist line ${n} names a check that does not exist: ${c}`);
  }
}
const left = rules.reduce((n, r) => n + (book.known[r]?.length || 0), 0);
finish({ name: 'pieceRules', status: bad.length ? 'FAIL' : 'PASS', summary: `${rules.length} rules on ${defs.length} pieces, ${left} known faults left to fix` });
process.exit(process.exitCode || 0);
