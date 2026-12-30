// A piece's own gravity follows its shape at every setting, also when a slider is moved after it was placed (w, 27 Dec 2026).
// Every piece that can be a planet, with every setting that is not about the pull itself taken from end to end on one and the same
// placed piece, at several sizes. Each time all of these have to be the shape as it is drawn: its own pull, the pull once it is
// uncoupled, and the pull of a Gravity Shape that follows it.
// Then Lad walks and jumps round the Pipe at settings all over its range, and has to stay on it.
//   node dev/qa/successor/pieceGravity.test.mjs [piece,piece | walk]
import { engine, makeWorld, stubInput, setInput } from '../lib.mjs';
import { terrainOrbit } from '../../../src/parts/orbitSettings.js';
const { registry, THREE } = await engine(); await registry.ensureAll();
const { planetOf, planetSize, supportRotation } = await import('../../../src/play/surfaceMoon.js'), { shapeGap } = await import('../../../src/play/planetShapes.js');
const { uncouple } = await import('../../../src/play/uncouple.js'), { followShapes } = await import('../../../src/play/followField.js'), { fieldShape } = await import('../../../src/play/fieldShapes.js');
const V = THREE.Vector3, only = (process.argv[2] || '').split(',').filter(Boolean); let bad = 0; const check = (name, ok, note = '') => { if (!ok) bad++; console.log(ok ? '  ok  ' : '  FAIL', name, note); };
const part = (id, type, pos, props = {}, scale = [1, 1, 1]) => ({ id, type, pos, props, scale, yaw: 0, rot: 0 }), get = (t) => registry.getDef(t);
let R = 20261227; const rnd = () => ((R = (R * 16807) % 2147483647) / 2147483647);
const PULL = new Set([...Object.keys(terrainOrbit), 'planet', 'gravityUncoupled']);
const range = (s) => (s.type === 'number' ? [...new Set([s.soft?.[0] ?? s.min, s.default, s.soft?.[1] ?? s.max].filter(Number.isFinite))].flatMap((v, i, a) => (i ? [(v + a[i - 1]) / 2, v] : [v])) : s.type === 'select' ? s.options.map((o) => (Array.isArray(o) ? o[0] : o?.value ?? o)) : s.type === 'bool' ? [false, true] : []);
// more outlines and lines for the pieces that are drawn
const STAR = Array.from({ length: 10 }, (_, i) => { const a = i / 10 * Math.PI * 2, k = i % 2 ? 0.5 : 1; return [Math.cos(a) * 9 * k, Math.sin(a) * 9 * k]; }), BAY = [[-9, -6], [2, -8], [9, -3], [4, 0], [9, 6], [-2, 8], [-8, 4], [-4, 0]], ELL = [[-8, -8], [8, -8], [8, -1], [-1, -1], [-1, 8], [-8, 8]];
const BEND = { pts: [[-22, 7], [-8, -5], [8, 5], [22, -7]], closed: false, curve: 'smooth', s: 25 };
const MORE = { land_drawn: [['a star', { poly: STAR, cornerR: 0.5 }], ['a bay', { poly: BAY }], ['an L, sharp', { poly: ELL, cornerR: 0 }]], vw_path_land: [['bent', { $band: BEND }], ['bent, climbing', { $band: BEND, rise: 3 }], ['bent, going down', { $band: BEND, rise: -4 }]] };
// move: where b stands, from a
const apart = (a, b, size, move = [0, 0, 0]) => { let most = 0; const p = new V(), q = new V(), [mx, mz] = a.at || [0, 0]; for (let i = 0; i < 150; i++) { p.set(mx + (rnd() - 0.5) * size[0] * 1.3, (rnd() * 1.3 - 0.15) * size[1], mz + (rnd() - 0.5) * size[2] * 1.3); q.set(p.x - move[0], p.y - move[1], p.z - move[2]); most = Math.max(most, Math.abs(shapeGap(a, p) - shapeGap(b, q))); } return most; };

const pieces = registry.allDefs({ legacy: true }).filter((d) => d.planetKind && /^(land_|terrain_block$|vw_path_land$)/.test(d.id)).map((d) => d.id);
for (const id of only[0] === 'walk' ? [] : only.length ? only : pieces) {
  const def = get(id), t = part('t', id, [0, 0, 0], { planet: true }); let n = 0; const wrong = [];
  const look = (why) => {
    const S = planetOf(def, t); if (!S) return; n++; const size = planetSize(def, t), cut = uncouple(t, def), F = part('f', 'gravity_shape', cut.field.pos, {}, size.map((v) => v / 8 * 1.02));
    const loose = { ...cut.field, id: 'u' }, u = apart(S, fieldShape(loose, planetSize(get('gravity_shape'), loose)), size, loose.pos), on = followShapes(F, [t, F], get), f = on.length === 1 ? apart(S, on[0].shape, size) : 99;
    const m = def.buildMesh(t, null), k = t.scale, p = new V(); let off = 0; m.updateMatrixWorld(true);
    m.traverse((o) => { const P = o.geometry?.attributes.position; if (!o.isMesh || o.isInstancedMesh || /blades|sprinkles/.test(o.name) || !P) return; const step = Math.max(1, Math.floor(P.count / 400)); for (let i = 0; i < P.count; i += step) { p.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld); p.set(p.x * k[0], p.y * k[1], p.z * k[2]); off = Math.max(off, shapeGap(S, p)); } });
    if (u > 0.2 || f > 0.2 || off > 0.35) wrong.push(`${why}, size ${size.map((v) => +v.toFixed(1))}: uncoupled ${u.toFixed(2)}, followed ${f.toFixed(2)}, drawn ${off.toFixed(2)} m off`);
  };
  for (const k of [[1, 1, 1], [2.5, 1, 1], [1, 2, 1], [1, 1, 3], [0.6, 0.6, 0.6]]) {
    t.scale = def.scaleFit ? def.scaleFit(k) : def.scaleTies ? k.map((v, i) => (def.scaleTies.includes(i) ? k[def.scaleTies[0]] : v)) : def.scaleMode === 'uniform' ? [k[0], k[0], k[0]] : k; t.props = { planet: true }; look('as placed'); for (const [why, set] of MORE[id] || []) { t.props = { planet: true, ...set }; look(why); } t.props = { planet: true };
    for (const [key, spec] of Object.entries(def.props)) if (!PULL.has(key) && !key.startsWith('wrap') && !key.startsWith('$')) for (const v of range(spec)) { const was = t.props[key]; t.props[key] = v; look(`${key} ${v}`); if (id === 'land_pipe' && key === 'opening') for (const to of ['up', 'left', 'right']) for (const corners of [0, 60]) { Object.assign(t.props, { openTo: to, corners }); look(`opening ${v} ${to}, corners ${corners}`); delete t.props.openTo; delete t.props.corners; } if (was === undefined) delete t.props[key]; else t.props[key] = was; }
  }
  check(`${def.label}: its gravity follows its shape, ${n} settings`, n > 4 && !wrong.length, wrong.length ? `${wrong.length} wrong\n        ` + wrong.slice(0, 6).join('\n        ') : '');
}

// ---- walking round the Pipe
if (!only.length || only[0] === 'walk') for (const [opening, openTo, corners, scale, thickness] of [[0, 'down', 100, [1, 1, 1], 2], [0, 'down', 20, [2, 1, 1], 1], [30, 'down', 100, [1, 1, 1], 2], [60, 'up', 60, [1.4, 1, 1], 3], [100, 'up', 100, [1.5, 0.7, 1], 2], [100, 'down', 40, [2, 1, 0.6], 1.5], [85, 'left', 80, [1, 1.3, 1], 2], [100, 'right', 0, [1, 1, 1], 4]]) {
  const p0 = part('t', 'land_pipe', [0, 0, 0], { planet: true, opening, openTo, corners, thickness }, scale), S = planetOf(get('land_pipe'), p0), a = S.strip.at((S.strip.from + S.strip.to) * 0.4), side = a.n.y > 0 ? 1 : -1;
  const from = a.p.clone().addScaledVector(a.n, side * (S.thick / 2 + 0.3)), w = await makeWorld({ name: 'g', version: 1, settings: { killY: -400 }, parts: [part('start', 'start', from.toArray()), p0] }, { noBatch: true }), p = w.player, e = w.entities.find((x) => x.part?.id === 't'); p.invincible = true; const input = stubInput(); setInput(w, input);
  let lost = 0, deep = 0, far = 0, tip = 0, last = null; const ups = new Set(), dir = new V(1, 0, 0.35).normalize(); let prev = null; const up = () => new V(0, 1, 0).applyQuaternion(p.gravityFrame?.q || new THREE.Quaternion());
  p._wish = () => { const u = up(); if (prev) dir.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(prev, u)); prev = u; dir.addScaledVector(u, -dir.dot(u)).normalize(); const v = dir.clone(), f = p.ctx.worldRef.gravity?.inFrame; if (f) v.applyQuaternion(f.inv); v.y = 0; if (v.length() < 1e-3) return { x: 0, z: 0, mag: 0 }; v.normalize(); return { x: v.x, z: v.z, mag: 1 }; };
  for (let i = 0; i < 1500; i++) {
    const jump = i > 200 && i % 180 < 20; input.jump.pressed = jump && i % 180 === 0; input.jump.held = jump; w.update(1 / 60); if (i < 60) continue;
    const l = p.pos.clone().sub(e.pos).applyQuaternion(supportRotation(e).invert()), g = shapeGap(S, l), u = up(); if (!p._gravityField) lost++; if (p.grounded) deep = Math.min(deep, g); far = Math.max(far, g); if (last && p.grounded) tip = Math.max(tip, u.angleTo(last) * 57.3); last = u; ups.add(u.toArray().map(Math.round).join());
  }
  check(`Lad on a Pipe planet, opening ${opening}% ${openTo}, roundness ${corners}%, ${thickness} m thick, ${scale.join(' x ')}`, !lost && deep > -0.2 && far < 9 && tip < 15 && ups.size >= 3, `lost ${lost}, deepest ${deep.toFixed(2)}, farthest ${far.toFixed(1)}, sharpest turn ${tip.toFixed(1)} deg a step, ${ups.size} ways up`); w.dispose?.();
}
// ---- and round the Slope and the Hill, starting on top
if (!only.length || only[0] === 'walk') for (const [type, set, scale, on] of [['land_slope', {}, [1, 2, 1]], ['land_slope', { curve: 100 }, [2, 3, 2]], ['land_slope', { curve: 60 }, [1, 4, 1]], ['land_hill', {}, [1, 2, 1]], ['land_hill', { dome: 100 }, [1, 2, 1]], ['land_hill', { dome: 40 }, [1, 2, 2]], ['land_hill', {}, [2, 1, 1]], ['land_ring', { band: 6 }, [1, 2, 1]], ['land_ring', { band: 5, round: 100 }, [1, 2, 1]], ['land_ring', { band: 5, round: 50 }, [1, 2, 1.6]],
  ['land_drawn', {}, [1.4, 2, 1.4]], ['land_drawn', { poly: STAR, cornerR: 0.5 }, [1, 2, 1]], ['land_drawn', { poly: BAY }, [1, 2, 1]], ['land_drawn', { poly: ELL, cornerR: 0 }, [1, 2, 1], [-4, 0, -4]], ['vw_path_land', {}, [2, 2, 1.5]], ['vw_path_land', { rise: 6 }, [2.5, 1.5, 1.5]], ['vw_path_land', { $band: BEND }, [3, 1.5, 1.2]], ['vw_path_land', { $band: BEND, rise: 5 }, [3, 1.5, 1.2]]]) {
  const def = get(type), p0 = part('t', type, [0, 0, 0], { planet: true, ...set }, scale), S = planetOf(def, p0), size = planetSize(def, p0), w = await makeWorld({ name: 'g', version: 1, settings: { killY: -400 }, parts: [part('start', 'start', on ? [on[0], size[1] + 0.5, on[2]] : type === 'vw_path_land' ? [0, 2 * scale[1] + (set.rise || 0) / 2 + 0.5, 0] : [type === 'land_ring' ? size[0] / 2 - set.band / 2 : 0, size[1] + 0.5, 0]), p0] }, { noBatch: true }), p = w.player, e = w.entities.find((x) => x.part?.id === 't'); p.invincible = true; const input = stubInput(); setInput(w, input);
  let lost = 0, deep = 0, high = 0, tip = 0, last = null, prev = null; const ups = new Set(), dir = new V(0.4, 0, 1).normalize(), up = () => new V(0, 1, 0).applyQuaternion(p.gravityFrame?.q || new THREE.Quaternion());
  p._wish = () => { const u = up(); if (prev) dir.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(prev, u)); prev = u; dir.addScaledVector(u, -dir.dot(u)).normalize(); const v = dir.clone(), f = p.ctx.worldRef.gravity?.inFrame; if (f) v.applyQuaternion(f.inv); v.y = 0; if (v.length() < 1e-3) return { x: 0, z: 0, mag: 0 }; v.normalize(); return { x: v.x, z: v.z, mag: 1 }; };
  for (let i = 0; i < 1500; i++) { const jump = i > 200 && i % 180 < 20; input.jump.pressed = jump && i % 180 === 0; input.jump.held = jump; w.update(1 / 60); if (i < 60) continue;
    const g = shapeGap(S, p.pos.clone().sub(e.pos).applyQuaternion(supportRotation(e).invert())), u = up(); if (!p._gravityField) lost++; if (p.grounded) { deep = Math.min(deep, g); high = Math.max(high, g); } if (last && p.grounded) tip = Math.max(tip, u.angleTo(last) * 57.3); last = u; ups.add(u.toArray().map(Math.round).join()); }
  check(`Lad on a ${def.label} planet, ${JSON.stringify(set)}, ${scale.join(' x ')}`, !lost && deep > -0.06 && high < 0.12 && tip < 18 && ups.size >= 6, `lost ${lost}, on the ground from ${deep.toFixed(2)} to ${high.toFixed(2)}, sharpest turn ${tip.toFixed(1)} deg a step, ${ups.size} ways up`); w.dispose?.();
}
// ---- nothing solid beside a round Hill, in the corners of its box
if (!only.length || only[0] === 'walk') for (const [scale, more] of [[[1, 1, 1], {}], [[1, 2, 2], {}], [[1, 2, 1], { planet: true, gravityUncoupled: true }]]) { const w = await makeWorld({ name: 'c', version: 1, settings: { killY: -40 }, parts: [part('start', 'start', [5.4 * scale[0], 1, 5.4 * scale[2]]), part('t', 'land_hill', [0, 0, 0], { dome: 100, ...more }, scale)] }, { noBatch: true }); setInput(w, stubInput()); let low = 9; for (let i = 0; i < 60; i++) { w.update(1 / 60); low = Math.min(low, w.player.pos.y); }
  check(`beside a floating Hill ${scale.join(' x ')}${more.planet ? ', once a planet,' : ''} he falls`, low < -2, `down to ${low.toFixed(1)}`); w.dispose?.(); }
console.log(bad ? `${bad} FAILED` : 'all ok'); process.exit(bad ? 1 : 0);
