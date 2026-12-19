// W6-08 Sticker Book parts.
//   sticker_book  lectern with an open album: walk up, press E -> the book overlay (an npc-hub panel: the world pauses,
//                 A/D or W/S turn pages, 1-9 jump, E/Space/Shift close). Prop page: open at a franchise / page id.
//   sticker_wall  cork board whose 18 dots fill with colour as your Sticker Book fills.
// Tracking runs in EVERY level, not only ones with these parts: startStickerWatch() (deferred 1.2 s after import, browser
// only) polls window.app every 0.5 s and calls installStickers(app.world.ctx) (idempotent) during play; unlock toasts are
// wired here. If the integrator prefers an explicit hook: call installStickers(world.ctx) after `new World(...)` in App.
// Showcase: stickersShowcase() -> level 'Sticker Safari'.
import * as THREE from 'three';
import { Mech, num } from '../../parts/mech_util.js';
import { box } from '../../collision/shapes.js';
import { npcHub, lockInput } from '../../systems/npc.js';
import { actionGlyph } from '../../ui/hud/menunav.js';
import { installStickers, store, recheckAll, PAGES } from '../../systems/stickers.js';
import { openStickerBook, showStickerToast, isStickerBookOpen } from '../../ui/hud/stickers.js';

// ------------------------------------------------------------------ global hook (every play session, no shared-file edit)
let watching = false, lastCtx = null, toastOff = null;
export function startStickerWatch() {
  if (watching || typeof window === 'undefined' || typeof setInterval !== 'function') return;
  watching = true;
  if (!toastOff) toastOff = store().onUnlock(({ feat, ctx }) => showStickerToast(feat, ctx));
  try { recheckAll(); } catch (e) {}
  const poll = () => {
    try {
      const app = window.app, w = app?.mode === 'play' ? app.world : null, ctx = w && !w._disposed ? w.ctx : null;
      if (ctx) { installStickers(ctx); lastCtx = ctx; }
      else if (lastCtx) { store().flush(); lastCtx = null; }
    } catch (e) {}
  };
  setInterval(poll, 500); poll();
}
if (typeof window !== 'undefined') setTimeout(startStickerWatch, 1200); // deferred: no work during module import

// ------------------------------------------------------------------ meshes (shared geometry, cached materials)
const G = new Map();
const geo = (k, make) => { let g = G.get(k); if (!g) { g = make(); g.userData.shared = true; G.set(k, g); } return g; };
const STICKER_COLS = [0xff5a7a, 0xffd23f, 0x4dd2ff, 0x52d06a, 0x9b6bff, 0xff9a2e];
function lecternMesh(kit) {
  const root = new THREE.Group();
  const wood = kit.mat(0xb57a43), woodD = kit.mat(0x8a5a2e), paper = kit.mat(0xfffaf0), cover = kit.mat(0x7a3fd8), gold = kit.mat(0xffd23f, { emissive: kit.col(0x5a4000) });
  const add = (g, m, x, y, z, rx = 0, ry = 0, rz = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = true; o.receiveShadow = true; root.add(o); return o; };
  add(geo('base', () => new THREE.CylinderGeometry(0.55, 0.65, 0.18, 20)), woodD, 0, 0.09, 0);
  add(geo('post', () => new THREE.CylinderGeometry(0.13, 0.17, 0.95, 12)), wood, 0, 0.62, 0);
  add(geo('knob', () => new THREE.SphereGeometry(0.2, 14, 10)), woodD, 0, 1.08, 0);
  const top = new THREE.Group(); top.position.set(0, 1.2, 0); top.rotation.x = -0.42; root.add(top);
  const tAdd = (g, m, x, y, z, rx = 0, ry = 0, rz = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = true; top.add(o); return o; };
  tAdd(geo('desk', () => new THREE.BoxGeometry(1.25, 0.08, 0.85)), wood, 0, 0, 0);
  tAdd(geo('lip', () => new THREE.BoxGeometry(1.25, 0.1, 0.06)), woodD, 0, 0.06, 0.42);
  // open album: two cover boards, two page blocks bowed up at the spine
  tAdd(geo('cov', () => new THREE.BoxGeometry(0.56, 0.03, 0.74)), cover, -0.29, 0.06, 0, 0, 0, 0.06);
  tAdd(geo('cov', () => new THREE.BoxGeometry(0.56, 0.03, 0.74)), cover, 0.29, 0.06, 0, 0, 0, -0.06);
  tAdd(geo('pages', () => new THREE.BoxGeometry(0.52, 0.05, 0.68)), paper, -0.27, 0.1, 0, 0, 0, 0.07);
  tAdd(geo('pages', () => new THREE.BoxGeometry(0.52, 0.05, 0.68)), paper, 0.27, 0.1, 0, 0, 0, -0.07);
  // stickers on the pages (little discs / stars)
  const disc = geo('sd', () => new THREE.CylinderGeometry(0.075, 0.075, 0.012, 16));
  const star = geo('ss', () => { const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 - Math.PI / 2, r = i % 2 ? 0.04 : 0.09; i ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(Math.cos(a) * r, Math.sin(a) * r); } const g = new THREE.ExtrudeGeometry(s, { depth: 0.01, bevelEnabled: false }); g.rotateX(-Math.PI / 2); return g; });
  let k = 0;
  for (const side of [-1, 1]) for (let r = 0; r < 3; r++) for (let c = 0; c < 2; c++) {
    const col = STICKER_COLS[(k++ * 7 + r) % STICKER_COLS.length];
    const m = (k % 3 === 0 ? star : disc);
    const o = tAdd(m, kit.mat(col), side * (0.16 + c * 0.2), 0.135 - (c ? 0 : 0.01) * side, -0.22 + r * 0.22, 0, 0, -side * 0.07);
    o.castShadow = false;
  }
  // ribbon bookmark + floating sparkle star
  tAdd(geo('rib', () => new THREE.BoxGeometry(0.05, 0.01, 0.5)), kit.mat(0xff4d6d), 0.02, 0.13, 0.5, 0.3, 0, 0);
  const spin = new THREE.Group(); spin.name = 'spin'; spin.position.set(0, 2.05, 0); root.add(spin);
  const sg = geo('fstar', () => { const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 + Math.PI / 2, r = i % 2 ? 0.1 : 0.22; i ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(Math.cos(a) * r, Math.sin(a) * r); } const g = new THREE.ExtrudeGeometry(s, { depth: 0.07, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 1 }); g.translate(0, 0, -0.035); return g; });
  const st = new THREE.Mesh(sg, gold); spin.add(st);
  root.userData.refs = { spin, top };
  return root;
}
function wallMesh(kit) {
  const root = new THREE.Group();
  const add = (g, m, x, y, z) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = true; root.add(o); return o; };
  add(geo('wpost', () => new THREE.BoxGeometry(0.14, 2.24, 0.14)), kit.mat(0x8a5a2e), -1.1, 1.12, 0);
  add(geo('wpost', () => new THREE.BoxGeometry(0.14, 2.24, 0.14)), kit.mat(0x8a5a2e), 1.1, 1.12, 0);
  add(geo('wboard', () => new THREE.BoxGeometry(2.4, 1.5, 0.1)), kit.mat(0xc98a4b), 0, 1.45, 0);
  add(geo('wcork', () => new THREE.BoxGeometry(2.2, 1.3, 0.04)), kit.mat(0xe8c48c), 0, 1.45, 0.06);
  const disc = geo('wd', () => { const g = new THREE.CylinderGeometry(0.14, 0.14, 0.02, 18); g.rotateX(Math.PI / 2); return g; });
  const slots = [];
  for (let r = 0; r < 3; r++) for (let c = 0; c < 6; c++) {
    const o = add(disc, kit.mat(0xd8cdb6), -0.85 + c * 0.34, 1.85 - r * 0.38, 0.09); o.castShadow = false; slots.push(o);
  }
  root.userData.refs = { slots };
  return root;
}

// ------------------------------------------------------------------ entities
class StickerLectern extends Mech {
  constructor(part, ctx) {
    super(part, ctx);
    this.talkRange = num(part, 'range', 2.6); this.bubbleY = 2.5; this.prompt = 'Sticker Book'; this.bubble = null;
    startStickerWatch(); // first: wires the unlock toasts before the tracker's first checks
    try { installStickers(ctx); } catch (e) { console.error(e); }
    this.hub = npcHub(ctx); this.hub.add(this);
    this.book = null;
  }
  canInteract() { return !isStickerBookOpen(); }
  step(dt, ctx) {
    const hub = npcHub(ctx); if (hub !== this.hub) { this.hub = hub; hub.add(this); }
    hub.tick(dt);
    const near = hub.near === this && !hub.panel;
    this.bubble = near ? actionGlyph('action') + '  Open the Sticker Book' : null;
    const r = this.refs; if (r.spin) { r.spin.rotation.y += dt * 1.6; r.spin.position.y = 2.05 + Math.sin(this.t * 2.2) * 0.08; }
  }
  interact() {
    const ctx = this.ctx, hub = this.hub, self = this;
    if (isStickerBookOpen()) return;
    const page = typeof this.part?.props?.page === 'string' && this.part.props.page !== 'index' ? this.part.props.page : undefined;
    this.book = openStickerBook({ ctx, page, onClose: () => { if (hub.panel?.owner === self) hub.closePanel(); self.book = null; } });
    if (!this.book) return;
    hub.openPanel({
      kind: 'stickers', owner: this,
      step(dt, k) {
        const b = self.book; if (!b?.isOpen) { hub.closePanel(); return; }
        // V1-12: per render frame via MenuNav (hub frame hook): A/D, W/S or Q/R turn a page, 1-9 jump, E / Enter / Space / Esc close
        if (k.right || k.down || k.tabNext) b.next();
        else if (k.left || k.up || k.tabPrev) b.prev();
        else if (k.digit >= 0) b.goto(k.digit * 2 + 1);
        if (k.close || k.act) b.close();
      },
      onClose() { if (self.book?.isOpen) self.book.close(); self.book = null; },
    });
  }
  // level restart / exit / editor delete: never leave the book overlay (or the hub panel) behind this lectern
  dispose() {
    const b = this.book; this.book = null;
    try { if (this.hub?.panel?.owner === this) this.hub.closePanel(); } catch (e) {}
    try { if (b?.isOpen) b.close(); } catch (e) {}
    super.dispose?.();
  }
}

class StickerWall extends Mech {
  constructor(part, ctx) { super(part, ctx); startStickerWatch(); try { installStickers(ctx); } catch (e) {} this.shown = -1; this.cool = 0; }
  step(dt, ctx) {
    if ((this.cool -= dt) > 0) return; this.cool = 1;
    const S = store(), n = S.count(); if (n === this.shown) return; this.shown = n;
    const slots = this.refs.slots || [], frac = n / Math.max(1, S.total()), lit = Math.round(frac * slots.length);
    const kit = ctx.kit;
    slots.forEach((o, i) => { o.material = kit.mat(i < lit ? STICKER_COLS[i % STICKER_COLS.length] : 0xd8cdb6); });
  }
}

export const stickerBook = {
  id: 'sticker_book', category: 'items', label: 'Sticker Book', tags: ['stickers', 'feats', 'achievements', 'book', 'lectern', 'album'],
  description: 'A lectern holding your Sticker Book: walk up and press Action to browse 100+ stickers earned across every world. Stickers are saved between sessions.',
  size: [1.3, 2.2, 1], scaleMode: 'uniform',
  props: { page: { type: 'select', label: 'Open at page', default: 'index', options: [{ value: 'index', label: 'Contents' }, ...PAGES.map((p) => ({ value: p.fr || p.id, label: p.label }))] } },
  buildMesh: (part, kit) => lecternMesh(kit),
  colliders: () => [box(1.1, 1.3, 0.8)],
  create: (part, ctx) => new StickerLectern(part, ctx),
};
export const stickerWall = {
  id: 'sticker_wall', category: 'items', label: 'Sticker Board', tags: ['stickers', 'feats', 'board', 'decor'],
  description: 'A cork board that fills with colourful stickers as you earn them (one dot per 1/18 of your Sticker Book).',
  size: [2.4, 2.2, 0.3], scaleMode: 'uniform', props: {},
  buildMesh: (part, kit) => wallMesh(kit),
  colliders: () => [box(2.4, 2.2, 0.25)],
  create: (part, ctx) => new StickerWall(part, ctx),
};

// ------------------------------------------------------------------ showcase: a little sticker-hunting playground
export function stickersShowcase() {
  const P = [];
  const add = (type, pos, o = {}) => P.push({ id: 'stk' + (P.length + 1), type, pos, rot: o.rot || 0, yaw: o.yaw || 0, scale: o.scale || [1, 1, 1], props: o.props || {} });
  for (let i = 0; i < 4; i++) add('ground_slab', [0, 0, i * 16], { scale: [2, 1, 2] });
  add('start', [0, 1, -4]);
  add('sticker_book', [-3, 1, 1], { yaw: 160 }); add('sticker_wall', [4, 1, 2], { yaw: -150 });
  add('coin_line', [0, 1, 6], { props: { count: 8, spacing: 1.4 } });
  add('enemy_walker', [-4, 1, 14]); add('enemy_walker', [4, 1, 16]); add('enemy_walker', [0, 1, 22]);
  add('key', [6, 1, 20]); add('checkpoint', [0, 1, 26]);
  add('signpost', [-3.2, 1, 8.6], { scale: [1.3, 1.3, 1.3], props: { text: 'Play to earn stickers! Goal Star ahead' } }); // R3-A
  add('signpost', [2.6, 1, 26.4], { props: { text: 'Big Grumble: stomp him 3 times!' } });
  add('spring', [-5, 1, 30]); add('coin_ring', [-5, 6, 30]);
  add('enemy_boss', [0, 1, 44]);
  add('bonus_star', [7, 1, 36], { props: { $pid: 'safari-bonus' } }); add('heart', [-7, 1, 36]);
  for (const [x, z] of [[-13, 4], [13, 12], [-13, 28], [13, 40], [-13, 52]]) add('tree', [x, 1, z]);
  add('flowers', [-8, 1, -2]); add('flowers', [8, 1, 50]);
  add('goal_star', [0, 1, 56]);
  return { version: 1, name: 'Sticker Safari', settings: { sky: 'day', killY: -30, timeLimit: 0, gravity: 1, startGear: [], startSpells: [],
    objectives: [{ type: 'reach_goal', label: 'Earn stickers on the way, beat Big Grumble and reach the Goal Star' }], objectiveMode: 'all' }, parts: P };

}

export default [stickerBook, stickerWall];
