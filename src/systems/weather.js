// W3-05 Weather Vane. createWeather(ctx, deps) -> ctx.weather
// settings.weather = { kind: 'clear'|'rain'|'snow'|'wind'|'fog'|'storm' (default clear), intensity 0..1 (1),
//   windDir: degrees (60), windSpeed: m/s (kind default), cold: bool (snow drains warmth; campfires warm) }
// ctx.weather: { kind, intensity, wet, snowing, storm, windVec (Vector3 m/s), visibility (0..1), cold, warmth (0..1),
//   set(kind, {intensity, windDir, windSpeed, cold}) for ambient weather, push(kind, opts) -> token / pop(token) for zones and spells, strike(pos) (manual lightning),
//   update(h) }. Events: 'weather' (kind), 'lightning' (pos, target entity | null).
// Gameplay: wind adds external velocity to a gliding player (and a little while airborne in strong wind) and pushes light
//   PhysProps (mass <= 1.5); storm strikes the highest metal part near the player every 6-10 s (lightning rods win), with a
//   0.9 s ground telegraph; anything within 2.4 m takes a shock hit. Visuals: env.setWeather overlay (rain / snow volumes,
//   overcast, fog) + pooled bolt meshes + rain splashes / wind leaves via particles.
import * as THREE from 'three';
import { meterUI } from './tide.js';

export const WEATHER_KINDS = ['clear', 'rain', 'snow', 'wind', 'fog', 'storm'];
const DEF = {
  clear: { rain: 0, snow: 0, fog: 0, overcast: 0, lightning: 0, wind: 1 },
  rain: { rain: 1, snow: 0, fog: 0.15, overcast: 0.55, lightning: 0, wind: 2 },
  snow: { rain: 0, snow: 1, fog: 0.25, overcast: 0.35, lightning: 0, wind: 1.5 },
  wind: { rain: 0, snow: 0, fog: 0, overcast: 0.12, lightning: 0, wind: 8 },
  fog: { rain: 0, snow: 0, fog: 0.85, overcast: 0.2, lightning: 0, wind: 0.5 },
  storm: { rain: 1, snow: 0, fog: 0.25, overcast: 0.92, lightning: 1, wind: 6 },
};
const METAL_RE = /metal|steel|iron|pipe|girder|antenna|tower|pole|lamp_post|street_lamp|rod|mast|pylon|tesla|robot|rail/i;
const fin = (v, d) => (v !== null && v !== '' && Number.isFinite(+v) ? +v : d);
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _a = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

export function createWeather(ctx, deps = {}) {
  const env = deps.env || null, root = ctx.root;
  const S = ctx.settings?.weather && typeof ctx.settings.weather === 'object' ? ctx.settings.weather : {};
  // Ambient changes (including a new day) survive temporary zones and spells.
  // Each layer owns only the fields it changed. Recompose on removal so a
  // blizzard exiting below a fog bank can't leave its wind or cold behind.
  function layer(kind,o) {
    const state = {
      kind: Object.hasOwn(DEF,kind) ? kind : 'clear',
      intensity: Math.max(0,Math.min(1,fin(o.intensity,W._baseI ?? 1))),
    };
    if (o.windDir != null && fin(o.windDir,null) != null) state.windDir = +o.windDir;
    if (o.windSpeed != null) state.windSpeed = fin(o.windSpeed,null);
    if (o.cold != null) state.cold = !!o.cold;
    return state;
  }
  function snapshot() {
    const {kind,intensity,windDir,windSpeed,cold}=W;
    return {kind,intensity,windDir,windSpeed,cold};
  }
  // A switch can own a level-wide change without taking the current forecast
  // away from the calendar. Walk-in zones and short spells still take priority.
  const machines = new Map();
  const unmasked=()=>!machines.size&&!W._stack.length;
  let ambient;
  function refresh(force,instant) {
    const state={...ambient};
    for (const command of machines.values()) Object.assign(state,command);
    for (const entry of W._stack) Object.assign(state,entry.state);
    if (!force && Object.keys(state).every(k=>W[k]===state[k])) return;
    Object.assign(W,state);
    W._apply(state.kind,instant);
  }
  const W = {
    kind: 'clear', intensity: 1, wet: false, snowing: false, storm: false, windVec: new THREE.Vector3(), visibility: 1, cold: !!S.cold, warmth: 1,
    windDir: fin(S.windDir, 60), windSpeed: null, _stack: [], _tok: 0,
    set(kind, o = {}) {
      if (unmasked()) ambient=snapshot();
      Object.assign(ambient,layer(kind,o));
      refresh(unmasked(),o.instant);
      return ambient.kind;
    },
    setMachine(source,kind,o={}) {
      if (unmasked()) ambient=snapshot();
      const prior=machines.delete(source);
      if (kind && kind!=='level') machines.set(source,layer(kind,o));
      else if (!prior) return;
      refresh(false,o.instant);
    },
    _apply(kind,instant) {
      const d = DEF[kind], I = this.intensity;
      const ws = (this.windSpeed ?? d.wind) * (kind === 'clear' ? 1 : 0.4 + 0.6 * I);
      const a = (this.windDir * Math.PI) / 180;
      this.windVec.set(Math.sin(a) * ws, 0, Math.cos(a) * ws);
      this.wet = d.rain * I > 0.2; this.snowing = d.snow * I > 0.2; this.storm = d.lightning > 0 && I > 0.3;
      this.visibility = Math.max(0.15, 1 - d.fog * I * 0.75 - d.overcast * I * 0.15);
      if (this.wet) this._rainedT = 0;
      try { env?.setWeather?.(kind === 'clear' ? null : { rain: d.rain * I, snow: d.snow * I, fog: d.fog * I, overcast: d.overcast * I, lightning: d.lightning * I, wind: [this.windVec.x, this.windVec.z], instant: !!instant }); } catch (e) {}
      this._strikeT = 4 + Math.random() * 3;
      try { ctx.events?.emit('weather', kind); } catch (e) {}
    },
    push(kind, o = {}) {
      if (unmasked()) ambient=snapshot();
      const tok=++this._tok;
      this._stack.push({tok,state:layer(kind,o)});
      refresh(true,o.instant);
      return tok;
    },
    pop(tok) {
      const i=this._stack.findIndex(s=>s.tok===tok);
      if (i<0) return;
      this._stack.splice(i,1);
      refresh(i===this._stack.length);
    },
    get justRained() { return !this.wet && this._rainedT != null && this._rainedT < 40; },
    strike(pos, target = null) { queueStrike(pos.clone ? pos.clone() : _v.set(...pos).clone(), target, 0.6); },
    update(h) { step(h); },
    dispose() { machines.clear(); this._stack.length=0; try { env?.setWeather?.(null); } catch (e) {} for (const b of bolts) { b.parent?.remove(b); } boltMat.dispose(); markMat.dispose(); markGeo.dispose(); meter?.dispose(); },
  };

  // ---- lightning visuals: pooled jagged bolt (12 segments + 6 branch) and a ground telegraph ring
  const segGeo = getSegGeo();
  const boltMat = new THREE.MeshBasicMaterial({ color: 0xe8f4ff, toneMapped: false, transparent: true, opacity: 1, depthWrite: false, fog: false });
  const markGeo = new THREE.RingGeometry(1.6, 2.4, 32).rotateX(-Math.PI / 2);
  const markMat = new THREE.MeshBasicMaterial({ color: 0x9fd8ff, transparent: true, opacity: 0, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
  const mark = new THREE.Mesh(markGeo, markMat); mark.visible = false; mark.renderOrder = 3; root?.add(mark);
  const bolts = [mark];
  const segs = []; for (let i = 0; i < 18; i++) { const m = new THREE.Mesh(segGeo, boltMat); m.visible = false; m.frustumCulled = false; m.renderOrder = 4; root?.add(m); segs.push(m); bolts.push(m); }
  let pending = null, boltT = 0;
  function placeSeg(m, a, b, w) { _a.subVectors(b, a); const len = _a.length(); m.position.copy(a); m.quaternion.setFromUnitVectors(UP, _a.divideScalar(len || 1)); m.scale.set(w, len, w); m.visible = true; }
  function drawBolt(top, bot) {
    let prev = _w.copy(top); const n = 12; const pts = [];
    for (let i = 1; i <= n; i++) { const t = i / n; const p = new THREE.Vector3().lerpVectors(top, bot, t); if (i < n) { p.x += (Math.random() - 0.5) * 3.2 * (1 - t * 0.5); p.z += (Math.random() - 0.5) * 3.2 * (1 - t * 0.5); } placeSeg(segs[i - 1], prev, p, 0.22 - t * 0.08); pts.push(p); prev = p; }
    let bp = pts[3].clone(); const dir = new THREE.Vector3((Math.random() - 0.5) * 2, -1.4, (Math.random() - 0.5) * 2).normalize();
    for (let i = 0; i < 6; i++) { const q = bp.clone().addScaledVector(dir, 2.2); q.x += (Math.random() - 0.5) * 1.4; q.z += (Math.random() - 0.5) * 1.4; placeSeg(segs[12 + i], bp, q, 0.1); bp = q; }
    boltT = 0.32; boltMat.opacity = 1;
  }
  function queueStrike(pos, target, delay = 0.9) {
    pending = { pos, target, t: delay };
    mark.position.copy(pos).y += 0.06; mark.visible = true; markMat.opacity = 0; mark.scale.setScalar(target ? 0.6 : 1);
    try { ctx.audio?.play('zap', { pos, volume: 0.4, pitch: 0.6 }); } catch (e) {}
  }
  function doStrike(s) {
    const p = s.pos; drawBolt(_v.set(p.x + (Math.random() - 0.5) * 6, p.y + 60, p.z + (Math.random() - 0.5) * 6).clone(), p);
    try { env?.flash?.(1); } catch (e) {}
    try { ctx.audio?.play('explode', { pos: p, volume: 0.9, pitch: 0.5 }); ctx.audio?.play('zap', { pos: p, volume: 0.8 }); } catch (e) {}
    ctx.particles?.burst('lightning', p, {}); ctx.particles?.burst('smoke', p, { count: 5 });
    try { ctx.camera?.shake?.(0.35, 250); } catch (e) {}
    const t = s.target;
    if (t && t.alive !== false && typeof t.onLightning === 'function') { try { t.onLightning(ctx, p); } catch (e) { console.error(e); } }
    else {
      const pl = ctx.player;
      if (pl && !pl.dead && pl.pos && Math.hypot(pl.pos.x - p.x, pl.pos.z - p.z) < 2.4 && Math.abs(pl.pos.y - p.y) < 3) { try { pl.hurt?.(1, { from: p.clone(), knockback: true, reason: 'shock' }); } catch (e) {} }
      try { for (const e of ctx.world.entitiesInRadius(p, 2.4)) if (e.isActor && e !== pl && !e.dead) e.onHit?.({ kind: 'shock', element: 'shock', damage: 2, from: p.clone(), dir: _a.subVectors(e.pos, p).setY(0).normalize().clone(), knock: 8 }, ctx); } catch (e) {}
    }
    try { ctx.events?.emit('lightning', p, t || null); } catch (e) {}
  }
  // highest metal thing near the player (lightning rods first)
  let metalList = null, metalT = 0;
  function pickTarget() {
    const pl = ctx.player; if (!pl?.pos) return null;
    if (!metalList || metalT <= 0) {
      metalT = 3; metalList = [];
      for (const e of ctx.entities) {
        if (e.alive === false || !e.pos || e.isActor) continue;
        const d = e.def; if (!d) continue;
        if (e.isLightningRod || d.material === 'metal' || e.part?.props?.material === 'metal' || (Array.isArray(d.tags) && d.tags.includes('metal')) || METAL_RE.test(d.id)) metalList.push(e);
      }
    }
    let best = null, bh = -Infinity;
    for (const e of metalList) {
      if (e.alive === false) continue;
      const dx = e.pos.x - pl.pos.x, dz = e.pos.z - pl.pos.z, d2 = dx * dx + dz * dz;
      if (d2 > (e.isLightningRod ? 90 * 90 : 45 * 45)) continue;
      const top = e.pos.y + (e.strikeHeight ?? ((e.def?.size?.[1] ?? 2) * (e.scale?.y || 1))) + (e.isLightningRod ? 1000 : 0);
      if (top > bh) { bh = top; best = e; }
    }
    if (best) return { pos: best.pos.clone().setY(best.pos.y + (best.strikeHeight ?? (best.def?.size?.[1] ?? 2) * (best.scale?.y || 1))), target: best };
    // nothing metal: a random spot 6-22 m from the player, on the ground
    const a = Math.random() * Math.PI * 2, r = 6 + Math.random() * 16; const x = pl.pos.x + Math.cos(a) * r, z = pl.pos.z + Math.sin(a) * r;
    let y = pl.pos.y; try { const g = ctx.world.groundAt(x, z, pl.pos.y + 20, 60); if (g) y = g.y; else return null; } catch (e) {}
    return { pos: new THREE.Vector3(x, y, z), target: null };
  }

  // ---- ambient particles / warmth
  let splashAcc = 0, leafAcc = 0, coldHurtT = 0, meter = null, warmT = 0;
  function step(h) {
    const pl = ctx.player, d = DEF[W.kind], I = W.intensity;
    if (W._rainedT != null && !W.wet) W._rainedT += h;
    // wind on the player: gliding = full push, airborne in strong wind = a little
    const wl = W.windVec.lengthSq();
    if (pl && !pl.dead && wl > 0.5 && !pl.mounted) {
      const st = pl.state; let k = 0;
      if (st === 'glide') k = 0.9; else if (wl > 16 && !pl.grounded && st !== 'swim') k = 0.22;
      if (k > 0) pl.addExternalVelocity?.(_v.copy(W.windVec).multiplyScalar(k));
    }
    if (metalT > 0) metalT -= h;
    // light props drift with the wind
    if (wl > 4) {
      W._propT = (W._propT ?? 0) - h;
      if (W._propT <= 0) { W._propT = 1; W._props = ctx.entities.filter((e) => e.isProp && e.alive !== false && (e.mass ?? 1) <= 1.5 && e.body); }
      if (W._props) for (const e of W._props) {
        if (e.alive === false || e.carriedBy || e._act === 2) continue;
        const k = (0.35 / Math.max(0.2, e.mass ?? 1)) * h * (e.body.grounded ? 0.35 : 1);
        e.body.vel.x += W.windVec.x * k; e.body.vel.z += W.windVec.z * k;
        if (e.asleep) e.wake?.();
      }
    }
    // storm strikes
    if (W.storm) {
      W._strikeT -= h;
      if (W._strikeT <= 0 && !pending) { W._strikeT = 6 + Math.random() * 4; const t = pickTarget(); if (t) queueStrike(t.pos, t.target, t.target ? 0.7 : 0.9); }
    }
    if (pending) {
      pending.t -= h; const k = 1 - Math.max(0, pending.t) / 0.9;
      markMat.opacity = 0.25 + 0.55 * k * (0.6 + 0.4 * Math.sin(ctx.time * 40)); mark.rotation.y += h * 3;
      if (pending.t <= 0) { const s = pending; pending = null; mark.visible = false; doStrike(s); }
    }
    if (boltT > 0) { boltT -= h; boltMat.opacity = boltT > 0.18 ? 1 : boltT > 0.1 ? 0.25 : Math.max(0, boltT / 0.1); if (boltT <= 0) for (const m of segs) m.visible = false; }
    // rain splashes / wind leaves around the player
    if (pl?.pos && ctx.particles) {
      const rain = d.rain * I;
      if (rain > 0.1) {
        splashAcc += h * 26 * rain;
        while (splashAcc >= 1) {
          splashAcc -= 1; const a = Math.random() * 6.283, r = 1.5 + Math.random() * 12; const x = pl.pos.x + Math.cos(a) * r, z = pl.pos.z + Math.sin(a) * r;
          try { const g = ctx.world.groundAt(x, z, pl.pos.y + 8, 16); if (g && !g.collider?.flags?.water) { const tl = ctx.tide?.active ? ctx.tide.level : -Infinity; ctx.particles.burst('raindrop', _v.set(x, Math.max(g.y, tl) + 0.03, z), {}); } } catch (e) {}
        }
      }
      if (wl > 20) { leafAcc += h * 3 * I; while (leafAcc >= 1) { leafAcc -= 1; const len = Math.sqrt(wl); const ux = W.windVec.x / len, uz = W.windVec.z / len; const side = (Math.random() - 0.5) * 24; ctx.particles.burst('wind', _v.set(pl.pos.x - ux * 14 - uz * side, pl.pos.y + 0.5 + Math.random() * 4, pl.pos.z - uz * 14 + ux * side), { dir: [W.windVec.x, 0, W.windVec.z], count: 2 }); } }
    }
    // cold: snow drains warmth when the level says it's freezing; heat sources (e.heatRadius) refill it
    if (W.cold && W.snowing && pl && !pl.dead) {
      warmT -= h; if (warmT <= 0) { warmT = 0.25; W._warm = false; for (const e of ctx.world.entitiesInRadius(pl.pos, 8, (x) => x.heatRadius > 0)) { if (Math.hypot(e.pos.x - pl.pos.x, e.pos.z - pl.pos.z) <= e.heatRadius) { W._warm = true; break; } } }
      W.warmth = Math.max(0, Math.min(1, W.warmth + (W._warm ? h * 0.35 : -h / 45)));
      if (W.warmth <= 0) { coldHurtT -= h; if (coldHurtT <= 0) { coldHurtT = 6; try { pl.hurt?.(1, { from: pl.pos.clone(), knockback: false, reason: 'cold' }); ctx.game?.toast?.('Brrr! Warm up at a campfire'); } catch (e) {} } }
      else coldHurtT = 1.5;
    } else if (W.warmth < 1) W.warmth = Math.min(1, W.warmth + h * 0.5);
    if (W.cold || meter) { if (!meter) meter = meterUI(ctx, 'warmth', '#ff9a4a', 'WARM'); meter?.set(W.warmth, W.warmth < 0.999 && W.snowing); }
  }
  W.levelKind = Object.hasOwn(DEF,S.kind) ? S.kind : 'clear'; W.levelIntensity = fin(S.intensity, 1);
  W.set(W.levelKind, { intensity: W.levelIntensity, windSpeed: S.windSpeed, instant: true });
  W._baseI = null;
  return W;
}

let _segGeo = null;
function getSegGeo() { if (_segGeo) return _segGeo; _segGeo = new THREE.CylinderGeometry(0.5, 0.5, 1, 5, 1, true); _segGeo.translate(0, 0.5, 0); _segGeo.userData.shared = true; return _segGeo; }
