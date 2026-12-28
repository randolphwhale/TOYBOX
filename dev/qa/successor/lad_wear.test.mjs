// Lad in clothes from the shared wardrobe (src/play/player/ladwear.js): every garment goes on, bends with him, comes off without a trace,
// and stays affordable. Run: node dev/qa/successor/lad_wear.test.mjs
import * as THREE from 'three';
import { engine, log } from '../lib.mjs';
const { kit } = await engine(), { PlayerModel } = await import('../../../src/play/PlayerModel.js'), { WARDROBE, OUTFITS } = await import('../../../src/successor/models/wardrobe/index.js');
const { cleanWear, SLOTS, OWN } = await import('../../../src/play/player/ladwear.js');
const { SUITS } = await import('../../../src/play/player/suits.js');
let bad = 0, n = 0; const ok = (what, yes, extra = '') => { n++; if (!yes) bad++; log(`  ${yes ? 'ok  ' : 'FAIL'} ${what}${extra ? '  (' + extra + ')' : ''}`); };
const errs = []; console.error = (...a) => errs.push(a.map((x) => x?.message || String(x)).join(' '));
const pm = new PlayerModel(kit, {}), look = () => { const l = []; pm.root.traverseVisible((o) => { if (o.isMesh) l.push(o); }); return l; }, tris = () => look().reduce((t, o) => t + (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3, 0);
const seen = () => look().map((o) => o.uuid + o.material.color.getHex()).join(), before = seen(), mats = pm.mats.length, own = tris();
const wrong = [], black = [], heavy = [];
for (const slot of SLOTS) for (const id in WARDROBE[slot]) {
  pm.setOutfit({ wear: { [slot]: [id], ...(slot === 'legs' && { bottom: null }) } }); // tights are out of sight under trousers
  if (OWN[slot]?.[0] !== id && seen() === before) wrong.push(id);
  for (const o of look()) if (!!o.material.vertexColors !== !!o.geometry.attributes.color && (o.material.vertexColors || o.geometry.attributes.color)) black.push(id);
  if (tris() > own * 1.15) heavy.push(`${id} ${tris()}`);
  pm.setOutfit(null); if (seen() !== before || pm.mats.length !== mats || pm.limbs.arm[0].worn?.length) wrong.push(id + ' leaves something behind');
}
ok('every garment goes on and comes off without a trace', !wrong.length, wrong.join()); ok('no shape loses its colours', !black.length, black.join()); ok('nobody gets much heavier than Lad himself', !heavy.length, heavy.join() || `${own} at most x1.15`);
for (const k in OUTFITS) pm.setOutfit({ wear: OUTFITS[k] }); ok('outfits follow each other', !errs.length, errs[0]);

{ // every top with every bottom: nothing comes through. Seen from all round, a loose top hides the trousers down to its hem and a tucked one stays
  // behind the bib. A new garment that fails here needs `over` (wardrobe/parts.js), or another shape
  const ray = new THREE.Raycaster(), T = Object.keys(WARDROBE.top), through = [], blind = [], o = new THREE.Vector3(), d = new THREE.Vector3();
  const body = () => { const l = []; pm.torso.updateWorldMatrix(true, true); pm.torso.traverseVisible((m) => { if (m.isMesh && !(pm.wearParts.hands || []).includes(m)) l.push(m); }); return l; };
  const views = []; for (let y = -0.12; y <= 0.42; y += 0.045) for (let a = 0; a < 24; a++) { const t = (a + 0.5) / 24 * Math.PI * 2; if (Math.abs(Math.sin(t)) < 0.75) views.push([y, t]); } // not through the arms
  const cast = (l, only) => views.map(([y, t]) => { pm.torso.localToWorld(o.set(Math.sin(t) * 2, y, Math.cos(t) * 2)); pm.torso.localToWorld(d.set(0, y, 0)); ray.set(o, d.sub(o).normalize()); const h = ray.intersectObjects(l.filter(only), false)[0]; return h ? h.distance : 9; });
  for (const b of Object.keys(WARDROBE.bottom)) for (const t of T) {
    const [C1, C2] = ['#ff0000', '#00ff00'], fit = WARDROBE.top[t], isB = (m) => m.material.color.getHex() === 0x00ff00;
    pm.setOutfit({ wear: { top: [t], bottom: [b, C2], neck: null } }); if (OWN.bottom[0] === b) continue; // his own shorts are part of the model
    const l = body(), B = cast(l, isB), A = cast(l, (m) => !isB(m)); if (!l.some(isB)) { if (!pm.hem?.drapes.length) blind.push(b); continue; } // a skirt is put away under a coat that is longer
    const hem = Math.min(...views.filter((v, i) => A[i] < 9 && A[i] < B[i]).map((v) => v[0])); let k = 0;
    if (fit.over) views.forEach(([y], i) => { if (y > hem + 0.07 && B[i] < A[i] - 0.004) k++; });
    else if (views.some(([y], i) => y > 0.09 && B[i] < 9)) views.forEach(([y], i) => { if (y > 0 && y < 0.1 && A[i] < B[i] - 0.004) k++; }); // it has a bib
    if (k) through.push(`${t} + ${b}: ${k}`);
  }
  pm.setOutfit(null); ok('every top goes with all trousers: nothing comes through', !through.length && !blind.length, through.join(', ') + blind.join()); }
{ // running: what hangs from the hips opens for the legs. Level rays from all round, at two heights below the hips, must not meet a leg or a boot first
  // (below a hem that is lifted, the boot that lifts it shows: that is right, up to a point. A leg with cloth below it as well comes through: at a fast
  // run's heel kick a boot may touch through for a frame, the ordinary kind of thing in a game, at under 1% of the rays)
  const ray = new THREE.Raycaster(), o = new THREE.Vector3(), d = new THREE.Vector3(), out = [];
  for (const who of ['lad', 'lass']) for (const wear of [{ top: null, bottom: ['skirt'] }, { top: ['smock'], bottom: ['skirt'] }, { top: ['longcoat'] }, { top: ['robe'] }]) {
    const m = new PlayerModel(kit, {}, who), p = { pos: new THREE.Vector3(), vel: new THREE.Vector3(0, 0, 9), yaw: 0.001, state: 'run', stateTime: 0, grounded: true, scale: 1, iframes: 0, model: null }; m.setOutfit({ wear }); let hit = 0, shows = 0, all = 0;
    for (let i = 0; i < 48; i++) {
      m.update(1 / 60, p); if (i < 12 || i % 3) continue; m.root.updateWorldMatrix(true, true); const leg = new Set(), l = []; m.legs.forEach((g) => g.traverse((x) => leg.add(x))); for (const x of m.lap || []) leg.delete(x);
      m.root.traverseVisible((x) => { if (x.isMesh && !m.mittens.some((h) => { let q = x; while (q && q !== h) q = q.parent; return q; })) l.push(x); });
      for (const y of [-0.04, -0.09]) for (let a = 0; a < 24; a++) { const t = a / 24 * Math.PI * 2; const first = (h) => { m.torso.localToWorld(o.set(Math.sin(t) * 3, h, Math.cos(t) * 3)); m.torso.localToWorld(d.set(0, h, 0)); ray.set(o, d.sub(o).normalize()); return ray.intersectObjects(l, false)[0]?.object; }, h = first(y); all++; if (!leg.has(h)) continue; shows++; if ( [0.03, 0.06, 0.09, 0.12].some((k) => { const c = first(y - k); return c && !leg.has(c); })) hit++; }
    }
    if (hit > all * 0.01 || shows > all * 0.045) out.push(`${who} ${JSON.stringify(wear)}: ${hit} through it, ${shows} of ${all} below the hem`); m.dispose();
  }
  ok('running in a skirt, a coat or a robe: it opens for the legs', !out.length, out.join(', ')); }

{ // Shorts may show below a lifted hem, but never through a smock, robe or long coat.
  const { PlayerModel } = await import('../../../src/play/PlayerModel.js'), ray = new THREE.Raycaster(), o = new THREE.Vector3(), d = new THREE.Vector3(), out = [];
  for (const who of ['lad', 'lass']) for (const top of ['smock', 'robe', 'longcoat']) for (const [st, vz] of [['idle', 0], ['crouch', 0], ['crouch', 2], ['pound', 0]]) {
    const m = new PlayerModel(kit, {}, who); m.setOutfit({ wear: { top: [top], bottom: ['shorts'] } }); const p = { pos: new THREE.Vector3(), vel: new THREE.Vector3(0, 0, vz), yaw: 0, state: st, stateTime: 0, grounded: st !== 'pound', scale: 1, iframes: 0, model: null };
    let hit = 0, all = 0; for (let k = 0; k < 40; k++) { p.stateTime += 1 / 60; m.update(1 / 60, p); if (k < 24 || k % 5) continue; m.root.updateMatrixWorld(true); const l = []; m.torso.traverseVisible((q) => { if (q.isMesh) l.push(q); }); const seat = l.filter((q) => q.material.color.getHexString() === '34449a');
      const panels = (m.cloth || m.hem).drapes.filter(d => d.mesh.visible).map(d => d.mesh);
      for (const y of [-0.05, 0, 0.05]) for (let a = 0; a < 24; a++) {
        const t = a / 24 * Math.PI * 2; if (Math.cos(t) > 0.7) continue;
        const cast = (height, meshes) => {
          m.torso.localToWorld(o.set(Math.sin(t) * 3, height, Math.cos(t) * 3));
          m.torso.localToWorld(d.set(0, height, 0));
          const center = d.distanceTo(o);
          ray.set(o, d.sub(o).normalize());
          const h = ray.intersectObjects(meshes, false)[0];
          return h && h.distance < center ? h.object : null;
        };
        all++;
        if (!seat.includes(cast(y, l))) continue;
        // Only allow a clear opening beneath the near-side panel. Keep the
        // original full coverage requirement when the wearer stands still.
        if (st === 'idle' || !panels.length || [0, 0.02, 0.04, 0.08, 0.12].some(drop => cast(y - drop, panels))) hit++;
      } }
    if (hit) out.push(`${who} ${top} ${st} ${vz}: ${hit} of ${all}`); m.dispose();
  }
  ok('shorts stay covered at rest and never poke through a lifted panel', !out.length, out.join(', ')); }

{ // sleeves end at the wrist however far he bends
  pm.setOutfit({ wear: { top: ['longcoat'], bottom: ['bibdungarees'] } }); const far = [];
  for (const b of [0, 1, 2.5]) for (const s of [0.7, 1, 1.8]) for (const [kind, i] of [['arm', 0], ['arm', 1], ['leg', 0]]) { const L = pm.limbs[kind][i]; L.set(b, s); for (const w of L.worn || []) { if (pm.lap?.includes(w.mesh)) continue; const p = w.mesh.geometry.attributes.position, v = new THREE.Vector3(); let d = 9; for (let j = 0; j < p.count; j++) d = Math.min(d, v.fromBufferAttribute(p, j).distanceTo(L.end.position)); if (d > 0.14) far.push(`${kind} ${b} ${s}: ${d.toFixed(2)}`); } }
  ok('sleeves and trouser legs bend with him', pm.limbs.arm[0].worn?.length > 0 && pm.limbs.leg[0].worn?.length > 0 && !far.length, far.join()); }
{ const shows = (p) => pm.hair[p][0].visible, hat = (v) => { pm.setOutfit({ wear: { hat: v } }); return ['loose', 'pressed', 'fringe', 'top'].filter(shows).join(); };
  ok('hair follows the hat', hat(null) === 'loose,fringe,top' && hat(['cap']) === 'pressed' && hat(['floppystraw']) === 'pressed,fringe' && hat(['bobble']) === 'pressed,fringe', [hat(null), hat(['cap']), hat(['floppystraw'])].join(' | ')); }
{ pm.setOutfit({ wear: { hat: null, neck: null, top: null, hands: null, shoes: null, bottom: null } }); ok('with everything off he keeps his shorts', look().filter((o) => o.material.color.getHexString() === '2b2b36').length === 3 && !pm.scarfRing.visible && !pm.hat.visible); }
{ pm.setOutfit({ wear: { top: ['longcoat'], hat: ['cap'] } }); pm.setSuit(Object.keys(SUITS)[0]); const suit = pm._suitId, w = !pm._undress; pm.setSuit(null); ok('a power suit is worn instead of clothes, and they come back', suit && w && !!pm._undress); }
{ // old hats, costumes' hats and suit caps leave both eyes free, unless a helmet covers the whole face (rims of glasses may stay)
  const { HAT_STYLES } = await import('../../../src/play/PlayerModel.js'), { allCostumes } = await import('../../../src/systems/api.js'), ray = new THREE.Raycaster(), blind = [], FULL = ['anchor', 'star_comet', 'star_moonwalk', 'realm_knight', 'pearl_diver', 'volt_circuit', 'penguin'] /* these have a visor or eyes of their own */;
  const covered = () => { pm.root.updateMatrixWorld(true); const k = pm.headFit.k, l = []; for (const o of pm._lookObjs) if (o.parent === pm.head) o.traverse((m) => { if (m.isMesh && m.geometry.type !== 'TorusGeometry' && !(m.material.opacity < 0.9)) l.push(m); });
    return [-1, 1].some((s) => [[0.13, 0.12], [0.13, 0.03]].some(([x, y]) => { const at = (z) => pm.head.localToWorld(new THREE.Vector3(s * x * k, pm.headFit.y + y * k, z * k)), a = at(1.2), b = at(Math.sqrt(0.13 - x * x - y * y) * 0.94 + 0.02); ray.set(a, b.clone().sub(a).normalize()); ray.far = a.distanceTo(b); return ray.intersectObjects(l, false).length; })); };
  pm.setOutfit(null); for (const id in SUITS) { pm.setSuit(id); if (!FULL.includes(id) && covered()) blind.push(id); } pm.setSuit('anchor'); const full = covered(); pm.setSuit(null);
  for (const h of HAT_STYLES) { pm.setOutfit({ hat: h.id, colors: {} }); if (covered()) blind.push(h.id); } pm.setOutfit(null); for (const c of allCostumes()) { pm.setCostume(c); if (covered()) blind.push(c.id); } pm.setCostume(null);
  ok('no old hat or suit cap comes down over his eyes', full && !blind.length, blind.join()); }
{ pm.setOutfit({ wear: { hat: ['bobble', '#123456'] } }); ok('his own clothes change colour', pm.hat.visible && pm.M.hat.color.getHex() === 0x123456); }
ok('a damaged record is tidied', JSON.stringify(cleanWear({ hat: ['nope'], top: ['longcoat', 'red'], neck: null, junk: 1, shoes: 'boots', back: 7 })) === '{"neck":null,"top":["longcoat"],"shoes":["boots"]}', JSON.stringify(cleanWear({ hat: ['nope'], top: ['longcoat', 'red'], neck: null, junk: 1, shoes: 'boots', back: 7 })));
ok('no errors', !errs.length, errs.slice(0, 3).join(' | '));
log(bad ? `\n${bad} of ${n} FAILED` : `\nAll ${n} checks passed.`); process.exit(bad ? 1 : 0);
