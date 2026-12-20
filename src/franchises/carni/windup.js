// carni SIGNATURE: Wind-Up. Anything with a brass key on its back (rides, platforms, friendly automata, some enemies) runs only
// while wound. Wind it by pressing / HOLDING action (E) at the key, by hitting the key (any melee, a blunt weapon winds twice),
// or by routing a belt (a channel that a spinning ride or Belt Pulley powers). Each wind = one lit pip (one `per` of run
// time). A third wind on top of two lit pips OVERWINDS: double speed for a moment, then SPROING (spring-burst) and the key
// needs a short rest. Optional level-wide wind allowance (Key Keeper's Booth) makes winds a limited resource.
//   const w = new Winder(ent, { per: 8, key, pips, belt: 'B', onBurst, onWind, label });  w.step(dt) each frame;
//   w.rate (0 / 1 / 2), w.running, w.over, w.wind(src, free), w.tryHit(hit), w.dispose()
import * as THREE from 'three';
import { npcHub } from '../../systems/npc.js';
import { K, C } from './models.js';

const _v = new THREE.Vector3();
export const toast = (ctx, s) => { try { ctx.game?.toast?.(s); } catch (e) {} };
export const sig = (ctx, ch) => { try { return !!ch && !!ctx.signals?.get?.(ch); } catch (e) { return false; } };
export const setSig = (ctx, ch, on) => { try { if (ch) ctx.signals?.set?.(ch, !!on); } catch (e) {} };
export const sfxAt = (ctx, n, pos, o) => { try { ctx.audio?.play(n, { pos, ...o }); } catch (e) {} };
export const fxAt = (ctx, k, pos, o) => { try { ctx.particles?.burst(k, pos, o); } catch (e) {} };

// ---------------------------------------------------------------- per-play state (windables + optional wind allowance)
export function windState(ctx) {
  let s = ctx._carniWind;
  if (!s) s = ctx._carniWind = { all: new Set(), limit: null, left: Infinity, pill: null, told: new Set(), beat: 0 };
  return s;
}
export const windables = (ctx) => windState(ctx).all;
// limited winds: null = unlimited
export function setWindLimit(ctx, n) { const s = windState(ctx); s.limit = n; s.left = n; updatePill(ctx); }
export function addWinds(ctx, n = 1) { const s = windState(ctx); if (s.limit == null) return false; s.left += n; s.limit = Math.max(s.limit, s.left); updatePill(ctx, true); return true; }
function spendWind(ctx) { const s = windState(ctx); if (s.limit == null) return true; if (s.left <= 0) return false; s.left--; updatePill(ctx, true); return true; }
export function tellOnce(ctx, key, text) { const s = windState(ctx); if (s.told.has(key)) return; s.told.add(key); toast(ctx, text); }

// small HUD pill "Winds 3" (only while a Key Keeper's Booth sets an allowance); removed by removePill on dispose
function updatePill(ctx, pulse) {
  const s = windState(ctx); if (s.limit == null) return;
  try {
    if (typeof document === 'undefined') return;
    if (!s.pill) {
      const root = document.getElementById('ui'); if (!root) return;
      const el = document.createElement('div'); el.className = 'carni-wind-pill';
      el.style.cssText = 'position:absolute;top:calc(var(--hz-tc-end, 56px) + 8px);left:50%;translate:-50% 0;padding:6px 14px 6px 10px;border-radius:18px;background:#173a44;color:#fff6e6;font:700 15px/1.2 system-ui,sans-serif;border:3px solid #c9963a;box-shadow:0 3px 0 #8a6424;pointer-events:none;transition:transform .15s;z-index:5';
      root.appendChild(el); s.pill = el;
    }
    const n = Math.max(0, s.left);
    s.pill.innerHTML = `<span style="color:#ffd23a;margin-right:6px">&#10022;</span>Winds left: <b style="color:${n ? '#ffd23a' : '#ff6a6a'}">${n}</b>`;
    if (pulse) { s.pill.style.transform = 'scale(1.18)'; setTimeout(() => { if (s.pill) s.pill.style.transform = ''; }, 150); }
  } catch (e) {}
}
export function removePill(ctx) { const s = ctx?._carniWind; if (!s) return; try { s.pill?.remove(); } catch (e) {} s.pill = null; s.limit = null; s.left = Infinity; }

// ---------------------------------------------------------------- Winder
export class Winder {
  constructor(ent, o = {}) {
    this.ent = ent; this.ctx = ent.ctx; this.per = Math.max(1, o.per ?? 8); this.charge = Math.max(0, (o.start ?? 0)) * this.per;
    this.over = false; this.sprung = 0; this.kick = 0; this.ang = 0; this.holdT = 0.55; this.hitCd = 0; this.disabled = false;
    const obj = ent.object3D; this.keyObj = o.key ?? obj?.getObjectByName('key'); this.pipObj = o.pips ?? obj?.getObjectByName('pips');
    this.pips = this.pipObj?.userData?.pips || []; this._pipState = [];
    this.belt = o.belt || ''; this.label = o.label || 'Wind'; this.onBurst = o.onBurst; this.onWind = o.onWind; this.onStop = o.onStop;
    this.hand = o.hand !== false; this.bonk = o.bonk !== false; this.keyAt = o.keyAt || null; this.spinAxis = o.axis || 'z';
    this.proxy = { pos: new THREE.Vector3(), alive: true, talkRange: o.range ?? 1.9, bubbleY: o.bubbleY ?? 0.8, bubble: '', isWindKey: true, canInteract: () => this.canInteract(), interact: () => { this.holdT = 0.55; this.wind('hand'); } };
    if (this.charge > 0 && o.start >= 3) { this.over = true; this.charge = this.per * 0.75; }
    windables(this.ctx).add(this);
    this._m = null; // materials resolved lazily (needs kit)
  }
  get running() { return this.charge > 0; }
  get rate() { return this.charge > 0 ? (this.over ? 2 : 1) : 0; }
  get lit() { return this.over ? 3 : Math.min(2, Math.ceil(this.charge / this.per - 1e-6)); }
  canInteract() { return this.hand && !this.disabled && !this.ent.inactive && this.sprung <= 0 && this.ent.alive !== false && !this.ent.dead && !this.ent.dying && !this.ent.rider; }
  keyPos(out = _v) {
    if (this.keyObj) { this.keyObj.getWorldPosition(out); return out; }
    const e = this.ent; const k = this.keyAt || [0, 1, -0.6]; const c = Math.cos(e.yaw || 0), s = Math.sin(e.yaw || 0);
    // The interaction hub always compares world positions, even if
    // this winder runs inside its owner's temporary gravity frame.
    const gravity=this.ctx.worldRef?.gravity;
    const origin=e.pos.clone();
    if(gravity?.localVectors?.has(e.pos))origin.applyQuaternion(gravity.inFrame.q);
    out.set(k[0]*c+k[2]*s,k[1],-k[0]*s+k[2]*c);
    if(e.gravityFrame)out.applyQuaternion(e.gravityFrame.q);
    return out.add(origin);
  }
  // src: 'hand' | 'hit' | 'belt' | 'spell' | 'item'. free = does not spend the wind allowance.
  wind(src = 'hand', free = false) {
    const ctx = this.ctx; if (this.disabled || this.sprung > 0) return false;
    if (!free && (src === 'hand' || src === 'hit')) { if (!spendWind(ctx)) { sfxAt(ctx, 'empty', this.keyPos().clone()); toast(ctx, 'Out of winds! Grab a Spare Spring (or ask the Key Keeper)'); return false; } }
    const p = this.keyPos().clone();
    if (this.over) { this.charge = Math.max(this.charge, this.per * 0.5); this.kick = 1; sfxAt(ctx, 'clang', p, { pitch: 1.8 }); return true; }
    const before = this.lit;
    if (before >= 2) {
      this.over = true; this.charge = this.per * 0.75; this.kick = 1.6;
      sfxAt(ctx, 'spring', p, { pitch: 1.7 }); fxAt(ctx, 'sparkle', p, { count: 14, color: C.crimson }); fxAt(ctx, 'ring', p, { size: 1.2, color: C.crimson });
      tellOnce(ctx, 'over', 'OVERWOUND! Double speed... then SPROING!');
    } else {
      this.charge = (before + 1) * this.per; this.kick = 1;
      sfxAt(ctx, 'switch', p, { pitch: 1 + before * 0.25 }); fxAt(ctx, 'sparkle', p, { count: 6 + before * 3, color: C.bulb });
      if (src === 'hand') tellOnce(ctx, 'wind', `Wound up! (${before + 1}/3) A third wind OVERWINDS it`);
    }
    try { this.onWind?.(src, this); } catch (e) { console.error(e); }
    return true;
  }
  // call from the owner's onHit: melee/thrown hits wind the key (blunt = two winds). Returns true if consumed.
  tryHit(hit) {
    if (!hit || this.hitCd > 0 || !this.canInteract()) return false;
    const k = hit.kind; if (!['blunt', 'slash', 'ball', 'pound', 'stomp', 'head', 'shot', 'pierce', 'dive'].includes(k)) return false;
    const pl = this.ctx.player; if (hit.from && hit.from !== pl && hit.from?.owner !== pl && !hit.from?.fromPlayer && !(hit.from?.isProjectile)) { if (hit.from?.isEnemy) return false; }
    this.hitCd = 0.3; const ok = this.wind('hit'); if (ok && (k === 'blunt' || k === 'pound') && !this.over) this.wind('hit', true);
    return ok;
  }
  // belts keep one pip topped up (never overwind)
  beltFeed(dt) { if (this.over || this.sprung > 0 || this.disabled) return; if (this.charge < this.per) { const was = this.charge; this.charge = Math.min(this.per, this.charge + dt * this.per * 2); if (was <= 0) this.kick = 0.6; } }
  spring() {
    const ctx = this.ctx; const p = this.keyPos().clone(); this.sprung = 2.2; this.kick = 3;
    sfxAt(ctx, 'spring', p, { pitch: 0.6 }); sfxAt(ctx, 'explode', p, { pitch: 1.6, volume: 0.6 });
    fxAt(ctx, 'confetti', p, { count: 26 }); fxAt(ctx, 'ring', p, { size: 2.2, color: C.bulb }); fxAt(ctx, 'smoke', p, { count: 6 });
    try { ctx.camera?.shake?.(0.25, 220); } catch (e) {}
    try { this.onBurst?.(this); } catch (e) { console.error(e); }
  }
  step(dt) {
    const ctx = this.ctx; if (this.hitCd > 0) this.hitCd -= dt;
    if (this.belt && sig(ctx, this.belt)) this.beltFeed(dt);
    if (this.sprung > 0) this.sprung -= dt;
    if (this.charge > 0) {
      this.charge -= dt;
      if (this.charge <= 0) { this.charge = 0; if (this.over) { this.over = false; this.spring(); } else { sfxAt(ctx, 'whoosh', this.keyPos().clone(), { pitch: 0.5, volume: 0.5 }); } try { this.onStop?.(this); } catch (e) { console.error(e); } }
    }
    // key spin + pips
    this.kick = Math.max(0, this.kick - dt * 2.5);
    this.ang += dt * (this.rate * 3.5 + this.kick * 10); if (this.sprung > 0) this.ang += Math.sin((ctx.time ?? 0) * 40) * 0.08;
    if (this.keyObj) this.keyObj.rotation[this.spinAxis] = this.ang;
    if (this.pips.length) {
      const kit = ctx.kit; if (!this._m && kit) { const F = K(kit); this._m = { off: F.m('brassDark'), on: F.g('bulb', 1.2), over: F.g('crimson', 1.4) }; }
      if (this._m) { const lit = this.lit; const blink = this.over && Math.floor((ctx.time ?? this.ent.t ?? 0) * 10) % 2; for (let i = 0; i < this.pips.length; i++) { const st = this.over ? (blink ? 'off' : 'over') : i < lit ? 'on' : 'off'; if (this._pipState[i] !== st) { this._pipState[i] = st; this.pips[i].material = this._m[st]; } } }
    }
    // E-press / hold interaction through the shared interactable hub
    if (this.hand && !this.disabled) {
      try {
        const h = npcHub(ctx); if (h !== this._hub) { this._hub?.remove?.(this.proxy); h.add(this.proxy); this._hub = h; }
        this.keyPos(this.proxy.pos);
        const up=_v.set(0,1,0);
        if(this.ent.gravityFrame)up.applyQuaternion(this.ent.gravityFrame.q);
        this.proxy.pos.addScaledVector(up,-.4);h.tick(dt);
        const near = h.near === this.proxy && !h.panel;
        this.proxy.bubble = near ? (this.sprung > 0 ? 'Sprung! (resting)' : `[E] ${this.label} ${this.lit}/3${this.lit >= 2 && !this.over ? ' - next one OVERWINDS' : ''}`) : '';
        if (near && ctx.input?.action?.held) { this.holdT -= dt; if (this.holdT <= 0) { this.holdT = 0.6; this.wind('hand'); } } else this.holdT = 0.55;
        // bare-handed bonk: attack pressed right next to the key
        const pl = ctx.player;
        if (this.bonk && ctx.input?.attack?.pressed && pl && !pl.mounted && this.hitCd <= 0 && this.canInteract() && pl.pos.distanceTo(this.localProxy()) < 1.7) { this.hitCd = 0.35; this.wind('hit'); }
      } catch (e) { /* hub unavailable (headless) */ }
    }
  }
  localProxy() {
    const f=this.ctx.worldRef?.gravity?.inFrame;
    return f?_v.copy(this.proxy.pos).applyQuaternion(f.inv):this.proxy.pos;
  }
  dispose() { try { this._hub?.remove?.(this.proxy); } catch (e) {} this._hub = null; this.proxy.alive = false; try { windables(this.ctx).delete(this); } catch (e) {} }
}
// wind every windable within r of pos (spells / items); returns count
export function windAround(ctx, pos, r, src = 'spell', free = true) {
  let n = 0; for (const w of windables(ctx)) { if (w.disabled || w.ent.alive === false || w.ent.dead) continue; if (w.keyPos().distanceTo(pos) <= r && w.wind(src, free)) n++; } return n;
}
