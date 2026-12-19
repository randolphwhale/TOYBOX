// cloud Wave 4 items and power suits.
// Items (each a different verb): Bottled Cloud (a safety puff catches your next fall), Silver Iodide Flare (seeds nearby Weather Clouds
//   one state on), Updraft Feather (one free mid-air updraft), Storm Glass (slows every clockwork foe for a while), Pressure Cartridge
//   (raises the level pressure a notch), Commission Scroll (raises your academy RANK: a game flag rules and gates read).
// Power suits (defineSuit, src/play/player/suits.js; pickups cloud_suit_*):
//   Gale Cape    move: hold Jump while falling to glide and ride the level wind; action: TACK, an air-dash along your facing (two per
//                air time) whose gust shoves foes and light props; on the ground the gust palm shoves foes away. passive: lanes x1.3.
//   Stormcaller  move: heavier, faster falls; action: in the air a LIGHTNING POUND that strikes the ground in a shock ring (hurts foes,
//                charges Weather Clouds, pulses Spark-style channels via the lightningStrike event); on the ground a spark bolt.
//                passive: lightning, charged clouds and Thunderhead strikes cannot hurt you.
import * as THREE from 'three';
import { sensorCyl } from '../../collision/shapes.js';
import { Collectible, burst, sound } from '../../gfx/partkit.js';
import { Entity } from '../../play/Entity.js';
import { defineSuit } from '../../play/player/suits.js';
import { CK, balloon, puff, boltMesh, ball, cylC, coneC, torusC } from './models.js';
import { skyState } from './common.js';
import { seedCloudsNear, pressureOf, setPressure, CLOUD_STATES } from './skyway.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const toast = (ctx, s) => { try { ctx.game?.toast?.(s); } catch (e) {} };
const player = (ctx) => ctx.player || null;
const spinG = (kit, y, ...kids) => { const s = kit.group(...kids); s.name = 'spin'; s.position.y = y; return s; };

// ------------------------------------------------------------------ the per-play driver (ticks timed buffs; spawned on demand)
class SkyDriver extends Entity {
  constructor(part, ctx) { super(part, ctx, { object3D: new THREE.Group() }); this.alwaysActive = true; this.noSlow = true; }
  update(dt) {
    const ctx = this.ctx, p = player(ctx), S = skyState(ctx), b = S.buffs || (S.buffs = {});
    if (!p || p.dead) return;
    if (b.bottle > 0) {
      b.bottle -= dt;
      if (!p.grounded && (p.vel?.y ?? 0) < -9 && !b.bottleUsed) {
        b.bottleUsed = true; b.bottle = 0;
        try { ctx.spawn?.('cloud_fading_cloud', { pos: [p.pos.x, p.pos.y - 0.9, p.pos.z], props: { delay: 2.5, respawn: 999 } }); } catch (e) {}
        p.vel.y = 0; sound(ctx, 'bounce', { pos: p.pos, pitch: 1.3 }); burst(ctx, 'poof', p.pos.clone(), { count: 14, color: 0xffffff }); toast(ctx, 'Bottled Cloud: caught you!');
      }
    }
    if (b.feather > 0) { b.feather -= dt; if (!p.grounded && ctx.input?.jump?.pressed && (p.vel?.y ?? 0) < 4) { b.feather = 0; p.vel.y = 15; sound(ctx, 'whoosh', { pos: p.pos, pitch: 0.7 }); burst(ctx, 'ring', p.pos.clone(), { color: 0xbfeeff, size: 1.6 }); } }
    if (b.glass > 0) {
      b.glass -= dt; const slow = b.glass > 0;
      for (const e of ctx.world?.entities || []) { if (!(e?.isClockwork || e?.members) || e.dead) continue; const c = e.ctrl?.clock || e.clock; if (!c?.setSpeed) continue; if (slow && !e._glass) { e._glass = true; c.setSpeed(0.55); } else if (!slow && e._glass) { e._glass = false; c.setSpeed(1); } }
      if (!slow) toast(ctx, 'The Storm Glass clears');
    }
  }
}
const skyDriver = { id: 'cloud_sky_driver', category: 'items', label: 'Sky Buff Driver', description: 'Runs the timed effects of cloud items (spawned automatically).', hidden: true, size: [1, 1, 1], scaleMode: 'none', props: {}, buildMesh: (part, kit) => kit.group(), create: (part, ctx) => new SkyDriver(part, ctx) };
function buff(ctx, key, secs) { const S = skyState(ctx); const b = S.buffs || (S.buffs = {}); b[key] = secs; if (key === 'bottle') b.bottleUsed = false; if (!S.driver || S.driver._removed) { try { S.driver = ctx.spawn?.('cloud_sky_driver', { pos: [0, -500, 0] }); } catch (e) {} } }

// ------------------------------------------------------------------ items
class Item extends Collectible { constructor(part, ctx, o, fn) { super(part, ctx, o); this.fn = fn; } onCollect(ctx) { try { this.fn(ctx, this); } catch (e) { console.error(e); } } }
const item = (id, label, description, size, buildMesh, fn, extra = {}) => ({
  id, category: 'items', label, description, size, scaleMode: 'none', tier: extra.tier ?? 1, tags: ['sky', ...(extra.tags || [])], props: extra.props || {},
  buildMesh, colliders: () => [sensorCyl(0.55, size[1])],
  create: (part, ctx) => new Item(part, ctx, { spinRate: 2.5, bobAmp: 0.12, radius: 0.55, centerY: size[1] / 2 }, fn),
});
const bottledCloud = item('cloud_bottled_cloud', 'Bottled Cloud', 'A corked jar with a tiny cumulus inside. For 15 s, the first long fall you take is caught by a puff that appears under your feet.', [0.8, 1.1, 0.8],
  (part, kit) => { const F = CK(kit); const j = kit.blob(0.26, F.t(0xdff4ff, 0.5), undefined, 1, 1.3, 1); j.position.y = 0.32; const c = puff(kit, 0.32, 0.18, 0.32, F.m('cloud'), false); c.position.y = 0.22; const k = kit.cyl(0.1, 0.12, 0.1, F.m('woodLight'), 8); k.position.y = 0.62; return kit.group(spinG(kit, 0.25, j, c, k)); },
  (ctx) => { buff(ctx, 'bottle', 15); toast(ctx, 'Bottled Cloud: your next fall is cushioned (15 s)'); }, { tags: ['cloud', 'safety', 'jar', 'fall'] });
const iodideFlare = item('cloud_iodide_flare', 'Silver Iodide Flare', 'A sparkling seeding flare: touching it bursts it, and every Weather Cloud within 12 m moves one state on (vapour, puff, heavy, ice, charged).', [0.6, 1.2, 0.6],
  (part, kit) => { const F = CK(kit); const s = cylC(kit, 0.1, 0.1, 0.6, F.m('canvas'), 10); s.position.y = 0.3; const b = kit.box(0.22, 0.06, 0.22, F.m('cadet')); b.position.y = 0.45; const t = ball(kit, 0.12, F.g(0xdfe8ff, 1)); t.position.y = 0.68; return kit.group(spinG(kit, 0.2, s, b, t)); },
  (ctx, it) => { const n = seedCloudsNear(ctx, it.pos, 12, 'next'); burst(ctx, 'sparkle', it.pos.clone().setY(it.pos.y + 1), { count: 30, color: 0xdfe8ff }); toast(ctx, n ? `Seeded ${n} cloud${n > 1 ? 's' : ''}` : 'The flare sparkles... no cloud near'); }, { tags: ['flare', 'seed', 'weather', 'cloud'] });
const updraftFeather = item('cloud_updraft_feather', 'Updraft Feather', 'A white feather on a breeze. Holds one updraft for 30 s: press Jump in mid-air to burst straight up.', [0.6, 1.2, 0.6],
  (part, kit) => { const F = CK(kit); const q = kit.box(0.04, 0.8, 0.04, F.m('canvasDark')); q.position.y = 0.4; q.rotation.z = 0.3; const g = kit.group(q); for (let i = 0; i < 6; i++) { const b = kit.box(0.28 - i * 0.03, 0.08, 0.02, F.m('cloud')); b.position.set(0.12 + i * 0.03, 0.25 + i * 0.1, 0); b.rotation.z = 0.5; g.add(b); } return kit.group(spinG(kit, 0.2, g)); },
  (ctx) => { buff(ctx, 'feather', 30); toast(ctx, 'Updraft Feather: Jump in mid-air for a burst (30 s)'); }, { tags: ['feather', 'jump', 'air', 'boost'] });
const stormGlass = item('cloud_storm_glass', 'Storm Glass', 'A navigator\'s storm glass with crystals swirling inside. For 12 s every clockwork foe and course machine in the level runs at half speed.', [0.6, 1.1, 0.6],
  (part, kit) => { const F = CK(kit); const gl = kit.cyl(0.15, 0.15, 0.6, F.t(0xdff4ff, 0.45), 12); gl.position.y = 0.1; const top = kit.cyl(0.18, 0.18, 0.08, F.m('copper'), 12); top.position.y = 0.72; const bot = kit.cyl(0.2, 0.2, 0.1, F.m('copper'), 12); const g = kit.group(gl, top, bot); for (let i = 0; i < 5; i++) { const c = coneC(kit, 0.04, 0.12, F.m('light'), 4); c.position.set(Math.sin(i * 2.2) * 0.07, 0.25 + i * 0.08, Math.cos(i * 2.2) * 0.07); g.add(c); } return kit.group(spinG(kit, 0.2, g)); },
  (ctx) => { buff(ctx, 'glass', 12); toast(ctx, 'Storm Glass: the clockwork slows down (12 s)'); }, { tags: ['time', 'slow', 'clockwork', 'glass'] });
const pressureCart = item('cloud_pressure_cartridge', 'Pressure Cartridge', 'A brass cartridge of compressed sky. Touch it to raise the level PRESSURE a quarter step: every Barometer Bobber rises.', [0.6, 0.9, 0.6],
  (part, kit) => { const F = CK(kit); const b = cylC(kit, 0.16, 0.16, 0.5, F.m('copper'), 12); b.position.y = 0.25; const c = ball(kit, 0.16, F.m('gold')); c.position.y = 0.52; const r = torusC(kit, 0.17, 0.03, F.m('cadet'), undefined, 14); r.rotation.x = Math.PI / 2; r.position.y = 0.3; return kit.group(spinG(kit, 0.2, b, c, r)); },
  (ctx) => { const v = setPressure(ctx, pressureOf(ctx) + 0.25); toast(ctx, `Pressure ${Math.round(v * 100)}%`); }, { tags: ['pressure', 'variable', 'brass'] });
const RANKS = ['Cadet', 'Ensign', 'Lieutenant', 'Captain', 'Commodore'];
const commission = item('cloud_commission_scroll', 'Commission Scroll', 'A sealed academy commission. Collecting it raises your RANK by one (Cadet, Ensign, Lieutenant, Captain, Commodore). Rank is a game flag, cloud:rank:<n>, that rules, doors and townsfolk can check.', [0.8, 0.8, 0.4],
  (part, kit) => { const F = CK(kit); const s = cylC(kit, 0.1, 0.1, 0.7, F.m('canvas'), 12); s.rotation.z = Math.PI / 2; s.position.y = 0.2; const w = cylC(kit, 0.1, 0.1, 0.06, F.m('cadet'), 12); w.rotation.x = Math.PI / 2; w.position.set(0, 0.2, 0.1); return kit.group(spinG(kit, 0.2, s, w)); },
  (ctx) => {
    let r = 0; for (let i = RANKS.length - 1; i >= 1; i--) { let on = false; try { on = !!ctx.rules?.flags?.get?.('cloud:rank:' + i) || !!ctx.save?.getFlag?.('cloud:rank:' + i); } catch (e) {} if (on) { r = i; break; } }
    const nr = Math.min(RANKS.length - 1, r + 1); try { ctx.rules?.flags?.set?.('cloud:rank:' + nr, true); } catch (e) {} try { ctx.save?.setFlag?.('cloud:rank:' + nr, true); } catch (e) {}
    try { ctx.rules?.vars?.set?.('rank', nr); } catch (e) {}
    try { ctx.audio?.play?.('medal_gold'); } catch (e) {} toast(ctx, `Promoted to ${RANKS[nr]}!`);
  }, { tags: ['rank', 'scroll', 'quest', 'academy', 'key item'] });
export const RANK_NAMES = RANKS;

// ------------------------------------------------------------------ power suits
const ALLOWED_JUMP_STATES = new Set(['fall', 'jump', 'doubleJump', 'tripleJump', 'longjump', 'sideFlip', 'backflip']);
defineSuit({
  id: 'cloud_galecape', label: 'Gale Cape', color: 0xd8342c, accent: 0xf6f2e6, P: 1, aspects: ['air'], tags: ['wind'],
  verb: 'Hold Jump while falling to glide and drift with the level wind; Wind Lanes carry you 30% faster',
  actionHint: 'Tack: an air-dash along your facing (two per air time) whose gust shoves foes; on the ground a gust palm',
  limit: 'Gliding is slow to turn; headwinds stall you', course: 'Wind lanes and skyway junctions over open sky',
  gain(p) { p.suit.data.tacks = 2; },
  tune(t) { t.terminal = Math.min(t.terminal ?? 30, 22); },
  gauge: (p) => (p.suit.data.tacks ?? 2) / 2,
  step(p, dt, input) {
    const d = p.suit.data; if (p.grounded) d.tacks = 2;
    try { skyState(p.ctx).tailwindT = Math.max(skyState(p.ctx).tailwindT || 0, 0.1); } catch (e) {}
    if (!p.grounded && input.jump?.held && p.vel.y < -2 && ALLOWED_JUMP_STATES.has(p.state)) {
      p.vel.y = Math.max(p.vel.y, -2.4); const w = p.ctx.weather?.windVec; if (w) { p.vel.x += w.x * 0.9 * dt; p.vel.z += w.z * 0.9 * dt; }
      if ((d.fx = (d.fx || 0) - dt) <= 0) { d.fx = 0.15; p._burst?.('sparkle', p.pos, { count: 1, color: 0xffffff }); }
    }
    return false;
  },
  action(p) {
    const d = p.suit.data, f = p.forward || V(Math.sin(p.yaw), 0, Math.cos(p.yaw));
    const gust = (r, push) => { for (const e of p.ctx.world?.entitiesInRadius?.(p.pos, r, (e) => e !== p && e.isActor && !e.dead && typeof e.onHit === 'function') || []) { const dx = e.pos.x - p.pos.x, dz = e.pos.z - p.pos.z; if (dx * f.x + dz * f.z < -0.3) continue; try { e.onHit({ kind: 'push', element: 'wind', damage: 0, dir: V(f.x, 0, f.z), knock: push, from: p }, p.ctx); } catch (err) {} if (e.body?.vel) { e.body.vel.x += f.x * push; e.body.vel.z += f.z * push; } } };
    if (p.grounded) { gust(3.5, 9); p._audio?.('whoosh', { pitch: 0.8 }); p._burst?.('ring', p.pos, { count: 1, size: 2, color: 0xe8fff8 }); return true; }
    if (!(d.tacks > 0)) { p._audio?.('ui', { pitch: 0.5, volume: 0.3 }); return true; }
    d.tacks--; p.vel.x = f.x * 16; p.vel.z = f.z * 16; p.vel.y = Math.max(p.vel.y, 3); gust(3, 7);
    p._audio?.('whoosh', { pitch: 1.2 }); p._burst?.('ring', p.pos, { count: 1, size: 1.4, color: 0xffffff }); p.model?.squash?.(1.2); return true;
  },
});
defineSuit({
  id: 'cloud_stormcaller', label: 'Stormcaller', color: 0x3a4658, accent: 0xfff36a, P: 2, aspects: ['shock'], tags: ['lightning'],
  verb: 'Charged with storm: fall faster and strike like lightning; lightning cannot hurt you',
  actionHint: 'In the air: Lightning Pound (a shock ring where you land; charges clouds). On the ground: a spark bolt ahead',
  limit: 'Heavy: no glide, shorter jumps', course: 'Weather clouds, spark coils and storm courses',
  tune(t) { t.gravityDown *= 1.15; },
  hurt(p, opts) { const s = opts?.source; if (s?.part?.type === 'cloud_cw_thunderhead_pacer' || s?.part?.type === 'cloud_storm_cloud' || s?.part?.type === 'cloud_weather_cloud' || opts?.element === 'shock') return 'immune'; return undefined; },
  action(p) {
    const ctx = p.ctx, d = p.suit.data;
    if (p.grounded) { const f = p.forward || V(Math.sin(p.yaw), 0, Math.cos(p.yaw)); try { ctx.combat?.fire?.('cloud_spark_bolt', { from: p.pos.clone().setY(p.pos.y + 1), dir: V(f.x, 0, f.z), owner: p }); } catch (e) {} p._audio?.('zap', { pitch: 1.3 }); return true; }
    if (d.pounding) return true;
    d.pounding = true; p.vel.set(0, -32, 0); p._audio?.('charge_release', { pitch: 1.2 }); p._burst?.('sparkle', p.pos, { count: 10, color: 0xfff36a }); return true;
  },
  land(p) {
    const d = p.suit.data; if (!d.pounding) return false; d.pounding = false; const ctx = p.ctx, at = p.pos.clone();
    try { const b = boltMesh(ctx.kit, 6); b.position.copy(at); (ctx.root || ctx.scene)?.add(b); setTimeout(() => { b.parent?.remove(b); }, 180); } catch (e) {}
    p._burst?.('ring', at, { count: 1, size: 3.5, color: 0xfff36a }); p._burst?.('sparkle', at, { count: 24, color: 0xfff36a }); p._audio?.('thunder', { volume: 0.7 });
    for (const e of ctx.world?.entitiesInRadius?.(at, 3.5, (e) => e !== p && e.isActor && !e.dead && typeof e.onHit === 'function') || []) { try { e.onHit({ kind: 'shock', element: 'shock', damage: 2, dir: e.pos.clone().sub(at).setY(0).normalize(), from: p }, ctx); } catch (err) {} }
    seedCloudsNear(ctx, at, 2.5, 'charged');
    try { ctx.events?.emit?.('lightningStrike', { pos: at, source: p }); } catch (e) {}
    try { ctx.camera?.shake?.(0.3, 200); } catch (e) {}
    return false;
  },
});
class SuitPickup extends Collectible {
  constructor(part, ctx, id) { super(part, ctx, { spinRate: 1.4, bobAmp: 0.1, radius: 0.7, centerY: 0.6 }); this.suitId = id; this.away = 0; }
  update(dt, ctx) { if (this.away > 0) { this.away -= dt; if (this.away <= 0) { this.collected = false; this.object3D.visible = true; const n = this.spinNode; if (n) { n.scale.setScalar(1); n.position.y = this.baseY; } try { this.setCollidersEnabled(true); } catch (e) {} } return; } if (player(ctx)?.suit?.id === this.suitId && !this.collected) return; super.update(dt, ctx); }
  onCollect(ctx) { const p = player(ctx); try { p?.giveSuit?.(this.suitId); } catch (e) { console.error(e); } sound(ctx, 'powerup', { pos: this.pos }); burst(ctx, 'sparkle', this.pos.clone().setY(this.pos.y + 0.7), { count: 18, color: 0xffffff }); }
  afterCollect(dt) { this.ct += dt; const n = this.spinNode; if (n) { n.position.y += dt * 4; n.scale.multiplyScalar(Math.max(0, 1 - dt * 6)); } if (this.ct > 0.3) { const r = +(this.part.props?.respawn ?? 8); if (r > 0 && !this.part.spawned) { this.object3D.visible = false; this.away = r; } else this.gone(); } }
}
const suitPickup = (id, suit, label, description, look) => ({
  id, category: 'powerups', label, description, size: [1.2, 1.6, 1.2], scaleMode: 'none', tier: 1, tags: ['suit', 'power suit', 'costume', 'sky', 'ability', suit],
  props: { respawn: { type: 'number', label: 'Comes back after (s)', default: 8, min: 0, max: 120, step: 1, tip: '0 = once only' } },
  buildMesh: (part, kit) => { const F = CK(kit); const g = kit.group(); g.add(kit.cyl(0.55, 0.6, 0.2, F.m('copper'), 18)); const sp = kit.group(); sp.name = 'spin'; sp.position.y = 0.3; g.add(sp); const bub = kit.blob(0.55, F.t(0xdff4ff, 0.35), undefined, 1, 1.15, 1); bub.position.y = 0.05; sp.add(bub); look(kit, F, sp); return g; },
  colliders: () => [sensorCyl(0.7, 1.6)], create: (part, ctx) => new SuitPickup(part, ctx, suit),
});
const galeCapePickup = suitPickup('cloud_suit_galecape', 'cloud_galecape', 'Gale Cape Suit', 'Power suit: a cadet-red flight cape. Hold Jump while falling to glide and drift with the wind (Wind Lanes carry you faster); Action is a Tack air-dash (two per air time) whose gust shoves foes, or a gust palm on the ground. Lost on a hit.',
  (kit, F, sp) => { const c = kit.box(0.7, 0.8, 0.06, F.m('cadet')); c.position.set(0, 0.35, -0.1); c.rotation.x = 0.2; sp.add(c); const cl = ball(kit, 0.08, F.m('gold')); cl.position.set(0, 0.78, 0.02); sp.add(cl); });
const stormPickup = suitPickup('cloud_suit_stormcaller', 'cloud_stormcaller', 'Stormcaller Suit', 'Power suit: a slate storm coat crackling with charge. Fall faster; Action in the air is a Lightning Pound (shock ring, charges Weather Clouds); on the ground a spark bolt. Lightning and charged clouds cannot hurt you. Lost on a hit.',
  (kit, F, sp) => { const c = kit.blob(0.3, F.m('storm'), undefined, 1, 1.3, 0.8); c.position.y = 0.4; sp.add(c); const b = boltMesh(kit, 0.6); b.position.set(0, 0.2, 0.28); sp.add(b); });

export const GEAR2 = [bottledCloud, iodideFlare, updraftFeather, stormGlass, pressureCart, commission, skyDriver, galeCapePickup, stormPickup];
