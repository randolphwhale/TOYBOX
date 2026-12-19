// V2-06 Terrain + water tools: headless checks (no browser). Registration through the tool / panel registries, sculpt
// round trip against the terrain_patch data format, water blob motions valid for the Mover, ribbon profiles in the contract.
// Usage: node dev/qa/v2_terrain.test.mjs   (the browser flows are in v2_terrain.browser.mjs)
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else fail++; console.log((c ? '  PASS ' : '  FAIL ') + m); };

await import('../../src/editor/Brushes.js'); // bootstraps the terrain panel + tools (same path as the editor)
const panelMod = await import('../../src/editor/panels/terrainPanel.js');
await panelMod.ready;
const { getTool } = await import('../../src/editor/tools/registry.js');
const panels = await import('../../src/editor/panels/registry.js');
const t = getTool('terrain'), w = getTool('water');
ok(!!t && t.keyLabel === 'T', 'Terrain tool registered on T');
ok(!!w && w.keyLabel === 'U', 'Water tool registered on U');
for (const k of ['activate', 'deactivate', 'onPointerDown', 'onPointerMove', 'onPointerUp', 'onKey', 'hint']) ok(typeof t?.[k] === 'function' && typeof w?.[k] === 'function', `tools implement ${k}`);
const pget = panels.getPanel || ((id) => panels.listPanels?.().find((p) => p.id === id));
ok(!!pget('terrain'), 'Terrain panel registered');

// sculpt: brush strokes change heights, toProps round-trips through the data format
const { sculptFor, BRUSHES } = await import('../../src/editor/tools/sculpt.js');
ok(BRUSHES.map((b) => b.id).join() === 'raise,lower,smooth,flatten,ramp,terrace,paint,noise', 'eight sculpt brushes keyed 1-8');
const part = { type: 'terrain_patch', pos: [0, 0, 0], scale: [1, 1, 1], props: { w: 16, d: 16, n: 33, base: 2, step: 0.25, h: undefined, hills: 0 } };
const s = sculptFor(part);
ok(!!s && typeof s.apply === 'function' && typeof s.toProps === 'function', 'sculptFor gives a sculpt object');
if (s) {
  const before = JSON.stringify(s.toProps());
  s.apply({ mode: 'raise', x: 0, z: 0, radius: 3, strength: 2, dt: 1 });
  const after = s.toProps();
  ok(JSON.stringify(after) !== before, 'a raise stroke changes the stored heights');
  ok(typeof after.h === 'string' && after.h.length > 0, 'heights stored as base64 (CONTRACTS3 section 6)');
  const s2 = sculptFor({ ...part, props: { ...part.props, ...after } });
  ok(JSON.stringify(s2.toProps().h) === JSON.stringify(after.h), 'heights survive a save / load round trip');
}

// water blob motions must normalise in the Mover
const { blobMotion, WATER_MODES } = await import('../../src/editor/tools/waterBrush.js');
const { normalizeMotion } = await import('../../src/motion/Mover.js');
for (const k of ['bob', 'drift', 'orbit', 'rise']) { let n = null; try { n = normalizeMotion(blobMotion(k)); } catch (e) { n = null; } ok(!!n, `blob motion "${k}" is a valid $motion`); }
ok(blobMotion('none') === null, 'blob motion "none" writes nothing');
ok(WATER_MODES.length === 9 && WATER_MODES.every((m, i) => m.key === String(i + 1)), 'nine water brush modes keyed 1-9');

// ribbon profiles all exist in the terrain contract
const { PROFILES } = await import('../../src/editor/tools/ribbon.js');
const { RIBBON_PROFILES } = await import('../../src/terrain/index.js');
ok(PROFILES.length >= 8 && PROFILES.every((p) => RIBBON_PROFILES.includes(p.id)), 'ribbon profile cards match RIBBON_PROFILES: ' + PROFILES.map((p) => p.id).join(','));

console.log(`\nv2_terrain.test: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
