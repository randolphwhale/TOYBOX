// Pieces built along a 2D Path (vw_path) remember where on it they stand, and go with it when it is bent, moved, turned round or renamed.
//   $on   = { path: <name>, s, side, turn }           any piece: metres along, metres toward the camera, degrees from facing the camera
//   $band = { path: <name>, s, ...the path's line }   Path Land, which is bent along the line (gfx/bandLand.js)
// Where a piece stands follows from its place on the path, so undo and redo of a reshaped path need nothing of their own.
//
//   keepBands(ed) -> K      installed once by the Editor (tools/bandTool.js); runs on the level's own change events
//     K.paths() / K.path(id | name) -> { id, name, band }     K.recOf(part) -> { path, s, side, turn, land } | null
//     K.put(part, path, near?) -> patch that puts the piece on the path where it stands       K.at(part, path, s, side, turn) -> patch
//     K.free(part) -> patch     K.session = null | { id, s }  (bands/build.js: new pieces join the path being built)
//   poseOn(band, rec) -> { pos: [x, z], deg }
import { BAND_TYPE, bandName, bandOf } from '../../motion/Band.js';
import { draft, landJoins } from '../../gfx/bandLand.js';
import { splitYaw, totalYawDeg } from '../surfaces.js';

export const LAND_TYPE = 'vw_path_land';
const SLIDERS = new Set(['moving_platform', 'signal_platform']);
const DEG = Math.PI / 180, r3 = (v) => Math.round(v * 1000) / 1000, r2 = (v) => Math.round(v * 100) / 100;
const NEAR = 1.5, FAR = 25; // m from the line: a new piece this close joins it; one dragged this far leaves it
const norm = (d) => ((d % 360) + 540) % 360 - 180;
const same = (a, b) => Math.abs(a[0] - b[0]) < 0.01 && Math.abs(a[1] - b[1]) < 0.01;

export function poseOn(band, rec) {
  const p = band.pos(rec.s, rec.land ? 0 : rec.side || 0); return { pos: [r3(p.x), r3(p.z)], deg: band.heading(rec.s) / DEG - 90 + (rec.land ? 0 : rec.turn || 0) };
}
// where a piece that stood `s` metres along the old line belongs on the new one: the level keeps its layout, only its route changes
export function carried(was, now) {
  const a = was.spec.pts, b = now.spec.pts, n = a.length, m = b.length;
  if (n === m && a.every((p, i) => same(p, b[n - 1 - i])) && !a.every((p, i) => same(p, b[i]))) return { turned: true, s: (s) => was.length - s };
  const k = Math.min(n, m) - (n === m ? 1 : 0); // the points at the far end that did not move
  if (!now.closed && k > 0 && !same(a[0], b[0]) && a.slice(n - k).every((p, i) => same(p, b[m - k + i]))) return { s: (s) => s + now.length - was.length }; // pulled out, or cut short, at its start
  return { s: (s) => s };
}

// a piece that is turned by its path takes its route along: the points of a $motion are not relative to the way the piece faces
function turnRoute(part, patch) {
  const m = part?.props?.$motion; if (patch.yaw === undefined || (!m?.pts && !m?.to) || m.track) return;
  const by = norm(totalYawDeg(patch) - totalYawDeg(part)) * DEG; if (Math.abs(by) < 1e-5) return;
  const c = Math.cos(by), s = Math.sin(by), turn = (v) => [r3(v[0] * c + v[2] * s), v[1], r3(-v[0] * s + v[2] * c)];
  patch.props = { ...patch.props, $motion: { ...m, ...(m.pts ? { pts: m.pts.map(turn) } : {}), ...(m.to ? { to: turn(m.to) } : {}) } };
}

export function keepBands(ed) {
  if (ed.bands) return ed.bands;
  const store = ed.store, known = new Map(); let busy = false;
  const K = ed.bands = { session: null };
  K.paths = () => [...known.values()];
  K.path = (key) => known.get(key) || K.paths().find((p) => p.name === key) || null;
  K.recOf = (part) => {
    const pr = part?.props, own = pr?.$band?.path ? pr.$band : pr?.$on?.path ? pr.$on : null;
    return own ? { path: own.path, s: +own.s || 0, side: own.side, turn: own.turn, land: own === pr.$band } : null;
  };
  const spec = (path, s, join) => ({ ...structuredClone(path.band.spec), s: r3(s), path: path.name, ...(join ? { join } : {}) });
  K.at = (part, path, s, side = 0, turn = 0) => {
    const land = part.type === LAND_TYPE, q = poseOn(path.band, { s, side, turn, land });
    return { pos: [q.pos[0], part.pos[1], q.pos[1]], ...splitYaw(q.deg), props: land ? { $band: spec(path, s, part.props?.$band?.join) } : { $on: { path: path.name, s: r3(s), side: r3(side), turn: r2(norm(turn)) } } };
  };
  K.put = (part, path, near = null, reach = 30) => {
    const b = path.band, q = b.nearest(part.pos[0], part.pos[2], near, reach);
    return K.at(part, path, q.s, q.side, totalYawDeg(part) - (b.heading(q.s) / DEG - 90));
  };
  K.free = (part) => ({ props: { [part.type === LAND_TYPE ? '$band' : '$on']: undefined, ...(part.type === LAND_TYPE ? { $band: { ...part.props.$band, path: undefined } } : {}) } });

  // Ground takes a moment to model. When a lot of it changes at once it is drawn plainly, then built properly one piece at a time.
  const rough = new Set(); let timer = 0;
  const build = () => { const id = rough.values().next().value; if (id === undefined) return; rough.delete(id); const p = store.get(id); if (p) ed.scene3d.add(p); if (rough.size) timer = setTimeout(build, 16); else { ed.updateGizmo?.(); ed.refreshHover?.(); } };
  const apply = (list) => {
    if (!list.length) return; const lands = ed.scene3d ? list.filter((q) => q.patch.props?.$band?.pts) : [];
    if (lands.length > 2 || rough.size) { draft.on = true; clearTimeout(timer); timer = setTimeout(build, 260); for (const q of lands) { rough.add(q.id); const e = ed.scene3d.entries.get(q.id); if (e) e.builtAt = 0; } }
    for (const q of list) turnRoute(store.get(q.id), q.patch);
    busy = true; try { store.patchParts(list); } finally { busy = false; draft.on = false; }
  };
  const rejoin = () => { // ground that runs on into ground is drawn as one
    const lands = store.parts.filter((p) => p.type === LAND_TYPE && p.props?.$band?.path), list = [];
    for (const [p, join] of landJoins(lands)) if (String(p.props.$band.join || [false, false]) !== String(join)) list.push({ id: p.id, patch: { props: { $band: { ...p.props.$band, join } } } });
    apply(list);
  };
  const follow = (part, rec, was, now, how) => {
    if (rec.side === undefined && !rec.land) { const q = was.nearest(part.pos[0], part.pos[2], rec.s, 4); rec.side = q.side; rec.turn = totalYawDeg(part) - (was.heading(rec.s) / DEG - 90); }
    const patch = K.at(part, now, how.s(rec.s), how.turned ? -(rec.side || 0) : rec.side, rec.turn);
    if (how.turned && rec.land && +part.props.rise) patch.props.rise = -part.props.rise;
    return { id: part.id, patch };
  };
  const learn = (part) => { const p = { id: part.id, name: bandName(part), band: bandOf(part) }; known.set(part.id, p); return p; };
  const freeName = (want, id) => {
    const taken = new Set(K.paths().filter((p) => p.id !== id).map((p) => p.name)); if (want && !taken.has(want)) return want;
    const stem = (want || 'Path').replace(/ \d+$/, ''); if (!taken.has(stem)) return stem; let n = 2; while (taken.has(`${stem} ${n}`)) n++; return `${stem} ${n}`;
  };
  function reset() { known.clear(); K.session = null; for (const p of store.parts) if (p.type === BAND_TYPE) learn(p); if (known.size) rejoin(); }
  function added(parts) {
    if (busy) return; const list = [];
    for (const p of parts) if (p.type === BAND_TYPE) { const name = freeName(bandName(p), p.id); if (name !== bandName(p)) apply([{ id: p.id, patch: { props: { name } } }]); learn(store.get(p.id)); }
    if (!known.size) return;
    const S = K.session && known.get(K.session.id);
    for (const p of parts) {
      if (p.type === BAND_TYPE) continue; const rec = K.recOf(p), on = rec && K.path(rec.path);
      if (on) list.push({ id: p.id, patch: K.put(p, on, rec.s) }); // a copy joins where it was put down
      else if (S) list.push({ id: p.id, patch: K.put(p, S, K.session.s, 60) });
      else if (!rec) { let best = null; for (const path of known.values()) { const q = path.band.nearest(p.pos[0], p.pos[2]); if (Math.abs(q.side) < (p.type === LAND_TYPE ? 6 : NEAR) && q.s > -1 && q.s < path.band.length + 1 && (!best || Math.abs(q.side) < best.d)) best = { d: Math.abs(q.side), path, s: q.s }; } if (best) list.push({ id: p.id, patch: K.put(p, best.path, best.s) }); }
    }
    // a new moving platform runs along the path, not across it toward the camera
    for (const q of list) {
      const p = store.get(q.id), o = p?.props?.offset, on = q.patch.props?.$on; if (!on || p.props.$on || p.props.$motion || !SLIDERS.has(p.type) || !Array.isArray(o) || o[0] || !o[2]) continue;
      const a = (90 - (on.turn || 0)) * DEG; q.patch.props.offset = [r3(o[2] * Math.sin(a)), o[1], r3(o[2] * Math.cos(a))];
    }
    apply(list); rejoin();
  }
  function changed(parts) {
    if (busy) return; const list = [], seen = new Set();
    for (const p of parts) if (p.type === BAND_TYPE) {
      const was = known.get(p.id); if (!was) { learn(p); continue; }
      const name = freeName(bandName(p), p.id); if (name !== bandName(p)) apply([{ id: p.id, patch: { props: { name } } }]);
      const now = learn(store.get(p.id)); if (now.band === was.band && now.name === was.name) continue;
      const how = carried(was.band, now.band);
      for (const q of store.parts) { const rec = K.recOf(q); if (rec?.path === was.name) { seen.add(q.id); list.push(follow(q, rec, was.band, now, how)); } }
    }
    for (const p of parts) {
      if (seen.has(p.id) || p.type === BAND_TYPE) continue; const rec = K.recOf(p), path = rec && K.path(rec.path); if (!path) continue;
      const want = poseOn(path.band, { ...rec, side: rec.side || 0 }), dx = p.pos[0] - want.pos[0], dz = p.pos[2] - want.pos[1], off = Math.hypot(dx, dz);
      const deg = Math.abs(norm(totalYawDeg(p) - want.deg)); if ((off < 0.012 && deg < 0.06) || (rec.side === undefined && !rec.land && off < 3)) continue;
      const from = ed.ptr?.kind === 'scale' && ed.ptr.base?.find((b) => b.id === p.id), r0 = from && K.recOf(from);
      if (r0) { // stretched from one end: the other end stays where it is
        const a = path.band.heading(r0.s), s = r0.s + (p.pos[0] - from.pos[0]) * Math.sin(a) + (p.pos[2] - from.pos[2]) * Math.cos(a);
        list.push({ id: p.id, patch: K.at(p, path, s, r0.side, r0.turn) }); continue;
      }
      let q = path.band.nearest(p.pos[0], p.pos[2], rec.s, 12); if (q.dist > 4) q = path.band.nearest(p.pos[0], p.pos[2]);
      if (Math.abs(q.side) > FAR || q.s < -FAR || q.s > path.band.length + FAR) { list.push({ id: p.id, patch: K.free(p) }); continue; }
      // moved along without being turned itself: it goes on facing the path as it did, round the bend too
      list.push({ id: p.id, patch: deg < 0.06 && rec.turn !== undefined ? K.at(p, path, q.s, q.side, rec.turn) : K.put(p, path, q.s, 4) });
    }
    apply(list); if (known.size) rejoin();
  }
  store.on('reset', reset); store.on('added', added); store.on('changed', changed);
  store.on('removed', (parts) => { for (const p of parts) known.delete(p.id); if (known.size) rejoin(); });
  reset(); return K;
}
