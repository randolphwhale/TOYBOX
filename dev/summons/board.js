// SUM MONS prototype: the board in 3D. Uses the successor's own creature models. Knows nothing of the rules; it shows a state and plays events.
import * as THREE from 'three';
import * as K from '../../src/successor/models/kit.js';
import heximp from '../../src/successor/models/pieces/pet_heximp.js';
import ramrod from '../../src/successor/models/pieces/enemy_charger.js';
import king from '../../src/successor/models/pieces/boss_core.js';
import tumblet from '../../src/successor/models/pieces/pet_tumblet.js';
import spitter from '../../src/successor/models/pieces/enemy_turret.js';
import flipshell from '../../src/successor/models/pieces/cw_flipshell.js';
import deckcrab from '../../src/successor/models/pieces/pet_deckcrab.js';
import shellby from '../../src/successor/models/pieces/enemy_shell.js';
import toad from '../../src/successor/models/pieces/travel_bounder.js';
import zoomstrut from '../../src/successor/models/pieces/travel_zoomstrut.js';
import flit from '../../src/successor/models/pieces/enemy_flyer.js';
import wobbler from '../../src/successor/models/pieces/enemy_walker.js';
import crate from '../../src/successor/models/pieces/base_crate.js';
import bomb from '../../src/successor/models/pieces/base_bomb.js';
import rock from '../../src/successor/models/world/rock.js';
import tree from '../../src/successor/models/world/tree.js';
import { MONS, THINGS, ITEMS, COLOURS } from './data.js';

const { V3 } = K, N = 9, HALF = (N - 1) / 2;
// model, height it is drawn at, and which of its own animations to use for what
const LOOK = {
  heximp: { m: heximp, h: 1.12, move: 'walk', hit: 'attack', hurt: 'hurt', win: 'happy' }, ramrod: { m: ramrod, h: 1.0, move: 'charge', hit: 'windup', win: 'idle' },
  king: { m: king, h: 1.42, move: 'walk', hit: 'roar', hurt: 'hurt', win: 'roar' }, tumblet: { m: tumblet, h: 0.95, move: 'roll', hit: 'tumble', hurt: 'hurt', win: 'tumble' },
  spitter: { m: spitter, h: 1.12, move: 'idle', hit: 'spit', win: 'aim' }, flipshell: { m: flipshell, h: 0.8, move: 'walk', hit: 'bounced', win: 'walk' },
  deckcrab: { m: deckcrab, h: 0.85, move: 'walk', hit: 'attack', win: 'happy' }, shellby: { m: shellby, h: 0.9, move: 'walk', hit: 'bounced', cower: 'tuck', win: 'walk' },
  toad: { m: toad, h: 0.95, move: 'walk', hit: 'attack', win: 'idle' }, zoomstrut: { m: zoomstrut, h: 1.45, move: 'run', hit: 'charge', win: 'jump' },
  flit: { m: flit, h: 1.25, move: 'idle', hit: 'swoop', win: 'alert' }, wobbler: { m: wobbler, h: 1.0, move: 'walk', hit: 'alert', win: 'alert' } };
const has = (m, a) => (a && m.anims?.includes(a) ? a : null);
const pos = (x, y) => V3(x - HALF, 0, y - HALF);
const std = (c) => K.mat(c), mesh = (g, m, p) => { const o = new THREE.Mesh(g, typeof m === 'string' ? std(m) : m); o.castShadow = o.receiveShadow = true; if (p) o.position.set(...p); return o; };
const group = (...l) => { const g = new THREE.Group(); if (l.length) g.add(...l); return g; };
const cyl = (a, b, h, c, p, n = 20) => mesh(new THREE.CylinderGeometry(a, b, h, n).translate(0, h / 2, 0), c, p), ball = (r, c, p, sy = 1) => mesh(K.ball(r, r * sy, r), c, p);

// ---------- buildings and items, made from the same kit
const leafGeo = () => K.loft([[0, 0.02, 0.02], [0.08, 0.09, 0.03], [0.2, 0.13, 0.035], [0.32, 0.08, 0.025], [0.4, 0.01, 0.01]], { seg: 8, rings: 8 });
const BUILD = {
  rock: () => { const g = rock.build({}); return g; },
  crate: () => crate.build({}),
  campfire() { const g = group(); for (let i = 0; i < 3; i++) { const l = mesh(K.rbox(0.72, 0.15, 0.15, 0.06), '#8a5a34', [0, 0.09 + i * 0.05, 0]); l.rotation.y = i * Math.PI / 3; g.add(l); }
    const f = new THREE.Group(); f.position.y = 0.2; f.add(mesh(K.loft([[0, 0.12, 0.12], [0.14, 0.23, 0.23], [0.36, 0.13, 0.13], [0.62, 0.01, 0.01]], { seg: 14, rings: 8 }), K.glow('#ff6a2b')), mesh(K.loft([[0, 0.07, 0.07], [0.1, 0.14, 0.14], [0.24, 0.08, 0.08], [0.4, 0.01, 0.01]], { seg: 12, rings: 8 }), K.glow('#ffd34d'), [0, 0, 0.12])); g.add(f); g.userData.tick = (t) => f.scale.set(1 + 0.06 * Math.sin(t * 9), 1 + 0.12 * Math.sin(t * 7), 1 + 0.06 * Math.sin(t * 9)); return g; },
  sprout() { const g = group(cyl(0.3, 0.22, 0.3, '#d9713c'), cyl(0.34, 0.34, 0.08, '#ee8a4f', [0, 0.26, 0]), cyl(0.035, 0.045, 0.34, '#2f9e4a', [0, 0.3, 0])), top = new THREE.Group(); top.position.y = 0.6; for (const s of [-1, 1]) { const l = mesh(leafGeo(), '#58c55a'); l.rotation.z = -s * 1.05; top.add(l); } top.add(ball(0.09, '#ffd34d', [0, 0.06, 0])); g.add(top); g.userData.tick = (t) => { top.rotation.z = 0.1 * Math.sin(t * 1.7); }; return g; },
  seedling() { const g = spitter.build({ size: 's' }), w = group(g); g.scale.setScalar(0.62); w.userData.tick = (t) => spitter.animate(g, t, { anim: 'idle' }); return w; },
  castle() { const c = '#eccb83', d = '#d9b265', g = group(cyl(0.36, 0.42, 0.3, c, [0, 0, 0], 8), cyl(0.22, 0.26, 0.3, c, [0, 0.3, 0], 8)); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; g.add(cyl(0.11, 0.13, 0.42, d, [Math.cos(a) * 0.34, 0, Math.sin(a) * 0.34], 10), mesh(new THREE.ConeGeometry(0.14, 0.18, 10).translate(0, 0.51, 0), '#5fb4ef', [Math.cos(a) * 0.34, 0, Math.sin(a) * 0.34])); } g.add(cyl(0.015, 0.015, 0.36, '#8a5a34', [0, 0.58, 0], 6), mesh(K.rbox(0.2, 0.12, 0.02, 0.008), '#2b86e0', [0.11, 0.86, 0])); return g; },
  rod() { const g = group(cyl(0.26, 0.32, 0.14, '#6d5a7d'), cyl(0.05, 0.07, 0.62, '#c9ced8', [0, 0.14, 0])); for (let i = 0; i < 3; i++) { const r = mesh(new THREE.TorusGeometry(0.13 - i * 0.02, 0.035, 8, 20), '#f39a2b', [0, 0.32 + i * 0.13, 0]); r.rotation.x = Math.PI / 2; g.add(r); } const b = ball(0.15, K.glow('#ffe063'), [0, 0.84, 0]); g.add(b); g.userData.tick = (t) => b.scale.setScalar(1 + 0.12 * Math.sin(t * 6)); return g; },
};
const starGeo = () => { const p = []; for (let i = 0; i < 10; i++) { const a = i / 10 * K.TAU, r = i % 2 ? 0.15 : 0.31; p.push([Math.sin(a) * r, Math.cos(a) * r]); } return K.extrude(p, 0.1, { bevel: 0.03 }); };
const ITEM = {
  bun: () => group(ball(0.24, '#e0a050', [0, 0.18, 0], 0.62), ball(0.12, '#d8304a', [0, 0.3, 0], 0.5)),
  fizz: () => group(cyl(0.15, 0.15, 0.34, '#46b7ea', [0, 0.02, 0]), cyl(0.155, 0.155, 0.12, '#ffffff', [0, 0.12, 0]), cyl(0.06, 0.13, 0.1, '#46b7ea', [0, 0.36, 0]), cyl(0.07, 0.07, 0.06, '#ff5a4d', [0, 0.45, 0])),
  bomb: () => { const b = bomb.build({}); fit(b, 0.62, 0.55); return group(b); },
  pot: () => group(cyl(0.2, 0.17, 0.3, '#c3cad6'), cyl(0.18, 0.18, 0.03, '#9b5de0', [0, 0.29, 0]), mesh(new THREE.TorusGeometry(0.2, 0.018, 6, 20, Math.PI), '#7c8494', [0, 0.28, 0])),
  star: () => group(mesh(starGeo(), '#ffcf3a', [0, 0.36, -0.05])),
};
function box(o) { const b = new THREE.Box3(), q = new THREE.Box3(); o.updateMatrixWorld(true); o.traverseVisible((m) => { if (!m.isMesh) return; if (m.isSkinnedMesh) { m.computeBoundingBox(); q.copy(m.boundingBox).applyMatrix4(m.matrixWorld); } else { m.geometry.computeBoundingBox(); q.copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld); } b.union(q); }); return b; }
function fit(o, h, w = 1.05) { o.scale.setScalar(1); const b = box(o), z = b.getSize(V3(0, 0, 0)), k = Math.min(h / z.y, w * 1.12 / Math.max(z.x, z.z)); o.scale.multiplyScalar(k); const c = b.getCenter(V3(0, 0, 0)); o.position.set(-c.x * k, 0, -c.z * k); return k; }
export function makeMon(sp) { const L = LOOK[sp], o = L.m.build({}); try { L.m.animate(o, 0.6, { anim: 'idle', dt: 0 }); } catch (e) { console.warn(sp, e); } const g = group(o); fit(o, L.h, sp === 'king' ? 1.3 : 1.05); return { g, o, L }; }

// ---------- the painted board: ground and highlights are two pictures laid on the tiles
const PX = 96;
function joined(g, has1, x, y, r, inset, fill) { // one tile of a shape whose corners round off only where the shape ends
  const n = (a, b) => has1(x + a, y + b), L = n(-1, 0), R = n(1, 0), U = n(0, -1), D = n(0, 1), a = x * PX + (L ? 0 : inset), b = y * PX + (U ? 0 : inset), c = (x + 1) * PX - (R ? 0 : inset), d = (y + 1) * PX - (D ? 0 : inset), q = (k) => (k ? 0 : r);
  g.beginPath(); g.roundRect(a, b, c - a, d - b, [q(L || U), q(R || U), q(R || D), q(L || D)]); if (fill) { g.fillStyle = fill; g.fill(); }
}
const MOTIF = {
  1(g) { for (const [x, y, s] of [[-22, 10, 1], [16, 18, 0.8], [6, -20, 0.9]]) { g.save(); g.translate(x, y); g.scale(s, s); g.fillStyle = '#ffb347'; g.beginPath(); g.moveTo(0, -17); g.quadraticCurveTo(15, 0, 8, 10); g.quadraticCurveTo(0, 17, -8, 10); g.quadraticCurveTo(-15, 2, 0, -17); g.fill(); g.fillStyle = '#ffe26a'; g.beginPath(); g.ellipse(0, 6, 4, 6, 0, 0, 7); g.fill(); g.restore(); } },
  2(g) { for (const [x, y, s] of [[-20, -16, 1], [18, 4, 1.1], [-12, 22, 0.8]]) { g.save(); g.translate(x, y); g.scale(s, s); g.fillStyle = '#8be06e'; for (let i = 0; i < 3; i++) { const a = i * 2.094 - 1.57; g.beginPath(); g.arc(Math.cos(a) * 7, Math.sin(a) * 7, 7.5, 0, 7); g.fill(); } g.restore(); } },
  3(g) { g.strokeStyle = '#fffbe0'; g.lineWidth = 6; g.lineJoin = 'round'; for (const [x, y, s] of [[-16, -8, 1], [18, 10, 0.85]]) { g.save(); g.translate(x, y); g.scale(s, s); g.beginPath(); g.moveTo(5, -18); g.lineTo(-7, 0); g.lineTo(6, 2); g.lineTo(-5, 19); g.stroke(); g.restore(); } },
  4(g) { g.strokeStyle = '#c9f0ff'; g.lineWidth = 5; g.lineCap = 'round'; for (const [x, y, w] of [[-12, -18, 14], [14, 4, 16], [-14, 22, 11]]) { g.beginPath(); g.moveTo(x - w, y); g.quadraticCurveTo(x - w / 2, y - 9, x, y); g.quadraticCurveTo(x + w / 2, y + 9, x + w, y); g.stroke(); } } };

export function createBoard(canvas, tagLayer) {
  const R = new THREE.WebGLRenderer({ canvas, antialias: true }); R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap; R.toneMapping = THREE.NoToneMapping;
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x8fd3ff);
  const sun = new THREE.DirectionalLight(0xfff3dc, 2.6); sun.position.set(-7, 14, 5); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.normalBias = 0.04; sun.shadow.bias = -0.001; Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 40 });
  scene.add(sun, new THREE.HemisphereLight(0xcfeaff, 0xb39a7a, 1.25));
  const cam = new THREE.PerspectiveCamera(30, 1, 0.5, 200);
  // the place: a grassy hill in the sea with a wooden tray set into it
  const land = mesh(K.loft([[-4, 6, 6], [-1.6, 9.6, 9.6], [-0.5, 10.6, 10.6], [-0.24, 10.3, 10.3]], { seg: 48, rings: 10 }), '#4fb63c'); land.castShadow = false; scene.add(land);
  const sea = new THREE.Mesh(new THREE.CircleGeometry(120, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x49b9ea })); sea.position.y = -2.6; scene.add(sea);
  const foam = new THREE.Mesh(new THREE.RingGeometry(8.3, 9.6, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xd8f5ff })); foam.position.y = -2.58; scene.add(foam);
  const tray = mesh(K.rbox(N + 0.7, 0.5, N + 0.7, 0.14), '#a8703f', [0, -0.27, 0]); scene.add(tray);
  for (const [x, z, s] of [[-7.6, -4.4, 1], [-6.9, -6.4, 0.8], [7.4, -5.2, 1.05], [6.4, -7, 0.75], [-1.5, -8.6, 0.8]]) { try { const t = tree.build({}); fit(t, 3.4 * s, 9); const g = group(t); g.position.set(x, -0.3, z); scene.add(g); } catch (e) { console.warn('tree', e); break; } }
  const pic = (y) => { const c = document.createElement('canvas'); c.width = c.height = N * PX; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const m = new THREE.Mesh(new THREE.PlaneGeometry(N, N).rotateX(-Math.PI / 2), y ? new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false }) : new THREE.MeshLambertMaterial({ map: t })); m.position.y = y; m.receiveShadow = !y; m.renderOrder = y ? 1 : 0; scene.add(m); return { g: c.getContext('2d'), t }; };
  const base = pic(0), marks = pic(0.02); const ground = new Uint8Array(N * N); let flash = null;
  function drawGround() {
    const g = base.g; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { g.fillStyle = (x + y) % 2 ? '#ead6a6' : '#f7ebcb'; g.fillRect(x * PX, y * PX, PX, PX); }
    for (let c = 1; c <= 4; c++) { const is = (x, y) => x >= 0 && y >= 0 && x < N && y < N && ground[y * N + x] === c, C = COLOURS[c]; for (let k = 0; k < N * N; k++) if (ground[k] === c) { const x = k % N, y = (k / N) | 0; joined(g, is, x, y, 30, 5, C.deep); joined(g, is, x, y, 26, 10, C.hex); g.save(); g.translate((x + 0.5) * PX, (y + 0.5) * PX); g.globalAlpha = 0.95; MOTIF[c](g); g.restore(); } }
    if (flash) for (const [x, y] of flash) { g.fillStyle = 'rgba(255,255,255,.85)'; g.fillRect(x * PX, y * PX, PX, PX); }
    base.t.needsUpdate = true;
  }
  // marks: [{ tiles: [[x,y]], kind }]; kinds: walk, aim, hit, foe, sel, cursor, place, gift; plus arrows [[from], [to]]
  const INK = { walk: ['rgba(255,255,255,.5)', 'rgba(58,44,30,.55)'], aim: ['rgba(255,255,255,.55)', '#7a3df0'], hit: ['rgba(122,61,240,.5)', '#4b16b5'], foe: ['rgba(40,30,60,.28)', null], place: ['rgba(255,255,255,.35)', 'rgba(58,44,30,.4)'] };
  let last = '';
  function mark(list, arrows = [], gift = null) {
    const key = JSON.stringify([list, arrows, gift]); if (key === last) return; last = key; const g = marks.g; g.clearRect(0, 0, N * PX, N * PX);
    if (gift) { g.save(); g.translate((gift.x + 0.5) * PX, (gift.y + 0.5) * PX); g.strokeStyle = '#c8402f'; g.lineWidth = 6; g.setLineDash([14, 10]); g.beginPath(); g.arc(0, 0, 34, 0, 7); g.stroke(); g.restore(); }
    for (const { tiles, kind } of list) {
      if (kind === 'sel' || kind === 'cursor') { for (const [x, y] of tiles) { g.strokeStyle = kind === 'sel' ? '#ffffff' : '#3a2c1e'; g.lineWidth = kind === 'sel' ? 9 : 6; g.beginPath(); g.roundRect(x * PX + 6, y * PX + 6, PX - 12, PX - 12, 18); g.stroke(); } continue; }
      const [f, s] = INK[kind]; for (const [x, y] of tiles) { g.beginPath(); const q = kind === 'walk' ? 27 : 9; g.roundRect(x * PX + q, y * PX + q, PX - q * 2, PX - q * 2, kind === 'walk' ? 40 : 16); g.fillStyle = f; g.fill(); if (s) { g.strokeStyle = s; g.lineWidth = kind === 'walk' ? 3 : 5; g.stroke(); } }
    }
    for (const [a, b] of arrows) { const ax = (a[0] + 0.5) * PX, ay = (a[1] + 0.5) * PX, bx = (b[0] + 0.5) * PX, by = (b[1] + 0.5) * PX, an = Math.atan2(by - ay, bx - ax); g.strokeStyle = g.fillStyle = '#ffffff'; for (const [w, c] of [[20, '#3a2c1e'], [11, '#ffffff']]) { g.strokeStyle = g.fillStyle = c; g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.moveTo(bx - Math.cos(an - 0.6) * 28, by - Math.sin(an - 0.6) * 28); g.lineTo(bx, by); g.lineTo(bx - Math.cos(an + 0.6) * 28, by - Math.sin(an + 0.6) * 28); g.stroke(); } }
    marks.t.needsUpdate = true;
  }

  // ---------- who is on the board
  const views = new Map(), items = [], hitMeshes = []; let speed = 1, clock = 0, giftV = null;
  const PLATE = [std('#fffaf0'), std('#33294a')], RIM = [std('#cfc2a4'), std('#191227')], hitGeo = new THREE.BoxGeometry(0.72, 0.75, 0.72).translate(0, 0.38, 0), hitMat = new THREE.MeshBasicMaterial({ visible: false });
  function tagFor(u) { const d = document.createElement('div'); d.className = `tag t${u.team} ${u.kind}`; d.innerHTML = '<span class="fx"></span><i></i><b></b><s></s>'; tagLayer.append(d); return d; }
  function addView(u) {
    const root = new THREE.Group(); root.position.copy(pos(u.x, u.y)); const v = { id: u.id, u: { ...u }, root, hp: u.hp, anim: 'idle', t0: Math.random() * 3, yaw: u.team === 1 ? 0 : Math.PI, cower: false, shield: 0, lean: 0 };
    if (u.team >= 0) { root.add(cyl(0.44, 0.47, 0.07, RIM[u.team], [0, 0, 0], 28), cyl(0.4, 0.43, 0.05, PLATE[u.team], [0, 0.05, 0], 28)); }
    v.body = new THREE.Group(); v.body.position.y = u.team >= 0 ? 0.1 : 0; root.add(v.body);
    if (u.kind === 'mon') { const m = makeMon(u.sp); v.m = m; v.body.add(m.g); v.body.rotation.y = v.yaw; } else { const o = BUILD[u.sp](); v.o = o; if (u.sp === 'rock' || u.sp === 'crate') fit(o, 0.8, 0.82); v.body.add(o); }
    const h = new THREE.Mesh(hitGeo, hitMat); h.userData.id = u.id; root.add(h); v.hit = h; hitMeshes.push(h); v.tag = tagFor(u); views.set(u.id, v); scene.add(root); retag(v); return v;
  }
  function dropView(id) { const v = views.get(id); if (!v) return; scene.remove(v.root); v.tag.remove(); hitMeshes.splice(hitMeshes.indexOf(v.hit), 1); views.delete(id); }
  function retag(v) { const [, dot, num, sh] = v.tag.children; const c = v.u.kind === 'mon' ? MONS[v.u.sp].colour : THINGS[v.u.sp].colour; dot.style.background = c ? COLOURS[c].hex : '#b8a88a'; num.textContent = Math.max(0, v.hp); sh.textContent = v.shield ? `+${v.shield}` : ''; sh.className = v.cower ? 'cower' : ''; v.tag.hidden = v.u.team < 0 && v.hp >= THINGS[v.u.sp].hp; }
  const itemMesh = (i) => { const g = new THREE.Group(), o = ITEM[i.star != null ? 'star' : i.item](); g.add(o); if (i.star != null) g.add(cyl(0.26, 0.28, 0.05, PLATE[i.star], [0, 0, 0], 24)); g.position.copy(pos(i.x, i.y)); scene.add(g); items.push({ ...i, g, o, born: clock }); };
  const dropItem = (x, y, star) => { const k = items.findIndex((i) => i.x === x && i.y === y && (star ? i.star != null : i.star == null)); if (k >= 0) { scene.remove(items[k].g); items.splice(k, 1); } };
  function sync(s) { // make the picture agree with the state exactly
    ground.set(s.ground); flash = null; drawGround();
    for (const id of [...views.keys()]) { const u = s.units.find((q) => q.id === id); if (!u || u.dead) dropView(id); }
    for (const u of s.units) if (!u.dead) { let v = views.get(u.id); if (v && v.u.sp !== u.sp) { dropView(u.id); v = null; } v ||= addView(u); v.u = { ...u }; v.hp = u.hp; v.cower = !!u.cower; v.shield = u.shield || 0; v.root.position.copy(pos(u.x, u.y)); v.root.scale.setScalar(1); if (v.anim !== 'idle') setAnim(v, 'idle'); retag(v); }
    while (items.length) scene.remove(items.pop().g); s.items.forEach(itemMesh); giftV = s.gift;
  }
  function clear() { for (const id of [...views.keys()]) dropView(id); }

  // ---------- movement in time
  const tweens = new Set();
  const tween = (ms, fn) => new Promise((ok) => { tweens.add({ t: 0, ms: ms / speed, fn, ok }); }), wait = (ms) => tween(ms, () => {});
  const setAnim = (v, a) => { v.anim = a; v.t0 = clock; };
  const face = (v, dx, dy) => { if (dx || dy) v.yaw = Math.atan2(dx, dy); };
  function float(v, text, cls) { const s = v.tag.firstChild, e = document.createElement('em'); e.textContent = text; e.className = cls; s.append(e); setTimeout(() => e.remove(), 1100 / Math.min(speed, 1.6)); }
  const bits = [], bitGeo = K.ball(0.09);
  function puff(p, c, n = 8, up = 2.4, wide = 1.6) { for (let i = 0; i < n; i++) { const m = new THREE.Mesh(bitGeo, K.glow(c)); m.position.copy(p).add(V3((Math.random() - 0.5) * 0.5, 0.15, (Math.random() - 0.5) * 0.5)); const a = Math.random() * 6.28; bits.push({ m, v: V3(Math.cos(a) * wide * Math.random(), up * (0.5 + Math.random() * 0.6), Math.sin(a) * wide * Math.random()), t: 0 }); scene.add(m); } }
  const go = (v, a, b, ms, arc = 0) => { const A = pos(...a), B = pos(...b); return tween(ms, (k) => { v.root.position.lerpVectors(A, B, k); v.root.position.y = arc * 4 * k * (1 - k); }); };
  async function shot(a, b, c, arc = 1.1, ms = 260) { const m = new THREE.Mesh(K.ball(0.16), K.glow(c ? COLOURS[c].light : '#fff2cf')), A = pos(...a).setY(0.6), B = pos(...b).setY(0.25); scene.add(m); await tween(ms, (k) => { m.position.lerpVectors(A, B, k); m.position.y += arc * 4 * k * (1 - k); }); scene.remove(m); }
  // play a list of events. hooks: sound(name), say(text, unit)
  async function play(log, { sound = () => {}, say = () => {}, banner = () => {} } = {}) {
    let pend = [];
    const settle = async () => { await Promise.all(pend); pend = []; };
    for (const e of log) {
      const v = e.id != null ? views.get(e.id) : null;
      switch (e.t) {
        case 'round': await settle(); banner(`Round ${e.n}`); sound('round'); await wait(650); break;
        case 'storm': banner('The storm hurts everyone'); await wait(700); break;
        case 'turn': if (v) { v.cower = false; retag(v); } break;
        case 'spread': for (const [x, y] of e.tiles) ground[y * N + x] = e.c; drawGround(); if (v) puff(v.root.position, COLOURS[e.c].light, 4); sound('paint'); await wait(130); break;
        case 'walk': if (v) { setAnim(v, has(v.m.L.m, v.m.L.move) || 'idle'); for (let i = 1; i < e.path.length; i++) { const a = e.path[i - 1], b = e.path[i]; face(v, b[0] - a[0], b[1] - a[1]); sound('step'); await go(v, a, b, 135, v.m.L.move === 'idle' && v.u.sp !== 'flit' ? 0.12 : 0.03); } setAnim(v, 'idle'); } break;
        case 'use': {
          await settle(); if (!v) break; say(e.name, v.u, e.c); face(v, e.to[0] - v.u.x || e.dir[0], e.to[1] - v.u.y || e.dir[1]);
          if (e.shape !== 'dash' && e.shape !== 'leap') { setAnim(v, has(v.m.L.m, v.m.L.hit) || 'idle'); const d = V3(e.dir[0], 0, e.dir[1]).multiplyScalar(['touch', 'fan', 'flip', 'hurl'].includes(e.shape) ? 0.32 : 0.1), p = v.root.position.clone(); await tween(260, (k) => { v.root.position.copy(p).addScaledVector(d, Math.sin(k * Math.PI)); v.body.scale.set(1 + 0.12 * Math.sin(k * 6.28), 1 - 0.14 * Math.sin(k * 6.28), 1 + 0.12 * Math.sin(k * 6.28)); }); v.root.position.copy(p); v.body.scale.setScalar(1); setTimeout(() => { if (v.anim !== 'idle') setAnim(v, 'idle'); }, 500 / speed); }
          const here = [Math.round(v.root.position.x + HALF), Math.round(v.root.position.z + HALF)];
          if (e.shape === 'lob') { sound('throw'); await shot(here, e.to, e.c); } else if (['line', 'diag'].includes(e.shape)) { sound('throw'); await shot(here, e.to, e.c, 0.1, 200); }
          else if (['beam', 'ring', 'fan'].includes(e.shape)) { for (const [x, y] of e.tiles) puff(pos(x, y), e.c ? COLOURS[e.c].light : '#fff2cf', 3, 1.8, 0.8); sound('whoosh'); await wait(110); } else if (e.shape === 'pull') { sound('throw'); await shot(here, e.to, e.c, 0, 150); }
          break;
        }
        case 'hurt': if (v) { v.hp -= e.n; retag(v); float(v, e.n ? `-${e.n}` : '0', 'bad'); sound(e.n >= 4 ? 'big' : 'hit'); v.flash = 1; const p = v.root.position.clone(); if (v.m && has(v.m.L.m, v.m.L.hurt || 'bounced')) { setAnim(v, v.m.L.hurt || 'bounced'); setTimeout(() => { if (views.has(v.id) && v.anim !== 'idle') setAnim(v, 'idle'); }, 700 / speed); } pend.push(tween(240, (k) => { v.body.position.x = Math.sin(k * 25) * 0.09 * (1 - k); })); puff(p, '#ffffff', 4, 1.6); await wait(110); } break;
        case 'burst': await settle(); flash = e.tiles; drawGround(); banner(`${COLOURS[e.by].name} bursts ${COLOURS[e.c].ground}!`, COLOURS[e.by].hex, true); sound('burst'); for (const [x, y] of e.tiles) puff(pos(x, y), COLOURS[e.c].light, 5, 4.2, 2.2); shake = 0.16; await wait(170); flash = null; for (const [x, y] of e.tiles) ground[y * N + x] = 0; drawGround(); await wait(130); break;
        case 'paint': if (ground[e.y * N + e.x] !== e.c) { ground[e.y * N + e.x] = e.c; drawGround(); sound('paint'); } break;
        case 'push': if (v) { sound('whoosh'); const d = Math.hypot(e.to[0] - e.from[0], e.to[1] - e.from[1]); if (d) await go(v, e.from, e.to, 90 + d * 70); if (e.bump) { sound('bump'); shake = 0.1; const a = pos(...e.to), b = pos(...e.bump); await tween(130, (k) => { v.root.position.lerpVectors(a, b, 0.32 * Math.sin(k * Math.PI)); }); v.root.position.copy(a); } } break;
        case 'firm': if (v) { float(v, 'won’t budge', 'note'); await wait(160); } break;
        case 'throw': if (v) { sound('throw'); await go(v, e.from, e.to, 380, 1.5); sound('bump'); shake = 0.08; } break;
        case 'leap': if (v) { sound('jump'); setAnim(v, has(v.m.L.m, 'jump') || 'idle'); await go(v, e.from, e.to, 420, 1.3); sound('bump'); setAnim(v, 'idle'); } break;
        case 'dash': if (v) { setAnim(v, has(v.m.L.m, v.m.L.move) || 'idle'); sound('whoosh'); const a = e.path[0], b = e.path[e.path.length - 1]; face(v, e.hit ? e.hit[0] - a[0] : b[0] - a[0], e.hit ? e.hit[1] - a[1] : b[1] - a[1]); if (e.path.length > 1) await go(v, a, b, 80 + 55 * e.path.length); if (e.hit) { const A = pos(...b), B = pos(...e.hit); await tween(140, (k) => v.root.position.lerpVectors(A, B, 0.4 * Math.sin(k * Math.PI))); v.root.position.copy(A); } setAnim(v, 'idle'); } break;
        case 'swap': { const a = views.get(e.a), b = views.get(e.b); sound('jump'); await Promise.all([go(a, e.pa, e.pb, 420, 1.2), go(b, e.pb, e.pa, 420, 0.7)]); break; }
        case 'build': { const n = addView({ id: e.id, kind: 'thing', sp: e.sp, team: e.team, x: e.x, y: e.y, hp: THINGS[e.sp].hp, max: THINGS[e.sp].hp }); sound('build'); puff(n.root.position, '#ffffff', 8); await tween(320, (k) => n.root.scale.setScalar(Math.max(0.01, k * (1 + 0.5 * Math.sin(k * Math.PI))))); n.root.scale.setScalar(1); break; }
        case 'shot': sound('throw'); await shot(e.from, e.to, e.c, 0.4); break;
        case 'heal': if (v) { v.hp += e.n; retag(v); float(v, `+${e.n}`, 'good'); puff(v.root.position, '#8be06e', 5); sound('heal'); await wait(130); } break;
        case 'vim': if (v) { float(v, `${e.n > 0 ? '+' : ''}${e.n} vim`, 'vim'); sound(e.n > 0 ? 'heal' : 'hit'); await wait(130); } break;
        case 'shield': if (v) { v.shield = Math.max(v.shield, e.n); retag(v); float(v, `shield ${e.n}`, 'note'); sound('heal'); await wait(130); } break;
        case 'cower': if (v) { v.cower = true; retag(v); float(v, 'cowers', 'note'); sound('cower'); await wait(260); } break;
        case 'gift': case 'drop': dropItem(e.x, e.y, e.star != null); itemMesh(e); sound('gift'); if (e.t === 'gift') { const i = items[items.length - 1]; await tween(360, (k) => { i.g.position.y = 5 * (1 - k) * (1 - k); }); } break;
        case 'take': dropItem(e.x, e.y, e.star); if (v) float(v, e.star ? 'keepsake' : ITEMS[e.item].name, 'note'); sound('gift'); break;
        case 'out': if (v) { await settle(); sound('out'); shake = 0.14; puff(v.root.position, '#ffffff', 12, 3, 2.4); await tween(v.m ? 480 : 220, (k) => { v.root.rotation.y = k * 9; v.root.scale.setScalar(Math.max(0.01, 1 - k * k)); v.root.position.y = v.m ? k * 0.9 : 0; }); dropView(e.id); } break;
        case 'over': await settle(); await wait(400); break;
      }
      if (v && v.root && e.to && ['push', 'throw', 'leap'].includes(e.t)) { v.u.x = e.to[0]; v.u.y = e.to[1]; } if (v && e.path) { const q = e.path[e.path.length - 1]; v.u.x = q[0]; v.u.y = q[1]; }
    }
    await settle();
  }

  // ---------- camera, size, frame
  let shake = 0, W = 1, H = 1, pad = { top: 0, right: 0, bottom: 0, left: 0 }, turn = 0, turnTo = 0; const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  function aim() { // fit the tray into the free part of the screen
    const w = Math.max(50, W - pad.left - pad.right), h = Math.max(50, H - pad.top - pad.bottom), el = 0.97, dir = V3(Math.sin(turn) * Math.cos(el), Math.sin(el), Math.cos(turn) * Math.cos(el)); cam.aspect = W / H; cam.setViewOffset(W, H, (pad.right - pad.left) / 2, (pad.bottom - pad.top) / 2, W, H);
    let lo = 6, hi = 80; const q = V3(0, 0, 0); for (let i = 0; i < 18; i++) { const d = (lo + hi) / 2; cam.position.copy(dir).multiplyScalar(d); cam.lookAt(0, 0, 0.1); cam.updateMatrixWorld(); cam.updateProjectionMatrix(); let ok = true; for (const x of [-4.9, 4.9]) for (const z of [-4.9, 4.9]) for (const y of [-0.2, z < 0 ? 0.9 : 0]) { q.set(x, y, z).project(cam); const sx = (q.x + 1) / 2 * W, sy = (1 - q.y) / 2 * H; if (sx < pad.left || sx > W - pad.right || sy < pad.top || sy > H - pad.bottom) ok = false; } if (ok) hi = d; else lo = d; }
    cam.position.copy(dir).multiplyScalar(hi); cam.lookAt(0, 0, 0.1); cam.updateMatrixWorld(); cam.updateProjectionMatrix(); cam.userData.d = cam.position.clone();
  }
  function resize(w, h, p) { W = w; H = h; pad = p; R.setPixelRatio(Math.min(2, devicePixelRatio || 1)); R.setSize(w, h, false); aim(); }
  const ray = new THREE.Raycaster(), ptr = new THREE.Vector2(), plane = new THREE.Plane(V3(0, 1, 0), 0), hitP = V3(0, 0, 0);
  function pickTile(cx, cy) { ptr.set(cx / W * 2 - 1, 1 - cy / H * 2); ray.setFromCamera(ptr, cam); const h = ray.intersectObjects(hitMeshes)[0]; if (h) { const u = views.get(h.object.userData.id).u; return [u.x, u.y]; } if (!ray.ray.intersectPlane(plane, hitP)) return null; const x = Math.round(hitP.x + HALF), y = Math.round(hitP.z + HALF); return x >= 0 && y >= 0 && x < N && y < N ? [x, y] : null; }
  const flashC = new THREE.Color('#ffffff'); let activeId = null;
  function frame(dt) {
    clock += dt;
    for (const w of [...tweens]) { w.t += dt * 1000; const k = Math.min(1, w.t / w.ms); w.fn(k); if (k >= 1) { tweens.delete(w); w.ok(); } }
    if (Math.abs(turnTo - turn) > 0.001) { turn += (turnTo - turn) * Math.min(1, dt * 8); aim(); }
    const p = V3(0, 0, 0);
    for (const v of views.values()) {
      const t = clock - v.t0; let a = v.yaw - v.body.rotation.y; a = Math.atan2(Math.sin(a), Math.cos(a)); if (v.m) v.body.rotation.y += a * Math.min(1, dt * 14);
      if (v.m) { const an = v.cower && v.anim === 'idle' ? has(v.m.L.m, v.m.L.cower) || 'idle' : v.anim; try { v.m.L.m.animate(v.m.o, an === 'tuck' ? Math.min(t, 0.9) : t, { anim: an, dt }); } catch (e) { if (!v.warned) { v.warned = 1; console.warn(v.u.sp, an, e); } } const sq = v.cower ? 0.72 : 1; v.m.g.scale.y += (sq - v.m.g.scale.y) * Math.min(1, dt * 10); v.m.g.position.x = v.cower && !still ? Math.sin(clock * 38) * 0.012 : 0; }
      v.o?.userData.tick?.(clock); if (v.id === activeId && v.anim === 'idle' && !still) v.body.position.y = 0.1 + Math.abs(Math.sin(clock * 3.4)) * 0.07; else if (v.u.team >= 0) v.body.position.y = 0.1;
      p.copy(v.root.position); p.z += 0.46 * Math.cos(turn); p.x += 0.46 * Math.sin(turn); p.y = Math.max(0, v.root.position.y); p.project(cam); v.tag.style.transform = `translate(${((p.x + 1) / 2 * W).toFixed(1)}px,${((1 - p.y) / 2 * H).toFixed(1)}px) translate(-50%,-55%)`;
    }
    for (const i of items) { i.o.rotation.y = clock * 1.4; i.o.position.y = 0.06 + 0.05 * Math.sin(clock * 2.4 + i.x); }
    for (let i = bits.length - 1; i >= 0; i--) { const b = bits[i]; b.t += dt; b.v.y -= 9 * dt; b.m.position.addScaledVector(b.v, dt); b.m.scale.setScalar(Math.max(0.01, 1 - b.t / 0.7)); if (b.t > 0.7) { scene.remove(b.m); bits.splice(i, 1); } }
    if (cam.userData.d) { cam.position.copy(cam.userData.d); if (shake > 0.004 && !still) { cam.position.x += (Math.random() - 0.5) * shake; cam.position.y += (Math.random() - 0.5) * shake; } shake *= Math.pow(0.004, dt); }
    R.render(scene, cam);
  }
  // pictures of the creatures and items for the menus
  function portraits(size = 176) {
    const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); r.setSize(size, size); r.toneMapping = THREE.NoToneMapping; const out = {}, sc = new THREE.Scene(), c = new THREE.PerspectiveCamera(22, 1, 0.1, 50), l = new THREE.DirectionalLight(0xfff3dc, 2.6); l.position.set(-3, 5, 5); sc.add(l, new THREE.HemisphereLight(0xcfeaff, 0xb39a7a, 1.3));
    const shotOf = (g, yaw = 0.5) => { sc.add(g); g.rotation.y = yaw; const b = box(g), z = b.getSize(V3(0, 0, 0)), m = b.getCenter(V3(0, 0, 0)), d = Math.max(z.x, z.y, z.z * 0.8) * 2.95; c.position.set(m.x, m.y + d * 0.28, m.z + d); c.lookAt(m); r.render(sc, c); sc.remove(g); return r.domElement.toDataURL('image/png'); };
    for (const k in MONS) out[k] = shotOf(makeMon(k).g); for (const k in ITEM) out[k] = shotOf(ITEM[k](), 0.3); r.dispose(); r.forceContextLoss?.(); return out;
  }
  drawGround();
  return { sync, clear, play, mark, resize, pickTile, frame, portraits, wait, face(id, dx, dy) { const v = views.get(id); if (v) face(v, dx, dy); }, cheer(team) { for (const v of views.values()) if (v.m && v.u.team === team) setAnim(v, has(v.m.L.m, v.m.L.win) || 'idle'); }, set active(id) { activeId = id; }, set speed(k) { speed = k; }, get speed() { return speed; }, spin(k) { turnTo += k * Math.PI / 2; }, screenOf(x, y) { const p = pos(x, y).project(cam); return [(p.x + 1) / 2 * W, (1 - p.y) / 2 * H]; }, views, tagOf: (id) => views.get(id)?.tag };
}
