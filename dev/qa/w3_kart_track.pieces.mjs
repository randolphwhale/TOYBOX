// W3-02: drive a bot kart across every kart track piece (straight -> piece -> straight) and report pieces it cannot cross
// node dev/qa/w3_kart_track.pieces.mjs [filter] [--json] [--soft]
import * as THREE from 'three';
import path from 'path';
import { ROOT, FILTER, installDomStub, engine, makeWorld, stubInput, setInput, finish, log, flag } from './lib.mjs';
installDomStub(); await engine();
const K = await import(path.join(ROOT, 'src/parts/kit_kart_track.js'));
const TR = await import(path.join(ROOT, 'src/kits/kart/track/index.js'));
await import(path.join(ROOT, 'src/kits/kart/physics/index.js'));
// pieces that end in the air by design (the next piece is wherever the maker puts the landing)
const OPEN_AIR = new Set(['kt_kite_launcher', 'kt_cannon_ramp', 'kt_gap_jump', 'kt_ramp_jump']);
const rows = [], fails = [];
const ribbons = K.default.filter((d) => d.kartTrack && (!FILTER || d.id.includes(FILTER)));
for (const d of ribbons) {
  const list = [['kt_straight', { length: 24 }], [d.id, {}], ['kt_straight', { length: 40 }]];
  const { parts } = K.layChain(list, { pos: [0, 12, 0], yaw: 0 }, "p");
  const kp = K.localToWorld(parts[0], [0, K.DECK_Y, 3]);
  const lvl = { version: 1, name: d.id, settings: { killY: -120, kits: { kart: true } }, parts: [{ id: 'g', type: 'ground_slab', pos: [0, -40, 40], rot: 0, yaw: 0, scale: [40, 1, 40], props: {} }, ...parts,
    { id: 'kart', type: 'kart_racer', pos: kp, rot: 0, yaw: 0, scale: [1, 1, 1], props: {} }, { id: 'st', type: 'start', pos: [kp[0] + 6, kp[1] + 1, kp[2]], rot: 0, yaw: 0, scale: [1, 1, 1], props: {} }] };
  let w; try { w = await makeWorld(lvl, { noBatch: true }); } catch (e) { fails.push(`${d.id}: world ${e.message}`); continue; }
  const inp = stubInput(); inp.trick = { held: false }; setInput(w, inp);
  const k = w.entities.find((e) => e.isKart); w.player.mount(k); const T = TR.trackFor(w.ctx); T.ensure();
  const lastSegs = new Set(T.segs.filter((s) => s.part.id === 'p3').map((s) => s.id)); let reached = false, cranes = 0, t = 0, nan = false, minUp = 1;
  k.kb.onCrane = () => cranes++;
  for (let i = 0; i < 60 * 25 && !reached; i++) {
    const sf = k.surf; let steer = 0;
    if (sf) { const a = T.routePoint(sf.d + 8 + Math.abs(k.speed) * 0.3, 0); if (a) { const r = k.kb._right(new THREE.Vector3()); const lat = (a.pos[0] - k.pos.x) * r.x + (a.pos[1] - k.pos.y) * r.y + (a.pos[2] - k.pos.z) * r.z; steer = Math.max(-1, Math.min(1, lat * 0.25)); } }
    inp.move.x = steer; inp.move.z = 1; w.update(1 / 60); t += 1 / 60;
    if (!Number.isFinite(k.pos.x + k.pos.y + k.pos.z)) { nan = true; break; }
    minUp = Math.min(minUp, k.kb.up.y);
    if (k.kb.mode === 'track' && lastSegs.has(k.kb.seg)) reached = true;
    if (cranes > 1) break;
  }
  const ok = reached && !nan && (cranes === 0 || OPEN_AIR.has(d.id));
  rows.push({ id: d.id, ok, t: +t.toFixed(1), cranes, minUp: +minUp.toFixed(2), segs: T.segs.length, links: T.stats().links });
  if (!ok && !OPEN_AIR.has(d.id)) fails.push(`${d.id}: ${nan ? 'NaN' : reached ? 'crane' : 'did not reach the next piece'} (t ${t.toFixed(1)}, cranes ${cranes}, mode ${k.kb.mode}, seg ${k.kb.seg}/${T.segs[k.kb.seg]?.partType}, pos ${k.pos.toArray().map((v) => v.toFixed(1))})`);
  try { w.dispose?.(); } catch (e) { /* */ }
}
if (!flag('json')) for (const r of rows) log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.id.padEnd(24)} t ${String(r.t).padStart(5)} cranes ${r.cranes} minUp ${r.minUp} segs ${r.segs} links ${r.links}`);
finish({ name: 'w3_kart_track.pieces', status: fails.length ? 'FAIL' : 'PASS', summary: `${rows.filter((r) => r.ok).length}/${rows.length} pieces crossed by the bot`, metrics: { pieces: rows.length, crossed: rows.filter((r) => r.ok).length }, offenders: fails });
