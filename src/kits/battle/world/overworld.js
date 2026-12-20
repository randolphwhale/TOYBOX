// W3-05 battle world: the overworld side of pet battles. attachOverworld(ctx, B) adds controllers the bt_ parts use:
//   B.zoneController(zoneEntity)     encounter zones (docs/design/battle.md 15): roaming pets you can see and dodge (touch one to
//                                    battle; timid ones flee, bold ones chase), rustling grass spots, or hidden rolls per 8 m walked;
//                                    weighted tables with level ranges; shimmer odds; befriend difficulty; arena surface
//   B.trainerController(trainer)     NPC trainers (14.1): sight-line challenge ("!" pop, walks over, intro line, battle), talk
//                                    challenge, rule-only; party from text or class + rank; rewards, badges, rematches
//   B.pedestalPets(entity, ids)      the starter pedestals' live pet models; B.staticPet(entity) apex / gift pets standing in place
//   B.interactable(entity, o)        a Talk-style prompt for healers / storage / starters (uses the NPC hub so the prompt, the
//                                    interact key and the "nearest thing" choice match every other NPC)
// Tables in part props are plain text so makers can type them: "Tumblet 40 3-5, Digby 25 4-6, Flitwing 10" (species name or id,
// optional weight, optional level range). Leave it empty to fill from a type (`type` prop) at the zone's level range.
import { matchesSchedule } from '../../../systems/calendar.js';
import * as THREE from 'three';
import { makeIcons } from '../../../systems/stealth.js';
import { npcHub, lockInput } from '../../../systems/npc.js';
import { animatePet, disposePet } from './petModel.js';
import { makeTrail } from './walker.js';
import { createSearch } from './search.js';
import { bedRest } from './rest.js';
import { kartPassenger, supportsPassenger } from './passenger.js';

const lc = (s) => String(s ?? '').trim().toLowerCase();
const num = (v, d) => (v === '' || v == null || !Number.isFinite(+v) ? d : +v);
const _v = new THREE.Vector3(), _w = new THREE.Vector3();
const toast = (ctx, t) => { try { ctx.game?.toast?.(t); } catch (e) {} };
export function parseRange(s, d = [3, 6]) { const m = /(\d+)\s*(?:-|to|\.\.)\s*(\d+)/.exec(String(s ?? '')); if (m) { const a = +m[1], b = +m[2]; return [Math.min(a, b), Math.max(a, b)]; } const n = /(\d+)/.exec(String(s ?? '')); return n ? [+n[1], +n[1]] : d; }
// "Tumblet 40 3-5, Digby 25" -> [{species, weight, lvMin, lvMax}]
export function parseTable(B, text, lv = [3, 6]) {
  const rows = [];
  for (const raw of String(text ?? '').split(/[,;\n|]+/)) {
    const s = raw.trim(); if (!s) continue;
    const m = /^(.*?)(?:\s+(\d+(?:\.\d+)?)(?!\s*(?:-|to)))?(?:\s+(?:lv\.?\s*)?(\d+)(?:\s*(?:-|to)\s*(\d+))?)?\s*$/i.exec(s);
    const name = (m?.[1] || s).trim(); const sp = B.speciesFor(name); if (!sp) continue;
    rows.push({ species: sp.id, weight: Math.max(0.1, num(m?.[2], 10)), lvMin: m?.[3] ? +m[3] : lv[0], lvMax: m?.[4] ? +m[4] : m?.[3] ? +m[3] : lv[1] });
  }
  return rows;
}
// party text "Tumblet 6, Digby 7" -> [{species, level}]
export function parseParty(B, text, dl = 5) {
  const out = [];
  for (const raw of String(text ?? '').split(/[,;\n|]+/)) {
    const s = raw.trim(); if (!s) continue;
    const m = /^(.*?)\s*(?:lv\.?\s*)?(\d+)?\s*$/i.exec(s); const sp = B.speciesFor((m?.[1] || s).trim()); if (!sp) continue;
    out.push({ species: sp.id, level: m?.[2] ? +m[2] : dl });
  }
  return out.slice(0, 6);
}
export function typeTable(B, type, lv) {
  const E = B.engine; const t = lc(type);
  let list = (E.SPECIES_LIST || []).filter((s) => !s.static && !/apex|myth/i.test(String(s.line || s.lineKind || '')) && (t === 'any' || !t || (s.types || []).includes(t)));
  const base = list.filter((s) => (s.stage || 0) === 0), mid = list.filter((s) => (s.stage || 0) === 1);
  const rows = base.slice(0, 7).map((s, i) => ({ species: s.id, weight: 30 - i * 3, lvMin: lv[0], lvMax: lv[1] }));
  if (lv[1] >= 14) for (const s of mid.slice(0, 3)) rows.push({ species: s.id, weight: 6, lvMin: Math.max(lv[0], 14), lvMax: lv[1] });
  return rows.length ? rows : (E.SPECIES_LIST || []).slice(0, 3).map((s) => ({ species: s.id, weight: 10, lvMin: lv[0], lvMax: lv[1] }));
}

// Use one resolver for wild spawn rolls and the maker's non-mutating preview.
export function resolveEncounters(B, props, clock, weather, flags) {
  const lv = parseRange(props.levels);
  let table = parseTable(B, props.pets, lv);
  if (!table.length) table = typeTable(B, props.type || 'any', lv);
  const applied = [], warnings = [];
  const rows = [{ when: props.during, mode: props.change || 'replace', pets: props.visitors }];
  for (const line of String(props.schedule || '').split(/[;\n]/).slice(0, 60)) {
    if (!line.trim()) continue;
    const [when, mode, pets] = line.split('>').map(x => x.trim());
    rows.push({when, mode, pets});
  }
  const modifiers = [];
  let best = -Infinity, tied = false, paused = false;
  for (const {when, mode: raw, pets} of rows) {
    const [, mode, priorityText] = /^(\w+)(?:\s+(-?\d+))?$/.exec(raw || '') || [];
    const priority = Number(priorityText || 0);
    if (!when || when === 'off' || !matchesSchedule(when, clock, weather, flags)) continue;
    const entries = parseTable(B, pets, lv);
    if (!entries.length && mode !== 'close') { warnings.push('No recognized pets for ' + when); continue; }
    if (mode === 'replace') {
      if (priority === best) tied = true;
      if (priority > best) {
        best = priority; tied = false; table = entries; applied[0] = when;
      }
    } else modifiers.push({ when, mode, entries });
  }
  if (tied) warnings.push('Tied replacements at priority ' + best + '. Using the first.');
  for (const { when, mode, entries } of modifiers) {
    if (mode === 'add') table.push(...entries);
    else if (mode === 'remove') table = table.filter(r => !entries.some(n => n.species === r.species));
    else if (mode === 'multiply') {
      for (const n of entries) for (const r of table) if (r.species === n.species) r.weight *= Math.min(100, n.weight);
    } else if (mode === 'close') paused = true;
    else { warnings.push('Unknown change for ' + when); continue; }
    applied.push(when);
  }
  return { table: paused ? [] : table, applied, warnings };
}

// Resolve against current progress so either captain can be beaten first.
export function rematchUnlocked(B, ctx, gate) {
  const key = String(gate || '').trim();
  if (!key) return true;
  if (key.startsWith('badge:')) return B.store.badges.includes(lc(key).replace(/\s+/g, '_'));
  if (key.startsWith('trainer:')) return B.isDefeated(key.slice(8));
  if (key.startsWith('weather:')) return lc(ctx.weather?.kind || 'clear') === lc(key.slice(8));
  const flag = key.replace(/^flag:/, '');
  return !!(ctx.rules?.flags?.get?.(flag) ?? ctx.save?.getFlag?.(flag));
}

export function attachOverworld(ctx, B) {
  const icons = makeIcons();
  const zones = new Set(), trainers = new Set(), extras = new Set();
  const scene = () => ctx.scene || ctx.root || null;
  const rand = ctx.rng?.fork ? ctx.rng.fork('battle-overworld') : Math.random;
  const groundY = (x, z, from) => { try { return ctx.world?.groundAt?.(x, z, from + 2, 8)?.y; } catch (e) { return undefined; } };
  const player = () => { const p = ctx.player; return p && p.pos && !p.dead ? p : null; };
  const free = () => !B.active && !ctx.cutscene && !(ctx._npcHub?.busy);

  // ------------------------------------------------------------------ encounter zones
  B.zoneController = (Z) => {
    const P = Z.part?.props || {};
    const scheduled = (P.during && P.during !== 'off') || !!P.schedule;
    const flags = { getFlag: key => ctx.rules?.flags?.get?.(key) ?? ctx.save?.getFlag?.(key) };
    const resolve = () => resolveEncounters(B, P, ctx.clock, ctx.weather?.kind, flags).table;
    let table = resolve(), elapsed = 0;
    const signature = () => [ctx.clock?.phase, Math.floor((ctx.clock?.hours || 0) * 60), ctx.clock?.calendar?.day, ctx.clock?.calendar?.season, ctx.weather?.kind].join('/');
    let last = scheduled ? signature() : '';
    const checksFlags = /flag:/.test(P.schedule);
    const style = ['roaming', 'rustle', 'hidden'].includes(P.style) ? P.style : 'roaming';
    const density = Math.max(0, Math.min(10, Math.round(num(P.density, 4))));
    const rate = Math.max(0, Math.min(100, num(P.rate, 12))) / 100;
    const shimmer = Math.max(0, Math.min(10, num(P.shimmer, 0.4))) / 100;
    const size = Z.zoneSize?.() || { hx: 6, hz: 6 };
    const C = { Z, table, style, roamers: [], rustles: [], walked: 0, last: null, cool: 2, spawnT: 0.5, name: String(P.name || '').trim() || 'Tall grass', disposed: false };
    Z.zoneName = C.name; Z.zoneTable = table;
    const inside = (p, pad = 0) => { _v.copy(p).sub(Z.pos); const c = Math.cos(-Z.yaw), s = Math.sin(-Z.yaw); const lx = _v.x * c + _v.z * s, lz = -_v.x * s + _v.z * c; return Math.abs(lx) <= size.hx + pad && Math.abs(lz) <= size.hz + pad && Math.abs(p.y - Z.pos.y) < 6; };
    const randomPoint = (out) => { const lx = (rand() * 2 - 1) * size.hx * 0.85, lz = (rand() * 2 - 1) * size.hz * 0.85; const c = Math.cos(Z.yaw), s = Math.sin(Z.yaw); out.set(Z.pos.x + lx * c + lz * s, Z.pos.y, Z.pos.z - lx * s + lz * c); const y = groundY(out.x, out.z, Z.pos.y + 1); if (Number.isFinite(y)) out.y = y; return out; };
    const roll = () => {
      let tot = 0; for (const r of table) tot += r.weight; let k = rand() * tot;
      for (const r of table) { k -= r.weight; if (k <= 0) return { species: r.species, level: r.lvMin + Math.floor(rand() * (r.lvMax - r.lvMin + 1)), shimmer: rand() < shimmer }; }
      const r = table[0]; return r ? { species: r.species, level: r.lvMin, shimmer: false } : null;
    };
    const battle = (w, actor) => {
      if (!w || !free()) return;
      C.cool = 3;
      B.start({ wild: w, zone: Z, entity: actor || null, surface: P.surface || 'grass', befriend: P.befriend || 'normal' });
    };
    function spawnRoamer() {
      const w = roll(); if (!w) return;
      const sp = B.speciesFor(w.species); const m = B.buildPet(sp, { shimmer: w.shimmer }); if (!m) return;
      const p = randomPoint(new THREE.Vector3()); m.position.copy(p); scene()?.add(m);
      const R = { w, sp, m, pos: p, object3D: m, yaw: rand() * 6.28, goal: randomPoint(new THREE.Vector3()), t: rand() * 5, wait: rand() * 2, stun: 0, temper: lc(sp.temperament) || 'curious', sc: 0.01, r: m.userData.pet?.radius || 0.5, isRoamer: true, alive: true, gy: p.y, gyT: 0 };
      C.roamers.push(R);
    }
    function removeRoamer(R) { R.alive = false; disposePet(R.m); const i = C.roamers.indexOf(R); if (i >= 0) C.roamers.splice(i, 1); }
    function spawnRustle() {
      const p = randomPoint(new THREE.Vector3());
      const g = new THREE.Group(); g.position.copy(p);
      for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2; const b = ctx.kit.cone(0.09, 0.7 + (i % 3) * 0.15, P.surface === 'sand' ? 0xd8b46a : P.surface === 'snow' ? 0xf2f8ff : 0x5ab84a, 4); b.position.set(Math.cos(a) * 0.35, 0, Math.sin(a) * 0.35); b.rotation.z = Math.cos(a) * 0.25; b.rotation.x = Math.sin(a) * 0.25; g.add(b); }
      scene()?.add(g);
      C.rustles.push({ g, w: roll(), pos: p, t: 0, life: 6 + rand() * 4 });
    }
    C.step = (dt) => {
      if (C.disposed) return;
      if (scheduled && (elapsed -= dt) <= 0) {
        elapsed = 0.15;
        const next = signature();
        if (next !== last || checksFlags) {
          last = next; table = C.table = Z.zoneTable = resolve();
        }
      }
      const pl = player(); const busy = !free();
      if (C.cool > 0 && !busy) C.cool -= dt;
      if (style === 'roaming') {
        if ((C.spawnT -= dt) <= 0) { C.spawnT = 2.5; if (C.roamers.length < density) spawnRoamer(); }
        for (const R of [...C.roamers]) {
          if (scheduled && R.t > 45 && (!pl || pl.pos.distanceToSquared(R.pos) > 225) && !table.some(row => row.species === R.w.species) && !B.active) {
            removeRoamer(R); continue;
          }
          if (B.active && B.current?.spec?.entity === R) continue; // in battle: frozen under the arena
          R.t += dt; if (R.sc < 1) R.sc = Math.min(1, R.sc + dt * 2.5);
          const sp = 1.8 + (R.temper === 'bold' ? 0.8 : 0);
          let gx = R.goal.x, gz = R.goal.z, speed = sp, flee = false;
          if (pl && !busy && R.stun <= 0) {
            const dx = pl.pos.x - R.pos.x, dz = pl.pos.z - R.pos.z, d = Math.hypot(dx, dz);
            if (R.temper === 'timid' && d < 5) { gx = R.pos.x - dx; gz = R.pos.z - dz; speed = 3.4; flee = true; }
            else if ((R.temper === 'bold' || (R.temper === 'territorial' && inside(pl.pos))) && d < 6.5) { gx = pl.pos.x; gz = pl.pos.z; speed = 3.2; if (!R.saw) { R.saw = true; icons.show(R, '!', 0.9, 0.6); } }
            else if (R.temper === 'curious' && d < 4 && d > 1.6) { gx = pl.pos.x; gz = pl.pos.z; speed = 1.2; }
            else R.saw = false;
            if (d < R.r + 0.75 && Math.abs(pl.pos.y - R.pos.y) < 1.8 && C.cool <= 0) { battle(R.w, R); break; }
          }
          if (R.stun > 0) R.stun -= dt;
          const dx = gx - R.pos.x, dz = gz - R.pos.z, d = Math.hypot(dx, dz);
          if (R.wait > 0 && !flee && speed <= sp) { R.wait -= dt; }
          else if (d > 0.3) {
            const nx = R.pos.x + (dx / d) * speed * dt, nz = R.pos.z + (dz / d) * speed * dt;
            _w.set(nx, R.pos.y, nz);
            if (inside(_w, 0.5)) { R.pos.x = nx; R.pos.z = nz; } else { randomPoint(R.goal); }
            const ty = Math.atan2(dx, dz); let dy = ty - R.yaw; while (dy > Math.PI) dy -= 2 * Math.PI; while (dy < -Math.PI) dy += 2 * Math.PI; R.yaw += dy * Math.min(1, dt * 8);
          } else { randomPoint(R.goal); R.wait = 1 + rand() * 3; }
          if ((R.gyT -= dt) <= 0) { R.gyT = 0.25; const y = groundY(R.pos.x, R.pos.z, R.pos.y + 1); if (Number.isFinite(y)) R.gy = y; }
          R.pos.y += (R.gy - R.pos.y) * Math.min(1, dt * 10);
          R.m.position.copy(R.pos); R.m.rotation.y = R.yaw; R.m.scale.setScalar(R.sc);
          R.m.visible = !(B.active && B.current?.spec?.entity === R);
          animatePet(R.m,R.t,dt,R.stun>0?'sleep':d>.3 && R.wait<=0?'walk':'idle');
        }
      } else if (style === 'rustle') {
        if ((C.spawnT -= dt) <= 0) { C.spawnT = 1.6 + rand() * 1.6; if (table.length && C.rustles.length < Math.max(1, Math.ceil(density / 2))) spawnRustle(); }
        for (const r of [...C.rustles]) {
          r.t += dt; const k = Math.min(1, r.t * 3) * Math.min(1, (r.life - r.t) * 2);
          r.g.scale.setScalar(Math.max(0.01, k)); r.g.rotation.y = Math.sin(r.t * 20) * 0.12; r.g.children.forEach((b, i) => { b.rotation.z = Math.sin(r.t * 24 + i) * 0.3; });
          if (rand() < dt * 3) { try { ctx.particles?.burst('leaf', r.pos.clone().setY(r.pos.y + 0.6), { count: 1 }); } catch (e) {} }
          if (pl && !busy && C.cool <= 0 && pl.pos.distanceToSquared(r.pos) < 0.9 * 0.9 && Math.abs(pl.pos.y - r.pos.y) < 1.5) { removeRustle(r); battle(r.w, { pos: r.pos.clone() }); break; }
          if (r.t >= r.life) removeRustle(r);
        }
      } else if (style === 'hidden' && pl && !busy) {
        if (inside(pl.pos)) {
          if (C.last) { const d = Math.hypot(pl.pos.x - C.last.x, pl.pos.z - C.last.z); if (d < 2) C.walked += d; }
          C.last = (C.last || new THREE.Vector3()).copy(pl.pos);
          if (C.walked >= 8) { C.walked = 0; if (C.cool <= 0 && rand() < rate) { const y = Math.atan2(Math.sin(pl.yaw || 0), Math.cos(pl.yaw || 0)); battle(roll(), { pos: pl.pos.clone().add(_w.set(Math.sin(y) * 4, 0, Math.cos(y) * 4)) }); } }
        } else C.last = null;
      }
      icons.update(dt);
    };
    function removeRustle(r) { r.g.parent?.remove(r.g); r.g.traverse((o) => { if (o.isMesh) o.geometry?.dispose?.(); }); const i = C.rustles.indexOf(r); if (i >= 0) C.rustles.splice(i, 1); }
    Z.onBattleEnd = (res, spec) => {
      const R = spec?.entity?.isRoamer ? spec.entity : null; if (!R) return;
      if (res?.outcome === 'flee' || res?.outcome === 'lose' || res?.outcome === 'draw') { R.stun = 3; R.m.visible = true; C.cool = 3; }
      else { removeRoamer(R); C.spawnT = 6; }
    };
    C.dispose = () => { C.disposed = true; for (const R of [...C.roamers]) removeRoamer(R); for (const r of [...C.rustles]) removeRustle(r); zones.delete(C); };
    zones.add(C); B.register('zone', Z);
    return C;
  };

  // ------------------------------------------------------------------ trainers (bt_trainer, bt_leader)
  B.trainerController = (T) => {
    const P = T.part?.props || {};
    const E = B.engine;
    const pid = T.part?.$pid || T.part?.props?.$pid || T.part?.id || ('t' + (T.trainerName || ''));
    T.isTrainer = true; T.pid = pid;
    T.trainerName = String(P.name || '').trim() || 'Trainer'; T.trainerTitle = String(P.title || '').trim();
    T.aiTier = { rookie: 1, clever: 2, champion: 3 }[P.ai] ?? (T.isLeader ? 3 : 1);
    T.introLine = String(P.intro || '').trim(); T.winLine = String(P.win || '').trim(); T.loseLine = String(P.lose || '').trim();
    T.rewardCoins = Math.max(0, Math.round(num(P.reward, T.isLeader ? 60 : 20))); T.rewardItem = P.rewardItem && P.rewardItem !== 'none' ? P.rewardItem : null; T.flag = String(P.flag || '').trim() || null;
    if (T.isLeader) { T.badge = 'badge:' + lc(P.badgeName || P.type || T.trainerName).replace(/\s+/g, '_'); T.badgeName = String(P.badgeName || '').trim() || 'Badge'; }
    const sight = Math.max(0, Math.min(14, num(P.sight, T.isLeader ? 0 : 6))), cone = Math.max(20, Math.min(360, num(P.cone, 70))) * Math.PI / 180;
    const challenge = ['sight', 'talk', 'rule'].includes(P.challenge) ? P.challenge : sight > 0 ? 'sight' : 'talk';
    const level = Math.max(1, Math.min(50, Math.round(num(P.level, T.isLeader ? 14 : 6))));
    const repeat = () => !!P.rematch && B.isDefeated(pid);
    T.rematchReady = () => !repeat() || rematchUnlocked(B, ctx, P.rematchGate);
    T.rematchCoins = Math.max(0, Math.round(num(P.rematchCoins, 5)));
    const sky = ['downpour', 'heatwave', 'whiteout', 'duststorm'].includes(P.rematchSky) ? P.rematchSky : null;
    T.rematchLine = () => [String(P.rematchPlan || '').trim() || 'Ready for a tougher team?', sky && 'Eight turns of ' + sky + '.', 'Practice prize: ' + T.rematchCoins + ' coins.'].filter(Boolean).join(' ');
    T.buildParty = () => {
      const alternate = repeat() ? parseParty(B, P.rematchParty, level + 2) : [];
      let list = alternate.length ? alternate : parseParty(B, P.party, level);
      if (!list.length && T.isLeader) { const cap = (E.CAPTAINS || []).find((c) => c.type === lc(P.type)); if (cap) list = cap.party.slice(0, Math.max(2, Math.min(6, Math.round(num(P.count, 3))))).map((id, i, a) => ({ species: id, level: level - (a.length - 1 - i) })); }
      if (!list.length) {
        const cls = (E.TRAINER_CLASSES || []).find((c) => c.fr === P.cls) || (E.TRAINER_CLASSES || [])[0];
        const rank = ['novice', 'adept', 'ace'].includes(P.rank) ? P.rank : 'novice'; const R = E.TRAINER_RANKS?.[rank] || { count: [2, 2] };
        const pool = cls?.pools?.[rank] || []; const n = R.count[0] + (R.count[1] > R.count[0] ? 1 : 0);
        const fr = ctx.rng?.fork ? ctx.rng.fork('trainer:' + pid) : Math.random;
        for (let i = 0; i < n && pool.length; i++) list.push({ species: pool[Math.floor(fr() * pool.length)], level: level + (R.levelOffset || 0) - (n - 1 - i) });
      }
      if (repeat() && !alternate.length && P.rematchLead) {
        const guest = B.speciesFor(P.rematchLead);
        if (guest) list = [{species: guest.id, level: Math.max(1, level - 1)}, ...list.filter(x => x.species !== guest.id).slice(-5)];
      }
      const recs = list.map((x) => B.makePet(x.species, Math.max(1, x.level))).filter(Boolean);
      if (repeat() && !alternate.length) for (const r of recs) {
        const growth=B.training.progress(r);
        E.gainXp(r,E.xpNeed(r.lvl,growth.curve)*2,growth);
      }
      return recs;
    };
    T.battleField = () => { if (repeat() && sky) return { sky, turns: 8 }; if (!T.isLeader || P.gimmick === false) return null; const cap = (E.CAPTAINS || []).find((c) => c.type === lc(P.type)); const g = cap?.gimmick || {}; return g.sky || g.ground ? { sky: g.sky, ground: g.ground, turns: 8 } : null; };
    T.battleRules = () => { if (repeat() && sky) return null; if (!T.isLeader || P.gimmick === false) return null; const cap = (E.CAPTAINS || []).find((c) => c.type === lc(P.type)); return cap?.gimmick?.inverse ? { inverse: true } : null; };
    const st = { mode: 'idle', t: 0, home: T.pos.clone(), homeYaw: T.yaw, cool: 0 };
    T.iconH = 1.9;
    const defeated = () => B.isDefeated(pid) && !P.rematch;
    const challengeNow = () => {
      if (!free()) return;
      const hub = npcHub(ctx);
      const go = () => B.start({ trainer: T });
      if (repeat()) {
        if (!T.rematchReady()) {
          const gate = String(P.rematchGate).trim();
          const label = gate.replace(/^(badge|weather|flag|trainer):/, '').replace(/_/g, ' ');
          toast(ctx, gate.startsWith('badge:') ? 'Earn the ' + label + ' first, then come back for a rematch.' : 'Rematch requires ' + label + '.');
          return;
        }
        if (!B.auto && hub?.openDialogue && ctx.player) {
          hub.openDialogue(T, [{ text: T.rematchLine(), choices: [{ label: 'Rematch' }, { label: 'Later' }] }],
            { name: T.trainerName, onEnd: choice => { if (choice?.label === 'Rematch') setTimeout(go, 0); } });
          return;
        }
        go(); return;
      }
      const line = T.introLine || (T.isLeader ? `I am ${T.trainerName}. Show me what you and your pets have learned!` : `Our eyes met! That means we battle!`);
      if (!B.auto && hub?.openDialogue && ctx.player) { try { hub.openDialogue(T, [{ text: line, choices: [] }], { name: T.trainerName, onEnd: () => setTimeout(go, 0) }); return; } catch (e) {} }
      go();
    };
    T.challenge = challengeNow;
    T.interact = () => {
      if (!free()) return;
      if (defeated()) { const hub = npcHub(ctx); const line = T.loseLine || (T.isLeader ? `You earned that ${T.badgeName}. Wear it proudly!` : 'Good battle! My pets need a nap now.'); try { hub.openDialogue(T, [{ text: line, choices: [] }], { name: T.trainerName }); } catch (e) { toast(ctx, line); } return; }
      if (!B.usable()) { toast(ctx, B.store.party.length ? 'Your pets need healing before you can battle.' : 'You need a pet to battle! Find a starter.'); return; }
      challengeNow();
    };
    T.canInteract = () => challenge !== 'rule' && free() && st.mode === 'idle';
    T.talkRange = 2.4;
    T.onRuleAction = (verb) => { if (verb === 'startBattle') { if (!B.active) B.start({ trainer: T }); return true; } return false; };
    T.onBattleEnd = (res) => {
      st.mode = 'return'; st.t = 0;
      if (res?.outcome === 'lose') st.cool = 6;
    };
    try { npcHub(ctx).add(T); } catch (e) {}
    const C = {
      T, st,
      step(dt) {
        icons.update(dt);
        if (st.cool > 0) st.cool -= dt;
        const pl = player(); if (!pl) return;
        if (st.mode === 'idle') {
          if (challenge !== 'sight' || B.isDefeated(pid) || !free() || st.cool > 0 || !B.usable() || sight <= 0) return;
          const dx = pl.pos.x - T.pos.x, dz = pl.pos.z - T.pos.z, d = Math.hypot(dx, dz);
          if (d > sight || Math.abs(pl.pos.y - T.pos.y) > 2.5) return;
          let a = Math.atan2(dx, dz) - T.yaw; while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI;
          if (Math.abs(a) > cone / 2) return;
          // line of sight
          try { _v.set(T.pos.x, T.pos.y + 1.4, T.pos.z); _w.set(dx, pl.pos.y + 1.2 - (T.pos.y + 1.4), dz).normalize(); const hit = ctx.world?.raycast?.(_v, _w, d, undefined, { ignore: T }); if (hit && (hit.dist ?? hit.distance ?? Infinity) < d - 0.8) return; } catch (e) {}
          st.mode = 'spot'; st.t = 0; icons.show(T, '!', 1.2, 0.9);
          try { ctx.audio?.play('switch', { pos: T.pos, pitch: 1.4 }); } catch (e) {}
          try { ctx.rules?.fire?.('seen', { entity: T, group: T.trainerName }); } catch (e) {}
        } else if (st.mode === 'spot') {
          st.t += dt; lockInput(ctx.input); const ty = Math.atan2(pl.pos.x - T.pos.x, pl.pos.z - T.pos.z); T.yaw = ty;
          if (st.t > 0.7) { st.mode = 'walk'; st.t = 0; }
        } else if (st.mode === 'walk') {
          st.t += dt; lockInput(ctx.input);
          const dx = pl.pos.x - T.pos.x, dz = pl.pos.z - T.pos.z, d = Math.hypot(dx, dz);
          T.yaw = Math.atan2(dx, dz);
          if (d > 1.9 && st.t < 6) { const s = Math.min(d - 1.9, 4.2 * dt); T.pos.x += (dx / d) * s; T.pos.z += (dz / d) * s; T.walking = true; }
          else { T.walking = false; st.mode = 'talk'; challengeNow(); }
        } else if (st.mode === 'talk') {
          if (B.active || ctx._npcHub?.busy) return;
          if (st.t++ > 2) st.mode = 'return';
        } else if (st.mode === 'return') {
          if (B.active) return;
          const dx = st.home.x - T.pos.x, dz = st.home.z - T.pos.z, d = Math.hypot(dx, dz);
          if (d > 0.1) { const s = Math.min(d, 2.5 * dt); T.pos.x += (dx / d) * s; T.pos.z += (dz / d) * s; T.yaw = Math.atan2(dx, dz); T.walking = true; }
          else { T.walking = false; T.pos.copy(st.home); T.yaw = st.homeYaw; st.mode = 'idle'; st.cool = Math.max(st.cool, 2); }
        }
      },
      dispose() { trainers.delete(C); try { npcHub(ctx).remove(T); } catch (e) {} B.unregister(T); },
    };
    trainers.add(C); B.register('trainer', T);
    return C;
  };

  // ------------------------------------------------------------------ interactables (healer, storage, starter, static pet)
  B.interactable = (e, o = {}) => {
    e.talkRange = o.range || 2.6; e.interact = () => { if (free()) o.onUse?.(); }; e.canInteract = () => free() && (o.can ? o.can() : true);
    if (o.prompt) e.prompt = o.prompt;
    try { npcHub(ctx).add(e); } catch (err) {}
    const off = () => { try { npcHub(ctx).remove(e); } catch (err) {} };
    extras.add(off); return off;
  };
  // pets standing on the starter pedestals (live models; the chosen one hops off)
  B.pedestalPets = (e, ids, at) => {
    const ms = ids.map((id, i) => {
      const m = B.buildPet(id, { scale: 0.9 }); if (!m) return null;
      m.name = 'battle-starter-preview';
      m.position.copy(at(i)); m.rotation.y = e.yaw; scene()?.add(m); return { m, i, t: i * 1.3 };
    });
    const api = {
      step(dt) {
        for (const x of ms) if (x) {
          x.m.position.copy(at(x.i)); x.m.rotation.y = e.yaw;
          x.t += dt; animatePet(x.m, x.t, dt, 'idle');
        }
      },
      remove(i) { const x = ms[i]; if (x) { disposePet(x.m); ms[i] = null; } },
      dispose() { for (let i = 0; i < ms.length; i++) api.remove(i); },
    };
    return api;
  };
  B.staticPet = (e, species, scale=1, shimmer=false) => {
    const m = B.buildPet(species, { scale,shimmer }); if (!m) return null;
    m.position.copy(e.pos); m.rotation.y = e.yaw; scene()?.add(m);
    let t = 0;
    return { m, step(dt, mood = 'idle') { t += dt; m.position.copy(e.pos); m.rotation.y = e.yaw; animatePet(m, t, dt, mood); }, hide(v) { m.visible = !v; }, dispose() { disposePet(m); } };
  };
  const trail=makeTrail(ctx), search=createSearch(ctx,B), rest=bedRest(ctx,B);
  const passenger=kartPassenger(ctx);
  B.restAtBed=rest.begin;
  let companion=null, lead='', clock=0, departure=null;
  B.departPedestal=(pet,from)=>{
    if(pet === B.walker())departure={uid:pet.uid,from:from.clone(),to:new THREE.Vector3(),age:0};
  };
  function hideWalker() {
    passenger.release();rest.cancel();departure=null;
    search.forget();
    if (companion?.visible) { companion.visible=false; trail.reset(); }
  }
  const prevUpdate=B.update;
  B.update=dt=>{
    prevUpdate(dt);
    const p=player(), pet=B.walker();
    const active=p && !p.hiddenExt && !B.active && !ctx.cutscene;
    const mount=active && p.mounted;
    B.onFoot(active && !mount && !ctx.paused && !B.panel?p:null,trail,dt);
    if (!pet || !active || !scene() ||
      (mount && (!B.training.profile(pet.species).kartRide || !supportsPassenger(mount)))) {
      hideWalker();
      if(!pet && companion){ disposePet(companion);companion=null;lead=''; }
      return;
    }
    if(passenger.active && !mount)passenger.release();
    const pal=B.activePalFor(pet);
    if(pal){
      // Keep the Pal's combat, commands and locomotion. The same walker
      // can point out a find without growing an extra body to do it.
      if(passenger.active || companion?.visible)hideWalker();
      departure=null;
      if(mount || pal.ko>0 || pal.evo)search.forget();
      else search.update(p,pal.object3D,pet,dt);
      return;
    }
    const key=pet.species+(pet.shimmer?':shine':'');
    if (lead!==key) {
      passenger.release();search.forget();disposePet(companion);lead=key;trail.reset();
      companion=B.buildPet(pet.species,{shimmer:pet.shimmer,scale:.75});
      if(companion){companion.name='battle-companion';scene().add(companion)}
    }
    if(!companion)return;
    companion.userData.walkUid=pet.uid;
    companion.userData.walkName=pet.nickname || B.speciesFor(pet.species)?.name;
    if(mount){
      if(!passenger.active){search.forget();rest.cancel();trail.reset();departure=null}
      passenger.ride(companion,mount,ctx.paused?0:dt);
      return;
    }
    if(rest.active){
      search.forget();trail.reset();departure=null;
      if(rest.step(p,companion,pet,dt))return;
      if(companion.visible)B.departPedestal(pet,companion.position);
    }
    // The hop is presentation only. Trailing still samples real support
    // positions, including moving decks and a changed gravity frame.
    if(departure?.uid!==pet.uid)departure=null;
    if(departure?.age)companion.position.copy(departure.to);
    const moving=trail.follow(p,companion,dt);
    if(departure) {
      const d=departure;
      d.to.copy(companion.position);
      d.age+=dt;
      if(!companion.visible || d.age>=.48 || d.to.distanceToSquared(d.from)>49)departure=null;
      else {
        const phase=d.age/.48;
        _v.set(0,Math.sin(phase*Math.PI)*.72,0);
        if(p.gravityFrame?.q)_v.applyQuaternion(p.gravityFrame.q);
        companion.position.lerpVectors(d.from,d.to,phase).add(_v);
      }
    }
    if(!departure)search.update(p,companion,pet,dt);
    if(companion.visible){
      clock+=dt;
      const rig=companion.userData.pet?.rig;
      const aerial=rig?.floats || rig?.wings?.length;
      animatePet(companion,clock,dt,moving?'walk':'idle');
      if(aerial && moving)rig.bob.position.y+=.1+.04*Math.sin(clock*8);
    }
  };
  for(const name of ['battleStart','respawn']) {
    const off=ctx.events?.on?.(name,hideWalker);
    if(typeof off==='function')extras.add(off);
  }
  const prevDispose = B.dispose;
  B.dispose = () => { passenger.release();rest.cancel();search.dispose();disposePet(companion); for (const C of [...zones]) C.dispose(); for (const C of [...trainers]) C.dispose(); for (const off of extras) off(); extras.clear(); icons.dispose(); prevDispose(); };
  return B;
}
