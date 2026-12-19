// P1 polish: shadows and lighting artifacts (docs/V3_POLISH.md). Two passes:
//   static  (node) EVERY registered def is built; every shadow-casting mesh with a lit material and OPEN geometry (sheets,
//           domes, open cylinders / lathes, partial tori, terrain skins) must render both faces into the shadow map
//           (material.shadowSide DoubleSide). With three's single-sided default (back faces only) a sheet lit from its front
//           casts nothing and an open shell casts only part of itself. Also checks the shader chunks carry the facing-shadow
//           patch (gfx/materials.js installShadowShading).
//   render  (browser, real build) interior / exterior scenes at several scales and sun angles, measured, not eyeballed:
//     leak    the user's report: a caster OUTSIDE an enclosure (tunnel shell, block tunnel, walk-in pipe, a room of walls with
//             a roof of adjacent blocks, a mine tunnel, a thin wall) must not change a single pixel of the view from INSIDE
//             (its shadow used to land on the inner faces "through" the wall). Metric: blob pixels that differ between the
//             view with and without the outside caster (play mode = static batches, and edit mode).
//     dark    interior floors (roof hidden from the camera but still casting) are as dark as a floor under a solid lid:
//             no light through seams between adjacent roof pieces or thin roofs.
//     casts   thin / open pieces cast a shadow whose area matches their footprint (sheet-like parts lit from their front).
//     acne    sun-facing surfaces with nothing above them look the same with shadows on and off (no self-shadow speckle),
//             incl. a grazing dawn sun on the ground and on a 4x block.
//     panning the ground strip right next to a block's shadow side is shadowed (no light gap under the block's edge).
// Usage: node dev/qa/p1_shadow.mjs [--json] [--no-render] [--no-static] [--shots] [--build] [--dist DIR] [--only leak,casts,acne]
// Shots of every render view go to /tmp/p1_shadow/shots (with --shots). Takes a heavy-test slot (lib.mjs).
import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';
import { ROOT, opt, flag, openApp, sleep, log, finish, installDomStub, engine, silence, heavySlot } from './lib.mjs';
heavySlot('p1_shadow');

const DIST = opt('dist', process.env.QA_DIST || '/tmp/p1_shadow/dist');
const OUT = opt('out', '/tmp/p1_shadow/shots');
const offenders = [], notes = [], metrics = {};
const SECT = (opt('only', '') || '').split(',').filter(Boolean); const on = (x) => !SECT.length || SECT.includes(x); // --only leak,casts,acne

// ------------------------------------------------------------------------------------------------ static pass
async function staticPass() {
  installDomStub();
  const { THREE, registry, kit } = await engine();
  const mats = await import(path.join(ROOT, 'src/gfx/materials.js'));
  mats.installShadowShading?.();
  const C = THREE.ShaderChunk;
  if (!/tbVis \*= smoothstep/.test(C.lights_fragment_begin) || !/tbSunLit/.test(C.lights_toon_pars_fragment)) offenders.push('static: shader chunks lack the facing-shadow patch (faces turned away from the sun receive other objects\' shadows through their own solid)');
  const props0 = (d) => { const p = {}; if (d.props) for (const k in d.props) if (d.props[k]?.default !== undefined) p[k] = structuredClone(d.props[k].default); return p; };
  const cache = new WeakMap();
  const openEdges = (g) => {
    if (cache.has(g)) return cache.get(g);
    const P = g.attributes.position, idx = g.index, n = idx ? idx.count : P.count;
    const key = (i) => `${Math.round(P.getX(i) * 1e4)},${Math.round(P.getY(i) * 1e4)},${Math.round(P.getZ(i) * 1e4)}`;
    const E = new Map();
    for (let i = 0; i + 2 < n; i += 3) {
      const a = key(idx ? idx.getX(i) : i), b = key(idx ? idx.getX(i + 1) : i + 1), c = key(idx ? idx.getX(i + 2) : i + 2);
      if (a === b || b === c || a === c) continue;
      for (const [u, v] of [[a, b], [b, c], [c, a]]) { const k = u < v ? u + '|' + v : v + '|' + u; E.set(k, (E.get(k) || 0) + 1); }
    }
    let open = 0; for (const c of E.values()) if (c === 1) open++;
    cache.set(g, open); return open;
  };
  const eff = (m) => (m.shadowSide != null ? m.shadowSide : m.side === THREE.FrontSide ? THREE.BackSide : m.side === THREE.BackSide ? THREE.FrontSide : THREE.DoubleSide);
  let defs = 0, casters = 0, open = 0; const byDef = new Map(), byGeo = new Map();
  const s = silence();
  try {
    for (const d of registry.allDefs()) {
      let m; try { m = d.buildMesh({ id: 'p', type: d.id, pos: [0, 0, 0], rot: 0, yaw: 0, scale: [1, 1, 1], props: props0(d) }, kit); } catch (e) { continue; }
      if (!m?.isObject3D) continue; defs++;
      m.traverse((o) => {
        if (!o.isMesh || !o.castShadow || !o.geometry?.attributes?.position) return;
        const ms = (Array.isArray(o.material) ? o.material : [o.material]).filter((x) => x && !x.isMeshBasicMaterial && !x.isShaderMaterial); // unlit glows never cast in play (staticBatch policy)
        if (!ms.length) return; casters++;
        if (!ms.some((x) => eff(x) !== THREE.DoubleSide) || !openEdges(o.geometry)) return;
        open++; byGeo.set(o.geometry.type, (byGeo.get(o.geometry.type) || 0) + 1);
        if (!byDef.has(d.id)) byDef.set(d.id, `${o.geometry.type} (${ms[0].type}, side ${ms[0].side})`);
      });
    }
  } finally { s.restore(); }
  Object.assign(metrics, { defs, casters, openSingleSidedCasters: open, openSingleSidedDefs: byDef.size });
  log(`static: ${defs} defs, ${casters} lit casting meshes, ${open} open single-sided casters in ${byDef.size} defs ${JSON.stringify([...byGeo])}`);
  for (const [id, w] of [...byDef].slice(0, 30)) offenders.push(`static ${id}: open ${w} casts single-sided (thin / open faces lit from the front cast no shadow)`);
  if (byDef.size > 30) offenders.push(`static: ... and ${byDef.size - 30} more defs`);
}

// ------------------------------------------------------------------------------------------------ render pass
const P = (id, type, pos, scale = [1, 1, 1], yaw = 0, props = {}) => ({ id, type, pos, rot: 0, yaw, scale, props });
const ground = (k) => P('g', 'ground_slab', [0, -1, 0], [Math.max(8, 10 * k), 1, Math.max(8, 10 * k)]);
const start = (k) => P('st', 'start', [0, 0, -70 * Math.max(1, k)]);
// suns: dawn (0.8, 0.3, 0.3) low from +x, day (0.45, 0.85, 0.35) high from +x+z. Outside casters stand on the +x (sun) side.
function leakScenes() {
  const S = [];
  for (const [k, w] of [[0.5, 6.5], [1, 13], [4, 52]]) { // the user's report: Tunnel Shell (kart piece: sized by props), a stair outside it
    const half = w / 2 + 0.7, H = w * 0.45;
    S.push({ key: `tunnel_shell_w${w}`, enc: [P('t', 'kt_tunnel_shell', [0, 0, 0], [1, 1, 1], 0, { width: w, length: Math.max(12, w) })], caster: [P('s', 'stairs', [half + 1.6 * k, 0, 0], [1.5 * k, 1.5 * k, 1.5 * k], 90)],
      views: [{ pos: [-w * 0.3, H * 0.25, -w * 0.3], look: [half, H * 0.3, w * 0.1] }, { pos: [w * 0.2, H * 0.15, Math.max(12, w) * 0.4], look: [half, H * 0.45, -w * 0.15] }], k });
  }
  for (const k of [0.5, 1, 4]) {
    // a room: four walls (two pieces per side: seams) and a roof of 2x2 adjacent blocks; a tall block outside on the sun side
    const R = 4 * k, h = 3 * k, enc = [];
    for (const sx of [-1, 1]) for (const j of [-1, 1]) { enc.push(P(`wx${sx}${j}`, 'shape_wall', [sx * (R - 0.25 * k), 0, j * R / 2], [k, k, k], 90)); enc.push(P(`wz${sx}${j}`, 'shape_wall', [j * (R - 0.5 * k) / 2, 0, sx * (R - 0.25 * k)], [0.875 * k, k, k], 0)); } // butt joints, no overlap
    for (const i of [-1, 1]) for (const j of [-1, 1]) enc.push(P(`r${i}${j}`, 'block', [i * R / 2, h, j * R / 2], [R / 2, 0.5 * k, R / 2]));
    S.push({ key: `room_k${k}`, enc, caster: [P('c', 'block', [R + 2 * k, 0, 0], [k, 4 * k, 2 * k]), P('s', 'stairs', [R + 1.2 * k, 0, -R * 0.6], [1.5 * k, 2 * k, 1.5 * k], 90)],
      views: [{ pos: [-R * 0.6, h * 0.4, -R * 0.6], look: [R, h * 0.35, R * 0.2] }, { pos: [-R * 0.5, h * 0.6, R * 0.6], look: [R, h * 0.2, -R * 0.4] }], roof: enc.filter((p) => p.id[0] === 'r').map((p) => p.id), floor: [-R * 0.8, -R * 0.8, R * 0.8, R * 0.8], k });
    // block tunnel ("cave": solid block with a round bore), walk-in pipe (thin curved shell), along z
    S.push({ key: `shape_tunnel_k${k}`, enc: [P('t', 'shape_tunnel', [0, 0, 0], [2 * k, 2 * k, 3 * k])], caster: [P('s', 'stairs', [4 * k + 1.4 * k, 0, 0], [1.5 * k, 2 * k, 1.5 * k], 90)],
      views: [{ pos: [-0.8 * k, 1.6 * k, -5 * k], look: [1.6 * k, 1.8 * k, 2 * k] }], k });
    S.push({ key: `pipe_k${k}`, enc: [P('t', 'shape_pipe', [0, 0, 0], [2 * k, 2 * k, 2 * k])], caster: [P('s', 'stairs', [3 * k + 1.3 * k, 0, 0], [1.5 * k, 2 * k, 1.5 * k], 90)],
      views: [{ pos: [-1.2 * k, 2.6 * k, -4.5 * k], look: [2.4 * k, 2.6 * k, 2 * k] }], k });
    // thin wall (0.1 of its 0.5 m thickness): the caster stands on the sun side, the camera on the shade side
    S.push({ key: `thin_wall_k${k}`, enc: [P('w', 'shape_wall', [0, 0, 0], [3 * k, 2 * k, 0.2 * k], 90)], caster: [P('s', 'stairs', [2.6 * k, 0, 0], [1.5 * k, 2 * k, 1.5 * k], 90)],
      views: [{ pos: [-6 * k, 2.5 * k, -2 * k], look: [0, 2.5 * k, 1 * k] }], k });
  }
  S.push({ key: 'mine_tunnel', enc: [P('t', 'gulch_kt_mine_tunnel', [0, 0, 0])], caster: [P('s', 'stairs', [8.5, 0, 14], [2, 3, 2], 90)], views: [{ pos: [-2, 2, 6], look: [6, 2, 16] }], k: 1 });
  return S;
}
// thin / open pieces that must cast: top-down area test (piece hidden from the camera but casting)
const CAST_PARTS = [['shape_wall', [3, 2, 0.06], 90], ['shape_plate', [2, 0.2, 2], 0], ['shape_dome', [1, 1, 1], 0], ['shape_pipe', [1, 1, 1], 0], ['kt_tunnel_shell', [1, 1, 1], 0]];

const PAGE_HELPERS = `(() => {
  const T = app.camera.position.constructor; // Vector3
  window.__p1 = {
    async load(parts, sky, mode) {
      const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      app.renderer.setAnimationLoop(() => app.frame());
      if (app.mode === 'play') { app.exitPlay(); await sleep(250); }
      app.store.load({ version: 1, name: 'p1_shadow', settings: { sky }, parts });
      await sleep(450);
      if (mode === 'play') { app.enterPlay(); for (let i = 0; i < 40 && app.mode !== 'play'; i++) await sleep(100); await sleep(500); if (app.mode !== 'play') return 'not in play'; }
      try { app.editor?.clearSelection?.(); } catch (e) {}
      app.renderer.setAnimationLoop(null);
      return true;
    },
    hide(ids) { // invisible to the camera, still casting (edit mode: meshes carry userData.partId)
      const set = new Set(ids); let n = 0;
      app.scene.traverse((o) => { if (!o.isMesh || !set.has(o.userData.partId)) return; const f = (m) => { const c = m.clone(); c.colorWrite = false; c.depthWrite = false; return c; }; o.material = Array.isArray(o.material) ? o.material.map(f) : f(o.material); n++; });
      return n;
    },
    sun(on) { app.env.sun.castShadow = on; },
    shot(pos, look) {
      const r = app.renderer, cam = app.camera, gl = r.getContext();
      cam.position.set(...pos); cam.lookAt(new T(...look)); cam.updateMatrixWorld(true);
      const f = new T(...look);
      for (const c of app.env.group?.children || []) if (!c.isLight && !c.children.some((x) => x.isLight)) c.visible = false; // sky decor: drifting clouds would differ between two loads (lights stay)
      for (let i = 0; i < 3; i++) { app.env.update(0.0001, f); r.render(app.scene, cam); }
      const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight; const px = new Uint8Array(w * h * 4);
      r.render(app.scene, cam); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
      return { px, w, h, png: r.domElement.toDataURL('image/png') };
    },
    // pixel mask of a world rectangle on the plane y (x0, z0, x1, z1) / of a world quad, shrunk by 6 px
    mask(rect, y, w, h) { return __p1.maskQ([[rect[0], y, rect[1]], [rect[2], y, rect[1]], [rect[2], y, rect[3]], [rect[0], y, rect[3]]], w, h); },
    maskQ(corners, w, h) { // pixel mask of a world quad (convex, 4 corners in order)
      const cam = app.camera; const pts = corners.map((c) => { const v = new T(...c).project(cam); return [(v.x * 0.5 + 0.5) * w, (v.y * 0.5 + 0.5) * h]; });
      const m = new Uint8Array(w * h); let n = 0;
      const inside = (x, y2) => { let s = 0; for (let i = 0; i < 4; i++) { const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % 4]; const c = (bx - ax) * (y2 - ay) - (by - ay) * (x - ax); const l = Math.hypot(bx - ax, by - ay) || 1; if (Math.abs(c / l) < 6) return false; s += Math.sign(c); } return Math.abs(s) === 4; };
      for (let y2 = 0; y2 < h; y2++) for (let x = 0; x < w; x++) if (inside(x + 0.5, y2 + 0.5)) { m[y2 * w + x] = 1; n++; }
      return { m, n };
    },
    maskPng(m, w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); const im = g.createImageData(w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = m[(h - 1 - y) * w + x] ? 255 : 0, o = (y * w + x) * 4; im.data[o] = im.data[o + 1] = im.data[o + 2] = v; im.data[o + 3] = 255; } g.putImageData(im, 0, 0); return c.toDataURL('image/png'); },
    // the largest flat face of a part whose sun angle is grazing (dotNL in [lo, hi]): { n, c, ndl, area } in world space
    grazingFace(id, lo, hi) {
      const sun = app.env.sun, L = sun.position.clone().sub(sun.target.position).normalize();
      const B = new Map(); const a = new T(), b = new T(), c = new T(), e1 = new T(), e2 = new T();
      app.scene.traverse((o) => {
        if (!o.isMesh || o.userData.partId !== id || !o.geometry?.attributes?.position) return;
        o.updateMatrixWorld(true); const P = o.geometry.attributes.position, ix = o.geometry.index, n = ix ? ix.count : P.count;
        for (let i = 0; i + 2 < n; i += 3) {
          a.fromBufferAttribute(P, ix ? ix.getX(i) : i).applyMatrix4(o.matrixWorld); b.fromBufferAttribute(P, ix ? ix.getX(i + 1) : i + 1).applyMatrix4(o.matrixWorld); c.fromBufferAttribute(P, ix ? ix.getX(i + 2) : i + 2).applyMatrix4(o.matrixWorld);
          const N = e1.subVectors(b, a).cross(e2.subVectors(c, a)); const ar = N.length() / 2; if (ar < 1e-6) continue; N.normalize();
          const key = N.toArray().map((v) => Math.round(v * 20)).join(','); let q = B.get(key); if (!q) B.set(key, (q = { n: N.clone(), area: 0, c: new T() }));
          q.area += ar; q.c.addScaledVector(a.clone().add(b).add(c).multiplyScalar(1 / 3), ar);
        }
      });
      let best = null; for (const q of B.values()) { const d = q.n.dot(L); if (d >= lo && d <= hi && (!best || q.area > best.area)) best = { n: q.n.toArray(), c: q.c.multiplyScalar(1 / q.area).toArray(), ndl: d, area: q.area }; }
      return best;
    },
    // blob pixels (minN of the 3x3 neighbourhood changed; 1 = every changed pixel) where B differs from A by more than thr; sign: 0 any, -1 B darker, +1 B brighter
    diff(A, B, w, h, thr = 16, sign = 0, mask = null, minN = 6) {
      const ch = new Uint8Array(w * h);
      for (let i = 0, j = 0; j < w * h; i += 4, j++) {
        if (mask && !mask[j]) continue;
        const d = (B[i] + B[i + 1] + B[i + 2] - A[i] - A[i + 1] - A[i + 2]) / 3, dm = Math.max(Math.abs(A[i] - B[i]), Math.abs(A[i + 1] - B[i + 1]), Math.abs(A[i + 2] - B[i + 2]));
        if (sign === 0 ? dm > thr : sign * d > thr) ch[j] = 1;
      }
      let n = 0; for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const j = y * w + x; if (!ch[j]) continue; let c = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) c += ch[j + dy * w + dx]; if (c >= minN) n++; }
      return n;
    },
  };
  return true;
})()`;

async function renderPass() {
  if (flag('build') || !fs.existsSync(path.join(DIST, 'index.html'))) execSync(`npx vite build --outDir ${DIST} --emptyOutDir --logLevel error`, { cwd: ROOT, stdio: ['ignore', 'ignore', 'inherit'] });
  fs.mkdirSync(OUT, { recursive: true });
  const app = await openApp(DIST, { width: 640, height: 400, gc: false });
  const { pg } = app;
  await pg.evaluate(PAGE_HELPERS);
  const save = (name, png) => { if (flag('shots') && png) fs.writeFileSync(path.join(OUT, name + '.png'), Buffer.from(png.split(',')[1], 'base64')); };
  const M = { leakViews: 0, leakBad: 0, leakWorst: 0, darkViews: 0, darkBad: 0, castViews: 0, castBad: 0, acneViews: 0, acneBad: 0, panViews: 0, panBad: 0 };
  const LEAK = 0.0005, DARK = 0.002, ACNE = 0.0005;
  // ---- leak + dark
  for (const sc of on('leak') ? leakScenes() : []) for (const sky of ['dawn', 'day']) for (const mode of ['play', 'edit']) {
    const base = [start(sc.k), ground(sc.k), ...sc.enc];
    const res = await pg.evaluate(async ({ base, caster, views, sky, mode, key }) => {
      const out = [];
      const shotsOf = async (parts) => { const ok = await __p1.load(parts, sky, mode); if (ok !== true) return ok; return views.map((v) => __p1.shot(v.pos, v.look)); };
      const A = await shotsOf([...base, ...caster]); if (!Array.isArray(A)) return { err: A };
      const B = await shotsOf(base); if (!Array.isArray(B)) return { err: B };
      for (let i = 0; i < views.length; i++) out.push({ n: __p1.diff(B[i].px, A[i].px, A[i].w, A[i].h, 20), w: A[i].w, h: A[i].h, png: A[i].png, png0: B[i].png });
      return { out };
    }, { base, caster: sc.caster, views: sc.views, sky, mode, key: sc.key }).catch((e) => ({ err: String(e).slice(0, 200) }));
    if (res.err) { offenders.push(`leak ${sc.key} ${sky} ${mode}: ${res.err}`); continue; }
    res.out.forEach((r, i) => {
      M.leakViews++; const frac = r.n / (r.w * r.h); M.leakWorst = Math.max(M.leakWorst, frac);
      const name = `leak_${sc.key}_${sky}_${mode}_v${i}`; save(name, r.png); if (frac > LEAK) save(name + '_without', r.png0);
      if (frac > LEAK) { M.leakBad++; offenders.push(`leak ${sc.key} ${sky} ${mode} view ${i}: the caster OUTSIDE changes ${(frac * 100).toFixed(2)} % of the view from inside (shadow through the wall)`); }
    });
    // interior darkness (edit mode, roof hidden from the camera but casting) vs a solid lid over everything
    if (sc.roof && mode === 'edit') {
      const [x0, z0, x1, z1] = sc.floor, k = sc.k, cy = Math.max(x1 - x0, z1 - z0) * 1.25;
      const lid = P('lid', 'block', [(x0 + x1) / 2, 6 * k + 2, (z0 + z1) / 2], [(x1 - x0) * 2, 1, (z1 - z0) * 2]);
      const r = await pg.evaluate(async ({ base, roof, sky, rect, cy, lid }) => {
        const view = async (parts, hide) => { await __p1.load(parts, sky, 'edit'); __p1.hide(hide); return __p1.shot([(rect[0] + rect[2]) / 2, cy, (rect[1] + rect[3]) / 2 - 0.01], [(rect[0] + rect[2]) / 2, 0, (rect[1] + rect[3]) / 2]); };
        const A = await view(base, roof.concat(base.filter((p) => p.id[0] === 'w').map((p) => p.id)));
        const B = await view([...base, lid], roof.concat(base.filter((p) => p.id[0] === 'w').map((p) => p.id), ['lid']));
        const mk = __p1.mask(rect, 0.01, A.w, A.h);
        return { n: __p1.diff(B.px, A.px, A.w, A.h, 12, +1, mk.m), area: mk.n, png: A.png };
      }, { base, roof: sc.roof, sky, rect: sc.floor, cy, lid });
      M.darkViews++; const frac = r.n / Math.max(1, r.area); save(`dark_${sc.key}_${sky}`, r.png);
      if (frac > DARK) { M.darkBad++; offenders.push(`dark ${sc.key} ${sky}: ${(frac * 100).toFixed(2)} % of the enclosed floor is lit (light through the roof / its seams)`); }
    }
  }
  // ---- casts: thin / open pieces cast a shadow about their size (top-down, piece hidden from the camera)
  for (const [type, scale, yaw] of on('casts') ? CAST_PARTS : []) for (const sky of ['day']) {
    const r = await pg.evaluate(async ({ type, scale, yaw, sky, g }) => {
      const parts = [{ id: 'st', type: 'start', pos: [0, 0, -70], rot: 0, yaw: 0, scale: [1, 1, 1], props: {} }, g, { id: 'x', type, pos: [0, 0.6, 0], rot: 0, yaw, scale, props: {} }];
      await __p1.load(parts, sky, 'edit'); __p1.hide(['x']);
      const A = __p1.shot([-3, 26, -3.01], [-3, 0, -3]);
      await __p1.load([parts[0], parts[1]], sky, 'edit');
      const B = __p1.shot([-3, 26, -3.01], [-3, 0, -3]);
      return { n: __p1.diff(B.px, A.px, A.w, A.h, 12, -1), png: A.png, w: A.w, h: A.h };
    }, { type, scale, yaw, sky, g: ground(1) });
    M.castViews++; save(`cast_${type}`, r.png);
    if (r.n < 300) { M.castBad++; offenders.push(`casts ${type} [${scale}]: only ${r.n} shadowed px (a thin / open piece casts (almost) no shadow)`); }
    metrics['cast_' + type] = r.n;
  }
  // ---- acne + peter-panning: sun-facing faces with nothing above them, shadows on vs off; ground strip on a block's shadow side
  for (const k of on('acne') ? [0.25, 1, 4] : []) for (const sky of ['dawn', 'day']) {
    const parts = [start(k), ground(k), P('b', 'block', [0, 0, 0], [2 * k, 2 * k, 2 * k]), P('r', 'stairs', [-6 * k, 0, 6 * k], [2 * k, 2 * k, 2 * k], -90)];
    const r = await pg.evaluate(async ({ parts, k, sky }) => {
      await __p1.load(parts, sky, 'edit');
      const s = 2 * k; // block (2 x 1 x 2 at scale 2k): x, z in [-s, s], top at y = s; views of its top, its sun-facing +x side, open ground (masked to those faces)
      const views = [[[0, 5 * k, 0.01], [0, 2 * k, 0], [[-0.85 * s, s, -0.85 * s], [0.85 * s, s, -0.85 * s], [0.85 * s, s, 0.85 * s], [-0.85 * s, s, 0.85 * s]]], [[6 * k, 2.5 * k, 2 * k], [2 * k, 1.5 * k, 0.5 * k], [[s, 0.15 * s, -0.85 * s], [s, 0.15 * s, 0.85 * s], [s, 0.85 * s, 0.85 * s], [s, 0.85 * s, -0.85 * s]]], [[8 * k, 3 * k, -8 * k], [8 * k, 0, -6 * k], [[3 * k, 0, -12 * k], [14 * k, 0, -12 * k], [14 * k, 0, -2 * k], [3 * k, 0, -2 * k]]]];
      const res = [];
      for (const [p, l, q] of views) { __p1.sun(true); const A = __p1.shot(p, l); __p1.sun(false); const B = __p1.shot(p, l); __p1.sun(true); const mk = __p1.maskQ(q, A.w, A.h); res.push({ n: __p1.diff(B.px, A.px, A.w, A.h, 3, -1, mk.m, 1), w: A.w, h: A.h, area: mk.n, png: A.png, png0: B.png, mpng: __p1.maskPng(mk.m, A.w, A.h) }); }
      // peter-panning: strip 0.02..0.25 of the block size beside its shadow side (-x for these suns), block hidden
      __p1.hide(['b']);
      const at = [-1.2 * k * 2, 8 * k, 0.01], look = [-1.2 * k * 2, 0, 0];
      __p1.sun(true); const A = __p1.shot(at, look); __p1.sun(false); const B = __p1.shot(at, look); __p1.sun(true);
      const mk = __p1.mask([-2 * k - 0.25 * 2 * k, -1.6 * k, -2 * k - 0.04 * k, 1.6 * k], 0.01, A.w, A.h);
      return { acne: res, pan: __p1.diff(B.px, A.px, A.w, A.h, 10, -1, mk.m), panArea: mk.n, panPng: A.png };
    }, { parts, k, sky });
    // grazing slope: a big steep ramp turned so its slope meets the sun at dotNL 0.08..0.3; view straight onto that face
    let g = null;
    for (const yaw of [0, 45, 90, 135, 180, 225, 270, 315]) {
      const gr = await pg.evaluate(async ({ parts, sky, k, yaw }) => {
        await __p1.load([...parts, { id: 'rp', type: 'ramp_steep', pos: [0, 0, 0], rot: 0, yaw, scale: [3 * k, 3 * k, 3 * k], props: {} }], sky, 'edit');
        const f = __p1.grazingFace('rp', 0.08, 0.3); if (!f) return null;
        const at = f.c.map((v, i) => v + f.n[i] * 2.2 * k);
        __p1.sun(true); const A = __p1.shot(at, f.c); __p1.sun(false); const B = __p1.shot(at, f.c); __p1.sun(true);
        return { yaw, ndl: f.ndl, n: __p1.diff(B.px, A.px, A.w, A.h, 3, -1, null, 1), w: A.w, h: A.h, png: A.png, png0: B.png };
      }, { parts: [start(k), ground(k)], sky, k, yaw });
      if (gr && (!g || gr.ndl < g.ndl)) g = gr;
    }
    if (g) r.acne.push({ ...g, area: g.w * g.h, grazing: true }); else notes.push(`acne k${k} ${sky}: no grazing ramp face found`);
    r.acne.forEach((v, i) => {
      M.acneViews++; const frac = v.n / Math.max(1, v.area); save(`acne_k${k}_${sky}_v${i}`, v.png);
      if (frac > ACNE) { save(`acne_k${k}_${sky}_v${i}_noshadow`, v.png0); save(`acne_k${k}_${sky}_v${i}_mask`, v.mpng); M.acneBad++; offenders.push(`acne k${k} ${sky} view ${i}${v.grazing ? ` (grazing slope, N.L ${v.ndl.toFixed(2)})` : ''}: ${(frac * 100).toFixed(2)} % of a sun-facing surface is self-shadowed`); }
    });
    M.panViews++; save(`pan_k${k}_${sky}`, r.panPng);
    const lit = 1 - r.pan / Math.max(1, r.panArea);
    if (r.panArea > 50 && lit > 0.08) { M.panBad++; offenders.push(`panning k${k} ${sky}: ${(lit * 100).toFixed(1)} % of the ground strip beside the block's shadow side is lit (shadow detached from its caster)`); }
  }
  if (app.errors.length) offenders.push(...app.errors.slice(0, 5).map((e) => 'page: ' + e));
  await app.close();
  Object.assign(metrics, M);
  log(`render: leak ${M.leakBad}/${M.leakViews} (worst ${(M.leakWorst * 100).toFixed(2)} %), dark ${M.darkBad}/${M.darkViews}, casts ${M.castBad}/${M.castViews}, acne ${M.acneBad}/${M.acneViews}, panning ${M.panBad}/${M.panViews}`);
}

if (!flag('no-static')) await staticPass();
if (!flag('no-render')) await renderPass();
for (const o of offenders.slice(0, 60)) log('  ' + o);
finish({ name: 'p1_shadow', status: offenders.length ? 'FAIL' : 'PASS', summary: `${offenders.length} shadow / lighting offenders`, metrics, offenders, notes });
