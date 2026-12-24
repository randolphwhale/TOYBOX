// Terrain blocks that touch or overlap and look the same are drawn as one shape: no inner walls, no covered grass. Only the picture
// changes; every block keeps its own collision, selection and settings.
//   joinClusters(parts, defOf, { skip }) -> [{ lead, members: [part], blocks: [{ lo, hi, faces }], rigid, sig }]
//     lead: the part whose frame the joined model is built in; blocks: every member's box in that frame, in metres. sig changes exactly
//     when the model has to be rebuilt.
//   joinTerrain(world) -> { touch(entity), update(), dispose() }   play: joins at level start, and again among those that are left when one
//     appears, vanishes, breaks or is moved on its own.
// A part takes part when its def has `joins: true`, whose buildMesh(part, kit, blocks) then draws the joined shape. It stays on its own when:
//   its "Touching terrain" option is off; it looks different (style, colours, sides); it is turned by anything but quarter turns against the
//   others; it is a planet, invisible, false or run on a signal; or it moves or starts hidden by itself. A group that moves as one piece, or whose
//   blocks all start hidden, joins inside the group.
import { pinGround } from '../gfx/pinGround.js';
import { partYaw } from '../core/math.js';
import { partGroups } from '../core/LevelStore.js';
import { grassFacesOf } from '../gfx/terrainBlock.js';
import { dress } from '../gfx/appearance.js';

const TOUCH = 0.002, LOOK = ['sides', 'style', 'paletteWash', 'passage'];
const TURN = { top: 'top', bottom: 'bottom', front: 'right', right: 'back', back: 'left', left: 'front' }; // a quarter turn left
const obj = (v) => (v && typeof v === 'object' ? v : null);

const rigidName = (p) => { const m = obj(p.props?.$motion); return m?.rigid ? (typeof m.rigid === 'string' ? m.rigid : partGroups(p)[0]) || null : null; };
// what must be equal for two blocks to join; null = never joins
function joinKey(p, def, rigid) {
  const pr = p.props || {}, look = obj(pr.$look) || {};
  if (!def?.joins || pr.join === 'off' || pr.sectionCount > 1 || pr.surfaceMoon || pr.planet || look.invisible || look.channel || look.passage || pr.passage === 'scenery') return null;
  const own = rigidName(p), ride = own ? [own] : partGroups(p).filter((g) => rigid.has(g));
  if (ride.length > 1 || (obj(pr.$motion) && !own)) return null;
  let hidden = ''; if (pr.$hidden) { hidden = partGroups(p)[0]; if (!hidden) return null; }
  return JSON.stringify([p.type, LOOK.map((k) => pr[k] ?? def.props?.[k]?.default ?? null), look, ride[0] || '', hidden]);
}

export function joinClusters(parts, defOf, { skip } = {}) {
  const rigid = new Set(); for (const p of parts) { const g = rigidName(p); if (g) rigid.add(g); }
  const kinds = new Map();
  for (const p of parts) { const def = defOf(p); if (!def?.joins || skip?.(p)) continue; const k = joinKey(p, def, rigid); if (!k) continue; if (!kinds.has(k)) kinds.set(k, []); kinds.get(k).push(p); }
  const out = [];
  for (const [key, list] of kinds) {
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
        let deep = 0, apart = false; for (let k = 0; k < 3; k++) { const o = Math.min(A.hi[k], B.hi[k]) - Math.max(A.lo[k], B.lo[k]); if (o < -TOUCH) apart = true; else if (o > TOUCH * 2) deep++; }
        if (!apart && deep >= 2) { const x = root(order[a]), y = root(order[b]); up[Math.max(x, y)] = Math.min(x, y); } } // a shared edge or corner is not touching
      const sets = new Map(); items.forEach((it, i) => { const r = root(i); if (!sets.has(r)) sets.set(r, []); sets.get(r).push(it); });
      for (const set of sets.values()) { if (set.length < 2) continue;
        const L = set[0], t = ((partYaw(L.p) - frames.find((f) => f.items === items).yaw) / (Math.PI / 2)), turns = ((-Math.round(t) % 4) + 4) % 4; // into the lead's own frame
        const r5 = (v) => Math.round(v * 1e4) / 1e4, blocks = set.map((it) => { let lo = it.lo.map((v, k) => v - L.at[k]), hi = it.hi.map((v, k) => v - L.at[k]), faces = it.faces;
          for (let i = 0; i < turns; i++) { [lo, hi] = [[lo[2], lo[1], -hi[0]], [hi[2], hi[1], -lo[0]]]; faces = faces.map((n) => TURN[n]); } return { lo: lo.map(r5), hi: hi.map(r5), faces }; });
        out.push({ lead: L.p, members: set.map((it) => it.p), blocks, rigid: !!JSON.parse(key)[3], sig: JSON.stringify([L.p.id, L.p.scale, key, set.map((it) => it.p.id), blocks]) }); }
    }
  }
  return out;
}

export function joinTerrain(world) {
  const defOf = (p) => world.deps.registry?.getDef?.(p.type), all = world.entities.filter((e) => e.part && defOf(e.part)?.joins);
  if (all.length < 2) return null;
  const parts = all.map((e) => e.part), byPart = new Map(all.map((e) => [e.part, e])), alone = new Set(), own = new Map(); // own: entity -> its single-block meshes
  let shapes = [], dirty = false; const memberOf = new Map(), left = new WeakSet(), off = new Set(); // left: gone and dealt with; off: apart for a moment (entity.apart), such as a brick that hops
  const gone = (e) => e.alive === false || !!e.inactive, box = (e) => own.get(e).at;
  for (const e of all) { const meshes = []; e.object3D?.traverse((o) => { if (o.isMesh) meshes.push(o); }); own.set(e, { meshes, at: meshes[0]?.parent || e.object3D }); }
  const unbatch = (e) => { if (e._batched && world._batch) { try { world._batch.unbatch(e); } catch (err) { /* already out */ } } };
  const single = (e, on) => { const o = own.get(e); for (const m of o.meshes) { if (on) o.at.add(m); else m.removeFromParent(); } };
  const drop = (s) => { unbatch(s.lead); s.model.traverse((o) => o.geometry?.dispose()); s.model.removeFromParent(); for (const e of s.members) { memberOf.delete(e); if (e.alive !== false) single(e, true); } };
  const pose = (e, l) => { const x = e.pos.x - l.pos.x, z = e.pos.z - l.pos.z, c = Math.cos(l.yaw), s = Math.sin(l.yaw); return [x * c - z * s, e.pos.y - l.pos.y, x * s + z * c, e.yaw - l.yaw]; };
  function solve() {
    dirty = false; off.clear(); for (const e of all) if (e.apart) off.add(e); const want = new Map(joinClusters(parts, defOf, { skip: (p) => { const e = byPart.get(p); return alone.has(e) || gone(e) || e.apart || !e.object3D; } }).map((c) => [c.sig, c]));
    shapes = shapes.filter((s) => { if (want.has(s.sig)) { want.delete(s.sig); return true; } drop(s); return false; });
    for (const c of want.values()) {
      const lead = byPart.get(c.lead), members = c.members.map((p) => byPart.get(p)); let model;
      try { model = defOf(c.lead).buildMesh(c.lead, world.ctx.kit, c.blocks); } catch (err) { console.error('[terrain joins]', err); continue; }
      const look = c.lead.props?.$look; if (look) dress(model, look, true, defOf(c.lead), c.lead);
      for (const e of members) { unbatch(e); single(e, false); }
      box(lead).add(model); model.updateMatrixWorld(true); if (!lead._static) pinGround(model); const s = { sig: c.sig, lead, members, model, rigid: c.rigid }; if (!s.rigid) s.at = members.map((e) => pose(e, lead)); for (const e of members) memberOf.set(e, s); shapes.push(s);
    }
  }
  // hidden groups join as if shown, so they are ready the moment they appear
  solve();
  return {
    get shapes() { return shapes; },
    touch(e) { if (!own.has(e)) return; const out = gone(e); if (out && left.has(e)) return; if (out) left.add(e); else left.delete(e); dirty = true; },
    update() {
      for (const e of off) if (!e.apart) dirty = true;
      for (const s of shapes) if (!s.rigid) for (let i = 0; i < s.members.length; i++) { const p = pose(s.members[i], s.lead), q = s.at[i]; if (Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) + Math.abs(p[2] - q[2]) + Math.abs(p[3] - q[3]) > 0.004) { alone.add(s.members[i]); dirty = true; } } // a rule carried it off
      if (dirty) solve();
    },
    dispose() { for (const s of shapes) s.model.traverse((o) => o.geometry?.dispose()); shapes = []; },
  };
}
