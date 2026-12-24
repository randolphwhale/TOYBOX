// W7-09 Hero Roster + Costume Workshop parts (runtime: systems/heroes.js; HUD + workshop overlay: ui/hud/workshop.js).
//   hero_pedestal     plinth with a live mini statue of a hero; stand close + E (action) to play as that hero (saved pick).
//                     props.hero = hero id, or '' = "Cycle": shows the next hero in the roster each time you swap.
//   costume_workshop  wardrobe booth with a mirror and a mannequin wearing your look; E opens the Costume Workshop overlay.
//   hero_hall_banner  decorative franchise pennant for hero halls.
// heroesShowcase: "Hall of Heroes": 17 pedestals in an arc, the workshop booth, and test corners for the passives
// (coin field for Gold Magnet, a swim tank, an ice rink, a wall-jump chimney, a high shelf for the air jump).
import * as THREE from 'three';
import { Mech, num, str } from '../../parts/mech_util.js';
import { box, cyl } from '../../collision/shapes.js';
import { PlayerModel } from '../../play/PlayerModel.js';
import { FRANCHISES, getFranchise } from '../../core/constants.js';
import { HEROES, HERO_BY_ID, getHero, PASSIVES, ensureHeroes, loadHeroData, resolveOutfit, DEFAULT_HERO } from '../../systems/heroes.js';

const FIGS = new WeakMap(); // figure group -> PlayerModel (statues / mannequins)
const GOLD = 0xffc61a, STONE = 0xf3e6d2, STONE_D = 0xd8c4a6;
const sys = (ctx) => { try { return ensureHeroes(ctx); } catch (e) { console.error('[heroes]', e); return null; } };
const heroColor = (h) => getFranchise(h?.franchise)?.color ?? 0x1fbfae;

// a hero statue: a real PlayerModel (no ctx: no shadow / hooks), idle pose
function figure(kit, hero, scale = 0.85) {
  const g = new THREE.Group(); g.name = 'heroFig';
  let m = null;
  try {
    m = new PlayerModel(kit, {});
    m.setHeroLook(hero?.look || null);
    m.root.scale.setScalar(scale); g.add(m.root);
    m.update(1 / 60, fakeP());
    m.root.scale.setScalar(scale);
    FIGS.set(g, m);
  } catch (e) { console.error('[hero figure]', e); }
  return g;
}
function fakeP() { return { pos: new THREE.Vector3(), vel: new THREE.Vector3(), yaw: 0, state: 'idle', stateTime: 0, grounded: true, scale: 1, iframes: 0, model: null }; }
const pedHero = (part) => getHero(str(part, 'hero', ''));

// ------------------------------------------------------------------ pedestal
class Pedestal extends Mech {
  constructor(part, ctx) {
    super(part, ctx);
    this.fixed = pedHero(part);
    this.figG = this.object3D.getObjectByName('heroFig'); this.fig = this.figG ? FIGS.get(this.figG) : null;
    this.ring = this.object3D.getObjectByName('pedRing'); this.gem = this.object3D.getObjectByName('pedGem');
    this.fp = fakeP(); this.hopT = 0; this.shown = this.fixed; this.lookYaw = 0; this.ringState = null;
    this.matOn = ctx.kit.glow(0x52d06a); this.matYou = ctx.kit.glow(GOLD); this.matOff = ctx.kit.glow(0x8fe0ff);
    this.sys = sys(ctx);
  }
  nextShown() {
    const cur = this.sys?.hero?.id; const i = HEROES.findIndex((h) => h.id === (this.shown?.id || cur));
    let n = HEROES[(i + 1) % HEROES.length]; if (n.id === cur) n = HEROES[(i + 2) % HEROES.length];
    return n;
  }
  showHero(h) {
    this.shown = h; try { this.fig?.setHeroLook(h?.look || null); } catch (e) {}
    if (this.gem) this.gem.material = this.ctx.kit.glow(h?.look?.colors?.pom ?? heroColor(h));
  }
  step(dt, ctx) {
    if (!this.sys || this.sys.disposed) this.sys = sys(ctx);
    const S = this.sys; const p = this.player;
    if (!this.fixed && !this.shown && S?.hero) this.showHero(this.nextShown());
    const h = this.shown;
    const d = p ? Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) : 99;
    const dy = p ? p.pos.y - this.pos.y : 99;
    const isYou = !!(h && S?.hero?.id === h.id);
    // ring colour: gold = you, green = in range, blue = idle
    const rs = isYou ? 'you' : d < 2.4 ? 'on' : 'off';
    if (rs !== this.ringState && this.ring) { this.ringState = rs; this.ring.material = rs === 'you' ? this.matYou : rs === 'on' ? this.matOn : this.matOff; }
    if (this.ring) { this.ring.rotation.z += dt * (rs === 'on' ? 3 : 0.8); }
    if (S && h && d < 2.4 && dy > -1 && dy < 2.5 && !p.dead) {
      S.offer(this, d, isYou ? `You are ${h.name.split(' ')[0]}` : `Play as ${h.name}`, isYou ? null : () => this.use());
    }
    // statue: idles, turns toward a nearby player, hops on swap
    if (this.fig && d < 45) {
      const fp = this.fp;
      const want = d < 9 && p ? Math.atan2(p.pos.x - this.pos.x, p.pos.z - this.pos.z) - this.yaw : Math.sin(this.t * 0.4) * 0.5;
      this.lookYaw += (Math.atan2(Math.sin(want - this.lookYaw), Math.cos(want - this.lookYaw))) * Math.min(1, dt * 4);
      fp.yaw = this.lookYaw; fp.stateTime += dt;
      if (this.hopT > 0) { this.hopT -= dt; const k = 1 - this.hopT / 0.6; fp.pos.y = Math.sin(k * Math.PI) * 0.5; fp.vel.y = Math.cos(k * Math.PI) * 5; fp.state = 'jump'; fp.grounded = false; }
      else if (fp.state !== 'idle') { fp.state = 'idle'; fp.grounded = true; fp.pos.y = 0; fp.vel.y = 0; this.fig.squash(0.8); }
      try { this.fig.update(dt, fp); } catch (e) {}
    }
  }
  use() {
    const S = this.sys; const h = this.shown; if (!S || !h) return;
    S.swap(h.id);
    this.hopT = 0.6;
    const top = this.world(0, 2.4, 0);
    this.burst('confetti', top, { count: 30 }); this.burst('star', top, { count: 6, color: GOLD });
    this.sfx('unlock', { pitch: 1.1 });
    if (!this.fixed) setTimeout(() => { if (this.alive !== false) this.showHero(this.nextShown()); }, 650);
  }
  dispose() { try { this.fig?.dispose(); } catch (e) {} super.dispose?.(); }
}
const pedestal = {
  id: 'hero_pedestal', category: 'characters', label: 'Hero Pedestal', tier: 0, tags: ['hero', 'roster', 'pedestal', 'character', 'swap', 'statue', 'hub'],
  description: 'A hero statue on a plinth. Stand close and press Action to play as that hero (starting kit + passive). "Cycle" shows every hero in turn',
  size: [2.2, 3.2, 2.2], scaleMode: 'none',
  props: {
    hero: { type: 'select', label: 'Hero', default: '', options: [{ value: '', label: 'Cycle through all' }, ...HEROES.map((h) => ({ value: h.id, label: `${h.name} (${PASSIVES[h.passive]?.label || 'Classic'})` }))] },
  },
  buildMesh: (part, kit) => {
    const h = pedHero(part); const c = h ? heroColor(h) : 0xff8a3d;
    const g = kit.group();
    const base = kit.cyl(1.05, 1.1, 0.18, STONE_D, 32); g.add(base);
    const body = kit.cyl(0.88, 0.95, 0.5, c, 32); body.position.y = 0.18; g.add(body);
    const rim = kit.cyl(0.98, 0.98, 0.1, STONE, 32); rim.position.y = 0.66; g.add(rim);
    const band = kit.cyl(0.97, 0.97, 0.06, GOLD, 32); band.position.y = 0.3; g.add(band);
    const plaque = kit.roundedBox(0.8, 0.28, 0.08, 0.04, GOLD); plaque.position.set(0, 0.26, 0.9); plaque.rotation.x = -0.12; g.add(plaque);
    const gem = kit.sphere(0.09, kit.glow(h?.look?.colors?.pom ?? 0xffd23f)); gem.position.set(0, 0.29, 0.95); gem.name = 'pedGem'; g.add(gem);
    const glyph = getFranchise(h?.franchise);
    if (glyph) { const s = kit.star(0.17, 0.07, kit.glow(glyph.accent)); s.position.set(0, 0.7, 0.88); s.rotation.x = -0.25; g.add(s); }
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.25, 0.05, 8, 40), kit.glow(0x8fe0ff)); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.04; ring.name = 'pedRing'; g.add(ring);
    const fig = figure(kit, h || HEROES[1]); fig.position.y = 0.76; g.add(fig);
    if (!h) { // cycle: a little "?" sparkle orb over the statue
      const orb = kit.sphere(0.12, kit.glow(0xffd23f)); orb.position.set(0, 2.45, 0); g.add(orb);
    }
    return g;
  },
  colliders: () => [cyl(1.0, 0.76)],
  create: (part, ctx) => new Pedestal(part, ctx),
};

// ------------------------------------------------------------------ costume workshop booth
class Booth extends Mech {
  constructor(part, ctx) {
    super(part, ctx);
    this.figG = this.object3D.getObjectByName('heroFig'); this.fig = this.figG ? FIGS.get(this.figG) : null;
    this.pad = this.object3D.getObjectByName('wsPad');
    this.fp = fakeP(); this.sys = sys(ctx); this.lookKey = null; this.busy = false;
  }
  dressMannequin() {
    const S = this.sys; if (!this.fig) return;
    try { this.fig.setHeroLook(S?.hero?.look || null); this.fig.setOutfit(resolveOutfit(S?.data?.outfit || loadHeroData().outfit)); } catch (e) {}
  }
  step(dt, ctx) {
    if (!this.sys || this.sys.disposed) this.sys = sys(ctx);
    const S = this.sys; const p = this.player;
    const key = (S?.hero?.id || '') + JSON.stringify(S?.data?.outfit || {});
    if (key !== this.lookKey) { this.lookKey = key; this.dressMannequin(); }
    const l = this.playerLocal();
    const near = l && Math.abs(l.x) < 2.2 && l.z > -0.2 && l.z < 3.2 && l.y > -1 && l.y < 2.5;
    if (S && near && !this.busy && !p.dead) S.offer(this, Math.hypot(l.x, l.z - 1), 'Costume Workshop', () => this.use());
    if (this.fig && p && p.pos.distanceToSquared(this.pos) < 1600) {
      this.fp.yaw = Math.sin(this.t * 0.7) * 0.6 + 0.3; this.fp.stateTime += dt;
      try { this.fig.update(dt, this.fp); } catch (e) {}
    }
    if (this.pad) { const k = near ? 1.06 + Math.sin(this.t * 6) * 0.05 : 1; this.pad.scale.set(k, 1, k); }
  }
  use() {
    const S = this.sys; if (!S || this.busy) return;
    this.busy = true;
    this.sfx('door', { pitch: 1.3 }); this.burst('sparkle', this.world(0, 1.8, 0.6), { count: 20 });
    S.openWorkshop({ onClose: () => { this.busy = false; this.lookKey = null; } });
  }
  dispose() { try { this.fig?.dispose(); } catch (e) {} super.dispose?.(); }
}
const booth = {
  id: 'costume_workshop', category: 'characters', label: 'Costume Workshop', tier: 0, tags: ['costume', 'workshop', 'wardrobe', 'outfit', 'hat', 'dress up', 'hero', 'hub'],
  description: 'A wardrobe booth: press Action in front of the mirror to mix hats, outfits, colours and accessories (saved on this device)',
  size: [4, 3.4, 2], scaleMode: 'none', props: {},
  buildMesh: (part, kit) => {
    const g = kit.group();
    const W = 0xa8643a, WD = 0x7a4424, WL = 0xd89a62;
    const floor = kit.roundedBox(4, 0.14, 2, 0.05, 0xf3d6b0); g.add(floor);
    const backP = kit.box(4, 3, 0.16, W); backP.position.set(0, 0.14, -0.92); g.add(backP);
    for (const sx of [-1, 1]) {
      const side = kit.box(0.16, 3, 1.84, W); side.position.set(sx * 1.92, 0.14, 0); g.add(side);
      const door = kit.box(1, 2.6, 0.08, WL); door.position.set(sx * 2.35, 0.3, 0.75); door.rotation.y = -sx * 0.9; g.add(door);
      const knob = kit.sphere(0.06, GOLD); knob.position.set(sx * 2.62, 1.5, 1.2); g.add(knob);
    }
    const roof = kit.roundedBox(4.3, 0.3, 2.2, 0.08, WD); roof.position.set(0, 3.1, 0); g.add(roof);
    const crest = kit.roundedBox(1.7, 0.5, 0.12, 0.06, 0xff8a3d); crest.position.set(0, 3.25, 0.95); g.add(crest);
    const star = kit.star(0.22, 0.1, kit.glow(0xffd23f)); star.position.set(0, 3.38, 1.04); g.add(star);
    // mirror (left) and hanging rail with shirts (right)
    const frame = kit.roundedBox(1.0, 2.1, 0.1, 0.08, GOLD); frame.position.set(-0.95, 0.5, -0.82); g.add(frame);
    const mirror = kit.box(0.82, 1.9, 0.04, kit.mat(0xbfe8ff, { emissive: 0x4f98c8, emissiveIntensity: 0.6 })); mirror.position.set(-0.95, 0.6, -0.76); mirror.name = 'wsMirror'; g.add(mirror);
    const rail = kit.cyl(0.03, 0.03, 1.5, 0xb9c2cf, 8); rail.rotation.z = Math.PI / 2; rail.position.set(1.5, 2.3, -0.4); g.add(rail);
    [0xff4d4d, 0x4d8dff, 0x6cd24a, 0xffd23f].forEach((c, i) => {
      const sh = kit.roundedBox(0.34, 0.5, 0.06, 0.04, c); sh.position.set(0.3 + i * 0.26, 1.72, -0.4 + i * 0.05); sh.rotation.y = 1.3; g.add(sh);
      const hk = kit.torus(0.05, 0.012, 0xb9c2cf); hk.position.set(0.3 + i * 0.26, 2.2, -0.4 + i * 0.05); g.add(hk);
    });
    for (const [x, c] of [[-1.55, 0x9b6bff], [1.6, 0xff7ab8]]) { const hb = kit.cyl(0.24, 0.26, 0.34, c, 16); hb.position.set(x, 2.55, -0.55); g.add(hb); const lid = kit.cyl(0.27, 0.27, 0.06, 0xffffff, 16); lid.position.set(x, 2.89, -0.55); g.add(lid); }
    // mannequin wearing your look
    const stand = kit.cyl(0.32, 0.36, 0.12, STONE_D, 20); stand.position.set(0.45, 0.14, 0.15); g.add(stand);
    const fig = figure(kit, HERO_BY_ID[DEFAULT_HERO], 0.72); fig.position.set(0.45, 0.26, 0.15); g.add(fig);
    const pad = kit.cyl(0.9, 0.9, 0.02, kit.glow(0xffb13d), 28); pad.position.set(0, 0.15, 1.3); pad.name = 'wsPad'; g.add(pad);
    return g;
  },
  colliders: () => [box(4, 0.14, 2), box(4, 3, 0.16, [0, 0.14, -0.92]), box(0.16, 3, 1.84, [-1.92, 0.14, 0]), box(0.16, 3, 1.84, [1.92, 0.14, 0]), box(4.3, 0.3, 2.2, [0, 3.1, 0])],
  create: (part, ctx) => new Booth(part, ctx),
};

// ------------------------------------------------------------------ banner
const FR_OPTS = FRANCHISES.map((f) => ({ value: f.id, label: f.label }));
const banner = {
  id: 'hero_hall_banner', category: 'land', label: 'Hall Pennant', tier: 0, tags: ['banner', 'pennant', 'hero', 'hall', 'decor', 'franchise'],
  description: 'A tall pennant in a world\'s colours: line your hero hall with them', size: [1.2, 4.2, 0.4], scaleMode: 'uniform',
  props: { world: { type: 'select', label: 'World colours', default: 'meadow', options: FR_OPTS } },
  buildMesh: (part, kit) => {
    const f = getFranchise(str(part, 'world', 'meadow')) || FRANCHISES[0];
    const g = kit.group();
    const pole = kit.cyl(0.06, 0.07, 4.1, 0x8a5a2e, 10); g.add(pole);
    const top = kit.sphere(0.12, GOLD); top.position.y = 4.05; g.add(top);
    const bar = kit.cyl(0.04, 0.04, 1.1, GOLD, 8); bar.rotation.z = Math.PI / 2; bar.position.set(0.55, 3.75, 0.08); g.add(bar);
    const cloth = kit.box(1, 2.1, 0.05, f.color); cloth.position.set(0, 1.6, 0.1); g.add(cloth);
    const tip = kit.cone(0.5, 0.55, f.color, 4); tip.rotation.set(Math.PI, Math.PI / 4, 0); tip.scale.set(1.41, 1, 0.07); tip.position.set(0, 1.62, 0.1); g.add(tip);
    const stripe = kit.box(1.02, 0.14, 0.06, f.accent); stripe.position.set(0, 3.3, 0.1); g.add(stripe);
    const em = kit.sphere(0.22, kit.glow(f.accent)); em.scale.z = 0.3; em.position.set(0, 2.5, 0.12); g.add(em);
    return g;
  },
  colliders: () => [cyl(0.12, 4.1)],
};

// ------------------------------------------------------------------ showcase: Hall of Heroes
function buildShowcase() {
  const P = []; let n = 0;
  const add = (type, pos, o = {}) => P.push({ id: 'hro' + ++n, type, pos, rot: 0, yaw: o.yaw || 0, scale: o.scale || [1, 1, 1], props: o.props || {} });
  add('ground_slab', [0, 0, -12], { scale: [9, 1, 7] });
  add('start', [0, 1, 6], { yaw: 180 });
  add('signpost', [2.6, 1, 1.6], { scale: [1.3, 1.3, 1.3], yaw: 180, props: { text: 'Pick a hero: stand close, press {action}' } }); // R3-A
  // pedestals in an arc around the workshop, Lad in the middle (front)
  const order = [DEFAULT_HERO, ...HEROES.filter((h) => h.id !== DEFAULT_HERO).map((h) => h.id)];
  const R = 15, C = [0, -6];
  const slots = order.map((id, i) => ({ id, a: ((i % 2 ? 1 : -1) * Math.ceil(i / 2)) * 11.5 }));
  for (const s of slots) {
    const th = s.a * Math.PI / 180; // 0 = straight ahead of the start (north), the arc opens toward the start
    const x = C[0] + Math.sin(th) * R, z = C[1] - Math.cos(th) * R;
    const yaw = Math.atan2(C[0] - x, C[1] - z) * 180 / Math.PI;
    add('hero_pedestal', [+x.toFixed(2), 1, +z.toFixed(2)], { yaw: +yaw.toFixed(1), props: { hero: s.id } });
  }
  add('hero_pedestal', [7, 1, 2], { yaw: -50, props: { hero: '' } });
  add('costume_workshop', [-8, 1, 1], { yaw: 55 });
  FRANCHISES.forEach((f, i) => { const a = (i / FRANCHISES.length) * Math.PI * 2; add('hero_hall_banner', [+(Math.sin(a) * 19.5).toFixed(2), 1, +(-6 - Math.cos(a) * 19.5).toFixed(2)], { yaw: +(a * 180 / Math.PI + 180).toFixed(1), props: { world: f.id } }); });
  // passive corners
  // coin field (Gold Magnet: Dusty)
  for (let i = 0; i < 9; i++) for (let j = 0; j < 4; j++) add('coin', [-8 + i * 2, 1.2, -30 - j * 2]);
  add('goal_star', [0, 1, -40]);
  // swim tank (Sea Legs: Marlo)
  add('water', [29, 1, -8], { scale: [3, 2.2, 2.5] });
  add('block', [29, 1, -13.25], { scale: [6.5, 2.2, 0.25], props: { color: '#2ec4b6', pattern: 'stone' } });
  add('block', [29, 1, -2.75], { scale: [6.5, 2.2, 0.25], props: { color: '#2ec4b6', pattern: 'stone' } });
  add('block', [35.25, 1, -8], { scale: [0.25, 2.2, 5.5], props: { color: '#2ec4b6', pattern: 'stone' } });
  add('block', [22.75, 1, -8], { scale: [0.25, 2.2, 5.5], props: { color: '#2ec4b6', pattern: 'stone' } });
  add('block', [21, 1, -8], { scale: [1.5, 1, 2], props: { color: '#ffd23f', pattern: 'dots' } });
  for (const [x, z] of [[26, -6], [30, -10], [32, -5]]) add('coin', [x, 1.6, z]);
  // ice rink (Snow Treads: Pinna)
  add('ice_floor', [-28, 1, -8], { scale: [3, 1, 3] });
  for (const [x, z] of [[-32, -12], [-24, -4], [-28, -8]]) add('coin', [x, 1.8, z]);
  // wall-jump chimney (Vine Grip: Kipa) + high shelf (Spring Heels: Clover)
  add('block', [-31, 1, -26], { scale: [1, 8, 3], props: { color: '#2f8f3a', pattern: 'stone' } });
  add('block', [-25, 1, -26], { scale: [1, 8, 3], props: { color: '#2f8f3a', pattern: 'stone' } });
  add('block', [-28, 9, -26], { scale: [4, 0.5, 3], props: { color: '#ffd23f', pattern: 'checker' } });
  for (let i = 0; i < 5; i++) add('coin', [-28, 3 + i * 1.5, -26]);
  add('block', [24, 1, -28], { scale: [2, 3, 2], props: { color: '#6cd24a', pattern: 'checker' } });
  add('block', [24, 1, -21], { scale: [1, 1.5, 1], props: { color: '#6cd24a', pattern: 'checker' } });
  add('coin', [24, 7.4, -28]); add('coin', [23, 7.4, -28]); add('coin', [25, 7.4, -28]);
  // dressing
  for (const [x, z] of [[-34, 14], [34, 14], [-34, -38], [34, -38], [-16, 12], [16, 12], [-20, -38], [20, -38]]) add('tree', [x, 1, z]);
  for (const [x, z] of [[-10, 10], [10, 10], [-24, -18], [24, -16], [-6, -24], [8, -24]]) add('flowers', [x, 1, z]);
  for (const [x, z] of [[-7, 8], [7, 8]]) add('lamp_post', [x, 1, z]);
  return {
    version: 1, name: 'Hall of Heroes', franchise: 'meadow',
    settings: { sky: 'day', killY: -20, timeLimit: 0, gravity: 1, objectiveMode: 'all', hero: '', heroKit: true,
      objectives: [{ type: 'reach_goal', label: 'Pick a hero at a pedestal, then grab the Goal Star past the coin field' }] },

    parts: P,
  };
}
let _sc = null;
export const heroesShowcase = () => (_sc ||= buildShowcase());

export default [pedestal, booth, banner];
