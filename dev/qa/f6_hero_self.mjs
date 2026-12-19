// Fix stream F6 (the hero's own head drawn see-through / blue-stippled). Real-build pixel test (puppeteer, 1280x720).
//   node dev/qa/f6_hero_self.mjs [--dist /tmp/f6/dist] [--build] [--out /tmp/f6/shots] [--looks kite,tophat] [--dump]
// The user: "it also always dithers / makes transparent the hero's head itself, so that you can see the ear on the other
// side of his face". Two root causes, both checked here with real pixels for many looks and views:
//   A. open space, nothing between the lens and the hero: the frame the game draws must equal a reference frame with the
//      silhouette and the occluder dither switched off, on every hero pixel: no ghost tint, no dither holes. Also with the
//      dither gate forced fully on along the whole sight line (what a wall hiding most of him does): the hero capsule must
//      cover his real shape (top hat, witch hat, antenna, brims, suits), so no part of him is stippled (F5: fixed 1.95 m
//      capsule; tall hats poked out of it and were stippled).
//   B. hero behind a real wall: the ghost still shows, and it is the hero's FRONT surface only: pixel for pixel the same
//      as the ghost shader drawn with ordinary depth testing (no far ear, no head under the hat, no inner rims). The same
//      check with the F6 self-depth test switched off (the F5 ghost) must fail, proving the test catches the x-ray.
// Frames are rendered by hand with the animation loop frozen, so the compared frames are the same scene.
import fs from 'fs';
import { openApp, ensureDist, finish, log, opt, sleep } from './lib.mjs';

const OUT = opt('out', '/tmp/f6/shots'); fs.mkdirSync(OUT, { recursive: true });
const dist = ensureDist();
const res = { name: 'f6_hero_self', status: 'PASS', summary: '', metrics: {}, offenders: [], notes: [] };
let passes = 0, fails = 0;
const ok = (c, name, info = '') => { if (c) passes++; else { fails++; res.offenders.push(name + (info ? ' (' + info + ')' : '')); res.status = 'FAIL'; } log(`  ${c ? 'PASS' : 'FAIL'} ${name}${info ? '  (' + info + ')' : ''}`); };

// hat styles and suits straight from the sources (every look the game can put on the hero)
const pmSrc = fs.readFileSync(new URL('../../src/play/PlayerModel.js', import.meta.url), 'utf8');
const hatBlock = pmSrc.slice(pmSrc.indexOf('const HAT_BUILD = {'));
const HATS = [...hatBlock.slice(0, hatBlock.indexOf('\n};')).matchAll(/^ {2}([a-z][a-zA-Z0-9]*)\(B, g, L\)/gm)].map((m) => m[1]);
const slSrc = fs.readFileSync(new URL('../../src/play/player/suitlook.js', import.meta.url), 'utf8');
const lkBlock = slSrc.slice(slSrc.indexOf('const LOOKS = {'));
const SUITS = [...lkBlock.slice(0, lkBlock.indexOf('\n};')).matchAll(/^ {2}([a-z][a-zA-Z0-9_]*): \{/gm)].map((m) => m[1]);

const P = (type, pos, scale = [1, 1, 1], props = {}) => ({ type, pos, rot: 0, yaw: 0, scale, props });
// open meadow at the origin; a 12 x 8 m wall at z = 40 with the hero spot 2.5 m behind it (z = 42.8)
const LEVEL = { version: 1, name: 'f6 hero self', settings: { sky: 'day' }, parts: [P('start', [0, 0, 0]), P('block', [0, -1, 20], [80, 1, 80]), P('block', [0, 0, 40], [6, 8, 0.3])].map((p, i) => ({ id: 'f6_' + i, ...p })) };

const PAGE = () => {
  const w = app.world, p = w.player, m = p.model, rig = w.camera.rig, R = app.renderer, gl = R.getContext(), cam = app.camera;
  const U = rig.fade.uniforms, sil = m.enableSilhouette(true);
  const W = gl.drawingBufferWidth, H = gl.drawingBufferHeight;
  const grab = (root = app.scene) => { R.render(root, cam); const px = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px); return px; };
  const isTint = (a, i) => a[i] > 225 && a[i + 1] < 30 && a[i + 2] > 225; // ghost body (magenta in this test)
  const isRim = (a, i) => a[i] < 30 && a[i + 1] > 225 && a[i + 2] < 30; // ghost rim (pure green in this test)
  const differ = (a, b, i, t = 24) => Math.abs(a[i] - b[i]) > t || Math.abs(a[i + 1] - b[i + 1]) > t || Math.abs(a[i + 2] - b[i + 2]) > t;
  sil.setColor(0xff00ff, 0x00ff00);
  // crop of a frame (bottom-up pixels) as a PNG data URL: box [x, y (top-down), w, h]
  const png = (px, box) => { const [bx, by, bw, bh] = box, c = document.createElement('canvas'); c.width = bw; c.height = bh; const g = c.getContext('2d'), im = g.createImageData(bw, bh);
    for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) { const si = ((H - 1 - (by + y)) * W + bx + x) * 4, di = (y * bw + x) * 4; im.data[di] = px[si]; im.data[di + 1] = px[si + 1]; im.data[di + 2] = px[si + 2]; im.data[di + 3] = 255; }
    g.putImageData(im, 0, 0); return c.toDataURL('image/png'); };
  const boxOf = (pred) => { let x0 = W, y0 = H, x1 = -1, y1 = -1; for (let k = 0; k < W * H; k++) if (pred(k * 4)) { const x = k % W, y = H - 1 - ((k / W) | 0); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } if (x1 < 0) return [0, 0, 8, 8]; const m = 12; x0 = Math.max(0, x0 - m); y0 = Math.max(0, y0 - m); return [x0, y0, Math.min(W - x0, x1 - x0 + 1 + 2 * m), Math.min(H - y0, y1 - y0 + 1 + 2 * m)]; };
  window.F6 = {
    look(l) { m.setSuit(l.suit || null); m.setHeroLook(l.hero || null); m.setCostume(l.costume || null); },
    place(pos, yawDeg, camYawDeg, o = {}) {
      const y = (yawDeg * Math.PI) / 180;
      p.teleport ? p.teleport(pos, y) : p.pos.set(...pos); p.vel.set(0, 0, 0); p.yaw = y;
      rig.settings.align = 'off'; rig.settings.dither = o.dither !== false;
      if (o.zoom != null) { rig.zoomDist = o.zoom; rig.zoomTarget = null; }
      w.camera.snapBehind();
      for (let i = 0; i < 50; i++) { rig.yaw = (camYawDeg * Math.PI) / 180; if (o.pitch != null) rig.pitch = (o.pitch * Math.PI) / 180; rig.manualT = 0; p.vel.set(0, 0, 0); w.update(1 / 60); }
      // (the update above set the shader state for this view; silhouette rescanned the new look)
      sil.update(1);
      return { hero: p.pos.toArray().map((v) => +v.toFixed(2)), cam: cam.position.toArray().map((v) => +v.toFixed(2)), gate: +rig.fade.k.toFixed(2), rays: rig.occlusion?.rays ?? 0, capH: +U.uOccH.value.w.toFixed(2), capR: +U.uOccF.value.y.toFixed(2) };
    },
    // A: game frame vs reference (no ghost, no dither) on the hero's own pixels
    open(forceDither, dump = false, f5Cap = false) {
      const P0 = U.uOccP.value.clone(), Q0 = U.uOccQ.value.clone(), F0 = U.uOccF.value.clone(), H0 = U.uOccH.value.clone();
      if (forceDither) { U.uOccP.value.x = 1; U.uOccQ.value.w = 0; }
      if (f5Cap) { U.uOccH.value.w = 1.95; U.uOccF.value.y = 0.6; } // the F5 fixed capsule (discrimination check)
      const A = grab();
      U.uOccP.value.x = 0; U.uOccQ.value.y = 0; U.uOccF.value.x = 1; sil.enabled = false;
      const B = grab();
      m.root.visible = false; const N = grab(); m.root.visible = true;
      sil.enabled = true; U.uOccP.value.copy(P0); U.uOccQ.value.copy(Q0); U.uOccF.value.copy(F0); U.uOccH.value.copy(H0);
      let hero = 0, bad = 0, ghost = 0, anyDiff = 0; let x0 = W, y0 = H, x1 = 0, y1 = 0;
      for (let i = 0, k = 0; i < A.length; i += 4, k++) {
        if (isTint(A, i) || isRim(A, i)) ghost++;
        const d = differ(A, B, i);
        if (d) anyDiff++;
        // a dither hole shows what is behind the hero (A looks like the hero-less frame there); a ghost shows its colours
        if (differ(B, N, i, 8)) { hero++; if (d && (!differ(A, N, i, 16) || isTint(A, i) || isRim(A, i))) bad++; const x = k % W, y = (k / W) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      }
      const out = { hero, bad, ghost, anyDiff };
      if (dump) { const box = boxOf((i) => differ(B, N, i, 8)); const D = new Uint8Array(A.length); for (let i = 0; i < A.length; i += 4) { const d = differ(A, B, i); D[i] = d ? 255 : B[i] >> 2; D[i + 1] = d ? 0 : B[i + 1] >> 2; D[i + 2] = d ? 0 : B[i + 2] >> 2; } out.png = [png(A, box), png(B, box), png(D, box)]; }
      return out;
    },
    // how many pixels show the hero at all (real hero or ghost): the frame vs the frame without him
    seen() { const A = grab(); m.root.visible = false; const N = grab(); m.root.visible = true; let n = 0; for (let i = 0; i < A.length; i += 4) if (differ(A, N, i, 16)) n++; return n; },
    // B: ghost through the wall vs the ghost shader drawn with ordinary depth (front surface only)
    behind(selfTest = true, dump = false) {
      sil.selfTest = selfTest;
      const G = grab();
      // expected: the hero alone -- every ghosted mesh itself (the originals, also those the actor batcher took off the
      // render layer; never the merges, which may be skinned) -- a depth pre-pass, then the ghost shader (no pull toward
      // the lens) with ordinary depth testing: what the ghost must look like, the front surface only
      const em = sil.material.clone(); em.depthFunc = 3; /* LessEqualDepth */ em.depthWrite = false; em.uniforms.uSelfOn.value = 0; em.uniforms.uBias.value = 0;
      em.uniforms.uTint.value.copy(sil.material.uniforms.uTint.value); em.uniforms.uRim.value.copy(sil.material.uniforms.uRim.value);
      em.uniforms.uOccP.value.copy(sil.material.uniforms.uOccP.value);
      const zm = new sil.material.constructor({ uniforms: { uBias: { value: 0 } }, vertexShader: sil.material.vertexShader, fragmentShader: 'void main() { gl_FragColor = vec4(1.0); }' }); // (same vertex stage: same depths; white = the hero's shape)
      const swaps = [], hid = [];
      m.root.traverse((x) => { if (!x.isMesh) return; const ghosted = !x.userData.tbGhost && x.children.some((c) => c.userData?.tbGhost && c.visible); if (ghosted) { swaps.push([x, x.material, x.layers.mask]); x.layers.mask = cam.layers.mask; } else if (x.visible) { hid.push(x); x.visible = false; } });
      const ac = R.autoClear, cc = R.getClearColor(sil.material.uniforms.uTint.value.clone()), ca = R.getClearAlpha(); R.setClearColor(0x000000, 1);
      for (const [x] of swaps) x.material = zm;
      R.autoClear = true; const Z = grab(m.root);
      for (const [x] of swaps) x.material = em;
      R.autoClear = false;
      const E = grab(m.root);
      for (const [x, mt, lm] of swaps) { x.material = mt; x.layers.mask = lm; } for (const x of hid) x.visible = true; em.dispose(); zm.dispose();
      R.autoClear = ac; R.setClearColor(cc, ca); sil.selfTest = true;
      // compared on the interior of the expected shape (all 8 neighbours ghost-coloured in E): the outer 1-px edge is
      // MSAA-blended with the wall in the game frame and with black in E
      const inE = (i) => Z[i] > 200 && Z[i + 1] > 200 && Z[i + 2] > 200;
      const interior = (k) => { const x = k % W, y = (k / W) | 0; if (x < 1 || y < 1 || x >= W - 1 || y >= H - 1) return false; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (!inE(((y + dy) * W + x + dx) * 4)) return false; return true; };
      let sh = 0, mis = 0, gh = 0;
      for (let i = 0, k = 0; i < G.length; i += 4, k++) {
        const gT = isTint(G, i), gR = isRim(G, i);
        if (gT || gR) gh++;
        if (!interior(k)) { if ((gT || gR) && !inE(i) && Z[i] < 8) { sh++; mis++; } continue; } // ghost well outside the hero's shape
        sh++;
        if (isTint(E, i) !== gT || isRim(E, i) !== gR) mis++;
      }
      const out = { sh, gh, mis, frac: sh ? +(mis / sh).toFixed(3) : 1 };
      if (dump) { const box = boxOf((i) => isTint(E, i) || isRim(E, i) || isTint(G, i) || isRim(G, i)); out.png = [png(G, box), png(E, box)]; }
      return out;
    },
  };
  return { W, H, sil: sil.count };
};

// a stipple is a pattern: a handful of isolated pixels between two renders of the same frame is not one (MSAA resolve)
const TOL = 4;
const DUMP = process.argv.includes('--dump');
let dumps = 0;
const savePngs = (name, list) => { if (!list) return; list.forEach((d, i) => fs.writeFileSync(`${OUT}/${name}_${i}.png`, Buffer.from(d.split(',')[1], 'base64'))); dumps++; };
const app = await openApp(dist, { width: 1280, height: 720 });
const { pg } = app;
try {
  await pg.evaluate((lvl) => app.enterPlay({ level: lvl }), LEVEL); await sleep(2500);
  await pg.keyboard.press('Enter'); await sleep(300);
  // freeze the animation loop: frames are rendered by hand from here
  await pg.evaluate(() => { app._f6frame = app.frame; app.frame = () => {}; });
  const info = await pg.evaluate(PAGE);
  log(`  canvas ${info.W}x${info.H}, ${info.sil} ghosts on the default hero; ${HATS.length} hat styles, ${SUITS.length} suits`);

  const LOOKS = [['default beanie', {}], ...HATS.map((h) => ['hat ' + h, { hero: { hat: h } }]), ...SUITS.map((s) => ['suit ' + s, { suit: s }]), ['costume (crown + colours)', { costume: { hat: 'crown', colors: { body: 0x3355aa, accent: 0xaa3355 } } }], ['no hat', { hero: { hat: 'none' } }]];
  const ONLY = (opt('looks', '') || '').split(',').filter(Boolean), pick = (L) => (ONLY.length ? L.filter(([n]) => ONLY.some((o) => n.includes(o))) : L);
  const VIEWS = [['behind', 0, { pitch: 18 }], ['side', 90, { pitch: 10, zoom: 4 }], ['front', 180, { pitch: 25, zoom: 3.5 }], ['above', 30, { pitch: 55, zoom: 4 }]];
  console.log('A. open space: no ghost tint, no dither holes on the hero (game frame == reference on every hero pixel)');
  let worst = { bad: 0 }, worstF = { bad: 0 }, nA = 0, nAF = 0, shot = 0;
  for (const [lname, look] of pick(LOOKS)) {
    await pg.evaluate((l) => F6.look(l), look);
    for (const [vname, dy, o] of VIEWS) {
      const st = await pg.evaluate((dy, o) => F6.place([0, 0, 0], 0, dy, o), dy, o);
      const r = await pg.evaluate((d) => F6.open(false, d), DUMP);
      const rf = await pg.evaluate((d) => F6.open(true, d), DUMP);
      const tag = `${lname} / ${vname}`;
      if (r.hero < 200) { res.notes.push('hero barely on screen: ' + tag); continue; }
      nA++; nAF++;
      if (r.bad > TOL || r.ghost) { ok(false, `${tag}: open space, the game frame shows a ghost / stipple`, `hero px ${r.hero}, changed ${r.bad}, ghost px ${r.ghost}, any diff ${r.anyDiff}, ${JSON.stringify(st)}`); }
      if (rf.bad > TOL) ok(false, `${tag}: dither gate fully on, part of the hero is stippled (capsule does not cover him)`, `changed ${rf.bad} of ${rf.hero} hero px, cap ${st.capH} x ${st.capR}`);
      if (r.bad > worst.bad) worst = { ...r, tag }; if (rf.bad > worstF.bad) worstF = { ...rf, tag };
      if (DUMP && (rf.bad > TOL || r.bad > TOL || r.ghost > 0) && shot < 12) { shot++; const slug = tag.replace(/[^a-z0-9]+/gi, '_'); savePngs('A_' + slug + '_open', r.png); savePngs('A_' + slug + '_forced', rf.png); }
    }
  }
  ok(nA > pick(LOOKS).length * 3 && worst.bad <= TOL, `open space, ${nA} look x view frames: no ghost tint, no dither holes, frame == reference`, worst.tag ? `worst ${worst.tag}: ${worst.bad}` : '');
  ok(nAF > pick(LOOKS).length * 3 && worstF.bad <= TOL, `dither gate forced on along the whole sight line, ${nAF} frames: the hero (every hat, suit, costume) is never stippled`, worstF.tag ? `worst ${worstF.tag}: ${worstF.bad}` : '');

  // the forced-dither check catches the F5 capsule: with the fixed 1.95 m x 0.6 m capsule the tall looks are stippled
  let f5Worst = 0;
  for (const look of [{ hero: { hat: 'tophat' } }, { hero: { hat: 'witch' } }, { hero: { hat: 'cowboy' } }]) {
    await pg.evaluate((l) => F6.look(l), look);
    for (const [, dy, o] of VIEWS) { await pg.evaluate((dy, o) => F6.place([0, 0, 0], 0, dy, o), dy, o); f5Worst = Math.max(f5Worst, (await pg.evaluate(() => F6.open(true, false, true))).bad); }
  }
  ok(f5Worst > 50, 'the check catches the F5 capsule: with it, a tall hat is stippled', `worst ${f5Worst} px`);
  console.log('B. hero behind a wall: the ghost shows, front surface only (no far ear / inner parts)');
  const BL = [['default beanie', {}], ['hat tophat', { hero: { hat: 'tophat' } }], ['hat cowboy', { hero: { hat: 'cowboy' } }], ['hat knight', { hero: { hat: 'knight' } }], ...SUITS.slice(0, 3).map((s) => ['suit ' + s, { suit: s }])];
  let bWorst = 0, oldMin = 1;
  for (const [lname, look] of pick(BL)) {
    await pg.evaluate((l) => F6.look(l), look);
    for (const [vname, dy, o] of [['behind', 0, { pitch: 12, zoom: 7 }], ['side', 35, { pitch: 8, zoom: 7 }]]) {
      const st = await pg.evaluate((dy, o) => F6.place([0, 0, 42.8], 0, dy, { ...o, dither: false }), dy, o);
      const r = await pg.evaluate((d) => F6.behind(true, d), DUMP);
      if (DUMP) savePngs('B_' + `${lname} ${vname}`.replace(/[^a-z0-9]+/gi, '_'), r.png);
      const old = await pg.evaluate(() => F6.behind(false));
      const tag = `${lname} / ${vname}`;
      ok(r.gh > 300, `${tag}: the ghost shows through the wall`, `${r.gh} ghost px`);
      ok(r.frac < 0.03, `${tag}: the ghost is the front surface only`, `mismatch ${(r.frac * 100).toFixed(1)} % of ${r.sh} px (F5 ghost: ${(old.frac * 100).toFixed(1)} %), ${JSON.stringify(st)}`);
      bWorst = Math.max(bWorst, r.frac); oldMin = Math.min(oldMin, old.frac);
    }
    if (lname === 'default beanie') await pg.screenshot({ path: `${OUT}/B_behind_wall.png` });
  }
  // the game's own choice: the wall hides most of him, so it is stippled along the whole sight line; the ghost body
  // skips the wall's surviving cells (F5), so he shows through the holes as himself, outlined by the rim
  await pg.evaluate((l) => F6.look(l), {});
  const stD = await pg.evaluate(() => F6.place([0, 0, 42.8], 0, 0, { pitch: 12, zoom: 7 }));
  const seenD = await pg.evaluate(() => F6.seen());
  ok(stD.gate > 0.95 && seenD > 3000, 'behind the wall with the game\'s dither on: the wall is stippled and the hero shows through it', `gate ${stD.gate}, rays ${stD.rays}, ${seenD} hero px on screen`);
  ok(oldMin > 0.08, 'the check catches the x-ray: the F5 ghost (no self test) fails it on every look', `F5 best ${(oldMin * 100).toFixed(1)} %`);
  // a frame through the normal loop for the eye
  await pg.evaluate(() => { app.frame = app._f6frame; F6.look({}); F6.place([0, 0, 42.8], 0, 0, { pitch: 12, zoom: 7 }); });
  await sleep(500); await pg.screenshot({ path: `${OUT}/B_behind_wall_live.png` });
  await pg.evaluate(() => F6.place([0, 0, 0], 0, 0, { pitch: 18 })); await sleep(500); await pg.screenshot({ path: `${OUT}/A_open_live.png` });
  res.metrics = { lookViews: nA, worstOpen: worst.bad, worstForced: worstF.bad, ghostMismatchWorst: bWorst, f5GhostMismatchBest: oldMin };
} catch (e) { ok(false, 'script: ' + (e.stack || e.message)); }
const errs = app.errors.filter((e) => !/favicon|Failed to load resource/.test(e));
ok(!errs.length, 'no page errors', errs.slice(0, 3).join(' | '));
await app.close();
res.summary = `${passes} passed, ${fails} failed`;
console.log(`\nf6_hero_self: ${passes} passed, ${fails} failed`);
finish(res);
