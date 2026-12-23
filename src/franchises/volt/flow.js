// volt signature mechanic: Flow & Hack (module-local state keyed per ctx; feature-detects every host hook).
// Flow: grinds, wall-runs, speed strips, dashes and stylish kills add Flow (0..100) which decays when you stop moving.
//   Each 20 Flow = 1 pip (max 5). volt gear reads flowMul(ctx) for a damage bonus. A tiny DOM pip meter shows it
//   (host HUD has no Flow widget yet; if ctx.hud?.setMeter exists it is used instead).
// Hack: entities with `hackable = { label, onHack(ctx, by) }` can be flipped by the Hack Glove (hold attack 1.5 s).
import { rewindTable } from '../../play/rewindOrder.js';
const FLOW = new WeakMap();
const KEY = {};
function st(ctx) { const k = ctx || KEY; let s = FLOW.get(k); if (!s) { s = { v: 0, idle: 0, lastT: -1, el: null, pips: -1, chain: 0 }; FLOW.set(k, s); const m = s; ctx?.rewind?.add({ name: 'flow', roots: [m], after: () => { m.pips = -1; } }); } return s; }

export function addFlow(ctx, n, why) {
  const s = st(ctx); const before = Math.floor(s.v / 20);
  s.v = Math.min(100, s.v + n); s.idle = 0; s.chain++;
  const after = Math.floor(s.v / 20);
  if (after > before) {
    try { ctx?.audio?.play?.('zap', { pitch: 1 + after * 0.12, volume: 0.5 }); } catch (e) {}
    if (after === 5) try { ctx?.game?.toast?.('MAX FLOW! Volt gear hits harder'); } catch (e) {}
  }
  try { ctx?.events?.emit?.('flow', { flow: s.v, pips: after, why }); } catch (e) {}
  draw(ctx, s);
}
export const flowOf = (ctx) => st(ctx).v;
export const flowPips = (ctx) => Math.floor(st(ctx).v / 20);
export const flowMul = (ctx) => 1 + flowPips(ctx) * 0.2; // up to x2 damage at 5 pips

// called from any live volt entity's update (cheap; runs once per ctx.time tick)
export function tickFlow(ctx, dt) {
  const s = st(ctx); const T = ctx?.time ?? 0; if (T === s.lastT) return; s.lastT = T;
  const p = ctx?.player; if (!p || !p.pos) return;
  const sp = Math.hypot(p.vel?.x ?? 0, p.vel?.z ?? 0);
  if (sp < 3 && !p.mounted) s.idle += dt; else s.idle = Math.max(0, s.idle - dt);
  if (s.v > 0) { s.v = Math.max(0, s.v - dt * (s.idle > 0.6 ? 22 : 3)); if (s.v === 0) s.chain = 0; draw(ctx, s); }
  if (s.el) s.seen = performance.now();
  if (p.dead && s.v > 0) { s.v = 0; draw(ctx, s); }
}

function draw(ctx, s) {
  const pips = Math.floor(s.v / 20); const frac = (s.v % 20) / 20;
  if (ctx?.hud?.setMeter) { try { ctx.hud.setMeter('volt_flow', { label: 'FLOW', value: s.v / 100, pips, color: '#ff2fa8' }); } catch (e) {} return; }
  if (typeof document === 'undefined') return;
  if (!s.el) {
    if (s.v <= 0) return;
    const el = document.createElement('div'); el.className = 'volt-flow';
    el.style.cssText = 'position:fixed;left:50%;bottom:86px;transform:translateX(-50%);display:flex;gap:5px;align-items:center;pointer-events:none;z-index:30;font:900 12px Arial Black,Impact,sans-serif;color:#2ff3ff;text-shadow:0 0 6px #2ff3ff;letter-spacing:2px;transition:opacity .3s';
    el.innerHTML = '<span>FLOW</span>' + '<i></i>'.repeat(5);
    for (const i of el.querySelectorAll('i')) i.style.cssText = 'display:block;width:18px;height:8px;border-radius:3px;background:#2a2a36;border:1px solid #ff2fa8;box-shadow:0 0 4px #ff2fa8';
    document.body.appendChild(el); s.el = el;
    // watchdog: the world can stop ticking (edit mode / level change) while Flow > 0 -> remove the meter
    const dog = () => { if (!s.el) return; if (performance.now() - (s.seen || 0) > 400) { s.el.remove(); s.el = null; s.v = 0; return; } setTimeout(dog, 300); };
    s.seen = performance.now(); setTimeout(dog, 300);
  }
  s.seen = performance.now();
  {
    s.pips = pips; const is = s.el.querySelectorAll('i');
    is.forEach((i, k) => { i.style.background = k < pips ? (pips === 5 ? '#e8ff3a' : '#ff2fa8') : k === pips ? `linear-gradient(90deg,#ff2fa8 ${frac * 100}%,#2a2a36 ${frac * 100}%)` : '#2a2a36'; });
  }
  s.el.style.opacity = s.v > 0 ? '1' : '0';
  if (s.v <= 0 && s.el) { s.el.remove(); s.el = null; }
}
export function clearFlow(ctx) { const s = st(ctx); s.v = 0; if (s.el) { s.el.remove(); s.el = null; } }

// ---------------------------------------------------------------- hack
const HACK = rewindTable(new WeakMap());
export function hackStep(ctx, player, aim, dt = 0.1) {
  // find the best hackable within 15 m, roughly in front (aim ray entity first)
  const w = ctx?.world; if (!w?.entitiesInRadius || !player) return null;
  let best = null, bd = Infinity; const fx = Math.sin(player.yaw), fz = Math.cos(player.yaw);
  const list = w.entitiesInRadius(player.pos, 15, (e) => !!e.hackable && !e.dead && !e.hackable.done) || [];
  for (const e of list) {
    const dx = e.pos.x - player.pos.x, dz = e.pos.z - player.pos.z; const d = Math.hypot(dx, dz) || 0.01;
    const dot = (dx * fx + dz * fz) / d; if (dot < 0.5 && d > 2) continue;
    const score = d * (1.5 - dot); if (score < bd) { bd = score; best = e; }
  }
  const s = HACK.get(ctx) || { target: null, p: 0, last: 0 }; HACK.set(ctx, s);
  const now = ctx.time ?? 0;
  if (!best) { s.target = null; s.p = 0; return null; }
  if (best !== s.target || now - s.last > 0.35) { s.target = best; s.p = 0; }
  s.last = now; s.p += dt;
  const k = Math.min(1, s.p / (best.hackable.time ?? 1.5));
  try { best.onHackProgress?.(k, ctx); } catch (e) {}
  try { ctx.particles?.burst?.('shock', best.pos.clone().setY(best.pos.y + 1), { count: 2, color: 0x2ff3ff }); } catch (e) {}
  if (k >= 1) {
    s.target = null; s.p = 0;
    try { best.hackable.onHack?.(ctx, player); } catch (e) { console.error(e); }
    if (best.hackable.once !== false) best.hackable.done = true;
    try { ctx.audio?.play?.('unlock'); ctx.game?.toast?.('Hacked: ' + (best.hackable.label || 'device')); } catch (e) {}
    addFlow(ctx, 15, 'hack');
  } else if (Math.floor(s.p * 10) % 3 === 0) { try { ctx.audio?.play?.('ui', { pitch: 1 + k, volume: 0.3 }); } catch (e) {} }
  return { target: best, progress: k };
}
