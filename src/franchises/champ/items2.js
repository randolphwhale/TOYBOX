// champ Wave 4 items: six pickups, each with its own verb (none repeats a W2 champ item or a stock powerup).
//   Chalk Pouch    20 s of chalked hands: wall grabs hold three times longer and you slide down walls slowly
//   Energy Gel     15 s: every 1.5 s of running banks an extra air jump (up to 3) for your next leap; landing spends the bank
//   Stopwatch      stops every clockwork piece in the level (foes, waves, lifts) for 5 s, then they carry on exactly where they were
//   Yellow Card    held until a foe hits you: that hit costs nothing and the foe is SENT OFF (removed; bosses only lose their nerve)
//   Season Ticket  a one-time safety net: fall a long way and you are put back where you last stood firmly
//   Rosette        a set collectible by colour: pick up the last rosette of a colour in the level and a Champion Trophy appears there
import * as THREE from 'three';
import { sensorCyl } from '../../collision/shapes.js';
import { Collectible, toWorld, burst, sound } from '../../gfx/partkit.js';
import { registerPowerup } from '../../play/powerups.js';
import { C, medal } from './models.js';
import { hype } from './hype.js';
import { rewindTable } from '../../play/rewindOrder.js';

const toast = (ctx, s) => { try { ctx.game?.toast?.(s); } catch (e) {} };
const spinG = (kit, y, ...kids) => { const s = kit.group(...kids); s.name = 'spin'; s.position.y = y; return s; };
const give = (ctx, id) => { try { ctx.player?.givePowerup?.(id); } catch (e) { console.error('[champ item]', e); } };
const clockOf = (e) => (e?.def?.clockwork || e?.def?.clockworkRig ? e.ctrl?.clock || e.clock : e?.clock && e.isClockworkRig ? e.clock : null);

// ------------------------------------------------------------------ powerups
registerPowerup({ id: 'champ_chalk', label: 'Chalk Hands', color: C.chalk, duration: 20, franchise: 'champ', description: 'Wall grabs hold 3x longer; slow wall slides',
  tuning(t) { t.gripTime *= 3; t.wallGrace *= 1.5; t.wallSlideCap *= 0.35; t.wallStick *= 1.5; }, onGain(p, ctx) { toast(ctx, 'Chalked up: cling to walls!'); } });

const GEL = { acc: 0, air: false };
registerPowerup({ id: 'champ_energy_gel', label: 'Energy Gel', color: C.lime, duration: 15, franchise: 'champ', description: 'Running banks extra air jumps (1 per 1.5 s, up to 3)',
  tuning(t) { t.airJumps += Math.min(3, Math.floor(GEL.acc / 1.5)); },
  step(p, dt) { const grounded = p.grounded; if (!grounded) GEL.air = true; else { if (GEL.air) { GEL.air = false; GEL.acc = 0; } if (Math.hypot(p.vel.x, p.vel.z) > 4) { const before = Math.floor(GEL.acc / 1.5); GEL.acc = Math.min(4.6, GEL.acc + dt); const now = Math.floor(GEL.acc / 1.5); if (now > before && now <= 3) { p._audio?.('coin', { pitch: 1 + now * 0.2, volume: 0.4 }); p._burst?.('sparkle', p.pos.clone().setY(p.pos.y + 1.8), { count: 4, color: C.lime }); } } } },
  onGain() { GEL.acc = 0; GEL.air = false; }, onLose() { GEL.acc = 0; } });

const STOPPED = rewindTable(new Set());
registerPowerup({ id: 'champ_stopwatch', label: 'Stopwatch', color: C.silver, duration: 5, absorbsHit: false, franchise: 'champ', description: 'Every clockwork piece stops for 5 s',
  onGain(p, ctx) { STOPPED.clear(); for (const e of ctx.entities || []) { const c = clockOf(e); if (c && c.running !== false && typeof c.stop === 'function') { c.stop(); STOPPED.add(c); } } toast(ctx, 'Time out! The course is frozen'); try { ctx.audio?.play?.('whistle', { pitch: 0.8 }); } catch (e) {} },
  onLose() { for (const c of STOPPED) { try { c.start(); } catch (e) {} } STOPPED.clear(); } });

let cardOff = null;
registerPowerup({ id: 'champ_yellow_card', label: 'Yellow Card', color: C.yellow, duration: 0, absorbsHit: true, franchise: 'champ', description: 'The next foe that hits you is sent off',
  onGain(p, ctx) { toast(ctx, 'Yellow Card ready: the next foe that hits you is sent off'); cardOff?.(); cardOff = ctx.events?.on?.('playerHurt', (h) => { if (h?.powerupLost !== 'champ_yellow_card') return; cardOff?.(); cardOff = null; sendOff(ctx, h.from); }); },
  onLose() {} });
function sendOff(ctx, from) {
  let e = from && from.isActor ? from : null;
  if (!e && from) { const at = from.isVector3 ? from : from.pos; if (at) { let best = 3; for (const x of ctx.entities || []) { if (!x?.isEnemy || x.dead || x.dying || !x.pos) continue; const d = x.pos.distanceTo(at); if (d < best) { best = d; e = x; } } } }
  if (e?.isProjectile) e = e.owner && e.owner.isActor ? e.owner : null;
  if (!e || e.dead || e.dying) { toast(ctx, 'Yellow card!'); return; }
  const at = e.pos.clone().setY(e.pos.y + 2.2); burst(ctx, 'confetti', at, { count: 16 }); sound(ctx, 'whistle', { pos: at, pitch: 1.2 });
  if (e.isBoss || e.def?.structural || e.unkillable) { e.stunT = Math.max(e.stunT || 0, 2.5); toast(ctx, 'Booked! (it is too big to send off)'); return; }
  toast(ctx, 'Sent off!'); hype(ctx, 10, 'Sent off'); try { e.die('poof'); } catch (err) { try { e.remove?.(); } catch (er) {} }
}

const NET = { safe: new THREE.Vector3(), has: false, t: 0 };
registerPowerup({ id: 'champ_season_ticket', label: 'Season Ticket', color: C.track, duration: 0, absorbsHit: false, franchise: 'champ', description: 'A long fall puts you back where you last stood firmly (once)',
  onGain(p) { NET.has = false; NET.t = 0; if (p.grounded) { NET.safe.copy(p.pos); NET.has = true; } },
  step(p, dt, ctx) {
    if (p.dead) return;
    if (p.grounded && Math.abs(p.vel.y) < 0.5) { NET.t += dt; if (NET.t > 0.3) { NET.safe.copy(p.pos); NET.has = true; } } else NET.t = 0;
    const killY = ctx.world?.killY ?? ctx.killY ?? -30, drop = Math.min(9, Math.max(3, (NET.safe.y - killY) * 0.5));
    if (NET.has && !p.grounded && p.vel.y < -6 && p.pos.y < NET.safe.y - drop) {
      p.pos.copy(NET.safe); p.pos.y += 0.6; p.vel.set(0, 0, 0); burst(ctx, 'confetti', p.pos.clone().setY(p.pos.y + 1), { count: 18 }); sound(ctx, 'cheer', { pos: p.pos }); toast(ctx, 'Season Ticket: back in your seat!');
      try { p.removePowerup('champ_season_ticket'); } catch (e) {}
    }
  } });

// ------------------------------------------------------------------ pickup parts
class Item extends Collectible {
  constructor(part, ctx, o, fn) { super(part, ctx, o); this.fn = fn; }
  onCollect(ctx) { try { this.fn(ctx, this); } catch (e) { console.error('[champ item]', e); } }
}
const item = (id, label, description, size, buildMesh, fn, extra = {}) => ({
  id, category: 'items', label, description, size, scaleMode: 'none', tier: extra.tier ?? 0, franchise: 'champ', w4: true, tags: ['champ', 'sports', 'pickup', ...(extra.tags || [])], props: extra.props || {},
  buildMesh, colliders: () => [sensorCyl(extra.r ?? 0.5, size[1])],
  create: (part, ctx) => new (extra.cls || Item)(part, ctx, { spinRate: extra.spin ?? 2.4, bobAmp: 0.12, radius: extra.r ?? 0.5, centerY: size[1] / 2 }, fn),
});
const fx = (ctx, it, snd, col, pitch = 1) => { const p = toWorld(it, 0, 0.5, 0); sound(ctx, snd, { pos: p, pitch }); burst(ctx, 'sparkle', p, { count: 12, color: col }); };

export const chalkPouch = item('champ_chalk_pouch', 'Chalk Pouch', 'Chalk up: for 20 s wall grabs hold three times longer and you slide down walls slowly. Pairs with climbing walls and long wall-jump shafts', [0.7, 0.9, 0.7],
  (part, kit) => { const bag = kit.cyl(0.22, 0.26, 0.4, C.track, 14); const rim = kit.torus(0.22, 0.04, C.chalk); rim.rotation.x = Math.PI / 2; rim.position.y = 0.42; const dust = kit.sphere(0.17, C.chalk); dust.position.y = 0.32; const belt = kit.box(0.6, 0.06, 0.06, C.black); belt.position.y = 0.2; return kit.group(spinG(kit, 0.25, bag, rim, dust, belt)); },
  (ctx, it) => { give(ctx, 'champ_chalk'); fx(ctx, it, 'powerup', C.chalk, 1.2); burst(ctx, 'poof', toWorld(it, 0, 0.6, 0), { count: 10, color: 0xffffff }); }, { tags: ['chalk', 'climb', 'wall', 'powerup'] });

export const energyGel = item('champ_energy_gel', 'Energy Gel', 'For 15 s every 1.5 s of running banks an extra air jump (up to 3) for your next leap: run up, then chain jumps across a wide gap', [0.6, 0.9, 0.6],
  (part, kit) => { const pk = kit.roundedBox(0.36, 0.5, 0.1, 0.06, C.lime); const lab = kit.box(0.3, 0.16, 0.11, C.navy); lab.position.y = 0.2; const tip = kit.cyl(0.05, 0.08, 0.12, C.lime, 8); tip.position.y = 0.5; return kit.group(spinG(kit, 0.25, pk, lab, tip)); },
  (ctx, it) => { give(ctx, 'champ_energy_gel'); fx(ctx, it, 'powerup', C.lime, 1.4); toast(ctx, 'Energy Gel: run to bank air jumps'); }, { tags: ['gel', 'jump', 'air jump', 'run', 'powerup'] });

export const stopwatch = item('champ_stopwatch', 'Stopwatch', 'Click! Every clockwork piece in the level (foes, crowd waves, lifts, ball machines) stops for 5 s, then carries on exactly where it was', [0.7, 1, 0.4],
  (part, kit) => { const b = kit.cyl(0.3, 0.3, 0.12, C.silver, 20); b.rotation.x = Math.PI / 2; b.position.y = 0.3; const f = kit.cyl(0.25, 0.25, 0.02, C.chalk, 20); f.rotation.x = Math.PI / 2; f.position.set(0, 0.3, 0.07); const h = kit.box(0.03, 0.2, 0.02, C.track); h.position.set(0, 0.4, 0.09); const btn = kit.cyl(0.05, 0.05, 0.12, C.silver, 8); btn.position.y = 0.62; const ring = kit.torus(0.07, 0.02, C.silver); ring.position.y = 0.72; return kit.group(spinG(kit, 0.1, b, f, h, btn, ring)); },
  (ctx, it) => { give(ctx, 'champ_stopwatch'); fx(ctx, it, 'click', C.silver, 1); }, { tier: 1, tags: ['time', 'freeze', 'clockwork', 'powerup'] });

export const yellowCard = item('champ_yellow_card', 'Yellow Card', 'Kept until a foe hits you: that hit costs nothing and the foe is SENT OFF the pitch (bosses are only booked: stunned for a moment)', [0.6, 1, 0.3],
  (part, kit) => { const c = kit.roundedBox(0.4, 0.56, 0.04, 0.04, C.yellow, { emissive: 0x554400 }); const e = kit.box(0.34, 0.5, 0.045, C.yellow); return kit.group(spinG(kit, 0.2, c, e)); },
  (ctx, it) => { give(ctx, 'champ_yellow_card'); fx(ctx, it, 'whistle', C.yellow, 1.4); }, { spin: 3.5, tags: ['card', 'referee', 'shield', 'powerup'] });

export const seasonTicket = item('champ_season_ticket', 'Season Ticket', 'A one-time safety net: the next long fall puts you back where you last stood firmly, instead of costing a life', [0.7, 1, 0.3],
  (part, kit) => { const t = kit.roundedBox(0.56, 0.34, 0.03, 0.04, C.chalk); const s = kit.box(0.56, 0.1, 0.035, C.track); s.position.y = 0.12; const h = kit.box(0.04, 0.34, 0.036, C.navy); h.position.x = 0.16; const lan = kit.torus(0.18, 0.015, C.navy); lan.position.y = 0.36; return kit.group(spinG(kit, 0.2, t, s, h, lan)); },
  (ctx, it) => { give(ctx, 'champ_season_ticket'); fx(ctx, it, 'powerup', C.track, 1); toast(ctx, 'Season Ticket: one free fall'); }, { tags: ['ticket', 'safety', 'fall', 'powerup'] });

const ROSE = { gold: C.gold, red: C.track, blue: C.foam, green: C.lime };
class Rosette extends Item {
  onCollect(ctx) {
    const col = this.props?.colour || 'gold'; const p = toWorld(this, 0, 0.5, 0); sound(ctx, 'coin', { pos: p, pitch: 1.5 }); burst(ctx, 'confetti', p, { count: 10 }); hype(ctx, 4, 'Rosette');
    try { ctx.game?.addCoins?.(2); } catch (e) {}
    const left = (ctx.entities || []).filter((e) => e !== this && e.part?.type === 'champ_rosette' && !e.collected && !e.dead && e.alive !== false && (e.part?.props?.colour || 'gold') === col).length;
    if (left === 0) { toast(ctx, 'Full set of ' + col + ' rosettes!'); try { ctx.spawn?.('champ_trophy', { pos: [p.x, p.y + 0.4, p.z], props: { pop: true } }); } catch (e) {} sound(ctx, 'cheer', { pos: p }); }
    else toast(ctx, left + ' ' + col + ' rosette' + (left > 1 ? 's' : '') + ' to go');
  }
}
export const rosette = item('champ_rosette', 'Rosette', 'A set collectible (+2 coins). Rosettes come in colours: grab the LAST one of its colour in the level and a Champion Trophy appears on the spot', [0.8, 1, 0.3],
  (part, kit) => { const c = ROSE[part?.props?.colour] ?? C.gold; const g = kit.group(); for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; const pe = kit.sphere(0.1, c); pe.scale.set(1, 1, 0.3); pe.position.set(Math.cos(a) * 0.2, 0.28 + Math.sin(a) * 0.2 - 0.1, 0); g.add(pe); }
    const m = medal(kit, 0.13, C.chalk); m.rotation.x = Math.PI / 2; m.position.set(0, 0.3, 0.04); g.add(m); for (const sx of [-1, 1]) { const r = kit.box(0.09, 0.32, 0.02, c); r.position.set(sx * 0.07, -0.1, 0); r.rotation.z = sx * 0.2; g.add(r); } return kit.group(spinG(kit, 0.3, g)); },
  null, { cls: Rosette, tags: ['rosette', 'collectible', 'set', 'coin'], props: { colour: { type: 'select', label: 'Colour', options: Object.keys(ROSE), default: 'gold', tip: 'The set it belongs to: the last rosette of a colour drops a Trophy' } } });

export const ITEMS2 = [chalkPouch, energyGel, stopwatch, yellowCard, seasonTicket, rosette];
