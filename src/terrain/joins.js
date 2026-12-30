// Terrain blocks that touch or overlap and look the same are drawn as one shape: no inner walls, no covered grass. Only the picture
// changes; every block keeps its own collision, selection and settings.
//   joinClusters(parts, defOf, { skip, fate }) -> [{ lead, members: [part], blocks: [{ lo, hi, faces }], rigid, sig }]
//     lead: the part whose frame the joined model is built in; blocks: every member's box in that frame, in metres. sig changes exactly
//     when the model has to be rebuilt.
//   joinTerrain(world) -> { touch(entity), update(), reveal(camera), dispose() }   play: joins at level start. When something that no setting
//     or rule told of beforehand takes a block away after all, those that are left join again.
// A part takes part when its def has `joins: true`, whose buildMesh(part, kit, blocks) then draws the joined shape. It stays on its own when:
//   its "Touching terrain" option is off; it looks different (style, colours, sides); it is a planet, invisible or run on a signal; or anything in the level can move, hide or remove it without the others: its own
//   motion, starting hidden, or a rule, cutscene or challenge (terrain/fates.js). Blocks that all of these take together join among themselves.
// Blocks at any angle to each other join as well. Then every one draws itself, without an edge where the others carry on
//   (gfx/landBuilder.js), and each entry of `blocks` also has land: { size, pos, turn, shape, grass }.
// False terrain joins like the rest, or everybody could see which wall to walk through (w, 27 Dec 2026). The joined shape has no walls between
//   a false block and its neighbours, so those are drawn while Lad or the camera is inside; and a false block that reveals the path clears its
//   own part of the shape (gfx/passage.js).
import { pinGround } from '../gfx/pinGround.js';
import { partYaw } from '../core/math.js';
import { partGroups } from '../core/LevelStore.js';
import { GRASS_FACES, grassFacesOf, landFacesOf } from '../gfx/terrainBlock.js';
import { dress } from '../gfx/appearance.js';
import { obstruct, passageThrough } from '../gfx/passage.js';
import { fatesOf } from './fates.js';
import { boxOf, isBent, placeAll, placeOne } from './landShapes.js';
import { fieldOf, hollowSolids } from './hollow.js';

// How far apart two boxes standing upright are, seen from above. Negative: that deep in each other
function gapOf(a, b) {
  let most = -Infinity; for (const [p, q] of [[a, b], [b, a]]) { const c = Math.cos(p.turn), s = Math.sin(p.turn), t = q.turn - p.turn, C = Math.abs(Math.cos(t)), S = Math.abs(Math.sin(t)), x = q.mid[0] - p.mid[0], z = q.mid[1] - p.mid[1];
    most = Math.max(most, Math.abs(x * c - z * s) - p.half[0] - q.half[0] * C - q.half[1] * S, Math.abs(x * s + z * c) - p.half[1] - q.half[0] * S - q.half[1] * C); } return most;
}
// The faces of a piece that are grass, when it is not just its top
const grassOf = (p, def) => { const g = p.props?.grass; if (!Array.isArray(g) || !def.grassFaces) return null; const on = landFacesOf(g, def.grassFaces === true ? GRASS_FACES : def.grassFaces); return on.join() === 'top' ? null : on; };
// A piece as a box standing upright
const itemOf = (p, defOf) => { const def = defOf(p), full = [0, 1, 2].map((a) => def.size[a] * (Math.abs(p.scale?.[a]) || 1)), shape = def.landShape?.(p), box = boxOf(shape, full), size = box?.size || full, turn = partYaw(p), c = Math.cos(turn), s = Math.sin(turn), mid = box ? [p.pos[0] + box.at[0] * c + box.at[1] * s, p.pos[2] - box.at[0] * s + box.at[1] * c] : [p.pos[0], p.pos[2]]; return { p, size, turn, mid, half: [size[0] / 2, size[2] / 2], lo: p.pos[1], hi: p.pos[1] + size[1], far: Math.hypot(size[0], size[2]) / 2, shape: box ? { ...shape, at: box.at, high: full[1] } : shape, pos: [mid[0], p.pos[1], mid[1]], only: p.props?.sides !== 'covered', grass: grassOf(p, def) }; };
// (its box says little about a Pipe, a Ring or land with a bent outline: what stands under an arch, or in the hole, does not touch it)
const touching = (A, B) => { if (!boxesTouch(A, B)) return false; const odd = (i) => ['ring', 'path', 'drawn'].includes(i.shape?.kind), [R, O] = odd(A) ? [A, B] : [B, A]; if (odd(R) && !isBent(O.shape)) { const a = R.placed ||= placeOne(R), b = O.placed ||= placeOne(O), on = (p, q) => [...p.outline, ...(p.hole || [])].some((v) => q.plan(v.x, v.z) < TOUCH); return on(a, b) || on(b, a) || a.outline.some((p, i) => { const q = a.outline[(i + 1) % a.outline.length]; return b.plan((p.x + q.x) / 2, (p.z + q.z) / 2) < TOUCH; }); }
  const [P, Q] = isBent(A.shape) ? [A, B] : [B, A]; if (!isBent(P.shape)) return true; const a = P.placed ||= placeOne(P), b = Q.placed ||= placeOne(Q); return a.touches(b) || !!b.touches?.(a); };
const boxesTouch = (A, B) => { const tall = Math.min(A.hi, B.hi) - Math.max(A.lo, B.lo); if (tall < -TOUCH) return false; const gap = gapOf(A, B); return !(gap > TOUCH || gap > -TOUCH && tall < TOUCH); };
// The sets of blocks that touch and are not all in line with each other
function atAngles(list, defOf) {
  const items = list.map((p) => itemOf(p, defOf));
  const line = (a, b) => { const t = (a.turn - b.turn) / (Math.PI / 2); return Math.abs(t - Math.round(t)) < 0.001; }; if (items.every((i) => !i.shape && line(i, items[0]))) return [];
  const up = items.map((_, i) => i), root = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, order = items.map((_, i) => i).sort((a, b) => items[a].mid[0] - items[a].far - items[b].mid[0] + items[b].far);
  for (let a = 0; a < order.length; a++) for (let b = a + 1; b < order.length; b++) { const A = items[order[a]], B = items[order[b]]; if (B.mid[0] - B.far > A.mid[0] + A.far + TOUCH) break;
    if (!touching(A, B)) continue; const x = root(order[a]), y = root(order[b]); up[Math.max(x, y)] = Math.min(x, y); }
  const sets = new Map(); items.forEach((it, i) => { const r = root(i); if (!sets.has(r)) sets.set(r, []); sets.get(r).push(it); });
  return [...sets.values()].filter((s) => s.length > 1 && s.every((i) => i.only) && s.some((i) => i.shape || !line(i, s[0])));
}
const TOUCH = 0.02, LEVEL = [0.2, 0.02, 0.2], // walls this close to level with each other are drawn level; heights stay true, because Lad stands on them
  LOOK = ['sides', 'style', 'paletteWash', 'passage'], SAME = { stepped: 'v2', strata: 'v1' }; // the bent pieces' names for the same looks
const TURN = { top: 'top', bottom: 'bottom', front: 'right', right: 'back', back: 'left', left: 'front' }; // a quarter turn left
const obj = (v) => (v && typeof v === 'object' ? v : null);

const rigidName = (p) => { const m = obj(p.props?.$motion); return m?.rigid ? (typeof m.rigid === 'string' ? m.rigid : partGroups(p)[0]) || null : null; };
// what must be equal for two blocks to join; null = never joins
// false terrain: 'plain' never shows itself, 'reveal' clears when Lad walks in
const falseKind = (p) => (obj(p.props?.$look)?.passage ? 'reveal' : p.props?.passage === 'scenery' ? 'plain' : '');
function joinKey(p, def, rigid, fate) {
  const pr = p.props || {}, look = obj(pr.$look) || {};
  if (!def?.joins || pr.join === 'off' || pr.sectionCount > 1 || pr.surfaceMoon || pr.planet || look.invisible || look.channel) return null;
  const own = rigidName(p), ride = own ? [own] : partGroups(p).filter((g) => rigid.has(g));
  if (ride.length > 1 || (obj(pr.$motion) && !own)) return null;
  let hidden = ''; if (pr.$hidden) { hidden = partGroups(p)[0]; if (!hidden) return null; }
  const goes = fate ? fate(p) : ''; if (goes === null) return null;
  const { passage, radius, ...seen } = look; // being false is a secret: it never counts as looking different
  return JSON.stringify([def.joinsAs || p.type, LOOK.map((k) => { const v = (k === 'passage' && pr[k] === 'scenery' ? null : pr[k]) ?? def.props?.[k]?.default ?? null; return SAME[v] || v; }), seen, ride[0] || '', hidden, goes]);
}

// Blocks placed or sized by hand end up a little out of line, and a wall that ought to be one face then showed each block's own rounded
// edge as a seam. Edges that nearly meet are drawn at one place: the closest first, thin blocks less far than thick ones, and never both
// sides of one block together. The place most blocks agree on wins, then the earliest block's, but no edge moves more than half of LEVEL.
export function level(blocks) {
  for (const a of [0, 1, 2]) {
    const seen = new Map(); blocks.forEach((b, i) => { for (const side of ['lo', 'hi']) { const v = b[side][a], far = Math.min(LEVEL[a], (b.hi[a] - b.lo[a]) / 5); if (!seen.has(v)) seen.set(v, { v, n: 0, first: i, far, ids: new Set() }); const e = seen.get(v); e.n++; e.far = Math.min(e.far, far); e.ids.add(i); } });
    const list = [...seen.values()].sort((x, y) => x.v - y.v).map((e) => ({ lo: e.v, hi: e.v, far: e.far, ids: e.ids, all: [e] }));
    for (;;) { let at = -1, gap = Infinity;
      for (let i = 0; i + 1 < list.length; i++) { const A = list[i], B = list[i + 1], g = B.lo - A.hi; if (g < gap && B.hi - A.lo <= Math.min(A.far, B.far) + 1e-6 && ![...A.ids].some((q) => B.ids.has(q))) { gap = g; at = i; } }
      if (at < 0) break; const [B] = list.splice(at + 1, 1), A = list[at]; A.hi = B.hi; A.far = Math.min(A.far, B.far); A.all.push(...B.all); for (const q of B.ids) A.ids.add(q); }
    const to = new Map(); for (const g of list) { if (g.all.length < 2) continue; const best = g.all.reduce((m, e) => (e.n > m.n || (e.n === m.n && e.first < m.first) ? e : m)), at = Math.min(g.lo + LEVEL[a] / 2, Math.max(g.hi - LEVEL[a] / 2, best.v)); for (const e of g.all) to.set(e.v, at); }
    if (to.size) for (const b of blocks) for (const side of ['lo', 'hi']) b[side][a] = to.get(b[side][a]) ?? b[side][a];
  }
  return blocks;
}

export function joinClusters(parts, defOf, { skip, fate } = {}) {
  const rigid = new Set(); for (const p of parts) { const g = rigidName(p); if (g) rigid.add(g); }
  const kinds = new Map();
  for (const p of parts) { const def = defOf(p); if (!def?.joins || skip?.(p)) continue; const k = joinKey(p, def, rigid, fate); if (!k) continue; if (!kinds.has(k)) kinds.set(k, []); kinds.get(k).push(p); }
  // Land without walls of its own, a hill, goes with whatever it touches, whichever way the walls there look
  const loose = [...kinds].flatMap(([k, list]) => list.filter((p) => defOf(p).joinsAnySides).map((p) => ({ p, k })));
  for (let again = loose.length > 0; again;) { again = false;
    for (const l of loose) { if (l.set) continue; const same = JSON.parse(l.k);
      for (const [k, list] of kinds) { const other = JSON.parse(k); if (k === l.k || JSON.stringify([other[0], other[1].slice(1), other.slice(2)]) !== JSON.stringify([same[0], same[1].slice(1), same.slice(2)])) continue;
        if (!list.some((q) => touching(itemOf(l.p, defOf), itemOf(q, defOf)))) continue; kinds.set(l.k, kinds.get(l.k).filter((q) => q !== l.p)); list.push(l.p); l.k = k; l.set = again = true; break; } } }
  const out = [];
  for (const [key, whole] of kinds) {
    const angled = whole.length > 1 ? atAngles(whole, defOf) : [], taken = new Set(angled.flatMap((s) => s.map((i) => i.p))), list = whole.filter((p) => !taken.has(p) && !defOf(p).landShape); // (land that is no block has only this way of joining)
    for (const set of angled) { const L = set[0], c = Math.cos(L.turn), s = Math.sin(L.turn), r5 = (v) => Math.round(v * 1e4) / 1e4;
      const blocks = set.map((i) => { const x = i.mid[0] - L.p.pos[0], z = i.mid[1] - L.p.pos[2], pos = [x * c - z * s, i.lo - L.lo, x * s + z * c].map(r5), turn = r5(i.turn - L.turn), C = Math.abs(Math.cos(turn)), S = Math.abs(Math.sin(turn)), w = i.half[0] * C + i.half[1] * S, d = i.half[0] * S + i.half[1] * C;
        return { lo: [pos[0] - w, pos[1], pos[2] - d].map(r5), hi: [pos[0] + w, pos[1] + i.size[1], pos[2] + d].map(r5), faces: ['top'], land: { size: i.size.map(r5), pos, turn, seed: i.p.id, ...(i.grass ? { grass: i.grass } : {}), ...(i.shape ? { shape: i.shape } : {}) } }; });
      out.push({ lead: L.p, members: set.map((i) => i.p), blocks, rigid: !!JSON.parse(key)[3], sig: JSON.stringify([L.p.id, L.p.scale, key, set.map((i) => i.p.id), blocks]) }); }
    // sort into frames: blocks a quarter turn apart share one
    const frames = [];
    for (const p of list) { const yaw = partYaw(p); let f = frames.find((q) => { const t = (yaw - q.yaw) / (Math.PI / 2); return Math.abs(t - Math.round(t)) < 0.001; }); if (!f) frames.push(f = { yaw, cos: Math.cos(yaw), sin: Math.sin(yaw), items: [] });
      const def = defOf(p), s = [0, 1, 2].map((a) => def.size[a] * (Math.abs(p.scale?.[a]) || 1)), q = ((Math.round((yaw - f.yaw) / (Math.PI / 2)) % 4) + 4) % 4, [x, y, z] = p.pos, at = [x * f.cos - z * f.sin, y, x * f.sin + z * f.cos], w = q & 1 ? s[2] : s[0], d = q & 1 ? s[0] : s[2];
      let faces = grassFacesOf(p.props?.grass ?? ['top']); for (let i = 0; i < q; i++) faces = faces.map((n) => TURN[n]);
      f.items.push({ p, at, lo: [at[0] - w / 2, y, at[2] - d / 2], hi: [at[0] + w / 2, y + s[1], at[2] + d / 2], faces }); }
    for (const { items } of frames) {
      if (items.length < 2) continue;
      const order = items.map((_, i) => i).sort((a, b) => items[a].lo[0] - items[b].lo[0]), up = items.map((_, i) => i), root = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
      for (let a = 0; a < order.length; a++) for (let b = a + 1; b < order.length; b++) { const A = items[order[a]], B = items[order[b]]; if (B.lo[0] > A.hi[0] + TOUCH) break;
        let deep = 0, apart = false; for (let k = 0; k < 3; k++) { const o = Math.min(A.hi[k], B.hi[k]) - Math.max(A.lo[k], B.lo[k]); if (o < -TOUCH) apart = true; else if (o > Math.min(TOUCH, (A.hi[k] - A.lo[k]) / 2, (B.hi[k] - B.lo[k]) / 2)) deep++; }
        if (!apart && deep >= 2) { const x = root(order[a]), y = root(order[b]); up[Math.max(x, y)] = Math.min(x, y); } } // a shared edge or corner is not touching
      const sets = new Map(); items.forEach((it, i) => { const r = root(i); if (!sets.has(r)) sets.set(r, []); sets.get(r).push(it); });
      for (const set of sets.values()) { if (set.length < 2) continue;
        const L = set[0], t = ((partYaw(L.p) - frames.find((f) => f.items === items).yaw) / (Math.PI / 2)), turns = ((-Math.round(t) % 4) + 4) % 4; // into the lead's own frame
        const r5 = (v) => Math.round(v * 1e4) / 1e4, blocks = set.map((it) => { let lo = it.lo.map((v, k) => v - L.at[k]), hi = it.hi.map((v, k) => v - L.at[k]), faces = it.faces;
          for (let i = 0; i < turns; i++) { [lo, hi] = [[lo[2], lo[1], -hi[0]], [hi[2], hi[1], -lo[0]]]; faces = faces.map((n) => TURN[n]); } return { lo: lo.map(r5), hi: hi.map(r5), faces }; }); level(blocks);
        out.push({ lead: L.p, members: set.map((it) => it.p), blocks, rigid: !!JSON.parse(key)[3], sig: JSON.stringify([L.p.id, L.p.scale, key, set.map((it) => it.p.id), blocks]) }); }
    }
  }
  return out;
}

export function joinTerrain(world) {
  const defOf = (p) => world.deps.registry?.getDef?.(p.type), all = world.entities.filter((e) => e.part && defOf(e.part)?.joins);
  if (all.length < 2) return null;
  const fate = fatesOf(world.level, defOf), parts = all.map((e) => e.part), byPart = new Map(all.map((e) => [e.part, e])), alone = new Set(), own = new Map(); // own: entity -> its single-block meshes
  let shapes = [], dirty = false; const memberOf = new Map(), left = new WeakSet(); // left: gone and dealt with
  const gone = (e) => e.alive === false || !!e.inactive, box = (e) => own.get(e).at;
  for (const e of all) { const meshes = []; e.object3D?.traverse((o) => { if (o.isMesh) meshes.push(o); }); own.set(e, { meshes, at: meshes[0]?.parent || e.object3D }); }
  const unbatch = (e) => { if (e._batched && world._batch) { try { world._batch.unbatch(e); } catch (err) { /* already out */ } } };
  const single = (e, on) => { const o = own.get(e); for (const m of o.meshes) { if (on) o.at.add(m); else m.removeFromParent(); } };
  const drop = (s) => { unbatch(s.lead); s.through?.dispose(); s.release?.(); for (const [e, c, was] of s.solids) { e.removeCollider(c); if (was && e.alive !== false) for (const d of was) put(e, d); } s.model.traverse((o) => o.geometry?.dispose()); s.model.removeFromParent(); for (const e of s.members) { memberOf.delete(e); if (e.alive !== false) single(e, true); } };
  const pose = (e, l) => { const x = e.pos.x - l.pos.x, z = e.pos.z - l.pos.z, c = Math.cos(l.yaw), s = Math.sin(l.yaw); return [x * c - z * s, e.pos.y - l.pos.y, x * s + z * c, e.yaw - l.yaw]; };
  function solve() {
    dirty = false; const want = new Map(joinClusters(parts, defOf, { fate, skip: (p) => { const e = byPart.get(p); return alone.has(e) || gone(e) || !e.object3D; } }).map((c) => [c.sig, c]));
    shapes = shapes.filter((s) => { if (want.has(s.sig)) { want.delete(s.sig); return true; } drop(s); return false; });
    for (const c of want.values()) {
      const lead = byPart.get(c.lead), members = c.members.map((p) => byPart.get(p)); let model;
      try { model = defOf(c.lead).buildMesh(c.lead, world.ctx.kit, c.blocks); } catch (err) { console.error('[terrain joins]', err); continue; }
      const look = c.lead.props?.$look; const paint = (m) => { if (look) dress(m, look, true, defOf(c.lead), c.lead); return m; }, release = obstruct(world, paint(model), look);
      const fake = members.map((e) => falseKind(e.part)), through = fake.some(Boolean) ? passageThrough(world, { model, members, fake, blocks: c.blocks, scale: lead.scale.toArray(), build: (blocks) => paint(defOf(c.lead).buildMesh(c.lead, world.ctx.kit, blocks)) }) : null;
      for (const e of members) { unbatch(e); single(e, false); }
      box(lead).add(model); model.updateMatrixWorld(true); if (!lead._static) pinGround(model); const s = { sig: c.sig, lead, members, model, through, release, rigid: c.rigid, solids: solidsOf(c, members, fake) }; if (!s.rigid) s.at = members.map((e) => pose(e, lead)); for (const e of members) memberOf.set(e, s); shapes.push(s);
    }
  }
  const put = (e, d) => { const h = e.addCollider(d); if (e.inactive) h.enabled = false; return h; };
  // What is solid between them besides the pieces themselves, and the land that a Pipe has hollowed out, which takes the place of the whole
  // piece: [entity, collider, what it stands in for]. (False land is not solid)
  function solidsOf(c, members, fake) { const out = [], list = c.blocks.map((b) => b.land); if (!list[0]) return out;
    members.forEach((e, i) => { const def = defOf(e.part); if (fake[i] || !def.joinSolids) return; const { solid, ...flags } = e.colliderDescs?.[0]?.flags || {}; for (const d of def.joinSolids(e.part, list, i, flags)) out.push([e, put(e, d)]); });
    if (list.some((b) => b.shape?.kind === 'pipe')) placeAll(list).forEach((p, i) => { const e = members[i], own = [...(e.colliders || [])], d = own.map((c) => c.desc), k = e.scale.toArray(), box = boxOf(list[i].shape, list[i].size), field = d.length === 1 && ['box', 'surface'].includes(d[0].shape); if (fake[i] || !p.hollows?.length || !own.length || !box && !field) return;
      const made = box ? hollowSolids(fieldOf(p, box, k), p, k, box.at) : hollowSolids(d[0], p, k); for (const c of own) e.removeCollider(c); made.forEach((q, j) => out.push([e, put(e, q), j ? null : d])); });
    return out; }
  // hidden groups join as if shown, so they are ready the moment they appear
  solve();
  return {
    get shapes() { return shapes; },
    touch(e) { if (!own.has(e)) return; const out = gone(e); if (out && left.has(e)) return; if (out) left.add(e); else left.delete(e); dirty = true; },
    update() {
      for (const s of shapes) if (!s.rigid) for (let i = 0; i < s.members.length; i++) { const p = pose(s.members[i], s.lead), q = s.at[i]; if (Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) + Math.abs(p[2] - q[2]) + Math.abs(p[3] - q[3]) > 0.004) { alone.add(s.members[i]); dirty = true; } } // a rule carried it off
      if (dirty) solve();
    },
    reveal(camera) { for (const s of shapes) s.through?.update(camera); }, // once a frame, when Lad and the camera are in place
    dispose() { for (const s of shapes) { s.through?.dispose(); s.release?.(); } for (const s of shapes) s.model.traverse((o) => o.geometry?.dispose()); shapes = []; },
  };
}
