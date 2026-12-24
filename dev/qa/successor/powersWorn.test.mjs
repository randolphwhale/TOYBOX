// The remade Zoom Boots and Gilded Cape: picked up in the real World, worn by Lad and Lass in the colours of the piece, and gone without a
// trace. Old levels keep the old look, soles stand on the floor, and boots and cape keep clear of each other and of the floor.
import * as THREE from 'three';
import { engine, makeWorld } from '../lib.mjs';
const { registry, kit } = await engine(); await registry.ensureAll();
const { PlayerModel } = await import('../../../src/play/PlayerModel.js'), V3 = THREE.Vector3, NEW = { pu_zoom_boots: 'zoomBoots', pu_gilded_cape: 'gildedCape' };
let pass = 0, fail = 0; const errs = []; console.error = (...a) => errs.push(a.map((x) => x?.message || String(x)).join(' '));
const ok = (n, c, d = '') => { c ? pass++ : fail++; console.log(`  ${c ? 'PASS' : 'FAIL'} ${n}${d ? '  (' + d + ')' : ''}`); };
const part = (type, pos, scale = [1, 1, 1], props = {}) => ({ id: type + pos.join(), type, pos, scale, props, rot: 0, yaw: 0 });
const meshes = (pm) => { const l = []; pm.root.traverseVisible((o) => { if (o.isMesh) l.push(o); }); return l; }, seen = (pm) => meshes(pm).map((o) => o.uuid + o.material.color?.getHex()).sort().join();
const wears = (pm, name) => meshes(pm).some((o) => { for (let q = o; q; q = q.parent) if (q.name === name) return true; return false; });
const V = new V3(), points = (m, f) => { m.skeleton?.update(); for (let i = 0; i < m.geometry.attributes.position.count; i++) f(m.getVertexPosition(i, V).applyMatrix4(m.matrixWorld)); };

for (const [id, name] of Object.entries(NEW)) for (const who of ['lad', 'lass']) for (const era of ['now', 'legacy']) {
  const old = era === 'legacy', type = old ? { pu_zoom_boots: 'pu_boots', pu_gilded_cape: 'pu_cape' }[id] : id, props = old ? {} : { $look: { palette: { [registry.getDef(id).palette[0].key]: '#2255ff' } } };
  const w = await makeWorld({ version: 1, name: 'powers', settings: { killY: -40, ...(old ? { pieces: { from: 'legacy', v: 0 } } : {}) }, parts: [{ ...part('start', [0, 0, 0]), props: { who } }, part('block', [0, -1, 0], [40, 1, 40]), part(type, [0, 0, 4], [1, 1, 1], props)] }), p = w.player, power = old ? type.slice(3) : { pu_zoom_boots: 'boots', pu_gilded_cape: 'cape' }[id];
  try {
    const tick = (n) => { while (n-- > 0) w.update(1 / 60); }; tick(20); const before = seen(p.model), title = `${id}, ${who}, ${old ? 'an old level' : 'a new one'}`;
    p.pos.set(0, 0.1, 4); tick(10); ok(`${title}: picking it up gives the power`, p.hasPowerup(power));
    ok(`${title}: ${old ? 'it looks as it did' : 'he wears the remade one'}`, wears(p.model, name) === !old);
    if (!old) ok(`${title}: in the colours of the piece`, p.model.powerWear[power].colours.includes('#2255ff'), p.model.powerWear[power].colours);
    p.removePowerup(power); tick(40); ok(`${title}: lost, it leaves nothing behind`, !wears(p.model, name) && meshes(p.model).length === before.split(',').length, `${meshes(p.model).length} parts, before ${before.split(',').length}`);
  } finally { w.dispose(); }
}

for (const who of ['lad', 'lass']) {
  const pm = new PlayerModel(kit, {}, who), base = seen(pm), scene = new THREE.Scene(); scene.add(pm.root);
  pm.setPowerups(['boots', 'cape'], { boots: {}, cape: {} }); const both = seen(pm);
  pm.setOutfit({ wear: { top: ['longcoat'] } }); ok(`${who}: changing clothes keeps them on`, wears(pm, 'zoomBoots') && wears(pm, 'gildedCape')); pm.setOutfit(null); ok(`${who}: and they come back as they were`, seen(pm) === both);
  pm.setPowerups([]); ok(`${who}: taken off, everything of his own is back`, seen(pm) === base);
  pm.setPowerups(['boots', 'cape'], { boots: {}, cape: {} }); pm.setOpacity(0.4); ok(`${who}: they fade with the rest`, meshes(pm).filter((o) => /zoomBoots|cloth|gold/.test(o.name)).every((o) => o.material.opacity < 0.5)); pm.setOpacity(1);
  for (const [state, vz, ground] of [['idle', 0, 1], ['run', 9.5, 1], ['crouch', 0, 1], ['crouch', 3, 1], ['longjump', 13, 0], ['glide', 7, 0], ['jump', 6, 0]]) {
    const p = { pos: new V3(), vel: new V3(0, ground ? 0 : -1, vz), yaw: 0.001, state, stateTime: 0, grounded: !!ground, scale: 1, iframes: 0, model: null }; let low = 9, hem = 9, hit = 0, all = 0; const ray = new THREE.Raycaster(), o = new V3(), d = new V3(), title = `${who}, ${state}${vz ? ' at ' + vz : ''}`;
    for (let i = 0; i < 90; i++) {
      pm.update(1 / 60, p); p.stateTime += 1 / 60; if (i < 40 || i % 5) continue; scene.updateMatrixWorld(true); const boots = [], cape = [];
      for (const m of meshes(pm)) { let q = m; while (q && q.name !== 'zoomBoots' && q.name !== 'gildedCape') q = q.parent; if (q) (q.name === 'zoomBoots' ? boots : cape).push(m); }
      for (const m of boots) { points(m, (v) => { low = Math.min(low, v.y); }); m.computeBoundingSphere(); } for (const m of cape) { points(m, (v) => { hem = Math.min(hem, v.y); }); m.geometry.computeBoundingSphere(); }
      // from outside the cloth, straight in: where the cape is, it is met first, not a boot that came through it
      const c = pm.powerWear.cape.g; for (let y = 0.1; y < 0.7; y += 0.05) for (let x = -0.4; x <= 0.4; x += 0.05) {
        c.localToWorld(o.set(x, y + 0.9, -2)); c.localToWorld(d.set(x, y, 0)); ray.set(o, d.sub(o).normalize()); const a = ray.intersectObjects(cape, false)[0]?.distance, b = ray.intersectObjects(boots, false)[0]?.distance; if (!a) continue; all++; if (b < a - 0.012) hit++;
      }
    }
    if (ground) { ok(`${title}: the soles stand on the floor`, low > -0.035 && low < 0.04, `${(low * 100).toFixed(1)} cm`); ok(`${title}: the hem stays off it`, hem > -0.005, `${(hem * 100).toFixed(1)} cm`); }
    ok(`${title}: no boot comes through the cape`, hit <= all * 0.02, `${hit} of ${all}`);
  }
  pm.dispose();
}
ok('nothing went wrong on the way', !errs.length, errs[0]);
console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
