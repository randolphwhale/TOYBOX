// What fills the groove between a Pipe's round rim and the land it meets (terrain/pipeLand.js): the Pipe's own faces, carried on to a sharp
// edge, which eases back into the round one where the other land ends. Its faces keep the grass or earth they have, and a rim that looks up gets grass, so that it is one ground with the land beside it.
import * as THREE from 'three';
import { terrainEarth, terrainGrass } from './terrainBlock.js';
import { turfOf } from '../play/bends.js';
import { alongFill, rimCut } from '../terrain/pipeLand.js';
import { geometry, toPart } from './planetMesh.js';

class Net {
  constructor() { this.p = []; this.n = []; this.t = []; this.c = []; this.i = []; }
  put(p, n, t = [0, 0], c = 1) { this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); this.t.push(...t); this.c.push(c, c, c); return this.p.length / 3 - 1; }
  tri(a, b, c) { const P = this.p, N = this.n, e = (i, k) => P[i * 3 + k] - P[a * 3 + k], x = [e(b, 1) * e(c, 2) - e(b, 2) * e(c, 1), e(b, 2) * e(c, 0) - e(b, 0) * e(c, 2), e(b, 0) * e(c, 1) - e(b, 1) * e(c, 0)], s = x.reduce((m, v, k) => m + v * (N[a * 3 + k] + N[b * 3 + k] + N[c * 3 + k]), 0); if (Math.hypot(...x) < 1e-9) return; if (s >= 0) this.i.push(a, b, c); else this.i.push(a, c, b); }
  rows(list) { for (let j = 1; j < list.length; j++) for (let i = 1; i < list[j].length; i++) { const A = list[j - 1], B = list[j]; this.tri(A[i - 1], A[i], B[i]); this.tri(A[i - 1], B[i], B[i - 1]); } }
  mesh(mat) { if (!this.i.length) return null; const m = new THREE.Mesh(toPart(geometry(this.p, this.n, this.t, this.i, this.c), [1, 1, 1]), mat); m.castShadow = m.receiveShadow = true; return m; }
}
// In the Pipe's own frame, in metres. sides: 'stepped' or 'strata'
export function pipeFill(piece, { sides, palette }) {
  const { round, fills } = piece, g = new THREE.Group(), T = round.thick / 2, deep = turfOf(round, { sides }), turf = terrainGrass(palette), earth = terrainEarth(palette), green = new Net(), brown = new Net(), strata = sides === 'strata', mat = strata ? earth.strata() : earth.stepped(2)[0].mat, tile = earth.tile;
  const rimSink = (r) => deep * r.ease + 0.03 * (r.ease > 0.99); // (its faces come up to it, or there would be a slit between them)
  for (const f of fills) {
    const rows = alongFill(piece, f).map(({ m, ease }) => ({ m, ease, ...f.at(m), cut: rimCut(piece, f, ease) })), grassy = (k) => !round.grass || k === round.grass;
    const uv = (m, w) => [m / tile, strata ? 0.37 : w / tile], pull = (e) => { const t = Math.max(0, e * 5 - 4); return (deep + 0.05) * t; }; // where it ends it sinks into the Pipe's own rim
    const put = (net, r, q, sink, w) => net.put(r.p.clone().addScaledVector(r.n, q.up - q.n * sink).addScaledVector(r.o, q.out - q.o * sink), r.n.clone().multiplyScalar(q.n).addScaledVector(r.o, q.o), uv(r.m, w), 0.95);
    for (const k of [1, -1]) { // the faces, on to where the edge begins to round off
      const grass = grassy(k), first = (r) => r.cut[k > 0 ? 0 : 9]; (grass ? green : brown).rows(rows.map((r) => [{ up: k * T, out: 0, n: k, o: 0 }, { ...first(r), n: k, o: 0 }].map((q, i) => put(grass ? green : brown, r, q, grass ? pull(r.ease) : f.up ? deep * (1 - 0.9 * (1 - r.ease)) : i ? rimSink(r) : deep, q.out)))); }
    // the edge itself. Earth lies as much deeper as on the Pipe's own rim, but not where it meets the other land
    { const net = f.up ? green : brown; net.rows(rows.map((r) => r.cut.map((q, i) => put(net, r, q, f.up ? pull(r.ease) : rimSink(r), i < 5 ? 0 : 2 * T)))); }
    for (const [r, k] of [[rows[0], -1], [rows.at(-1), 1]]) if (r.ease < 0.01) { // an end that does not ease off is cut flat
      const n = r.n.clone().cross(r.o).multiplyScalar(k * (f.end ? -f.k : f.k) || 1), way = f.at(r.m - k * 0.01).p.sub(r.p); if (n.dot(way) > 0) n.negate();
      const ids = [{ up: T, out: 0 }, ...r.cut, { up: -T, out: 0 }].map((q) => brown.put(r.p.clone().addScaledVector(r.n, q.up).addScaledVector(r.o, q.out), n, uv(q.out, q.up), 0.85)); for (let i = 2; i < ids.length; i++) brown.tri(ids[0], ids[i - 1], ids[i]); }
  }
  for (const m of [green.mesh(turf.wrapped()), brown.mesh(mat)]) if (m) g.add(m); return g;
}
