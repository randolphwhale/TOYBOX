// W5 (QA-engine). Boss HP bar model: ctx.bossBar. World builds it; the HUD renders it from ctx.events 'bossbar'.
//   ctx.bossBar.show(name, hp, max, {color, id, entity, subtitle, phases}?)  manual mode (auto-tracking pauses until hide())
//     subtitle: a small line under the name ("Guardian of the Ember Throne"); phases: hp fractions where the boss changes
//     phase ([0.66, 0.33]); the HUD draws them as gold notches and flashes when one is crossed
//   ctx.bossBar.update(hp, max?)                            change hp (also accepts update({hp, max, name}))
//   ctx.bossBar.hide()                                      hide (auto-tracking resumes)
//   ctx.bossBar.state                                       last emitted state (read-only copy semantics: don't mutate)
//   ctx.bossBar.on(fn) -> off                               shortcut for ctx.events.on('bossbar', fn)
// Event: ctx.events.emit('bossbar', {visible, name, hp, max, frac (0..1), color ('#rrggbb'), id, auto, hit, heal, subtitle, phases,
//   defeated}) emitted only when something changed; hit = true when hp went down since the previous event (flash the bar), heal
//   when it went up, defeated when hp reached 0. Auto-tracked bosses give subtitle / phases with entity.bossSubtitle /
//   entity.bossPhases (or def.bossSubtitle / def.bossPhases).
// Auto mode: the nearest living boss actor (isBoss / def.boss) with numeric hp within 26 m (bars stay up to 42 m) is shown
// with its label; on death the bar drains to 0 and hides 1.2 s later. Legacy 'bossHp' events ({name|label|id, hp, max})
// from franchise bosses also drive the bar. Set entity.noBossBar = true to opt a boss out.
// Several bosses (multi-boss levels, HOOKS3 w4_realm / w4_champ): the bar follows the ENGAGED boss: one that lost hp in the last 4 s
// counts as 5x nearer; while auto-tracking, the bar switches when another boss scores at least twice as close (engaged / nearer).
import { sizedName } from '../parts/sizes.js';
const SHOW_R = 26, KEEP_R = 42;

export function createBossBar(ctx) {
  const ev = ctx.events;
  const st = { visible: false, name: '', hp: 0, max: 1, frac: 0, color: '#ff4d5e', id: null, auto: false, hit: false, heal: false, subtitle: '', phases: null, defeated: false };
  let manual = false, track = null, scanT = 0, hideT = 0, legacyT = 0, now = 0;
  const lastHp = new WeakMap(), hitAt = new WeakMap(); // engagement: when each boss last lost hp
  const emit = () => { st.frac = st.max > 0 ? Math.max(0, Math.min(1, st.hp / st.max)) : 0; st.defeated = st.visible && st.hp <= 0; try { ev?.emit?.('bossbar', { ...st, phases: st.phases ? st.phases.slice() : null }); } catch (e) {} st.hit = false; st.heal = false; };
  const phasesOf = (v) => (Array.isArray(v) ? v.map(Number).filter((f) => f > 0 && f < 1).sort((a, b) => b - a).slice(0, 6) : null);
  const set = (name, hp, max, o = {}) => {
    hp = Number.isFinite(+hp) ? +hp : st.hp; max = Number.isFinite(+max) && +max > 0 ? +max : Math.max(st.max, hp, 1);
    const nm = name != null ? String(name) : st.name;
    const col = o.color != null ? (typeof o.color === 'number' ? '#' + o.color.toString(16).padStart(6, '0') : String(o.color)) : st.color;
    const id = o.id !== undefined ? o.id : st.id;
    const sub = o.subtitle !== undefined ? String(o.subtitle || '') : st.subtitle;
    const ph = o.phases !== undefined ? phasesOf(o.phases) : st.phases;
    if (st.visible && nm === st.name && hp === st.hp && max === st.max && col === st.color && id === st.id && sub === st.subtitle && String(ph) === String(st.phases)) return;
    st.hit = st.visible && hp < st.hp; st.heal = st.visible && nm === st.name && hp > st.hp; st.visible = true; st.name = nm; st.hp = hp; st.max = max; st.color = col; st.id = id; st.subtitle = sub; st.phases = ph;
    emit();
  };
  const hideNow = () => { if (!st.visible) return; st.visible = false; st.hit = false; st.heal = false; emit(); };
  // name: entity.bossName / displayName, def.bossName, then the def label without palette suffixes
  // ("Grumblejaw (boss)" -> "Grumblejaw"), then the type id made readable
  const tidy = (s) => String(s).replace(/\s*\((?:mini-?)?boss\)\s*/gi, ' ').replace(/^(?:mini-?)?boss:\s*/i, '').replace(/\s+/g, ' ').trim();
  const labelOf = (e) => {
    if (e.bossName || e.displayName) return e.bossName || e.displayName;
    const t = e.part?.type; const d = t && ctx.registry?.getDef?.(t);
    if (d?.bossName) return d.bossName;
    return (d?.label && tidy(sizedName(d, e.part))) || (t ? String(t).replace(/^[a-z]+_/, '').replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase()) : 'Boss');
  };
  const maxOf = (e) => { const m = +(e.maxHp ?? e._w3maxHp ?? e.hpMax); if (m > 0) return m; if (e._bbMax == null || e.hp > e._bbMax) e._bbMax = Math.max(1, +e.hp || 1); return e._bbMax; };
  const extrasOf = (e) => ({ subtitle: e.bossSubtitle ?? e.def?.bossSubtitle ?? '', phases: e.bossPhases ?? e.def?.bossPhases ?? null });
  const engaged = (e) => { const h = +e.hp, l = lastHp.get(e); if (l != null && h < l) hitAt.set(e, now); lastHp.set(e, h); const t = hitAt.get(e); return t != null && now - t < 4; };
  const engagedScore = (e) => { const p = ctx.player?.pos; if (!p || !e.pos) return Infinity; const dx = e.pos.x - p.x, dy = (e.pos.y - p.y) * 0.5, dz = e.pos.z - p.z; return (dx * dx + dy * dy + dz * dz) * (engaged(e) ? 0.04 : 1); };
  const isBoss = (e) => (e.isBoss || e.def?.boss) && !e.noBossBar && e.alive !== false && !e.dead && !e.dying && Number.isFinite(+e.hp);
  const api = {
    show(name, hp, max, o = {}) { manual = true; track = o.entity || null; hideT = 0; legacyT = 0; st.auto = false; set(name, hp, max, { color: o.color ?? '#ff4d5e', id: o.id ?? o.entity?.id ?? null, subtitle: o.subtitle ?? (o.entity ? extrasOf(o.entity).subtitle : ''), phases: o.phases ?? (o.entity ? extrasOf(o.entity).phases : null) }); return api; },
    update(hp, max) {
      if (hp && typeof hp === 'object') { const o = hp; set(o.name ?? null, o.hp, o.max, o); return api; }
      if (!st.visible) return api; set(null, hp, max ?? st.max); return api;
    },
    hide() { manual = false; track = null; hideT = 0; legacyT = 0; hideNow(); return api; },
    get state() { return st; },
    get visible() { return st.visible; },
    on(fn) { return ev?.on ? ev.on('bossbar', fn) : () => {}; },
  };
  // legacy franchise events
  const offLegacy = ev?.on ? ev.on('bossHp', (p) => {
    if (!p || manual) return;
    const e = p.id != null ? ctx.getEntity?.(p.id) : null;
    const name = p.label || p.name && (ctx.registry?.getDef?.(p.name)?.label || p.name) || (e ? labelOf(e) : 'Boss');
    if (e && track && e !== track && isBoss(track) && engagedScore(track) < engagedScore(e) * 0.5) return; // another boss is the fight
    if (e) { track = e; } st.auto = true; legacyT = 6;
    set(name, Math.max(0, +p.hp || 0), p.max, { id: p.id ?? null, ...(e ? extrasOf(e) : {}) });
    if (!(+p.hp > 0)) hideT = 1.2;
  }) : null;
  // per-frame tracker (registered as a 'post' system; frameUpdate so it also runs while paused)
  const sys = {
    name: 'bossBar',
    update() {},
    frameUpdate(dt) {
      now += dt;
      if (hideT > 0) { hideT -= dt; if (hideT <= 0) { if (manual) manual = false; track = null; hideNow(); } return; }
      if (legacyT > 0) legacyT -= dt;
      const p = ctx.player?.pos;
      if (track) {
        const e = track;
        if (e.alive === false || e.dead || e.dying || (+e.hp || 0) <= 0) { set(null, 0, st.max); hideT = 1.2; return; }
        set(manual ? null : labelOf(e), Math.max(0, +e.hp || 0), maxOf(e));
        if (!manual && p && e.pos && p.distanceToSquared(e.pos) > KEEP_R * KEEP_R) { track = null; hideNow(); return; }
        if (!manual && legacyT <= 0 && (scanT -= dt) <= 0) { // another boss engaged / much nearer: follow that fight
          scanT = 0.25; const cur = engagedScore(e); let best = null, bs = Math.min(cur * 0.5, SHOW_R * SHOW_R);
          for (const o of ctx.entities || []) { if (o === e || !o.isActor || !isBoss(o) || !o.pos || o._act === 2) continue; const sc = engagedScore(o); if (sc < bs) { bs = sc; best = o; } }
          if (best) { track = best; set(labelOf(best), Math.max(0, +best.hp), maxOf(best), { id: best.id ?? null, ...extrasOf(best) }); }
        }
        return;
      }
      if (manual || legacyT > 0) return;
      if ((scanT -= dt) > 0) return; scanT = 0.25;
      if (!p) return;
      let best = null, bd = SHOW_R * SHOW_R;
      const L = ctx.entities || [];
      for (let i = 0; i < L.length; i++) {
        const e = L[i]; if (!e.isActor || !isBoss(e) || !e.pos || e._act === 2) continue;
        const d = engagedScore(e);
        if (d < bd) { bd = d; best = e; }
      }
      if (best) { track = best; st.auto = true; set(labelOf(best), Math.max(0, +best.hp), maxOf(best), { id: best.id ?? null, color: '#ff4d5e', ...extrasOf(best) }); }
      else if (st.visible && st.auto) hideNow();
    },
    dispose() { try { offLegacy?.(); } catch (e) {} if (st.visible) { st.visible = false; emit(); } },
  };
  api._system = sys;
  ctx.rewind?.add({ name: 'bossBar', roots: [st, lastHp, hitAt], get: () => [manual, track, scanT, hideT, legacyT, now], set: (v) => { [manual, track, scanT, hideT, legacyT, now] = v; } }); // checkpoint rewind (play/rewind.js)
  return api;
}
