// W6-07 Stable and bonding. Runtime system attached by the first stable part that spawns (ensureStable(ctx)).
// Persistence: the game's save (game/gameStore.js); a level played on its own: localStorage 'toybox.stable.v1' = {v:1, mounts:[{id, label, bond 0..3 (float), secs, treats, saddle, tint}], held:{saddle, tint}, bests:{}}
//   (max 3 mounts, keyed by mount def id: every instance of that def shares the bond).
// Bond: +1 per RIDE_SECS seconds ridden while moving, +TREAT_BOND per treat (any PhysProp with rec.treat or rec.mountTreat that comes
//   to rest within 2.4 m of a tamed mount), +0.25 for finishing a mount race. A mount you ride is remembered automatically while a
//   slot is free; riding into a stable_stall stables it (replacing the weakest bond when full) and refills its stamina.
// Perks (multipliers set on the mount instance, m.perks = {stamina, run, airJumps}; m.rec is replaced by a per-instance copy so the
//   shared defineMount record is never mutated): bond 1 stamina x1.3 (and regen), bond 2 + run x1.15, bond 3 + one extra air jump.
// Cosmetics: saddles (extra mesh on the mount's body rig) and colour tints (per-mount material CLONES, originals restored on removal,
//   clones disposed) from pickup parts; saved per stabled mount and re-applied whenever that mount spawns.
// Whistle tool (gear_stable_whistle): respawns your top-bond mount beside you, 20 s cooldown.
// Mount race: stable_race_gate (start/finish, props.laps) + stable_race_post (props.index, ridden past in order) -> timer, best time.
// HUD: src/ui/hud/stable.js (self-mounting overlay) driven from frameUpdate.
import * as THREE from 'three';
import { stableUI } from '../ui/hud/stable.js';
import { gameStore } from '../game/gameStore.js';

export const STORE_KEY = 'toybox.stable.v1';
export const MAX_MOUNTS = 3;
export const RIDE_SECS = 40;
export const TREAT_BOND = 0.35;
export const WHISTLE_CD = 20;
export const PERKS = [
  { stamina: 1, run: 1, airJumps: 0 },
  { stamina: 1.3, run: 1, airJumps: 0 },
  { stamina: 1.3, run: 1.15, airJumps: 0 },
  { stamina: 1.3, run: 1.15, airJumps: 1 },
];
export const PERK_TEXT = ['', 'stamina x1.3', 'run speed x1.15', 'extra air jump'];
// saddle styles: seat colour, blanket colour, trim colour, optional glow studs
export const SADDLES = {
  royal: { label: 'Royal Saddle', seat: 0x9a1f2e, blanket: 0x5a1a8a, trim: 0xf2c440, stud: 0xffe27a },
  meadow: { label: 'Meadow Saddle', seat: 0x7a4a24, blanket: 0x4fae4a, trim: 0xf6e6b0, stud: null, leaf: 0x8fdc5a },
  starlit: { label: 'Starlit Saddle', seat: 0x1e2a5a, blanket: 0x2f5ad8, trim: 0x9fd8ff, stud: 0x9ff2ff },
  ember: { label: 'Ember Saddle', seat: 0x2a1a14, blanket: 0xd8461e, trim: 0xffa23a, stud: 0xffc04a },
  candy: { label: 'Candy Saddle', seat: 0xff7ab8, blanket: 0xfff0f6, trim: 0x7ad8ff, stud: 0xff4d9a },
};
export const TINTS = {
  snow: { label: 'Snowcoat', color: 0xf2efe6 },
  midnight: { label: 'Midnight', color: 0x2e3558 },
  sunset: { label: 'Sunset', color: 0xff6a5a },
  mint: { label: 'Mint', color: 0x6fdcb0 },
  berry: { label: 'Berry', color: 0xb8407e },
  gold: { label: 'Gilded', color: 0xe6b62e },
  natural: { label: 'Natural (wash off)', color: null },
};

// ------------------------------------------------------------------ persistence
const blank = () => ({ v: 1, mounts: [], held: { saddle: null, tint: null }, bests: {} });
export function loadStable() { try { return tidy(JSON.parse(globalThis.localStorage?.getItem(STORE_KEY) || 'null')); } catch (e) { return blank(); } }
function tidy(d) {
  try {
    if (!d || typeof d !== 'object') return blank();
    const out = blank();
    if (Array.isArray(d.mounts)) for (const m of d.mounts.slice(0, MAX_MOUNTS)) if (m && typeof m.id === 'string') out.mounts.push({ id: m.id, label: String(m.label || m.id), bond: Math.max(0, Math.min(3, +m.bond || 0)), secs: +m.secs || 0, treats: m.treats | 0, saddle: SADDLES[m.saddle] ? m.saddle : null, tint: TINTS[m.tint] ? m.tint : null });
    if (d.held) { out.held.saddle = SADDLES[d.held.saddle] ? d.held.saddle : null; out.held.tint = TINTS[d.held.tint] ? d.held.tint : null; }
    if (d.bests && typeof d.bests === 'object') for (const k in d.bests) if (Number.isFinite(+d.bests[k])) out.bests[k] = +d.bests[k];
    return out;
  } catch (e) { return blank(); }
}
export function saveStable(data) { try { globalThis.localStorage?.setItem(STORE_KEY, JSON.stringify(data)); } catch (e) {} }

// ------------------------------------------------------------------ helpers
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _hsl = { h: 0, s: 0, l: 0 }, _thsl = { h: 0, s: 0, l: 0 };
const toast = (ctx, t) => { try { ctx.game?.toast?.(t); } catch (e) {} };
const sfx = (ctx, n, pos, o) => { try { ctx.audio?.play(n, { pos, ...(o || {}) }); } catch (e) {} };
const fx = (ctx, k, pos, o) => { try { ctx.particles?.burst(k, pos, o || {}); } catch (e) {} };
const isMount = (e) => !!(e && e.isMount && e.rec && e.alive !== false && !e._removed);
const hearts = (b) => '♥'.repeat(Math.floor(b)) + '♡'.repeat(3 - Math.floor(b));
export const bondLevel = (b) => Math.max(0, Math.min(3, Math.floor((+b || 0) + 1e-6)));

// saddle mesh (local, seat centred at origin, +Z forward); w = mount body width scale
export function buildSaddle(kit, key, w = 1) {
  const s = SADDLES[key] || SADDLES.royal;
  const g = kit.group(); g.name = 'stableSaddle';
  const bl = kit.roundedBox(0.95 * w, 0.06, 0.8 * w, 0.03, s.blanket); bl.position.y = -0.02; g.add(bl);
  for (const sx of [-1, 1]) { const flap = kit.roundedBox(0.06, 0.38 * w, 0.72 * w, 0.03, s.blanket); flap.position.set(sx * 0.47 * w, -0.36 * w, 0); g.add(flap); const tr = kit.box(0.07, 0.05, 0.74 * w, s.trim); tr.position.set(sx * 0.47 * w, -0.38 * w, 0); g.add(tr); }
  const seat = kit.roundedBox(0.55 * w, 0.1, 0.52 * w, 0.05, s.seat); seat.position.y = 0.03; g.add(seat);
  const pommel = kit.roundedBox(0.3 * w, 0.16, 0.12, 0.05, s.seat); pommel.position.set(0, 0.08, 0.26 * w); g.add(pommel);
  const cantle = kit.roundedBox(0.46 * w, 0.18, 0.1, 0.05, s.seat); cantle.position.set(0, 0.08, -0.26 * w); g.add(cantle);
  const band = kit.box(0.56 * w, 0.03, 0.05, s.trim); band.position.set(0, 0.13, -0.26 * w); g.add(band);
  if (s.stud) for (const sx of [-1, 1]) for (const z of [-0.25, 0.25]) { const st = kit.sphere(0.045, kit.glow(s.stud)); st.position.set(sx * 0.47 * w, -0.2 * w, z * w); st.castShadow = false; g.add(st); }
  if (s.leaf) for (const sx of [-1, 1]) { const lf = kit.blob(0.09, s.leaf, undefined, 1, 0.4, 1.6); lf.position.set(sx * 0.3 * w, 0.02, -0.32 * w); lf.rotation.y = sx * 0.5; g.add(lf); }
  for (const sx of [-1, 1]) { const stir = kit.torus(0.07, 0.022, s.trim); stir.position.set(sx * 0.52 * w, -0.62 * w, 0.05); stir.rotation.y = Math.PI / 2; g.add(stir); }
  return g;
}

// ------------------------------------------------------------------ the system
export function ensureStable(ctx) {
  if (!ctx) return null;
  // ctx.combat is rebuilt on every World restart: a stale system (from before the restart) is replaced
  if (ctx.stable && ctx.stable._gen === ctx.combat && !ctx.stable.disposed) { try { ctx.registerSystem?.(ctx.stable, { phase: 'post', name: 'stable', pausable: true }); } catch (e) {} return ctx.stable; }
  try { ctx.stable?.dispose?.(); } catch (e) {}
  const S = createStable(ctx);
  ctx.stable = S;
  try { ctx.registerSystem?.(S, { phase: 'post', name: 'stable', pausable: true }); } catch (e) {}
  return S;
}

export function createStable(ctx) {
  const store = gameStore(ctx, 'stable', tidy, loadStable, saveStable), data = store.data;
  const field = new Set(); // live mount entities
  const offs = [];
  const ui = stableUI();
  let riding = null, rideSaveT = 0, treatT = 0, whistleCd = 0, summoned = null, nearStall = 0, flashT = 0, flashText = '';
  const race = { on: false, t: 0, lap: 0, laps: 2, next: 0, gate: null, posts: [], best: null, lastSide: 0, key: '', done: 0, doneT: 0, msg: '' };
  const stalls = new Set(), gates = new Set(), posts = new Set();

  const recOf = (id) => data.mounts.find((m) => m.id === id) || null;
  const defId = (m) => m.part?.type || m.rec?.id;
  const save = () => store.save();
  const flash = (t) => { flashText = t; flashT = 2.6; };

  function applyPerks(m) {
    if (!isMount(m)) return;
    const base = (m._stBase ||= { rec: m.rec, maxStamina: m.maxStamina });
    const r = recOf(defId(m)); const bond = r ? r.bond : 0; const lvl = bondLevel(bond); const pk = PERKS[lvl];
    m.stableBond = bond; m.perks = { stamina: pk.stamina, run: pk.run, airJumps: pk.airJumps };
    if (m._stLvl === lvl) return; m._stLvl = lvl;
    const b = base.rec;
    m.rec = lvl === 0 ? b : { ...b, gait: { ...b.gait, run: b.gait.run * pk.run, walk: b.gait.walk * (1 + (pk.run - 1) * 0.5) }, jump: { ...b.jump, airJumps: (b.jump.airJumps | 0) + pk.airJumps }, staminaRegen: (b.staminaRegen ?? 22) * pk.stamina };
    const full = m.stamina >= m.maxStamina - 0.01;
    m.maxStamina = base.maxStamina * pk.stamina; if (full) m.stamina = m.maxStamina;
  }
  // ---- cosmetics
  function clearTint(m) {
    if (!m._stTint) return;
    for (const [mesh, orig] of m._stTint.meshes) mesh.material = orig;
    for (const c of m._stTint.clones.values()) { try { c.dispose(); } catch (e) {} }
    m._stTint = null;
  }
  function applyTint(m, key) {
    clearTint(m);
    const t = TINTS[key]; if (!t || t.color == null) return;
    const tc = new THREE.Color(t.color); tc.getHSL(_thsl);
    const clones = new Map(), meshes = [];
    m.object3D.traverse((o) => {
      if (!o.isMesh || !o.material || Array.isArray(o.material) || o.name === 'tongueFx') return;
      for (let p = o; p && p !== m.object3D; p = p.parent) if (p.name === 'stableSaddle' || p.name === 'stableBadge') return;
      const mat = o.material; if (mat.isMeshBasicMaterial || !mat.color) return;
      mat.color.getHSL(_hsl); if (_hsl.l < 0.1 || _hsl.l > 0.9) return; // eyes / pupils / highlights
      let c = clones.get(mat);
      if (!c) {
        c = mat.clone(); c.color.setHSL(_thsl.h, _hsl.s * 0.15 + _thsl.s * 0.85, Math.min(0.88, _hsl.l * 0.35 + _thsl.l * 0.65));
        clones.set(mat, c);
      }
      meshes.push([o, mat]); o.material = c;
    });
    m._stTint = { key, clones, meshes };
  }
  function applySaddle(m, key) {
    if (m._stSaddle) { m._stSaddle.parent?.remove(m._stSaddle); m._stSaddle.traverse((o) => { if (o.isMesh) o.geometry?.dispose?.(); }); m._stSaddle = null; }
    if (!SADDLES[key] || !ctx.kit) return;
    const o3 = m.object3D; o3.updateMatrixWorld(true);
    const host = m.rig?.body || o3;
    const seat = m.seatOffset || [0, m.body.height * 0.75, 0];
    const w = Math.max(0.55, Math.min(1.8, (m.rec?.radius ?? 0.7) * 1.05));
    const sad = buildSaddle(ctx.kit, key, w);
    _v.set(seat[0], seat[1] - 0.12, seat[2]); o3.localToWorld(_v); host.worldToLocal(_v);
    sad.position.copy(_v);
    // undo any world scale on the host so the saddle keeps its size
    host.getWorldScale(_v2); const ws = o3.getWorldScale(new THREE.Vector3());
    sad.scale.set(ws.x / (_v2.x || 1), ws.y / (_v2.y || 1), ws.z / (_v2.z || 1));
    host.add(sad); m._stSaddle = sad;
  }
  function applyCosmetics(m, r) {
    if (!r || !isMount(m)) return;
    if ((m._stSaddleKey || null) !== (r.saddle || null)) { m._stSaddleKey = r.saddle || null; try { applySaddle(m, r.saddle); } catch (e) { console.error('[stable saddle]', e); } }
    if ((m._stTint?.key || null) !== (r.tint || null)) { try { applyTint(m, r.tint); } catch (e) { console.error('[stable tint]', e); } }
  }
  function refreshDef(id) { for (const m of field) if (defId(m) === id) { applyPerks(m); applyCosmetics(m, recOf(id)); } }

  // ---- roster
  function remember(m, viaStall = false) {
    const id = defId(m); let r = recOf(id);
    if (r) return r;
    if (data.mounts.length >= MAX_MOUNTS) {
      if (!viaStall) return null;
      let wi = 0; data.mounts.forEach((x, i) => { if (x.bond < data.mounts[wi].bond) wi = i; });
      const gone = data.mounts.splice(wi, 1)[0];
      toast(ctx, `${gone.label} trots off to the pasture; ${m.rec.label} moves in!`);
      refreshDef(gone.id);
    } else toast(ctx, `${m.rec.label} joins your stable! (${data.mounts.length + 1}/${MAX_MOUNTS})`);
    r = { id, label: m.rec.label, bond: 0, secs: 0, treats: 0, saddle: null, tint: null };
    data.mounts.push(r); save();
    fx(ctx, 'confetti', m.pos.clone().setY(m.pos.y + m.body.height), { count: 16 });
    return r;
  }
  function addBond(m, r, amt, why) {
    const before = bondLevel(r.bond);
    r.bond = Math.min(3, r.bond + amt);
    const after = bondLevel(r.bond);
    if (after > before) {
      const p = m.pos.clone().setY(m.pos.y + m.body.height + 0.4);
      fx(ctx, 'sparkle', p, { count: 22, color: 0xff6b9a }); fx(ctx, 'confetti', p, { count: 18 });
      sfx(ctx, 'unlock', m.pos); sfx(ctx, 'neigh', m.pos, { pitch: 1.25 });
      toast(ctx, `Bond ${after} with ${r.label}! ${hearts(r.bond)}  New perk: ${PERK_TEXT[after]}`);
      flash(`Bond ${after}: ${PERK_TEXT[after]}`);
      try { ctx.events?.emit('stableBond', { id: r.id, bond: after, why, entity: m }); } catch (e) {}
      refreshDef(r.id); save();
    }
  }
  function equipCosmetic(kind, key) {
    const m = riding;
    const label = kind === 'saddle' ? SADDLES[key]?.label : TINTS[key]?.label;
    if (m) {
      const r = remember(m);
      if (r) { r[kind] = key === 'natural' ? null : key; save(); refreshDef(r.id); }
      else { // not stabled (stable full): dress this instance only
        const tmp = { saddle: kind === 'saddle' ? key : m._stSaddleKey, tint: kind === 'tint' ? (key === 'natural' ? null : key) : m._stTint?.key };
        applyCosmetics(m, tmp);
      }
      toast(ctx, `${m.rec.label}: ${label}!`); fx(ctx, 'sparkle', m.pos.clone().setY(m.pos.y + m.body.height), { count: 18 });
      return true;
    }
    data.held[kind] = key; save();
    toast(ctx, `${label} stowed: ride a mount to fit it`);
    return false;
  }
  function onRideStart(m) {
    const r = remember(m);
    applyPerks(m);
    let fitted = false;
    for (const k of ['saddle', 'tint']) if (data.held[k]) { const key = data.held[k]; data.held[k] = null; fitted = true; if (r) r[k] = key === 'natural' ? null : key; else applyCosmetics(m, { saddle: k === 'saddle' ? key : m._stSaddleKey, tint: k === 'tint' ? key : m._stTint?.key }); }
    if (fitted) { save(); if (r) refreshDef(r.id); toast(ctx, `Fitted your stowed gear on ${m.rec.label}!`); }
    else if (r && r.bond >= 1) flash(`${r.label} ${hearts(r.bond)}`);
  }

  // ---- whistle
  function whistle(player) {
    const p = player || ctx.player; if (!p) return false;
    if (whistleCd > 0) { toast(ctx, `Whistle ready in ${Math.ceil(whistleCd)} s`); sfx(ctx, 'empty', p.pos); return false; }
    if (p.mounted) { toast(ctx, 'Already riding!'); return false; }
    if (!data.mounts.length) { toast(ctx, 'Your stable is empty: ride a mount first'); return false; }
    const top = data.mounts.reduce((a, b) => (b.bond > a.bond ? b : a));
    if (summoned && summoned.alive !== false && !summoned.ridden) { fx(ctx, 'poof', summoned.pos.clone(), { count: 10 }); try { ctx.despawn(summoned); } catch (e) {} }
    const yaw = p.yaw ?? 0, side = 2.6;
    const x = p.pos.x + Math.cos(yaw) * side, z = p.pos.z - Math.sin(yaw) * side;
    let m = null;
    try { m = ctx.spawn(top.id, { pos: [x, p.pos.y + 0.6, z], yawRad: yaw, props: {} }); } catch (e) { console.error('[stable whistle]', e); }
    if (!m) { toast(ctx, `${top.label} can't come here`); return false; }
    summoned = m; whistleCd = WHISTLE_CD;
    try { ctx.lastMount = m; } catch (e) {}
    if (isMount(m)) { track(m); }
    sfx(ctx, 'whistle', p.pos); sfx(ctx, 'neigh', m.pos, { pitch: 1.1 });
    fx(ctx, 'poof', m.pos.clone().setY(m.pos.y + 0.5), { count: 14 }); fx(ctx, 'sparkle', m.pos.clone().setY(m.pos.y + 1.2), { count: 14, color: 0xff8ab8 });
    toast(ctx, `${top.label} answers your whistle! ${hearts(top.bond)}`);
    return true;
  }
  // ---- tracking
  function track(m) {
    if (!isMount(m) || field.has(m)) return;
    field.add(m);
    const r = recOf(defId(m));
    applyPerks(m);
    if (r) applyCosmetics(m, r);
  }
  function untrack(m) {
    if (!field.has(m)) return;
    field.delete(m);
    try { clearTint(m); } catch (e) {}
    if (riding === m) riding = null;
    if (summoned === m) summoned = null;
  }
  offs.push(ctx.events?.on?.('entitySpawned', (e) => { if (isMount(e)) track(e); }));
  offs.push(ctx.events?.on?.('entityRemoved', (e) => { if (e?.isMount) untrack(e); }));
  for (const e of ctx.entities || []) if (isMount(e)) track(e);

  // ---- treats
  function treats() {
    if (!field.size) return;
    for (const t of ctx.entities || []) {
      if (!t.isProp || !(t.rec?.treat || t.rec?.mountTreat) || t.alive === false || t._eaten || t.carriedBy) continue;
      const v = t.body?.vel; if (v && Math.hypot(v.x, v.y, v.z) > 7) continue;
      let best = null, bd = 2.4 * 2.4;
      for (const m of field) {
        if (!m.tamed) continue;
        const dx = m.pos.x - t.pos.x, dz = m.pos.z - t.pos.z, dy = t.pos.y - m.pos.y;
        if (dy < -1 || dy > m.body.height + 1.2) continue;
        const d = dx * dx + dz * dz; if (d < bd) { bd = d; best = m; }
      }
      if (!best) continue;
      t._eaten = true;
      const mouth = best.pos.clone().setY(best.pos.y + best.body.height * 0.8);
      try { t.destroy ? t.destroy() : ctx.despawn(t); } catch (e) { try { ctx.despawn(t); } catch (e2) {} }
      fx(ctx, 'sparkle', mouth, { count: 12, color: 0xff6b9a }); sfx(ctx, 'coin', mouth, { pitch: 1.6, volume: 0.6 }); sfx(ctx, 'neigh', best.pos, { pitch: 1.3, volume: 0.6 });
      try { best.poke?.(0.4); best._snapT = 0.25; } catch (e) {}
      const r = remember(best);
      if (r) { r.treats++; const amt = t.rec.mountTreat ? (t.rec.bondGain ?? 0.5) : TREAT_BOND; addBond(best, r, amt, 'treat'); save(); flash(`${r.label} loved that! ${hearts(r.bond)}`); }
      else toast(ctx, `${best.rec.label} munches happily (stable full)`);
    }
  }

  // ---- race
  function raceKey() { const g = race.gate; return 'race:' + (ctx.worldRef?.level?.name || 'level') + ':' + (g?.part?.id || 'g'); }
  function raceStart(gate) {
    race.on = true; race.t = 0; race.lap = 1; race.laps = Math.max(1, Math.min(9, +(gate.part?.props?.laps ?? 2) | 0)); race.gate = gate;
    race.posts = [...posts].filter((p) => p.alive !== false).sort((a, b) => (a.index - b.index)); race.next = 0; race.key = raceKey(); race.best = data.bests[race.key] ?? null;
    for (const p of race.posts) p.lit = false; if (race.posts[0]) race.posts[0].lit = true;
    sfx(ctx, 'whistle', gate.pos); sfx(ctx, 'gallop', gate.pos);
    toast(ctx, race.posts.length ? `Race on! Ride past ${race.posts.length} flag posts, ${race.laps} lap${race.laps > 1 ? 's' : ''}` : `Race on! ${race.laps} lap${race.laps > 1 ? 's' : ''}`);
  }
  function raceEnd(ok) {
    for (const p of race.posts) p.lit = false;
    if (ok) {
      const t = race.t, best = data.bests[race.key];
      const nb = !(best > 0) || t < best; if (nb) data.bests[race.key] = t;
      race.done = t; race.doneT = 5; race.msg = nb ? 'NEW BEST!' : `Best ${best.toFixed(2)} s`;
      const m = riding; const r = m && recOf(defId(m)); if (r) addBond(m, r, 0.25, 'race');
      save(); sfx(ctx, 'cheer', race.gate?.pos); fx(ctx, 'confetti', (ctx.player?.pos || new THREE.Vector3()).clone().setY((ctx.player?.pos?.y ?? 0) + 2), { count: 40 });
      toast(ctx, `Finished in ${t.toFixed(2)} s${nb ? ' - new best!' : ''}`);
      try { ctx.events?.emit('stableRace', { time: t, best: nb }); ctx.objectives?.report?.('race', { tag: 'stable' }); } catch (e) {}
    }
    race.on = false; race.gate = null;
  }
  function raceStep(dt) {
    const p = ctx.player; if (!p) return;
    if (race.doneT > 0) race.doneT -= dt;
    // gate crossing (local z sign change within the gate width)
    for (const g of gates) {
      if (g.alive === false) continue;
      const l = g.localOf(p.pos); const side = l.z >= 0 ? 1 : -1;
      const inside = Math.abs(l.x) <= g.width * 0.5 && l.y > -1 && l.y < 5;
      const crossed = g._side && side !== g._side && inside && Math.abs(l.z) < 3;
      g._side = side;
      if (!crossed) continue;
      if (!riding) { if ((g._hintT ?? -9) < (ctx.time ?? 0) - 3) { g._hintT = ctx.time ?? 0; toast(ctx, 'Mount races need a mount: hop on one!'); } continue; }
      if (!race.on) { if (side === 1) raceStart(g); continue; }
      if (race.gate !== g || side !== 1) continue;
      if (race.next < race.posts.length) { toast(ctx, `Missed flag post ${race.next + 1}!`); sfx(ctx, 'empty', g.pos); continue; }
      if (race.lap >= race.laps) raceEnd(true);
      else { race.lap++; race.next = 0; for (const q of race.posts) q.lit = false; if (race.posts[0]) race.posts[0].lit = true; sfx(ctx, 'checkpoint', g.pos); toast(ctx, race.lap === race.laps ? 'Final lap!' : `Lap ${race.lap}`); }
    }
    if (!race.on) return;
    race.t += dt;
    if (!riding) { toast(ctx, 'You left your mount: race cancelled'); raceEnd(false); return; }
    const nx = race.posts[race.next];
    if (nx) {
      if (nx.alive === false) { race.next++; return; }
      const dx = p.pos.x - nx.pos.x, dz = p.pos.z - nx.pos.z;
      if (dx * dx + dz * dz < nx.radius * nx.radius) {
        nx.lit = false; nx.pulse = 1; race.next++; if (race.posts[race.next]) race.posts[race.next].lit = true;
        sfx(ctx, 'checkpoint', nx.pos, { pitch: 1.2 }); fx(ctx, 'sparkle', nx.pos.clone().setY(nx.pos.y + 2.4), { count: 12, color: 0xffd23f });
      }
    }
  }

  const S = {
    name: 'stable', _gen: ctx.combat, disposed: false, data,
    get riding() { return riding; },
    get whistleCd() { return whistleCd; },
    get race() { return race; },
    recOf, remember, addBond, applyPerks, applyCosmetics, equipCosmetic, whistle, track,
    addStall(s) { stalls.add(s); }, removeStall(s) { stalls.delete(s); },
    addGate(g) { gates.add(g); }, removeGate(g) { gates.delete(g); },
    addPost(p) { posts.add(p); }, removePost(p) { posts.delete(p); },
    stallNear(s) { nearStall = 0.25; },
    stallVisit(m) {
      if (!isMount(m) || !m.tamed) { if (m && !m.tamed) toast(ctx, 'Tame it first: hold on until it calms down'); return; }
      const r = remember(m, true);
      m.stamina = m.maxStamina; m.exhausted = false;
      sfx(ctx, 'heal', m.pos); fx(ctx, 'sparkle', m.pos.clone().setY(m.pos.y + m.body.height), { count: 16, color: 0x9ff27a });
      if (r) toast(ctx, `${r.label} rests in the stall: stamina full  ${hearts(r.bond)}`);
    },
    hudState() {
      const m = riding, r = m ? recOf(defId(m)) : null;
      return {
        riding: m ? { label: m.rec?.label || 'Mount', stabled: !!r, bond: r ? r.bond : 0, perks: m.perks || PERKS[0], saddle: r?.saddle || m._stSaddleKey || null, tint: r?.tint || m._stTint?.key || null } : null,
        roster: nearStall > 0 ? data.mounts.map((x) => ({ label: x.label, bond: x.bond, saddle: x.saddle, tint: x.tint, treats: x.treats, secs: x.secs })) : null,
        held: data.held, whistleCd, hasWhistle: !!ctx.equipment?.has?.('stable_whistle'),
        race: race.on ? { t: race.t, lap: race.lap, laps: race.laps, next: race.next, posts: race.posts.length, best: race.best } : race.doneT > 0 ? { done: race.done, msg: race.msg } : null,
        flash: flashT > 0 ? flashText : null,
      };
    },
    update(dt) {
      if (this.disposed) return;
      if (whistleCd > 0) whistleCd = Math.max(0, whistleCd - dt);
      if (nearStall > 0) nearStall -= dt;
      if (flashT > 0) flashT -= dt;
      const p = ctx.player;
      const m = p && isMount(p.mounted) ? p.mounted : null;
      if (m && !field.has(m)) track(m);
      if (m !== riding) { riding = m; if (m && m.tamed) onRideStart(m); else if (m) m._stPendingRide = true; }
      if (m && m._stPendingRide && m.tamed) { m._stPendingRide = false; onRideStart(m); }
      if (m && m.tamed) {
        const r = recOf(defId(m));
        if (r) {
          const sp = Math.hypot(m.body.vel.x, m.body.vel.z);
          if (sp > 1) { r.secs += dt; addBond(m, r, dt / RIDE_SECS, 'ride'); m.stableBond = r.bond; }
          if ((rideSaveT += dt) > 5) { rideSaveT = 0; save(); }
        }
      }
      if ((treatT -= dt) <= 0) { treatT = 0.2; treats(); }
      if (gates.size) raceStep(dt);
    },
    frameUpdate() { if (!this.disposed) { try { ui.update(S.hudState()); } catch (e) {} } },
    dispose() {
      if (this.disposed) return; this.disposed = true;
      save();
      for (const off of offs) { try { off?.(); } catch (e) {} }
      for (const m of field) { try { clearTint(m); } catch (e) {} }
      field.clear(); stalls.clear(); gates.clear(); posts.clear();
      try { ui.hide(); } catch (e) {}
      try { ctx.worldRef?.unregisterSystem?.(S); } catch (e) {}
    },
  };
  ctx.rewind?.add({ name: 'stable', roots: [field, race, stalls, gates, posts], get: () => [riding, rideSaveT, treatT, whistleCd, summoned, nearStall, flashT, flashText], set: (v) => { [riding, rideSaveT, treatT, whistleCd, summoned, nearStall, flashT, flashText] = v; } }); // checkpoint rewind (play/rewind.js)
  return S;
}
