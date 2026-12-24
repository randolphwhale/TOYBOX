// champ signature mechanic: the Hype Meter (IDEAS 2.9). Stylish actions fill a crowd meter (5 stars = 100);
// at full Hype the player goes GOLDEN for 10 s (gold aura, +35% ground speed, champ balls ignite on impact).
// API (feature-detected): hypeOf(ctx) -> ctx.hype if another system provides one, else a module-local meter that is
// installed as ctx.hype: { value, stars, golden (seconds left), add(n, reason), tick(dt) }.
// Sources wired here: enemyDied events, 'score' events (from any goal), big air (>1.1 s airborne), long throws
// (champ props report impacts), plus direct calls from champ goals / tricks / ramps.
// The HUD (a small DOM star bar) is created lazily and hides itself when no champ entity has ticked for 0.6 s.
import { small } from '../../ui/handheld/small.js';
import * as THREE from 'three';

const local = new WeakMap();
let dom = null, lastTick = 0, watchdog = null;

function ensureDom() {
  if (dom || typeof document === 'undefined') return dom;
  const el = small('hype', `.sm-hype .bx{position:absolute;left:50%;top:var(--hz-hype,46u);transform:translateX(-50%);display:flex;align-items:center;gap:3u;padding:5u 9u 9u;--hh:card #fffaf0 paper 9} .sm-hype .bx.gold{--hh:card #ffe08a paper 9} .sm-hype .bx i{width:15u;height:15u;--hh:star} .sm-hype .bx i.on{--hh:star on} .sm-hype .tr{width:56u;height:9u;margin-left:4u;--hh:sunk #ecd8ae 4} .sm-hype .tr b{display:block;height:100%;width:0;--hh:plain red 4} .sm-hype .rs{position:absolute;left:0;right:0;top:calc(var(--hz-hype,46u) + 32u);text-align:center;font-size:18u;font-weight:800;color:#ffe066;opacity:0;transition:opacity .25s;--hh-text:bare}`,
    '<div class="bx"><i></i><i></i><i></i><i></i><i></i><span class="tr"><b></b></span></div><div class="rs"></div>'); if (!el) return null;
  dom = { el: el.root, stars: [...el.root.querySelectorAll('.bx i')], fill: el.$('.tr b'), reason: el.$('.rs'), box: el.$('.bx'), shown: true, rT: 0, lastStars: -1, lastFill: -1, gold: false };
  watchdog = setInterval(() => { if (dom && dom.shown && performance.now() - lastTick > 600) { dom.el.style.display = 'none'; dom.shown = false; } }, 300);
  return dom;
}

const _v = new THREE.Vector3();
function createHype(ctx) {
  const H = {
    value: 0, golden: 0, idle: 0, airT: 0, scanT: 0, sparkT: 0, aura: null, lastT: -1, suppressScore: 0, ground: new WeakMap(),
    get stars() { return Math.min(5, Math.floor(H.value / 20)); },
    add(n, reason) {
      if (!(n > 0)) return;
      const before = H.stars;
      H.value = Math.min(100, H.value + (H.golden > 0 ? n * 0.25 : n)); H.idle = 0;
      const d = ensureDom(); if (d && reason) { d.reason.textContent = reason + (n >= 10 ? '!!' : '!'); d.reason.style.opacity = '1'; d.rT = 1.3; }
      if (H.stars > before) { try { ctx.audio?.play('cheer', { volume: 0.5 + H.stars * 0.1 }); } catch (e) {} }
      if (H.value >= 100 && H.golden <= 0) H.goGolden();
    },
    goGolden() {
      H.golden = 10;
      try { ctx.game?.toast?.('GOLDEN CHAMPION! The crowd goes wild!'); ctx.audio?.play('cheer', { volume: 1 }); ctx.audio?.play('unlock'); } catch (e) {}
      const p = ctx.player; if (p?.pos) { try { ctx.particles?.burst('sparkle', _v.set(p.pos.x, p.pos.y + 1, p.pos.z).clone(), { count: 40, color: 0xffc61a, speed: 6 }); ctx.particles?.burst('ring', p.pos.clone(), { size: 3, color: 0xffc61a }); } catch (e) {} }
      try { ctx.events?.emit('hype', { golden: true }); } catch (e) {}
    },
    tick(dt) {
      if (ctx.time === H.lastT) return; H.lastT = ctx.time;
      lastTick = performance.now();
      const p = ctx.player;
      // decay
      H.idle += dt;
      if (H.golden > 0) {
        H.golden -= dt; H.value = Math.max(0, 100 * (H.golden / 10));
        if (p && !p.dead && p.pos) {
          if (p.grounded !== false && p.vel && !p.mounted) p.addExternalVelocity?.(_v.set(p.vel.x * 0.35, 0, p.vel.z * 0.35));
          H.auraStep(p, dt);
        }
        if (H.golden <= 0) { H.golden = 0; H.value = 0; H.dropAura(); try { ctx.events?.emit('hype', { golden: false }); } catch (e) {} }
      } else if (H.idle > 4) H.value = Math.max(0, H.value - 2.5 * dt);
      // big air
      if (p && p.pos && !p.dead) {
        if (p.grounded === false && !p.mounted && p.state !== 'swim') H.airT += dt;
        else { if (H.airT > 1.1) H.add(Math.min(12, Math.round(H.airT * 5)), H.airT > 2 ? 'Huge Air' : 'Big Air'); H.airT = 0; }
        // record grounded spots of nearby champ props (for long-throw detection)
        if ((H.scanT -= dt) <= 0) {
          H.scanT = 0.2;
          const list = ctx.world?.entitiesInRadius?.(p.pos, 30, (e) => e.isProp && e.rec?.franchise === 'champ') || [];
          for (const e of list) if (e.carriedBy) H.ground.set(e, e.carriedBy?.pos ? e.pos.clone() : e.pos.clone()); else if (e.body?.grounded) H.ground.set(e, e.pos.clone());
        }
      }
      H.hud(dt);
    },
    propImpact(prop, speed) {
      const g = H.ground.get(prop);
      if (g && (prop.lastTouch === 'player' || prop.lastTouch === ctx.player)) {
        const d = Math.hypot(prop.pos.x - g.x, prop.pos.z - g.z);
        if (d > 11) H.add(Math.min(14, Math.round(d * 0.5)), d > 20 ? 'Monster Throw' : 'Long Bomb');
      }
      H.ground.set(prop, prop.pos.clone());
      if (H.golden > 0 && speed > 5 && (prop.lastTouch === 'player' || prop.lastTouch === ctx.player)) {
        try { ctx.particles?.burst('fire', prop.pos.clone(), { count: 10, speed: 4, size: 0.8 }); ctx.combat?.explode?.(prop.pos, 1.6, { kind: 'fire', damage: 1, owner: ctx.player, from: ctx.player }); } catch (e) {}
      }
    },
    auraStep(p, dt) {
      if (!H.aura && ctx.kit && (ctx.root || ctx.scene)) {
        const k = ctx.kit; const g = k.group();
        const ring = k.sparkleRing(0.8, 0xffc61a); ring.position.y = 0.08; g.add(ring);
        const ring2 = k.sparkleRing(0.55, 0xffe066); ring2.position.y = 1.9; g.add(ring2);
        g.userData.r1 = ring; g.userData.r2 = ring2;
        (ctx.root || ctx.scene).add(g); H.aura = g;
      }
      if (H.aura) {
        H.aura.position.copy(p.pos); H.aura.rotation.y += dt * 3;
        const s = 1 + Math.sin(ctx.time * 10) * 0.08; H.aura.userData.r1.scale.setScalar(s); H.aura.userData.r2.scale.setScalar(2 - s);
        H.aura.visible = H.golden > 1.5 || Math.sin(ctx.time * 30) > 0;
      }
      if ((H.sparkT -= dt) <= 0) { H.sparkT = 0.12; try { ctx.particles?.burst('sparkle', _v.set(p.pos.x, p.pos.y + 0.8, p.pos.z).clone(), { count: 2, color: 0xffc61a, speed: 1.5 }); } catch (e) {} }
    },
    dropAura() { if (H.aura) { H.aura.parent?.remove(H.aura); H.aura.traverse((o) => o.geometry?.dispose?.()); H.aura = null; } },
    hud(dt) {
      const d = ensureDom(); if (!d) return;
      if (!d.shown) { d.el.style.display = 'block'; d.shown = true; }
      const st = H.stars;
      if (st !== d.lastStars) { d.lastStars = st; d.stars.forEach((s, k) => s.classList.toggle('on', k < st)); }
      const f = Math.round(H.value); if (f !== d.lastFill) { d.lastFill = f; d.fill.style.width = f + '%'; }
      const gold = H.golden > 0; if (gold !== d.gold) { d.gold = gold; d.box.classList.toggle('gold', gold); }
      if (d.rT > 0) { d.rT -= dt; if (d.rT <= 0) d.reason.style.opacity = '0'; }
    },
  };
  try {
    ctx.events?.on?.('enemyDied', (ev) => { H.add(ev?.style === 'launch' ? 10 : 6, ev?.style === 'launch' ? 'Sent Flying' : ev?.style === 'squash' ? 'Pancaked' : 'Takedown'); });
    ctx.events?.on?.('score', () => { if (ctx.time > H.suppressScore) H.add(12, 'Score'); });
  } catch (e) {}
  ctx.rewind?.add({ name: 'hype', roots: [H] });
  return H;
}

// get (or install) the meter for a play session
export function hypeOf(ctx) {
  if (!ctx) return null;
  if (ctx.hype && typeof ctx.hype.add === 'function') return ctx.hype;
  let H = local.get(ctx);
  if (!H) { H = createHype(ctx); local.set(ctx, H); try { if (!ctx.hype) ctx.hype = H; } catch (e) {} }
  return H;
}
// convenience: add hype (+ tick safe)
export function hype(ctx, n, reason) { try { hypeOf(ctx)?.add(n, reason); } catch (e) {} }
// champ goals: add hype and stop the generic 'score' listener from double counting this frame
export function hypeScore(ctx, n, reason) { const H = hypeOf(ctx); if (!H) return; if ('suppressScore' in H) H.suppressScore = (ctx.time ?? 0) + 0.05; try { H.add(n, reason); } catch (e) {} }
export function hypeTick(ctx, dt) { try { hypeOf(ctx)?.tick?.(dt); } catch (e) { if (!hypeTick._e) { hypeTick._e = true; console.error('[champ hype]', e); } } }
export const isGolden = (ctx) => (hypeOf(ctx)?.golden ?? 0) > 0;
