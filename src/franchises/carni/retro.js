import { mountSurface } from '../../collision/trackSolids.js';
// Wave 4B retro helpers (stream w4_retro). One identical copy per franchise folder (franchise chunks never import each other).
//   trackPiece(base, spec) -> part def: turns a franchise's old trackside kart prop (`base`: buildMesh / create -> Mech with kartHit /
//     colliders / hazard) into a REAL ribbon track piece (registerTrackPiece): the road is part of the piece, the machine is mounted on
//     or beside it (spec.mounts) and runs as a "rig" (the base entity, in its own mount frame) driven by the piece's entity, so its
//     kartHit / onFoot / animation code is unchanged. spec = {id?, label?, desc?, fam?, width?, surface?, theme?, edgeL?, edgeR?,
//     props? (extra piece props), map? ({baseProp: pieceProp}), drop? ([baseProp]), ops?(p, OPS) | geom?(p, OPS), mounts?(p) -> [{f,
//     lat, dy, yaw, seg, props}], kartZone?, solid? (false: no machine colliders)}
//   asGiver(npcDef): defineNPC townsfolk become RPG quest givers (the rpg kit's ! / ? marker): quests whose `giver` is their name.
//   markStructural(defs, ids): structural clockwork (platforms, gates, crushers: not meant to be defeated) -> def.structural = reason.
//   retroData(fr, defs, {legends, looks, structural}): the franchise's registry data in one call (legend cards, suit looks, structural
//     clockwork, townsfolk givers, boss-bar names for every boss def).
import { registerTrackPiece, pieceGeom, DECK_Y } from '../../parts/kit_kart_track.js';
import { defineLegendCard } from '../../systems/kitdata.js';
import { registerSuitLook } from '../../play/player/suitlook.js';
import { Entity } from '../../play/Entity.js';
import { toLocal, toWorld, V3 } from '../../parts/mech_util.js';

const DEG = Math.PI / 180;
const COMMON_KEYS = new Set(['width', 'surface', 'edgeL', 'edgeR', 'verge', 'theme', 'rollIn', 'stick', 'supports', 'aiSpeed']);
const rotXZ = (x, z, a) => { const c = Math.cos(a), s = Math.sin(a); return [x * c + z * s, -x * s + z * c]; };

// the mount frame (piece-local: x left, z along the road, y up from the piece origin) of one mount
function mountOf(g, m) {
  if (m.at) return { x: m.at[0], y: m.at[1], z: m.at[2], yaw: (m.yaw || 0) * DEG };
  const s = g?.segs?.[m.seg || 0];
  if (!s) return { x: m.lat || 0, y: m.dy || 0, z: m.z ?? 8, yaw: (m.yaw || 0) * DEG };
  const i = Math.round(Math.min(1, Math.max(0, m.f ?? 0.5)) * (s.n - 1)); const P = s.P[i], L = s.L[i], T = s.T[i]; const lat = m.lat || 0;
  return { x: P[0] + L[0] * lat, y: P[1] + L[1] * lat - DECK_Y + (m.dy || 0), z: P[2] + L[2] * lat, yaw: Math.atan2(T[0], T[2]) + (m.yaw || 0) * DEG };
}
function rigProps(part, spec, m) {
  const pp = spec.def ? { ...pieceProps(part, spec), ...(part.props || {}) } : (part.props || {}); const o = { ...pp };
  for (const [bk, pk] of Object.entries(spec.map || {})) { if (pp[pk] !== undefined) o[bk] = pp[pk]; else delete o[bk]; }
  return { ...o, ...(m.props || {}) };
}
// a collider desc moved into the piece frame (rotated by the mount yaw; boxes off the axes become polys)
function moveDesc(d, M) {
  const o = d.offset || [0, 0, 0]; const [x, z] = rotXZ(o[0], o[2], M.yaw); const off = [M.x + x, M.y + (o[1] || 0), M.z + z];
  const q = { ...d, offset: off };
  if (d.shape === 'box' && d.half) {
    const sn = Math.abs(Math.sin(M.yaw)), cs = Math.abs(Math.cos(M.yaw));
    if (cs > 0.999) return q;
    if (sn > 0.999) { q.half = [d.half[1], d.half[0]]; return q; }
    const [hx, hz] = d.half; return { shape: 'poly', offset: off, h: d.h, flags: d.flags, poly: [[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]].map(([a, b]) => rotXZ(a, b, M.yaw)) };
  }
  if (d.shape === 'poly' && d.poly) q.poly = d.poly.map(([a, b]) => rotXZ(a, b, M.yaw));
  if (d.shape === 'surface') return mountSurface(d,off,M.yaw);
  return q;
}
// race rivals (race handles over their kart bodies) seen as karts by rig code that scans ctx.world.entitiesInRadius for isKart
const FACADES = new WeakMap();
function facade(h) {
  let f = FACADES.get(h); if (f) return f;
  f = { isKart: true, isRivalFacade: true, alive: true, get pos() { return h.pos; }, get yaw() { return h.yaw; }, get speed() { return h.speed; }, set speed(v) { h.setSpeed?.(v); },
    get airborne() { return !!h.airborne; }, get boosting() { return (h.boostT || 0) > 0; }, get boostT() { return h.boostT || 0; }, get drifting() { return (h.driftTier || 0) > 0; },
    boost: (k, t, src) => h.boost?.(k, t, src), hitReact: (kind) => h.hit?.(kind), jump: (v) => h.jump?.(v) };
  FACADES.set(h, f); return f;
}
function proxyCtx(ctx, type, def) {
  const reg = ctx.registry;
  const r = reg ? new Proxy(reg, { get(t, k) { if (k === 'getDef') return (id) => (id === type ? def : t.getDef(id)); const v = t[k]; return typeof v === 'function' ? v.bind(t) : v; } }) : { getDef: (id) => (id === type ? def : null) };
  const near = (w) => (pos, rad, filter) => {
    const a = [...(w.entitiesInRadius?.(pos, rad, filter) || [])]; const R = ctx.kits?.kart?.race;
    for (const rc of R?.racers || []) { const h = rc.handle; if (!h || rc.isPlayer || h.kind === 'kit' || h.kind === 'foot' || !h.pos) continue; const f = facade(h); if (f.pos.distanceTo(pos) <= rad && (!filter || filter(f))) a.push(f); }
    return a;
  };
  let wp = null, wsrc = null;
  return new Proxy(ctx, { get(t, k) {
    if (k === 'registry') return r;
    if (k === 'world' && t.world) { if (wsrc !== t.world) { wsrc = t.world; const fn = near(t.world); wp = new Proxy(t.world, { get(o, q) { if (q === 'entitiesInRadius') return fn; const v = o[q]; return typeof v === 'function' ? v.bind(o) : v; } }); } return wp; }
    return t[k];
  } });
}
class RigHost extends Entity {
  constructor(part, ctx, spec) {
    super(part, ctx); this.kartPiece = true; this.alwaysActive = true; this.rigs = []; this.t = 0;
    const g = pieceGeom(part); const mounts = spec.mountsOf(pieceProps(part, spec));
    if (typeof spec.base.create === 'function') mounts.forEach((m, i) => {
      const M = mountOf(g, m); const w = toWorld(this, V3(M.x, M.y, M.z));
      const node = this.object3D.getObjectByName('frRig' + i);
      const type = spec.base.id + '~rig';
      const rdef = { ...spec.base, id: type, buildMesh: () => node || null, colliders: () => [] };
      const vpart = { id: (part.id || 'p') + '~' + i, type, pos: [w.x, w.y, w.z], yaw: (this.yaw + M.yaw) / DEG, scale: [1, 1, 1], props: rigProps(part, spec, m) };
      try { const rig = spec.base.create(vpart, proxyCtx(ctx, type, rdef)); if (rig) { rig.def = spec.base; rig.host = this; this.rigs.push(rig); } } catch (e) { console.error('[retro rig ' + part.type + ']', e); }
    });
  }
  update(dt) { this.t += dt; for (const r of this.rigs) { try { r.update?.(dt, r.ctx); } catch (e) { if (!this._err) { this._err = 1; console.error(e); } } } }
  kartHit(l, body) {
    for (const r of this.rigs) { if (typeof r.kartHit !== 'function') continue; const w = toWorld(this, V3(l.x, l.y, l.z)); const q = toLocal(r, w); const h = r.kartHit({ x: q.x, y: q.y, z: q.z }, body); if (h) return h; }
    return null;
  }
  // branch gates (the track service asks the segment owner: gate bit -> blocked for this kart) and lap news, from the rigs
  gateBlocked(bit, ent) { for (const r of this.rigs) { try { if (r.gateBlocked?.(bit, ent)) return true; } catch (e) { /* */ } } return false; }
  onLap(n) { for (const r of this.rigs) r.onLap?.(n); }
  onSignal(ch, on, ctx) { for (const r of this.rigs) r.onSignal?.(ch, on, ctx); }
  onRuleAction(verb, args, ctx) { let ok = false; for (const r of this.rigs) ok = !!r.onRuleAction?.(verb, args, ctx) || ok; return ok; }
  onHit(hit, ctx) { for (const r of this.rigs) r.onHit?.(hit, ctx); }
  dispose() { for (const r of this.rigs) { try { r.dispose?.(); } catch (e) { /* */ } } }
}
function pieceProps(part, spec) { const out = {}; for (const [k, d] of Object.entries(spec.def?.props || {})) out[k] = part.props?.[k] ?? d.default; return out; }

export function trackPiece(base, spec = {}) {
  const fr = spec.franchise || base.franchise || String(base.id).split('_')[0];
  const map = spec.map || {}; const mapped = new Set(Object.keys(map)); const drop = new Set(spec.drop || []);
  const props = {};
  for (const [k, d] of Object.entries(base.props || {})) { if (drop.has(k)) continue; if (mapped.has(k)) { props[map[k]] = d; continue; } if (!COMMON_KEYS.has(k) && k !== 'length') props[k] = d; }
  Object.assign(props, spec.props || {});
  const sp = { ...spec, base, mountsOf: (p) => { const m = spec.mounts ? spec.mounts(p) : [{ f: 0.5 }]; return Array.isArray(m) ? m : [m]; } };
  const decorate = (part, kit, g) => {
    const grp = kit.group(); const p = pieceProps(part, sp);
    sp.mountsOf(p).forEach((m, i) => {
      const M = mountOf(g, m); let mesh = null;
      try { mesh = base.buildMesh({ ...part, type: base.id, props: rigProps(part, sp, m) }, kit); } catch (e) { console.warn('[retro] mesh ' + base.id, e); }
      if (!mesh) return; const w = kit.group(mesh); w.name = 'frRig' + i; w.position.set(M.x, M.y, M.z); w.rotation.y = M.yaw; w.userData.refs = mesh.userData?.refs || {}; grp.add(w);
    });
    spec.decorate?.(part, kit, g, grp);
    return grp;
  };
  const geom = spec.geom || ((p, O) => ({ segs: [{ ops: spec.ops ? spec.ops(p, O) : [O.line(p.length ?? spec.length ?? 24)] }], zones: spec.zones ? spec.zones(p, O) : undefined }));
  if (!spec.geom && !spec.ops && !props.length) props.length = { type: 'number', label: 'Length', default: spec.length ?? 24, min: 8, max: 80, soft: [12, 48], hard: [8, 80], step: 1, tip: 'Length of the piece (m)' };
  const def = registerTrackPiece({
    id: spec.id || base.id, label: spec.label || base.label, desc: spec.desc || base.description, fam: spec.fam || 'hazards', franchise: fr,
    props, geom, width: spec.width, surface: spec.surface, edgeL: spec.edgeL, edgeR: spec.edgeR, theme: spec.theme, decorate, kartZone: spec.kartZone,
    create: (part, ctx) => new RigHost(part, ctx, sp),
    extraDef: { franchise: fr, tier: base.tier ?? 1, w4: true, ...(base.hazard ? { hazard: base.hazard } : {}), kartPiece: true, kartHazard: true, ...(spec.extraDef || {}) },
    tags: [...new Set([...(base.tags || []), 'track piece'])].filter((t) => !['kart', 'track', 'road'].includes(t)),
  });
  sp.def = def;
  if (spec.solid !== false && base.colliders) {
    const rib = def.colliders;
    def.colliders = (part) => {
      const out = [...(rib(part) || [])]; const g = pieceGeom(part); const p = pieceProps(part, sp);
      sp.mountsOf(p).forEach((m) => { const M = mountOf(g, m); let ds = []; try { ds = base.colliders({ ...part, type: base.id, props: rigProps(part, sp, m) }) || []; } catch (e) { ds = []; } for (const d of ds) { const q = d && moveDesc(d, M); if (q) out.push(q); } });
      return out;
    };
  }
  return def;
}

// ---------------------------------------------------------------- RPG: townsfolk as quest givers
const nrm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '');
export function asGiver(def) {
  if (!def || typeof def.create !== 'function' || def._giver) return def;
  const make = def.create; def._giver = true; def.questGiver = true; def.tags = [...new Set([...(def.tags || []), 'quest giver'])];
  def.create = (part, ctx) => {
    const e = make(part, ctx); if (!e) return e;
    Object.defineProperty(e, 'rpgQuestId', { configurable: true, set() {}, get() {
      const r = this.ctx?.kits?.rpg; if (!r?.quests || typeof r.questState !== 'function') return null;
      const me = nrm(this.displayName); let none = null;
      for (const [id, d] of r.quests) { if (!d?.giver || nrm(d.giver) !== me) continue; const st = r.questState(id); if (st === 'active') return id; if (st === 'none' && !none) none = id; }
      return none;
    } });
    return e;
  };
  return def;
}
export function markStructural(defs, ids, reason = 'structural clockwork: part of the course (a blast or a power star still breaks it)') {
  const want = new Set(ids); for (const d of defs) if (d && want.has(d.id)) { d.clockwork = d.clockwork || true; d.structural = reason; d.tags = [...new Set([...(d.tags || []), 'structural'])]; }
  return defs;
}

// closeFit(list, lay, close, start, idp, fill): tune two filler straights of a laid track list (fill.back: a straight running against
// the final heading; fill.side: one running across it) so the closing connector is a short forward link (about `gap` m, no sideways
// offset) instead of a U-turn back over the start. lay / close = layChain / closeChain of the kart kit.
export function closeFit(list, lay, close, start, idp, fill = {}, gap = 14) {
  const endOf = () => { const { parts, lastOut } = lay(list, start, idp); const c = close(parts, lastOut, idp + '_close'); return c?.props?.end || [0, 0, gap]; };
  const L = (i) => list[i][1]; const set = (i, v) => { L(i).length = Math.max(2, Math.round(v * 10) / 10); };
  for (let it = 0; it < 6; it++) {
    const e = endOf(); if (Math.abs(e[2] - gap) < 0.5 && Math.abs(e[0]) < 0.5) break;
    for (const [key, ax, want] of [['back', 2, gap], ['side', 0, 0]]) {
      const i = fill[key]; if (i == null) continue; const e0 = endOf(); const v0 = L(i).length; set(i, v0 + 1); const e1 = endOf(); const d = e1[ax] - e0[ax];
      if (Math.abs(d) < 0.05) { set(i, v0); continue; } set(i, v0 + 1 + (want - e1[ax]) / d);
    }
  }
  return list;
}

// ---------------------------------------------------------------- the franchise's registry data in one call
export const bossLabel = (d) => String(d?.label || d?.id || '').replace(/\s*\((mini-?boss|boss)[^)]*\)\s*/gi, ' ').replace(/^(MINI-?BOSS|BOSS)\s*:\s*/i, '').trim();
export function retroData(fr, defs, o = {}) {
  for (const L of o.legends || []) defineLegendCard(fr, L);
  for (const [id, look] of Object.entries(o.looks || {})) registerSuitLook(id, look);
  if (o.structural) markStructural(defs, o.structural, o.structuralWhy);
  for (const d of defs) {
    if (!d) continue;
    if (d.npc && !o.noGivers) asGiver(d);
    if ((d.boss || d.isBoss || d.miniboss || /\((mini-?)?boss/i.test(d.label || '')) && !d.bossName) d.bossName = (o.bossNames || {})[d.id] || bossLabel(d);
  }
  return defs;
}
