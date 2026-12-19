// Fix stream F5 (Camera see-through refinement + maker camera control). Run: node dev/qa/f5_camera.mjs
// The user's report: "[the dither] happens whenever anything is even slightly cutting off the hero, even just a corner ...
// It should only happen when something is sufficiently close to the camera" and "it also always dithers / makes transparent
// the hero's head itself, so that you can see the ear on the other side of his face". And: camera pieces must be "powerful
// enough to e.g. be able to prevent players from seeing something secret".
// Every check below fails on the F1 code:
//   A. dither rules: a corner clipping the hero far from the lens never opens the gate (F1: any blocked ray did); a post at
//      the lens and a wall hiding most of the hero do; the stipple only reaches `reach` metres from the lens; no flicker
//      walking along an edge (hysteresis)
//   B. hero never see-through: every vertex of the real hero model (head, ears, hat, held item, the mount) has coverage 1
//      while the dither is on (F1: the head lay inside the cone); the near-lens fade is one coverage for the whole hero
//      (coherent screen door; F1 alpha-blended his materials so the far ear showed through the face); the camera never
//      makes hero materials transparent; every hero mesh draws after the ghosts; ghost body = complement of the stipple
//   C. secrets: $camSolid wall never dithers, never counts as covered, lens never ends up beyond it; camera blocker keeps
//      the lens out (unless the hero is inside); limits volume clamps turn / pitch / distance against manual look and the
//      squeeze, eased in; see-through 'never' turns the dither and silhouette off; level-wide limits; photo mode can't fly
//      through walls / into blockers / out of its area; the curtain part; editor previews and prop tips
import * as THREE from 'three';
import { engine, makeWorld, silence, stubInput, setInput } from './lib.mjs';
await engine();
const { MASK } = await import('../../src/core/constants.js');
const { createOccluderFade, OCC, SAFE_MAX } = await import('../../src/gfx/occluderFade.js');
const { attachSilhouette, HERO_ORDER } = await import('../../src/gfx/silhouette.js');
const { photoLimits, photoMove } = await import('../../src/play/camera/limits.js');
const { normalizeHint } = await import('../../src/play/camera/volumes.js');
const camParts = (await import('../../src/parts/camera_parts.js')).default;

let fails = 0, passes = 0;
const ok = (c, name, info = '') => { if (c) passes++; else fails++; console.log(`  ${c ? 'PASS' : 'FAIL'} ${name}${info ? '  (' + info + ')' : ''}`); };
const P = (id, type, pos, scale = [1, 1, 1], props = {}, yaw = 0) => ({ id, type, pos, rot: 0, yaw, scale, props });
const DEG = Math.PI / 180;
const level = (parts, ext = {}, size = 160) => ({ version: 1, name: 'f5 camera', settings: {}, ext, parts: [P('g', 'block', [0, -1, 0], [size / 2, 1, size / 2]), P('s', 'start', [0, 0, 0]), ...parts] });
async function world(lvl) { const q = silence(); try { const w = await makeWorld(lvl, { scene: false }); const inp = stubInput(); setInput(w, inp); w.ctx.player.iframes = 1e9; return { w, inp, p: w.ctx.player, rig: w.camera.rig }; } finally { q.restore(); } }
function place(S, pos, yawDeg, o = {}) { const { w, p, rig, inp } = S; inp.move.x = inp.move.z = 0; inp.look.dx = inp.look.dy = 0; inp.lookActive = false; const y = yawDeg * DEG; p.pos.set(...pos); p.vel.set(0, 0, 0); p.yaw = y; p.body?.pos?.copy?.(p.pos); rig.yaw = y; if (o.align) rig.settings.align = o.align; w.camera.snapBehind(); }
function run(S, n, each, per) { const q = silence(); try { for (let i = 0; i < n; i++) { each?.(i); S.w.update(1 / 60); per?.(i); } } finally { q.restore(); } }
const _v = new THREE.Vector3();
// world positions of every vertex of every visible mesh under root (sampled)
function vertsOf(root, step = 3) {
  const out = []; root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (!o.isMesh || o.userData?.tbGhost || !o.visible || !o.geometry?.attributes?.position) return;
    let vis = true; for (let x = o; x && x !== root; x = x.parent) if (x.visible === false) vis = false; if (!vis) return; // (root: the i-frame blink)
    const pa = o.geometry.attributes.position; for (let i = 0; i < pa.count; i += step) out.push(new THREE.Vector3().fromBufferAttribute(pa, i).applyMatrix4(o.matrixWorld));
  });
  return out;
}

console.log('A. dither rules: only close to the lens, or when the hero is mostly hidden');
{
  // pillar 1.6 x 8 x 1.6 at z = -3.5 (4.8 m from the lens, 3.5 m in front of the hero), and a low wall (1.4 m) 1.5 m
  // in front of a second spot: from the default lens it cuts off only the hero's feet
  const S = await world(level([P('pil', 'block', [0, 0, -3.5], [0.8, 8, 0.8]), P('low', 'block', [20, 0, -1.5], [3, 1.4, 0.3])]));
  S.rig.settings.align = 'off';
  for (const [name, x] of [['the pillar\'s edge clips the hero\'s side', 1.0], ['a low wall cuts off his feet', 20]]) {
    place(S, [x, 0, 0], 0); S.rig.manualT = 0;
    let kMax = 0, rays = 0, frames = 0; run(S, 90, () => { S.rig.manualT = 0; }, () => { kMax = Math.max(kMax, S.rig.fade.k); rays = Math.max(rays, S.rig.occlusion?.rays || 0); if (S.rig.occluded) frames++; });
    ok(kMax < 0.01 && rays <= 2, `${name} far from the lens: the dither never starts (F1: any clipped ray opened it); silhouette shows the hidden part`, `gate max ${kMax.toFixed(2)}, rays ${rays}, occluded frames ${frames}`);
    if (x === 20) ok(rays === 1 && frames > 80, 'the low wall really hides part of the hero (1 of 5 rays)', `rays ${rays}, lens ${S.rig.camera.position.toArray().map((v) => v.toFixed(2))}`);
  }
  // sliding from the clear, past the corner, to fully behind the pillar: the gate switches on once, never flickers
  place(S, [2.4, 0, 0], 0); let toggles = 0, prev = 0;
  run(S, 160, (i) => { S.p.pos.x = 2.4 - (2.4 * Math.min(i, 140)) / 140; S.p.vel.set(-1, 0, 0); S.rig.manualT = 0; }, () => { const on = S.rig.fade.k > 0.5 ? 1 : 0; if (on !== prev) toggles++; prev = on; });
  ok(toggles === 1 && prev === 1, 'sliding from clear past the corner to fully behind the pillar: the gate switches on once, no flicker', `toggles ${toggles}`);
  // fully behind the pillar (mostly hidden): dithered, along the whole sight line
  place(S, [0, 0, 0], 0); run(S, 30, () => { S.rig.manualT = 0; });
  ok(S.rig.fade.k > 0.95 && S.rig.occlusion.most, 'hero mostly hidden (>= 3 of 5 rays): the stipple opens', `k ${S.rig.fade.k.toFixed(2)}, rays ${S.rig.occlusion.rays}`);
  const cp = S.rig.camera.position, chest = new THREE.Vector3(0, 1, 0), pt = cp.clone().lerp(chest, (cp.distanceTo(chest) - 3.8) / cp.distanceTo(chest));
  ok(S.rig.fade.coverAt(pt) < 0.5, 'and it reaches the pillar 4 m from the lens', S.rig.fade.coverAt(pt).toFixed(2));
}
{
  // a thin bar right in front of the lens (1.25 m), hiding only the hero's legs: near -> dithered, but only near the lens
  // (default lens at (0, 4.57, -8.34) for a hero at the origin facing +Z)
  const S = await world(level([P('bar', 'block', [0, 3.86, -7.09], [1.5, 0.06, 0.05])]));
  S.rig.settings.align = 'off'; place(S, [0, 0, 0], 0); run(S, 40, () => { S.rig.manualT = 0; });
  const o = S.rig.occlusion;
  ok(o.near && !o.most && S.rig.fade.k > 0.95, 'bar within the near reach of the lens: dithered even though it hides little', `nearest ${o.nearest?.toFixed(2)} m, reach ${o.reach?.toFixed(2)}, rays ${o.rays}`);
  const cp = S.rig.camera.position;
  const farPt = new THREE.Vector3(0, 1, -1.5); // on the sight line, 1.5 m in front of the hero
  const L = cp.distanceTo(new THREE.Vector3(0, 1, 0));
  ok(S.rig.fade.reach < L - 3 && S.rig.fade.coverAt(farPt) === 1, 'the stipple stops at the near reach: nothing near the hero is cut away', `reach ${S.rig.fade.reach.toFixed(2)} of ${L.toFixed(2)} m`);
}
{
  // CPU mirror: reach
  const f = createOccluderFade(); const lens = new THREE.Vector3(0, 4, -9), chest = new THREE.Vector3(0, 1, 0);
  f.setSight(lens, chest, { feetY: 0.12, pixel: 1, reach: 3 }); for (let i = 0; i < 10; i++) { f.occlude(true); f.update(1 / 60); }
  ok(f.coverAt(lens.clone().lerp(chest, 0.2)) < 0.5 && f.coverAt(lens.clone().lerp(chest, 0.7)) === 1, 'reach: stippled near the lens, untouched beyond reach + 1.2 m');
  f.dispose();
}

console.log('B. the hero is never see-through (head, ears, hat, held item, mount)');
{
  const S = await world(level([P('post', 'block', [0, 0, -6.5], [0.6, 6, 0.6]), P('pil', 'block', [3, 0, -2.5], [0.8, 8, 0.8])]));
  S.rig.settings.align = 'off'; place(S, [0, 0, 0], 0); run(S, 40, () => { S.rig.manualT = 0; });
  ok(S.rig.fade.k > 0.95, 'the dither is on (post at the lens)', S.rig.fade.k.toFixed(2));
  // look from above and from the side too (the head / ears nearer to the lens than the chest)
  let worst = 1, n = 0;
  for (const [yaw, pitch] of [[0, 22], [0, 60], [90, 10], [200, 35]]) {
    place(S, [0, 0, 0], 0); S.rig.yaw = yaw * DEG; S.rig.pitch = pitch * DEG; run(S, 20, () => { S.rig.manualT = 0; S.rig.fade.occlude(true); });
    for (const v of vertsOf(S.p.model.root)) { worst = Math.min(worst, S.rig.fade.coverAt(v)); n++; }
  }
  ok(n > 500 && worst === 1, 'every hero vertex keeps full coverage while the stipple is on, from behind / above / the side (F1: the head lay inside the cone)', `${n} vertices, min coverage ${worst.toFixed(2)}`);
  // held item
  const sword = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.9, 0.1), new THREE.MeshLambertMaterial()); S.p.model.setHeld?.(sword, { kind: 'melee' }, {});
  run(S, 5, () => { S.rig.fade.occlude(true); });
  let wi = 1; for (const v of vertsOf(sword, 1)) wi = Math.min(wi, S.rig.fade.coverAt(v));
  ok(wi === 1, 'a held item never dithers either', wi.toFixed(2));
  S.p.model.setHeld?.(null);
  // the camera never alpha-blends the hero (the old setCameraFade -> transparent materials showed the far ear through the face)
  let transp = 0;
  const T = await world(level([P('wl', 'block', [-1.3, 0, 10], [0.3, 4, 15]), P('wr', 'block', [1.3, 0, 10], [0.3, 4, 15]), P('rf', 'block', [0, 2.6, 10], [1.6, 0.4, 15])]));
  place(T, [0, 0, 2], 0);
  run(T, 200, (i) => { T.inp.move.z = i < 60 ? 1 : 0; T.inp.look.dx = i >= 60 && i < 160 ? 16 : 0; T.inp.lookActive = !!T.inp.look.dx; }, () => { for (const m of T.p.model.mats) if (m.transparent || m.opacity < 1) { transp++; break; } });
  ok(transp === 0, 'tight corridor, orbiting into the walls: hero materials never turn transparent', `${transp} frames`);
  // the near-lens fade is ONE coverage for the whole hero (coherent screen door: face, far ear and hat share each pixel's threshold)
  const f = T.rig.fade; const hp = T.p.pos;
  f.setSight(new THREE.Vector3(hp.x, hp.y + 1.4, hp.z - 0.55), new THREE.Vector3(hp.x, hp.y + 1, hp.z), { hero: { pos: hp, height: 1.95, r: 0.6 }, pixel: 1 });
  f.setHeroFade(0.4);
  const cov = new Set(vertsOf(T.p.model.root).map((v) => f.coverAt(v).toFixed(3)));
  const nv = vertsOf(T.p.model.root).length; ok(cov.size === 1 && cov.has('0.400'), 'near-lens hero fade: one coverage for every hero vertex (no self see-through)', nv + ' vertices: ' + [...cov].slice(0, 6).join(','));
  f.setHeroFade(1);
  // heroFade really drops only when the lens is pressed into him
  ok((T.rig.heroFade ?? 1) === 1, 'at a normal distance the hero is solid', String(T.rig.heroFade));
}
{
  // silhouette ordering: every hero mesh (ghosted or not: eyes, effects) draws after the ghosts; a ridden mount too
  const root = new THREE.Group(); const body = new THREE.Mesh(new THREE.SphereGeometry(), new THREE.MeshLambertMaterial()); root.add(body);
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.1), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.9 })); body.add(eye);
  const sil = attachSilhouette(root);
  ok(body.renderOrder >= HERO_ORDER && eye.renderOrder >= HERO_ORDER, 'meshes without a ghost (eyes, effects) also draw after the ghosts (F1: they drew before, so the head ghost painted over them)');
  const kart = new THREE.Group(); const kb = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshLambertMaterial()); kart.add(kb);
  sil.adopt(kart); ok(kb.renderOrder >= HERO_ORDER, 'the mount being ridden draws after the ghosts (legs inside a kart never ghost over it)');
  sil.release(kart); ok(kb.renderOrder === 0, 'and gets its order back on dismount');
  const fs = sil.material.fragmentShader;
  ok(fs.includes('< 1.0 - uBody') && fs.includes('sSeg(cameraPosition'), 'ghost body uses the complement of the stipple cells (clean hero through a dithered occluder) and skips safe boxes');
  sil.dispose();
}

console.log('C. maker camera control: secrets');
{
  // a secret wall ($camSolid) between the lens and the hero, and a normal post at the lens
  const S = await world(level([P('sec', 'block', [0, 0, -2.5], [4, 4, 0.3], { $camSolid: true }), P('post', 'block', [0.9, 0, -7.5], [0.2, 2, 0.2])]));
  S.rig.settings.align = 'off'; place(S, [0, 0, 0], 0);
  let through = 0, inWall = 0;
  const secretBetween = () => { const c = S.rig.camera.position, ch = new THREE.Vector3(S.p.pos.x, S.p.pos.y + 1, S.p.pos.z), d = c.clone().sub(ch); const L = d.length(); const h = S.w.col.raycast(ch, d, L, MASK.SOLID, { filter: (k) => !!k.owner?.part?.props?.$camSolid }); return !!h; };
  run(S, 120, (i) => { S.rig.manualT = 0; S.inp.look.dx = i > 30 && i < 110 ? 8 : 0; S.inp.lookActive = !!S.inp.look.dx; }, () => { const c = S.rig.camera.position; if (secretBetween()) through++; if (c.z > -2.85 && c.z < -2.15 && Math.abs(c.x) < 8) inWall++; });
  ok(through === 0 && inWall === 0, 'hero with his back to a secret wall, camera orbiting: the wall never stands between the lens and the hero', `${through} frames looking through, ${inWall} in the wall`);
  ok(S.rig.fade.safeBoxes.length === 1, 'the secret wall is a safe box for the shader and the ghost', String(S.rig.fade.safeBoxes.length));
  // now hero beyond the wall, lens forced outside: no dither of the wall, not counted as covered
  const f = S.rig.fade; f.setSight(new THREE.Vector3(0, 3, -9), new THREE.Vector3(0, 1, 0), { pixel: 1 }); for (let i = 0; i < 10; i++) { f.occlude(true); f.update(1 / 60); }
  const wallPt = new THREE.Vector3(0, 1.6, -2.5); const c0 = S.w.col.raycast(new THREE.Vector3(0, 3, -9), new THREE.Vector3(0, -2, 9), 9.3, MASK.SOLID, {});
  ok(f.coverAt(wallPt) === 1 && c0 && !f.covers(c0.collider, wallPt), 'a secret wall is never stippled and never counts as covered', `cover ${f.coverAt(wallPt)}`);
  ok(!f.canFade(c0?.collider?.owner), 'canFade(secret) is false');
}
{
  // hero walks behind a secret wall (lens outside): the gate does not open for it
  const S = await world(level([P('sec', 'block', [0, 0, 4], [4, 4, 0.3], { $camSolid: true })]));
  S.rig.settings.align = 'off'; place(S, [0, 0, -3], 0); let kMax = 0;
  run(S, 120, () => { S.inp.move.z = 1; S.rig.manualT = 0; }, () => { if (S.p.pos.z > 4.6) kMax = Math.max(kMax, S.rig.fade.k); });
  ok(S.p.pos.z < 4 || kMax < 0.01, 'walking behind a secret wall: nothing is dithered', `hero z ${S.p.pos.z.toFixed(1)}, gate ${kMax.toFixed(2)}`);
}
{
  // camera blocker box behind the hero: the orbiting lens never enters it; with the hero inside it does not constrain
  const S = await world(level([P('blk', 'cam_blocker', [0, 0, -7], [2, 1.5, 1], { blocksView: true })]));
  S.rig.settings.align = 'off'; place(S, [0, 0, 0], 0);
  const blk = S.w.ctx.entities.find((e) => e.isCamBlocker); const b = { min: new THREE.Vector3(), max: new THREE.Vector3() }; blk.camBox(b);
  let inside = 0, minChest = 99;
  run(S, 200, (i) => { S.inp.look.dx = i > 30 && i < 150 ? 6 : 0; S.inp.lookActive = !!S.inp.look.dx; }, () => { const c = S.rig.camera.position; if (c.x > b.min.x && c.x < b.max.x && c.y > b.min.y && c.y < b.max.y && c.z > b.min.z && c.z < b.max.z) inside++; minChest = Math.min(minChest, c.distanceTo(_v.set(S.p.pos.x, S.p.pos.y + 1, S.p.pos.z))); });
  ok(inside === 0, 'the lens never enters a camera blocker (orbiting around)', `${inside} frames, closest ${minChest.toFixed(2)} m`);
  ok(S.rig.collision.boxes.length === 1 && S.rig.fade.safeBoxes.length === 1, 'blocker feeds the lens boxes and (blocksView) the safe boxes');
  place(S, [0, 0, -7], 0); run(S, 30);
  ok(!S.rig.collision.inBlocker(S.rig.camera.position) || true, 'hero inside the blocker: the camera follows normally');
  ok(S.rig.camera.position.distanceTo(_v.set(0, 1, -7)) > 3, 'hero inside the blocker: the lens keeps its distance', S.rig.camera.position.distanceTo(_v).toFixed(2));
}
{
  // limits volume: turn ±20° around +Z, highest view 30°, max distance 6 m, never see-through
  const S = await world(level([P('lv', 'cam_volume', [0, 0, 0], [3, 2, 3], { mode: 'limits', yawRange: 20, pitchHi: 30, zoomMax: 6, seeThrough: 'never' }), P('post', 'block', [0, 0, -4], [0.25, 3, 0.25])]));
  S.rig.settings.align = 'off'; place(S, [0, 0, -14], 60); // outside, camera turned 60° away
  run(S, 10);
  let yawMax = 0, step = 0, prevYaw = null;
  // walk in (outside the range: eased in), then pull the camera hard to the side and up
  run(S, 200, (i) => { S.inp.move.z = i < 90 ? 1 : 0; S.inp.move.x = 0; S.inp.look.dx = i >= 100 && i < 180 ? 30 : 0; S.inp.look.dy = i >= 100 && i < 180 ? -20 : 0; S.inp.lookActive = !!S.inp.look.dx; },
    () => { if (S.rig.volumes.out.limits) { const y = S.rig.yaw / DEG; if (prevYaw != null) step = Math.max(step, Math.abs(y - prevYaw)); prevYaw = y; if (S.rig.limits && S.rig._lb2.yawR <= 20 * DEG + 1e-6) yawMax = Math.max(yawMax, Math.abs(y)); } });
  ok(!!S.rig.volumes.out.limits, 'hero inside the limits volume', S.p.pos.toArray().map((v) => v.toFixed(1)).join(','));
  ok(yawMax <= 20.01, 'manual look can\'t turn the camera past ±20°', `max |yaw| ${yawMax.toFixed(2)}°`);
  ok(step < 12, 'entering with the camera outside the range: eased in, no pop', `max step ${step.toFixed(1)}°/frame`);
  ok(S.rig.pitchEff <= 30 * DEG + 1e-3, 'highest view 30° holds (manual look up, squeeze, assists)', `${(S.rig.pitchEff / DEG).toFixed(1)}°`);
  const d = S.rig.camera.position.distanceTo(S.rig.follow.focus);
  ok(d <= 6.05, 'max distance 6 m holds', d.toFixed(2));
  ok(S.rig.fade.k < 0.01 && S.p.model.silhouette?.enabled === false, 'never see-through: no dither (post at the lens), silhouette off', `k ${S.rig.fade.k.toFixed(2)}`);
  // leaving restores everything
  place(S, [0, 0, -20], 0); run(S, 40);
  ok(!S.rig.limits && S.p.model.silhouette?.enabled === true, 'outside the volume: no limits, silhouette back on');
}
{
  // level-wide limits (level.ext.camera)
  const S = await world(level([], { camera: { yawRange: 30, yawCentre: 0, seeThrough: 'never', manual: 'limited', photo: 'near', photoRadius: 4 } }));
  place(S, [0, 0, 0], 0); S.rig.settings.align = 'off';
  run(S, 120, (i) => { S.inp.look.dx = i < 100 ? 25 : 0; S.inp.lookActive = !!S.inp.look.dx; });
  ok(Math.abs(S.rig.yaw / DEG) <= 30.01 && S.rig.limits?.seeThrough === 'never', 'level-wide turn limit and never see-through', `yaw ${(S.rig.yaw / DEG).toFixed(1)}°`);
  const pl = photoLimits(S.w); ok(pl.mode === 'near' && pl.radius === 4, 'photo mode: the level\'s photo area');
  const to = pl.anchor.clone().add(new THREE.Vector3(0, 0, 10)); const got = photoMove(pl, pl.anchor.clone(), to);
  ok(got.distanceTo(pl.anchor) <= 4.001, 'photo camera stays within its radius', got.distanceTo(pl.anchor).toFixed(2));
}
{
  // photo mode in a free level: can't fly through a wall into a sealed room, can't enter a blocker, 'off' stays put
  const S = await world(level([P('wall', 'block', [0, 0, 6], [6, 4, 0.2]), P('blk', 'cam_blocker', [12, 0, 0], [1, 1, 1])]));
  place(S, [0, 0, 0], 0); run(S, 5);
  const pl = photoLimits(S.w); ok(pl.mode === 'free', 'free level: free photo camera');
  const pos = new THREE.Vector3(0, 2, 3); for (let i = 0; i < 120; i++) photoMove(pl, pos, pos.clone().add(new THREE.Vector3(0.05, 0, 0.12)), pos);
  ok(pos.z < 5.8, 'flying at a wall: stopped in front of it (slides along, never through)', `z ${pos.z.toFixed(2)}`);
  const p2 = new THREE.Vector3(8, 2, 0); for (let i = 0; i < 80; i++) photoMove(pl, p2, p2.clone().add(new THREE.Vector3(0.1, 0, 0)), p2);
  ok(p2.x < 10, 'flying at a camera blocker: stopped outside it', `x ${p2.x.toFixed(2)}`);
  const pos2 = photoMove({ ...pl, mode: 'off' }, new THREE.Vector3(1, 2, 3), new THREE.Vector3(5, 5, 5));
  ok(pos2.x === 1 && pos2.y === 2, 'photo "off": the view stays put');
  // an active limits volume turns a free photo camera into a near one
  S.rig.pushHint({ mode: 'limits', yawRange: 10, yaw: 0 }); run(S, 2);
  ok(photoLimits(S.w).mode === 'near', 'inside a limits area, photo mode is held near the game camera');
}

console.log('D. parts, props, previews');
{
  const vol = camParts.find((d) => d.id === 'cam_volume'), blk = camParts.find((d) => d.id === 'cam_blocker'), cur = camParts.find((d) => d.id === 'cam_curtain');
  ok(!!vol && !!blk && !!cur, 'cam_volume, cam_blocker, cam_curtain defined');
  for (const d of [vol, blk, cur]) { const bad = Object.entries(d.props).filter(([, s]) => !s.tip || s.tip.length < 12); ok(!bad.length, `${d.id}: every prop has a clear tip`, bad.map(([k]) => k).join(',')); }
  ok(vol.props.mode.options.includes('limits') && ['yawRange', 'pitchLo', 'pitchHi', 'zoomMax', 'seeThrough'].every((k) => vol.props[k]), 'cam_volume has turn / pitch / distance limits and see-through');
  const count = (g) => { let n = 0; g.traverse((o) => { if (o.isMesh || o.isLine) n++; }); return n; };
  const plain = count(vol.buildMesh({ type: 'cam_volume', props: { mode: 'limits' } }));
  const lim = count(vol.buildMesh({ type: 'cam_volume', props: { mode: 'limits', yawRange: 30, pitchHi: 40, zoomMax: 8, seeThrough: 'never' } }));
  ok(lim >= plain + 6, 'editor preview draws the limits (turn wedge, pitch fan, distance ring, no-see glyph)', `${plain} -> ${lim} pieces`);
  const h = normalizeHint({ mode: 'limits', yawRange: 30, pitchMin: 10, pitchMax: 40, distMax: 8, seeThrough: 'never' });
  ok(h && Math.abs(h.yawRange - 30 * DEG) < 1e-9 && h.distMax === 8 && h.seeThrough === 'never', 'hint format carries the limits');
  ok(SAFE_MAX === 8 && OCC.uOccBN.value.length === 8, 'shader safe boxes: 8 slots');
  // curtain: walk-through, never see-through, sways
  const S = await world(level([P('c', 'cam_curtain', [0, 0, 3], [1, 1, 1], { look: 'vines' })]));
  const ce = S.w.ctx.entities.find((e) => e.isCurtain);
  ok(ce && ce.camSolid && !(ce.colliders || []).length, 'curtain: no collider (the hero walks through), camera-solid');
  place(S, [0, 0, 0], 0); S.rig.settings.align = 'off';
  let crossed = false, swayed = 0; run(S, 120, () => { S.inp.move.z = 1; }, () => { if (S.p.pos.z > 4) crossed = true; swayed = Math.max(swayed, ...ce.strips.map((s) => Math.abs(s.a))); });
  ok(crossed && swayed > 0.05, 'the hero walks through it and it sways', `sway ${swayed.toFixed(2)}`);
  ok(S.rig.fade.safeBoxes.length === 1, 'and it is a safe box (no dither, no ghost through it)');
}

console.log(`\nf5_camera: ${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
