// Wave 1 Rules stream owns (signatures from stream 0B; see CONTRACTS3.md section 4 and docs/design/rules_vocab.md).
// Compiles level.ext.rules into live listeners. World builds ctx.rules in _buildSystems (registered as a 'post' phase, pausable system),
// then after the level is built calls ctx.rules.compile(level.ext?.rules || []) and ctx.rules.fire('levelStart').
//
// Rule = { id, name, when:{ on, group?, n?, channel?, zone?, who?, var?, op?, value?, every?, start?, flag?, item?, by?, for?, at?, id?, how?,
//                           branch?, power?, lost?, name?, dist? },
//          if?:  [ {var, op, value} | {flag, is} | {item, n} | {zone, inside} | {channel, on} | {group, alive|gone|collected|defeated, op?, value|n}
//                  | {group, state:'open'|'closed'|'moving'|'stopped'|'there'|'gone'} | {power} | {time:'day'|'night'|phase} | {chance: %}
//                  | {stat:'coins'|'hearts'|'keys'|'stars'|'score', op, value} | {rule, fired?} ]   (each may add not:true)
//          any?: true (conditions joined by OR; default AND),
//          then: [ { do, group?|target?, channel?, value?, delay?, for?, show?, fx?, text?, n?, ... } ],  else?: [ ...actions ],
//          once?: bool (default: false for switch-style triggers, true for reward-style ones; vocab.REPEATS), enabled?: true,
//          eachOnce?: true (each part that sets it off counts once: "when any switch is hit (once each)") }
// Targets are names: group (a $group, '#type', 'tag:x', 'cat:x', or a named part), channel, path_track, entrance. Never part ids.
// Special target names: '@self' (the part that set the rule off: the tile stood on, the coin collected), '@hero', '@owner' (the part
// that added the rule through rules.add).
//
// createRules(ctx) -> ctx.rules = {
//   compile(rules[])          (re)build listeners; returns { ok, errors[], warnings[] } (bad rules are skipped, never throw)
//   fire(trigger, payload?)   raise a trigger. payload by trigger: {group, entity} for collected / defeated / hit / broken / talkedTo /
//                             moverArrived; {zone, entity} enter / leave / stoodOn; {channel} channelOn / channelOff; {item} itemHeld;
//                             {id} objectiveDone / checkpoint; {flag} gameFlag. Engine code calls this; rules decide what happens.
//                             Collected / defeated / broken with an entity are de-duplicated against the automatic detection.
//   run(action, src?)         execute one action object now (editor test-fire); test(ruleId) runs a rule's THEN ignoring conditions
//   vars: { get(name)->number, set(name, v), add(name, d), all()->{}, spec(name), names() }   seeded from level.ext.vars
//         (number or {value, min?, max?, keep? (survives restart), saved? (ctx.save), hud?: true | {label, icon, max}})
//   flags: { get(f), set(f, on=true), all() }   game memory (ctx.save when a game runs; kept across restarts otherwise)
//   inventory: { get(item), add(item, n), all() }   rule items; collected parts count under their type, groups and tag
//   groups: Groups            (logic/Groups.js)
//   debugLog: [{t, kind, rule, name, trigger, ok, why, actions[], text}]   capped ring buffer (F9 live log); onLog(fn) -> unsubscribe
//   rules: Rule[] (normalised, read-only)
//   update(dt)                timers / every / polls / delayed actions (system hook); frameUpdate(dt) appear animations + overlay
//   add(rule, ownerEntity?) -> id | null, remove(id), get(id) -> {rule, name, fired, latched, disabled, why}, setEnabled(idOrName, on),
//   runRule(idOrName, payload?), reset(idOrName?) (un-latch), startTimer({name, seconds, run, label}), stopTimer(name?), timer(name),
//   explain(idOrName) -> sentence, describe(rule) -> sentence, stats {fired, actions, deferred, loops, errors}, time (rule clock, s)
//   dispose()
// }
// Limits: at most RULE_LIMITS.actionsPerFrame actions per update (overflow waits for the next frame, never dropped), cascade depth
// RULE_LIMITS.cascadeDepth (a rule firing a trigger that fires a rule ...; the link that would go deeper is paused and logged).
// Entity side: def.emits (trigger names it raises), def.accepts (action verbs it handles) and optional entity.onRuleAction(verb, args, ctx)
// -> true if handled. Unhandled appear / vanish / toggle fall back to entity.setActive(on, {fx:true}).
// Automatic detection (no part code needed): collected (Collectible.collect / despawn), defeated (events 'enemyDied' / enemy despawn),
// broken (entity.broken / breakable despawn), hit (ctx.hitHooks for actors, onHit / head / stomp wrappers on members of hit groups),
// stoodOn (player.groundCollider owner), enter / leave (zone polling), talkedTo ('dialogue' events), checkpoint / objective / powerup /
// playerHurt / playerDied events, channelOn / Off (ctx.signals), varCompare (on every var change).
import * as THREE from 'three';
import { RULE_LIMITS } from '../core/constants.js';
import { createGroups, goneKind } from './Groups.js';
import { ALL_TRIGGERS, ALL_ACTIONS, TRIGGERS, defaultOnce, compare, opOf, describeRule, describeCondition, autoTitle, dayMatches } from './vocab.js';
import { zoneHas, topAt, centreOf, topOf } from './zones.js';
import { matchesSchedule } from '../systems/calendar.js';
import { runAction, haveItem } from './actions.js';
import { createOverlay } from './overlay.js';
import { normChannel } from '../play/Signals.js';
import { cutsceneUI } from '../ui/hud/cutscene.js';

const LOG_MAX = 200, QUEUE_MAX = 4096, TOKENS_MAX = 5000, RUNAWAY = 300;
const LIMITS = { actionsPerFrame: 64, cascadeDepth: 8, ...(RULE_LIMITS || {}) };
const asArr = (v) => (v == null ? [] : Array.isArray(v) ? v : [v]);
const num = (v, d) => (v !== '' && v != null && v !== true && v !== false && Number.isFinite(+v) ? +v : d);
const str = (v) => (typeof v === 'string' ? v.trim() : v == null ? '' : String(v));
const lc = (v) => str(v).toLowerCase();
const SELF = new Set(['@self', '@it', '@trigger', 'self', 'it']);
const COLLECT = new Set(['collectedAny', 'collectedN', 'collectedAll']);
const DEFEAT = new Set(['defeatedAny', 'defeatedN', 'defeatedAll']);
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _m = new THREE.Matrix4(), _fr = new THREE.Frustum();

export function normalizeRule(r, i = 0) {
  if (!r || typeof r !== 'object' || !r.when || typeof r.when !== 'object' || !ALL_TRIGGERS.includes(r.when.on)) return null;
  const acts = (a) => asArr(a).filter((x) => x && typeof x === 'object' && ALL_ACTIONS.includes(x.do)).map((x) => ({ ...x }));
  return {
    ...r, id: r.id != null && r.id !== '' ? String(r.id) : 'r' + (i + 1), name: typeof r.name === 'string' ? r.name : '', when: { ...r.when },
    if: asArr(r.if).filter((c) => c && typeof c === 'object').map((c) => ({ ...c })), then: acts(r.then), else: acts(r.else),
    once: r.once == null ? (r.eachOnce ? false : defaultOnce(r.when.on)) : r.once !== false, enabled: r.enabled !== false,
  };
}
function mulberry(seed) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const inorm = (s) => { let k = lc(s).replace(/\s+/g, ' '); if (k.length > 3 && k.endsWith('s') && !k.endsWith('ss')) k = k.slice(0, -1); return k; };

export function createRules(ctx) {
  const C = ctx || {};
  const W = C.worldRef || null;
  const keep = W ? (W._rulesKeep ||= { vars: Object.create(null), flags: Object.create(null) }) : { vars: Object.create(null), flags: Object.create(null) };
  let frameSeen = 0, dropNoted = false;
  let ready = false, time = 0, frame = 0, budget = LIMITS.actionsPerFrame, depth = 0, seq = 0, disposed = false, started = false, overflow = 0, showUntil = -1, capTok = 0;
  let queue = [], deferred = [], compiled = [], byTrig = new Map(), byId = new Map(), hitGroups = new Set(), orderGroups = new Set();
  const chain = [], subs = [], log = [], logSubs = new Set(), anims = [], timers = [];
  const stats = { fired: 0, actions: 0, deferred: 0, loops: 0, errors: 0 };
  const stand = { on: null, off: 0 };
  const talk = { npc: null, dlg: null };
  let rng; try { rng = C.rng?.fork ? C.rng.fork('rules') : null; } catch (e) { rng = null; }
  if (typeof rng !== 'function') rng = mulberry(String(C.level?.name ?? 'level').split('').reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7));

  // ------------------------------------------------------------------ log
  const push = (rec) => {
    if (rec.t == null) rec.t = time;
    log.push(rec); if (log.length > LOG_MAX) log.splice(0, log.length - LOG_MAX);
    for (const fn of [...logSubs]) { try { fn(rec); } catch (e) { console.error('[rules] log listener', e); } }
  };
  const note = (text, kind = 'info', extra) => { const cr = chain[chain.length - 1]; push({ t: time, kind, text, rule: cr?.r.id ?? null, name: cr?.name ?? null, trigger: null, actions: [], ...extra }); };

  // ------------------------------------------------------------------ vars / flags / inventory
  const vals = Object.create(null), vspec = Object.create(null);
  const vars = {
    get: (n) => { n = str(n); return Number.isFinite(vals[n]) ? vals[n] : 0; },
    set: (n, v) => {
      n = str(n); if (!n) return 0;
      let x = Number.isFinite(+v) ? +v : 0; const sp = vspec[n];
      if (sp) { if (Number.isFinite(+sp.min) && sp.min !== null) x = Math.max(+sp.min, x); if (Number.isFinite(+sp.max) && sp.max !== null) x = Math.min(+sp.max, x); }
      const had = n in vals, old = vars.get(n); vals[n] = x;
      if (had && old === x) return x;
      if (sp?.keep) keep.vars[n] = x;
      if (sp?.saved) { try { C.save?.setVar?.(n, x); } catch (e) {} }
      onVar(n, old, x); return x;
    },
    add: (n, d) => vars.set(n, vars.get(n) + (Number.isFinite(+d) ? +d : 0)),
    all: () => ({ ...vals }),
    spec: (n) => vspec[str(n)] || null,
    names: () => Object.keys(vals),
    // parts (displays) declare a counter they show: keeps an existing value / spec, fills missing keys
    declare: (n, spec = {}) => { n = str(n); if (!n) return; const sp = (vspec[n] ||= {}); for (const k in spec) if (sp[k] === undefined) sp[k] = spec[k]; if (!(n in vals)) vals[n] = num(sp.value, 0); },
  };
  for (const [k0, v] of Object.entries(C.level?.ext?.vars || {})) {
    const k = str(k0); if (!k) continue;
    const sp = v && typeof v === 'object' ? { ...v } : { value: v }; vspec[k] = sp;
    let x = num(sp.value, 0);
    if (sp.keep && Number.isFinite(keep.vars[k])) x = keep.vars[k];
    else if (sp.saved && C.save?.active) { try { const s = C.save.getVar?.(k); if (Number.isFinite(+s) && s !== null) x = +s; } catch (e) {} }
    const prior=C.journey?.rules?.values;
    vals[k] = Number.isFinite(prior?.[k])?prior[k]:x;
  }
  const flagMap = new Map(Object.entries(keep.flags));
  const flags = {
    get: (f) => { f = str(f); if (!f) return false; if (flagMap.has(f)) return !!flagMap.get(f); try { return !!C.save?.getFlag?.(f); } catch (e) { return false; } },
    set: (f, on = true) => {
      f = str(f); if (!f) return; on = !!on; const old = flags.get(f);
      flagMap.set(f, on); keep.flags[f] = on;
      try { C.save?.setFlag?.(f, on); } catch (e) {}
      try { C.events?.emit?.('ruleFlag', { flag: f, on }); } catch (e) {}
      if (on && !old) checkFlags();
    },
    all: () => Object.fromEntries(flagMap),
  };
  const tokens = [];
  const invEmit = () => { try { C.events?.emit?.('ruleInventory', inv.all()); } catch (e) {} };
  const inv = {
    own: (k) => { k = inorm(k); return tokens.some((t) => t.live && t.given && t.a.has(k)) && !/^(ability|power):/.test(k); }, // given by name, not a piece he collected
    get(k) { k = inorm(k); if (!k) return 0; let n = 0; for (const t of tokens) if (t.live && t.a.has(k)) n++; return n; },
    add(k, n = 1) {
      k = inorm(k); n = Math.trunc(num(n, 1)); if (!k || !n) return;
      if (n > 0) for (let i = 0; i < Math.min(n, 999); i++) tokens.push({ a: new Set([k]), live: true, given: true });
      else { let m = -n; for (let i = tokens.length - 1; i >= 0 && m > 0; i--) if (tokens[i].live && tokens[i].a.has(k)) { tokens[i].live = false; m--; } }
      compact(); invEmit();
    },
    collect(aliases) { const a = new Set(aliases.map(inorm).filter(Boolean)); if (a.size) { tokens.push({ a, live: true }); compact(); invEmit(); } },
    all() { const o = {}; for (const t of tokens) if (t.live) for (const k of t.a) o[k] = (o[k] || 0) + 1; return o; },
  };
  function compact() { if (tokens.length > TOKENS_MAX) { const live = tokens.filter((t) => t.live); tokens.length = 0; tokens.push(...live.slice(-TOKENS_MAX)); } }

  // ------------------------------------------------------------------ groups
  const groups = createGroups(C);
  subs.push(groups.onChange((e, kind, names) => onGone(e, kind, names)));

  // ------------------------------------------------------------------ resolution helpers
  function resolve(ref, info) {
    if (ref == null || ref === '') return [];
    if (Array.isArray(ref)) return [...new Set(ref.flatMap((r) => resolve(r, info)))];
    if (typeof ref === 'object') return ref.pos ? [ref] : [];
    const s = str(ref);
    if (SELF.has(s)) { const e = info?.payload?.entity; return e && e.alive !== false ? [e] : []; }
    if (s === '@hero' || s === 'hero') return C.player ? [C.player] : [];
    if (s === '@owner') { const o = info?.cr?.owner; return o && o.alive !== false ? [o] : []; }
    return groups.get(s).filter((e) => e.alive !== false);
  }
  function place(ref, info) {
    if (ref == null || ref === '') return null;
    if (Array.isArray(ref) && ref.length >= 3 && ref.slice(0, 3).every((x) => Number.isFinite(+x))) return { pos: new THREE.Vector3(+ref[0], +ref[1], +ref[2]), yaw: 0 };
    const P = C.player;
    if (typeof ref === 'object' && ref.pos) return { pos: topOf(ref, new THREE.Vector3()), yaw: ref.yaw || 0 };
    const s = str(ref);
    if (s === '@front' && P?.pos) { const y = P.yaw || 0; return { pos: new THREE.Vector3(P.pos.x + Math.sin(y) * 2.5, P.pos.y, P.pos.z + Math.cos(y) * 2.5), yaw: y }; }
    if ((s === '@hero' || s === 'hero') && P?.pos) return { pos: P.pos.clone(), yaw: P.yaw || 0 };
    if (s === 'start' || s === '@start') { const sp = W?.spawnPoint; if (sp) return { pos: sp.pos.clone(), yaw: sp.yaw || 0 }; }
    if (s === '@checkpoint') { const cp = C.game?.checkpoint; if (cp) return { pos: cp.pos.clone(), yaw: cp.yaw || 0 }; }
    let list = resolve(s, info);
    if (!list.length) list = (C.entities || []).filter((e) => e.alive !== false && str(e.part?.props?.name) === s);
    if (!list.length) return null;
    const e = list.find((x) => /entry|entrance|spawn_point|warp|teleport|pad/.test(x.part?.type || '') && !x.inactive) || list.find((x) => !x.inactive) || list[0];
    return { pos: topOf(e, new THREE.Vector3()), yaw: e.yaw || 0 };
  }
  function itemMatches(e, name) {
    const n = inorm(name); if (!n) return true; if (!e?.part) return false;
    if (inorm(e.part.type) === n || inorm(e.part.props?.tag) === n || inorm(e.def?.label) === n) return true;
    if (groups.namesOf(e).some((g) => inorm(g.replace(/^#|^tag:/, '')) === n)) return true;
    return Array.isArray(e.def?.tags) && e.def.tags.some((t) => inorm(t) === n);
  }
  function allGone(g, kind) {
    const list = groups.get(g); if (!list.length) return false;
    let rel = list.filter((e) => { const k = groups.isGone(e); if (k) return k === kind || (kind === 'collected' && k === 'gone'); return goneKind(e) === kind; });
    if (!rel.length) rel = list;
    return rel.every((e) => groups.isGone(e) || e.alive === false);
  }
  const nOf = (w) => { const n = num(w.n ?? w.count ?? w.value, NaN); return Number.isFinite(n) ? Math.max(1, Math.round(n)) : Math.max(1, Math.ceil(groups.count(w.group) / 2)); };

  // ------------------------------------------------------------------ facade for actions.js
  const X = {
    ctx: C, R: null, groups, vars, flags, inv, resolve, place, time: () => time,
    schedule: (sec, fn) => schedule(sec, fn),
    log: (text, kind) => note(text, kind || 'info'),
    anim: (e, kind) => { if (!e?.visScale || kind === 'instant') return; const prev = anims.findIndex((a) => a.e === e); if (prev >= 0) anims.splice(prev, 1); anims.push({ e, t: 0, kind, dur: kind === 'build' ? 0.6 : kind === 'drop' ? 0.45 : 0.38 }); },
    caption(text, who, sec) {
      const line = who ? `${who}: ${text}` : text; const ui = cutsceneUI(); const tok = ++capTok;
      try { ui.caption(line); } catch (e) {}
      if (!ui.mounted) C.game?.toast?.(line);
      schedule(sec, () => { if (tok === capTok) { try { ui.caption(null); } catch (e) {} } });
      try { C.events?.emit?.('ruleSay', { text, who: who || null }); } catch (e) {}
    },
  };

  // ------------------------------------------------------------------ scheduling
  function schedule(sec, fn, a, info) {
    if (queue.length >= QUEUE_MAX) { note('Too many delayed actions are waiting; some were dropped.', 'budget'); return; }
    const at = time + Math.max(0, num(sec, 0)); const it = { at, seq: ++seq, fn: fn || null, a: a || null, info: info || null };
    let lo = 0, hi = queue.length; while (lo < hi) { const mid = (lo + hi) >> 1; if (queue[mid].at <= at) lo = mid + 1; else hi = mid; }
    queue.splice(lo, 0, it);
  }
  function runOne(a, info) {
    if (disposed || !a) return true;
    if (budget <= 0) { if (deferred.length < QUEUE_MAX) deferred.push({ a, info }); else if (!dropNoted) { dropNoted = true; note('So much is happening at once that some actions were skipped.', 'budget'); } stats.deferred++; overflow++; return true; }
    budget--; stats.actions++;
    if (a.show && !info?.showDone && showIt(a, info)) return true;
    try { return runAction(X, a, info || {}) !== false; } catch (err) { stats.errors++; note(`"${a.do}" failed: ${err?.message || err}`, 'error'); console.error('[rules]', err); return true; }
  }
  function runList(acts, info) {
    for (const a of acts) {
      const d = num(a.delay, 0);
      if (d > 0) { schedule(d, null, a, info); continue; }
      const ok = runOne(a, info);
      if (!ok && info.then && a.do === 'take' && info.cr) {
        info.cr.latched = false; // the hero may come back with enough
        const el = info.cr.r.else; if (el.length) runList(el, { ...info, then: false });
        return;
      }
    }
  }
  // "Show it": a micro-cutscene framing the action's targets; the action plays when the camera arrives.
  function showIt(a, info) {
    const dir = C.director; if (!dir?.play || dir.active || time < showUntil) return false;
    const list = resolve(a.entity ?? a.group ?? a.target ?? a.to, info).filter((e) => e !== C.player); if (!list.length) return false;
    const c = new THREE.Vector3(); let rad = 0; for (const e of list) c.add(centreOf(e, _v)); c.multiplyScalar(1 / list.length);
    for (const e of list) rad = Math.max(rad, e.pos.distanceTo(c));
    const P = C.player; const from = P?.pos ? _w.set(P.pos.x - c.x, 0, P.pos.z - c.z) : _w.set(0, 0, 1);
    if (from.lengthSq() < 1e-4) from.set(0, 0, 1); from.normalize();
    const dist = Math.min(24, Math.max(8, rad * 2 + 7));
    const cam = c.clone().addScaledVector(from, dist); cam.y += dist * 0.45 + 1.5;
    let ok = false; try { ok = dir.play([{ pos: cam, look: c.clone(), dur: 0.9, hold: 1.6, ease: 'smooth' }], { letterbox: true, lockControls: true, skippable: true, freeze: false, priority: 1 }) !== false; } catch (e) { ok = false; }
    if (!ok) return false;
    showUntil = time + 2.6;
    schedule(0.9, null, { ...a, show: false }, { ...info, showDone: true });
    return true;
  }

  // ------------------------------------------------------------------ firing
  const live = (cr) => !!cr && !cr.disabled && !cr.latched && !disposed;
  function loop(crs, trigger, runaway = false) {
    if (crs.every((c) => c.disabled)) return;
    stats.loops++;
    const ring = [...new Set(chain.map((c) => c.name))];
    for (const cr of crs) { cr.disabled = true; cr.why = 'loop'; }
    const names = [...new Set([...ring, crs[0]?.name].filter(Boolean))];
    const text = runaway ? `"${crs[0]?.name}" went off more than ${RUNAWAY} times in one second (it keeps setting itself off), so it is paused.` : names.length > 1 ? `These rules keep setting each other off: ${names.join(' → ')} → ${names[0]}. "${crs[0]?.name}" is paused.` : `"${crs[0]?.name}" keeps setting itself off, so it is paused.`;
    push({ t: time, kind: 'loop', rule: crs[0]?.r.id ?? null, name: crs[0]?.name ?? null, trigger, actions: [], ring, text });
    try { C.events?.emit?.('ruleLoop', { rules: crs.map((c) => c.r.id), ring }); } catch (e) {}
  }
  function exec(cr, p, trigger) {
    const each = cr.r.eachOnce && p.entity ? (cr.st.each ||= new Set()) : null;
    const past=each&&p.entity.part?.id;
    if (each?.has(p.entity)||past&&cr.remembered?.includes(past)) return;
    if (time - (cr.winT ?? -9) >= 1) { cr.winT = time; cr.winN = 0; }
    if (++cr.winN > RUNAWAY) { loop([cr], trigger, true); return; }
    cr.fired++; stats.fired++; C.rewind?.stays.fired(cr, p.entity, trigger);
    const [ok, why] = conds(cr, p);
    if (trigger === 'calendar') p.matched = ok;
    if (ok && each) each.add(p.entity);
    const acts = ok ? cr.r.then : cr.r.else;
    if (ok && cr.r.once) cr.latched = true;
    if(ok&&past&&C.journey?.rules)(cr.remembered ||= []).push(past);
    push({ t: time, kind: ok ? 'fired' : 'blocked', rule: cr.r.id, name: cr.name, trigger, ok, why, actions: acts.map((a) => a.do),
      text: ok ? `${cr.name} — fired` : `${cr.name} — conditions not met (${why})${acts.length ? '; otherwise ran' : ''}` });
    if (!acts.length) return;
    chain.push(cr);
    const run = () => runList(acts, { cr, payload: p, trigger, then: ok });
    try { if (C.rewind && p.entity && p.entity !== C.player) C.rewind.stays.as(p.entity, run); else run(); } finally { chain.pop(); }
  }
  function trip(cr, payload, trigger) {
    if (!live(cr)) return false;
    if (depth >= LIMITS.cascadeDepth) { loop([cr], trigger); return false; }
    depth++; try { exec(cr, payload || {}, trigger || cr.r.when.on); } finally { depth--; }
    return true;
  }
  function fireRaw(trigger, p) {
    const list = byTrig.get(trigger); if (!list || !list.length || disposed) return 0;
    const hits = []; for (const cr of list) { let m = false; try { m = live(cr) && match(cr, p, trigger); } catch (e) { m = false; } if (m) hits.push(cr); }
    if (!hits.length) return 0;
    if (depth >= LIMITS.cascadeDepth) { loop(hits, trigger); return 0; }
    depth++; try { for (const cr of hits) if (live(cr)) exec(cr, p, trigger); } finally { depth--; }
    return hits.length;
  }
  const gm = (g, p, cr) => {
    if (g == null || g === '') return true; g = str(g);
    if (g === '@owner') return !!cr?.owner && p.entity === cr.owner;
    if (Array.isArray(p.groups) && p.groups.includes(g)) return true;
    if (p.group != null && (Array.isArray(p.group) ? p.group.map(str).includes(g) : str(p.group) === g)) return true;
    return !!(p.entity && groups.has(p.entity, g));
  };
  const hitBy = (hit) => { const k = lc(hit?.kind); if (k === 'pound' || k === 'crush') return 'pound'; if (k === 'head' || k === 'stomp') return k; if (hit?.thrown || ['thrown', 'prop', 'blunt', 'ball', 'throw'].includes(k)) return 'thrown'; return 'attack'; };
  const byMatch = (want, got) => { want = lc(want); if (!want || want === 'anything' || want === 'any') return true; if (want === 'jump') return got === 'head' || got === 'stomp'; if (want === 'ground pound') return got === 'pound'; return want === got; };
  function match(cr, p, trig) {
    const w = cr.r.when;
    switch (trig) {
      case 'levelStart': case 'heroHurt': case 'heroDown': case 'gameOver': case 'timer': case 'every': return true;
      case 'collectedAny': case 'defeatedAny': return gm(w.group, p, cr);
      case 'collectedN': return gm(w.group, p, cr) && (!p._internal || !w.group || groups.got(w.group) === nOf(w));
      case 'collectedAll': return !!w.group && gm(w.group, p, cr) && (!p._internal || allGone(w.group, 'collected'));
      case 'defeatedN': return gm(w.group, p, cr) && (!p._internal || !w.group || groups.defeated(w.group) === nOf(w));
      case 'defeatedAll': return !!w.group && gm(w.group, p, cr) && (!p._internal || allGone(w.group, 'defeated'));
      case 'broken': return gm(w.group, p, cr) && (!w.all || !p._internal || allGone(w.group, 'broken'));
      case 'hit': return gm(w.group, p, cr) && byMatch(w.by, p.by ?? hitBy(p.hit));
      case 'channelOn': case 'channelOff': return !normChannel(w.channel) || normChannel(w.channel) === normChannel(p.channel);
      case 'varCompare': return (!str(w.var) || str(w.var) === str(p.var)) && compare(vars.get(w.var), opOf(w.op), num(w.value, 10));
      case 'varChanged': return !str(w.var) || str(w.var) === str(p.var);
      case 'controlMode': return !w.value || w.value === p.value;
      case 'moveUsed': {
        const want = lc(w.value ?? w.move);
        return !want || want === 'any' ? !p.basic : want === lc(p.name) || want === lc(p.ability);
      }
      case 'itemHeld': { const want = w.item ?? w.value; return !want || inorm(want) === inorm(p.item) || (!!p.entity && itemMatches(p.entity, want)); }
      case 'talkedTo': return gm(w.group, p, cr) && (!w.branch || lc(w.branch) === lc(p.branch));
      case 'moverArrived': { if (!gm(w.group, p, cr)) return false; const at = lc(w.at ?? w.value); if (!at || at === 'any') return true; if (at === 'end' && (p.end || (p.at == null && p.node == null && p.name == null))) return true; if (at === 'start' && (p.end === 'start' || p.node === 0)) return true; return [p.at, p.node, p.nodeName, p.name].some((v) => v != null && at === lc(v)); }
      case 'objectiveDone': return idMatch(w.id ?? w.goal, p);
      case 'checkpoint': return gm(w.group, p, cr);
      case 'gameFlag': return str(w.flag) === str(p.flag);
      case 'clothes': return (w.how || 'on') === p.how && (!w.value || str(w.value) === str(p.key));
      case 'powerChanged': { const want = str(w.power ?? w.value); if (want && want !== str(p.id)) return false; return w.lost ? p.gained === false : p.gained !== false; }
      case 'timerEnd': return !str(w.name) || str(w.name) === str(p.name);
      // rhythm rules (Beat Clock, ctx.events 'beat'): every N beats (n / every), optionally only on beat B of the bar (1..sig) or on 'bar'
      case 'onBeat': { const every = Math.max(1, Math.round(num(w.n ?? w.every, 1))); if (p.n % every !== 0) return false; const b = w.beat ?? w.value; if (b == null || b === '') return true; return lc(b) === 'bar' ? p.beat === 0 : +b === p.beat + 1; }
      case 'enter': case 'leave': case 'enemyEnters': case 'delivered': return !str(w.zone) || str(w.zone) === str(p.zone);
      default: { // kit triggers (vocab.registerTrigger) may carry their own slot matcher; the GROUP slot then matches as usual
        const T = TRIGGERS[trig];
        if (T && typeof T.match === 'function') { let ok = true; try { ok = !!T.match(w, p); } catch (e) { ok = false; } if (!ok) return false; }
        return gm(w.group, p, cr);
      }
    }
  }
  function idMatch(want, p) {
    if (want == null || want === '') return true;
    if (lc(want) === 'all') return !!C.objectives?.allDone;
    const ob = p.objective || C.objectives?.list?.[p.id];
    if (typeof want === 'number' || /^\d+$/.test(str(want))) return +want === +p.id;
    const s = lc(want); return !!ob && (lc(ob.label) === s || lc(ob.type) === s || lc(ob.tag) === s);
  }

  // ------------------------------------------------------------------ conditions
  function evalCond(c, p) {
    if (c.var != null) return compare(vars.get(c.var), opOf(c.op, '>='), num(c.value, 0));
    if (c.flag != null) return flags.get(c.flag) === !(c.is === false || c.on === false || c.value === false);
    if (c.item != null) return haveItem(X, c.item) >= Math.max(1, num(c.n ?? c.value, 1));
    if (c.zone != null) return zoneHas(groups, c.zone, C.player) === (c.inside !== false);
    if (c.channel != null) return !!C.signals?.get?.(c.channel) === (c.on !== false && c.value !== false);
    if (c.group != null && c.state) return groupState(c.group, lc(c.state), p);
    if (c.group != null) {
      const which = c.which || (c.gone ? 'gone' : c.collected != null ? 'collected' : c.defeated != null ? 'defeated' : c.broken != null ? 'broken' : 'alive');
      const v = num(c.value, num(c.n, typeof c[which] === 'number' ? c[which] : 1));
      const g = str(c.group);
      const have = which === 'gone' ? groups.collected(g) : which === 'collected' ? groups.got(g) : which === 'defeated' ? groups.defeated(g) : which === 'broken' ? groups.broken(g) : groups.alive(g);
      return compare(have, opOf(c.op, '>='), v);
    }
    if (c.wearing != null) return !!C.wardrobe?.wearing(str(c.wearing)) === (c.is !== false);
    if (c.owns != null) return !!C.wardrobe?.owns(str(c.owns)) === (c.is !== false);
    if (c.power != null) return !!C.player?.hasPowerup?.(str(c.power));
    // quest kit ability (ctx.kits.quest); without the kit, the 'ability:<id>' flag / item it mirrors
    if (c.quest != null) { const s = C.quests?.state(str(c.quest)) || 'none', want = str(c.state) || 'done'; return want === 'started' ? s !== 'none' : s === want; }
    if (c.goal != null) return !!C.objectives?.reached?.(str(c.goal)) === (c.is !== false);
    if (c.played != null) return ((C.crew?.played || 'me') === str(c.played || 'me')) === (c.is !== false);
    if (c.skill != null) return !!C.growth?.knows?.(str(c.skill).replace('skill:', '')) === (c.is !== false);
    if (c.ability != null) { const id = lc(c.ability).replace(/\s+/g, '_'); const Q = C.kits?.quest; const has = Q?.has ? !!Q.has(id) : flags.get('ability:' + id) === true || haveItem(X, 'ability:' + id) > 0; return has === (c.has !== false); }
    if (c.day != null) return !!C.clock?.days?.count && dayMatches(c.day, C.clock.days.day);
    if (c.daysLeft != null) return C.clock?.days?.left != null && C.clock.days.left <= +c.daysLeft;
    if (c.calendar != null) return matchesSchedule(c.calendar, C.clock, C.weather?.kind, C.save);
    if (c.time != null) { const k = C.clock; const t = lc(c.time); if (!k) return t === 'day'; if (t === 'night') return !!k.isNight; if (t === 'day') return !k.isNight; return lc(k.phase) === t; }
    if (c.chance != null) return rng() * 100 < num(c.chance, 50);
    if (c.stat != null) { const g = C.game || {}; const s = /^sparks?$/.test(lc(c.stat)) ? 'coins' : lc(c.stat); const v = s === 'level' || s === 'levels' ? C.growth?.level ?? 1 : s.startsWith('stat:') ? (C.growth?.value?.(s.slice(5)) ?? 0) : s === 'score' ? g.score?.get?.('player') ?? 0 : s === 'time' ? g.time ?? time : s === 'lives' ? (C.lives?.limited ? C.lives.left : Infinity) : /^hearts?$/.test(s) ? +(g.health ?? g.hearts) || 0 : +g[s.endsWith('s') ? s : s + 's'] || +g[s] || 0; return compare(v, opOf(c.op, '>='), num(c.value, 1)); }
    if (c.rule != null) { const cr = findRule(c.rule); return !!cr && (cr.fired > 0) === (c.fired !== false); }
    return true;
  }
  function groupState(g, st, p) {
    const list = resolve(g, { payload: p }); if (!list.length) return st === 'gone' || st === 'hidden';
    const isOpen = (e) => (e.isOpen != null ? !!e.isOpen : typeof e.open === 'boolean' ? e.open : e.state === 'open' ? true : !!e.inactive);
    const moving = (e) => !!(e.mover || C.motion?.get?.(e))?.playing;
    return list.every((e) => {
      switch (st) {
        case 'open': return isOpen(e); case 'closed': return !isOpen(e);
        case 'moving': return moving(e); case 'stopped': return !moving(e);
        case 'there': case 'visible': case 'active': return e.alive !== false && !e.inactive;
        case 'gone': case 'hidden': return e.alive === false || !!e.inactive;
        case 'locked': return !!e.locked; case 'unlocked': return !e.locked;
        default: return false;
      }
    });
  }
  function explainCond(c) {
    if (!c) return 'no condition';
    const base = describeCondition(c);
    if (c.var != null) return `${base}; ${c.var} is ${vars.get(c.var)}`;
    if (c.item != null) return `${c.not ? 'the hero must not have' : 'needs'} ${c.n ?? 1} ${c.item}; the hero has ${haveItem(X, c.item)}`;
    if (c.group != null && !c.state) return `${base}; ${groups.alive(str(c.group))} still there`;
    return base + ' is false';
  }
  function conds(cr, p) {
    const list = cr.r.if; if (!list.length) return [true, null];
    const any = cr.r.any === true || cr.r.ifMode === 'any';
    let first = null;
    for (const c of list) {
      let v; try { v = evalCond(c, p); } catch (e) { v = false; }
      if (c.not) v = !v;
      if (any && v) return [true, null];
      if (!any && !v) return [false, explainCond(c)];
      if (!v && !first) first = c;
    }
    return any ? [false, explainCond(first)] : [true, null];
  }

  // ------------------------------------------------------------------ engine signals -> triggers
  function onVar(n, old, x) {
    try { C.events?.emit?.('ruleVar', { name: n, value: x, old }); } catch (e) {}
    fireRaw('varChanged', { var: n, value: x, old });
    checkVar(n);
  }
  function checkVar(n) {
    for (const cr of byTrig.get('varCompare') || []) {
      const w = cr.r.when; if (n != null && str(w.var) !== n) continue;
      const now = compare(vars.get(w.var), opOf(w.op), num(w.value, 10));
      if (now && !cr.st.prev) { cr.st.prev = true; trip(cr, { var: str(w.var), value: vars.get(w.var) }, 'varCompare'); }
      cr.st.prev = now;
    }
  }
  function checkFlags() {
    for (const cr of byTrig.get('gameFlag') || []) { const now = flags.get(cr.r.when.flag); if (now && !cr.st.prev) { cr.st.prev = true; trip(cr, { flag: str(cr.r.when.flag) }, 'gameFlag'); } cr.st.prev = now; }
  }
  const tokenOf = (e, names = groups.namesOf(e)) => [e.part?.type, e.part?.props?.tag, e.def?.label, ...names.filter((n) => !n.startsWith('cat:')).map((n) => n.replace(/^#|^tag:/, ''))].filter(Boolean);
  function onGone(e, kind, names) {
    if (kind === 'added') { instrument(e); if (ready && typeof e.partRules === 'function') { addPartRules(e); reindex(); } return; }
    if (disposed) return;
    const p = { entity: e, groups: names, kind, _internal: true };
    if (kind === 'collected') {
      inv.collect(tokenOf(e, names));
      fireRaw('collectedAny', p); orderStep(e, 'collected');
    }
    if (kind === 'collected' || kind === 'gone') { fireRaw('collectedN', p); fireRaw('collectedAll', p); }
    else if (kind === 'defeated') { fireRaw('defeatedAny', p); fireRaw('defeatedN', p); fireRaw('defeatedAll', p); }
    else if (kind === 'broken') fireRaw('broken', p);
    try { C.events?.emit?.('ruleGroup', { entity: e, kind, groups: names }); } catch (err) {}
  }
  function onHit(e, hit) {
    if (!e || disposed || e === C.player) return;
    if (time - (e.__rulesHitT ?? -9) < 0.2) return; e.__rulesHitT = time;
    const names = groups.namesOf(e);
    fireRaw('hit', { entity: e, groups: names, by: hitBy(hit), hit, _internal: true });
    orderStep(e, 'hit');
  }
  // Wrap members of hit / in-order groups so plain parts (a slab, a block) report hits: onHit (pound, melee, projectiles via hittable),
  // and player contacts from below (head bonk) or above (stomp). Actors already report through ctx.hitHooks.
  function instrument(e, force = false) {
    if (!e || e === C.player || e.__rulesHook) return;
    if (!force) { if (!(hitGroups.size || orderGroups.size)) return; const names = groups.namesOf(e); if (!names.some((n) => hitGroups.has(n) || orderGroups.has(n))) return; }
    e.__rulesHook = true;
    if (!e.isActor) {
      const orig = e.onHit;
      e.onHit = function (hit, c) { let r; if (typeof orig === 'function') r = orig.call(this, hit, c); onHit(e, hit); return r; };
      if (typeof e.onProjectileHit !== 'function') e.hittable = true;
    }
    const oc = e.onPlayerContact;
    e.onPlayerContact = function (pl, contact, c) { const r = typeof oc === 'function' ? oc.call(this, pl, contact, c) : undefined; const k = contact?.kind; if (k === 'head' || k === 'stomp') onHit(e, { kind: k, from: pl }); return r; };
  }
  function orderStep(e, how) {
    for (const cr of byTrig.get('inOrder') || []) {
      const w = cr.r.when; if (lc(w.how || 'hit') !== how || !live(cr) || !groups.has(e, str(w.group))) continue;
      const st = cr.st; st.step ??= 0;
      if (!st.list || st.list.length !== groups.count(w.group)) st.list = [...groups.get(w.group)].map((m, i) => [m, num(m.part?.props?.$order, i)]).sort((a, b) => a[1] - b[1]).map((x) => x[0]);
      const idx = st.list.indexOf(e); if (idx < 0) continue;
      if (idx === st.step) {
        st.step++;
        try { C.audio?.play?.('blip', { pos: e.pos, pitch: 0.9 + 0.12 * st.step }); C.particles?.burst?.('sparkle', centreOf(e, _v), { count: 8 }); } catch (err) {}
        try { C.events?.emit?.('ruleOrder', { rule: cr.r.id, step: st.step, of: st.list.length }); } catch (err) {}
        if (st.step >= st.list.length) { st.step = 0; trip(cr, { entity: e, groups: groups.namesOf(e) }, 'inOrder'); }
      } else if (idx > st.step || how === 'collected') {
        const had = st.step; st.step = idx === 0 ? 1 : 0;
        if (had > 0) { try { C.audio?.play?.('kick', { pos: e.pos, pitch: 0.55 }); } catch (err) {} note(`${cr.name}: wrong order, start again`, 'cond'); try { C.events?.emit?.('ruleOrder', { rule: cr.r.id, step: st.step, of: st.list.length, reset: true }); } catch (err) {} }
      }
    }
  }
  const groundOwner = (P) => { if (!P || P.dead) return null; const g = P.grounded || P.body?.grounded ? P.groundCollider || P.body?.groundCollider : null; const o = g?.owner; return o && o !== P && o.alive !== false ? o : null; };

  // events
  const on = (name, fn) => { if (C.events?.on) subs.push(C.events.on(name, fn)); };
  on('enemyDied', (d) => { if (d?.entity) groups.markDefeated(d.entity); });
  on('playerHurt', (d) => { if ((d?.amount ?? 1) > 0) fireRaw('heroHurt', { amount: d?.amount ?? 1, from: d?.from ?? null }); });
  on('playerDied', (d) => fireRaw('heroDown', { reason: d?.reason ?? null }));
  on('gameOver', (d) => fireRaw('gameOver', { reason: d?.reason ?? null }));
  on('powerup', (d) => fireRaw('powerChanged', { id: d?.id, gained: d?.gained !== false }));
  on('clothes', (d) => { if (byTrig.get('clothes')?.length) fireRaw('clothes', { key: d?.key, how: d?.how }); });
  on('beat', (d) => { if (byTrig.get('onBeat')?.length) fireRaw('onBeat', { n: d?.n | 0, beat: d?.beat | 0, bar: d?.bar | 0 }); });
  on('playerMove', (d) => { if (byTrig.get('moveUsed')?.length) fireRaw('moveUsed', { name: d?.name, ability: d?.ability, basic: d?.basic }); });
  on('checkpoint', (d) => {
    const pos = d?.pos; let ent = null;
    if (pos) { let best = 16; for (const e of C.world?.entitiesInRadius?.(pos, 4, (x) => x !== C.player && !x.isActor) || []) { const dd = e.pos.distanceToSquared(pos); if (dd < best) { best = dd; ent = e; } } }
    fireRaw('checkpoint', { entity: ent, groups: ent ? groups.namesOf(ent) : [], pos });
  });
  on('objective', (d) => { if (d?.done && d.index != null) fireRaw('objectiveDone', { id: d.index, objective: d.list?.[d.index] }); });
  on('dialogue', (d) => {
    if (d?.kind && d.kind !== 'dialogue') return;
    const hub = C._npcHub;
    if (d?.open) { talk.dlg = hub?.dlg || null; talk.npc = hub?.dlg?.npc || hub?.panel?.owner || null; return; }
    const npc = talk.npc, dlg = talk.dlg; talk.npc = null; talk.dlg = null;
    if (npc) fireRaw('talkedTo', { entity: npc, groups: groups.namesOf(npc), branch: dlg?.picked?.label ?? dlg?.picked?.ch ?? null });
  });
  if (C.signals?.subscribe) subs.push(C.signals.subscribe((ch, isOn) => fireRaw(isOn ? 'channelOn' : 'channelOff', { channel: ch })));
  // The signal bus has its own depth guard; when it swallows a fan-out that a rule caused, name and pause that rule chain.
  if (C.signals?.onLoop) subs.push(C.signals.onLoop(() => { if (chain.length) { const cr = chain[chain.length - 1]; chain.pop(); try { loop([cr], 'channelOn'); } finally { chain.push(cr); } } }));
  const hook = { name: 'rules', post: (e, hit) => { if (hitGroups.size || orderGroups.size || byTrig.get('hit')?.length) onHit(e, hit); } };
  if (Array.isArray(C.hitHooks)) C.hitHooks.push(hook);
  // World sets _rulesTearing natively while restart / dispose tear everything down: that mass removal is not "collected".
  Object.defineProperty(groups, 'ignoreRemovals', { get: () => !!(W && (W._rulesTearing || W._tearingDown)) || disposed, set: () => {}, configurable: true });

  // ------------------------------------------------------------------ compile
  function refWarnings(cr, warnings) {
    const r = cr.r, w = r.when, miss = [];
    const chk = (g, what) => {
      if (g == null || g === '' || typeof g !== 'string') return; const s = str(g);
      if (SELF.has(s) || s.startsWith('@') || s === 'hero' || s === 'enemy' || s === 'enemies' || s === 'any' || s === 'anything' || s === 'start') return;
      if (groups.count(s) === 0 && !(C.entities || []).some((e) => str(e.part?.props?.name) === s)) miss.push(`"${s}" has no parts${what}`);
    };
    chk(w.group, ', so this can never happen'); chk(w.zone, ' (zone)'); if (w.who && w.who !== 'hero') chk(w.who, '');
    for (const c of r.if) { chk(c.group, ' (condition)'); chk(c.zone, ' (condition)'); }
    for (const a of [...r.then, ...r.else]) { if (a.do !== 'say' && a.do !== 'setVar' && a.do !== 'addVar' && a.do !== 'waterLevel' && a.do !== 'drain') chk(a.group ?? a.target, ` (${a.do})`); if (a.do === 'teleport') chk(a.to ?? a.at, ' (teleport)'); }
    if ((w.on === 'collectedN' || w.on === 'defeatedN') && w.group && Number.isFinite(+w.n) && +w.n > groups.count(w.group) && groups.count(w.group) > 0) miss.push(`only ${groups.count(w.group)} in "${w.group}"`);
    cr.missing = miss; for (const m of miss) warnings.push(`${cr.name}: ${m}`);
  }
  function addRule(raw, i, errors, warnings, owner) {
    const r = normalizeRule(raw, i);
    if (!r) { errors.push(`Rule ${i + 1}${raw?.name ? ` "${raw.name}"` : ''} skipped: unknown trigger "${raw?.when?.on}"`); return null; }
    const dropped = asArr(raw.then).length + asArr(raw.else).length - r.then.length - r.else.length;
    while (byId.has(r.id)) r.id += '_';
    const cr = { r, name: r.name || autoTitle(r), fired: 0, latched: false, disabled: !r.enabled, why: r.enabled ? null : 'off', st: { slot: compiled.length % 5 }, owner: owner || null, missing: [] };
    if (dropped > 0) warnings.push(`${cr.name}: ${dropped} unknown action(s) ignored`);
    refWarnings(cr, warnings);
    const memory=C.journey?.rules,record=memory?.events?.[JSON.stringify(r.id)];
    if(record){cr.latched=!!record.latched;cr.fired=record.fired||0;cr.remembered=record.each||[]}
    compiled.push(cr); byId.set(r.id, cr);
    return cr;
  }
  function reindex() {
    byTrig = new Map(); hitGroups = new Set(); orderGroups = new Set();
    for (const cr of compiled) {
      const t = cr.r.when.on; let l = byTrig.get(t); if (!l) byTrig.set(t, (l = [])); l.push(cr);
      if (t === 'hit' && str(cr.r.when.group) === '@owner') instrument(cr.owner, true);
      else if (t === 'hit' && cr.r.when.group) hitGroups.add(str(cr.r.when.group));
      if (t === 'inOrder' && cr.r.when.group && lc(cr.r.when.how || 'hit') === 'hit') orderGroups.add(str(cr.r.when.group));
    }
    R.rules = compiled.map((c) => c.r);
    for (const g of [...hitGroups, ...orderGroups]) for (const e of groups.get(g)) instrument(e);
  }
  // Parts may contribute rules (rule-driven helpers: poof block, reward spot, timer): entity.partRules(ctx) -> Rule[] using '@owner'.
  function addPartRules(e) {
    if (!e || e.__rulesAdded || e.alive === false) return; e.__rulesAdded = true;
    let list = []; try { list = asArr(e.partRules(C)); } catch (err) { console.error('[rules] partRules ' + e.part?.type, err); return; }
    const errors = [], warnings = [];
    list.forEach((r, i) => { const cr = addRule({ ...r, id: r.id ?? `${e.part?.type || 'part'}:${e.id ?? compiled.length}:${i}` }, compiled.length, errors, warnings, e); if (cr) cr.fromPart = true; });
    for (const m of errors) note(m, 'error');
  }
  function findRule(idOrName) { if (idOrName == null) return null; const s = str(idOrName); return byId.get(s) || compiled.find((c) => c.name === s || c.r.name === s) || null; }

  // ------------------------------------------------------------------ polling (per update)
  function polls(dt) {
    const P = C.player;
    // standing
    const owner = groundOwner(P);
    if (owner) { stand.off = 0; if (owner !== stand.on) { stand.on = owner; orderStep(owner, 'stoodOn'); } }
    else if (stand.on && (stand.off += dt) > 0.12) stand.on = null;
    for (const cr of byTrig.get('stoodOn') || []) {
      const w = cr.r.when, st = cr.st;
      const m = owner && (!w.group || (str(w.group) === '@owner' ? owner === cr.owner : groups.has(owner, str(w.group)))) ? owner : null;
      if (m) {
        st.off = 0;
        if (m !== st.on) { st.on = m; st.t = 0; st.done = false; } else st.t += dt;
        if (!st.done && st.t >= num(w.for, 0)) { st.done = true; trip(cr, { entity: m, groups: groups.namesOf(m) }, 'stoodOn'); }
      } else if (st.on && (st.off = (st.off || 0) + dt) > 0.12) st.on = null;
    }
    // zones
    for (const t of ['enter', 'leave', 'enemyEnters']) for (const cr of byTrig.get(t) || []) pollZone(cr, t, P);
    // held items
    const held = P?.loadout?.carry?.item || null;
    for (const cr of byTrig.get('itemHeld') || []) {
      const w = cr.r.when; const want = w.item ?? w.value ?? w.group;
      const now = !!held && held.alive !== false && itemMatches(held, want) && (!w.zone || zoneHas(groups, w.zone, P));
      if (now && !cr.st.prev) trip(cr, { entity: held, item: str(want) }, 'itemHeld');
      cr.st.prev = now;
    }
    const slow = frame % 5 === 0, slower = frame % 10 === 0;
    if (slow) {
      for (const cr of byTrig.get('delivered') || []) {
        const w = cr.r.when, st = cr.st; st.map ||= new Map();
        for (const m of groups.get(str(w.group))) {
          if (m.alive === false) { st.map.delete(m); continue; }
          const now = zoneHas(groups, w.zone, m) && held !== m; const was = st.map.get(m) || false;
          if (now !== was) { st.map.set(m, now); if (now && st.primed) trip(cr, { entity: m, zone: str(w.zone), groups: groups.namesOf(m) }, 'delivered'); }
        }
        st.primed = true;
      }
      for (const cr of byTrig.get('allAtOnce') || []) {
        const w = cr.r.when; const how = lc(w.how || 'stoodon'); const list = groups.get(str(w.group)).filter((e) => e.alive !== false);
        const now = list.length > 0 && list.every((m) => pressed(m, how, owner));
        if (now && !cr.st.prev) trip(cr, { groups: [str(w.group)] }, 'allAtOnce');
        cr.st.prev = now;
      }
      for (const cr of byTrig.get('calendar') || []) {
        if (!live(cr)) continue;
        const w = cr.r.when, st = cr.st, cal = C.clock?.calendar;
        const now = matchesSchedule(w.value, C.clock, C.weather?.kind, C.save);
        const key = '@date/' + (C.gameInfo?.levelId || C.level?.name || '') + '/' + cr.r.id;
        const onceDay = w.repeat === 'daily' && cal;
        const claimed = C.save?.data?.vars?.[key] ?? st.claimed;
        const day = cal?.day;
        const entry = !st.prev || (onceDay && st.lastDay !== day);
        st.prev = now; st.lastDay = day;
        if (!now || !entry || (onceDay && claimed != null && day <= claimed) || (w.repeat === 'save' && claimed)) continue;
        // Capture the triggering date before any action advances the clock.
        const payload = { date: cal?.date, season: cal?.season, hours: C.clock?.hours };
        if (trip(cr, payload, 'calendar') && payload.matched && (onceDay || w.repeat === 'save')) {
          st.claimed = onceDay ? day : 1;
          C.save?.setVar?.(key, st.claimed);
        }
      }
      for (const cr of byTrig.get('timeOfDay') || []) {
        const k = C.clock; if (!k?.active) continue; const w = cr.r.when, st = cr.st, h = +k.hours || 0;
        if (Number.isFinite(+w.value) && w.value !== '' && w.value !== null) { const t = ((+w.value % 24) + 24) % 24; if (st.prevH != null && (h >= st.prevH ? st.prevH < t && t <= h : t > st.prevH || t <= h)) trip(cr, { hours: h }, 'timeOfDay'); st.prevH = h; }
        else { const now = lc(k.phase) === lc(w.value); if (now && !st.prev) trip(cr, { phase: k.phase }, 'timeOfDay'); st.prev = now; }
      }
    }
    if (slower) {
      for (const cr of byTrig.get('seen') || []) pollSeen(cr);
      // fallbacks for parts that set flags without despawning
      for (const t of ['broken', 'collectedAny', 'collectedN', 'collectedAll']) for (const cr of byTrig.get(t) || []) {
        const g = str(cr.r.when.group); if (!g) continue;
        for (const m of groups.get(g)) { if (groups.isGone(m)) continue; if (m.broken === true) groups.markBroken(m); else if (m.collected === true && t !== 'broken') groups.markCollected(m); }
      }
    }
    if (frame % 25 === 0) checkFlags();
  }
  function pollZone(cr, t, P) {
    const w = cr.r.when, zone = str(w.zone); if (!zone) return;
    const who = t === 'enemyEnters' ? str(w.group) || 'enemy' : str(w.who) || 'hero';
    const hero = who === 'hero' || who === '@hero';
    if (!hero && frame % 5 !== cr.st.slot) return;
    const st = cr.st; st.inside ||= new Map();
    let cands;
    if (hero) cands = P && !P.dead ? [P] : [];
    else if (who === 'enemy' || who === 'enemies' || who === 'any' || who === 'anything') {
      const any = who === 'any' || who === 'anything'; cands = any && P ? [P] : []; const seen = new Set();
      for (const z of groups.get(zone)) {
        const sz = Array.isArray(z.def?.size) ? z.def.size : [4, 4, 4]; const r = 0.5 * Math.hypot((+sz[0] || 1) * (z.scale?.x || 1), (+sz[2] || 1) * (z.scale?.z || 1)) + 3;
        const near = C.world?.entitiesInRadius ? C.world.entitiesInRadius(z.pos, r, (e) => (any ? e.isActor : e.isEnemy) && e !== P) : (C.entities || []).filter((e) => (any ? e.isActor : e.isEnemy));
        for (const e of near) if (!seen.has(e) && e.alive !== false && !e.inactive) { seen.add(e); cands.push(e); }
      }
    } else cands = groups.get(who).filter((e) => e.alive !== false && !e.inactive);
    const cs = new Set(cands);
    for (const e of cands) {
      const now = zoneHas(groups, zone, e); const was = st.inside.get(e) || false;
      if (now === was) continue;
      st.inside.set(e, now);
      if (!st.primed) continue;
      if ((now && t !== 'leave') || (!now && t === 'leave')) trip(cr, { entity: e, zone, who, groups: e === P ? [] : groups.namesOf(e) }, t);
    }
    for (const [e, was] of st.inside) if (!cs.has(e)) { st.inside.delete(e); if (was && t === 'leave' && st.primed && e === P) trip(cr, { entity: e, zone, who }, t); }
    st.primed = true;
  }
  function pressed(m, how, owner) {
    if (how === 'lit' || how === 'on') { const pr = m.part?.props || {}; return m.on === true || m.lit === true || m.isOn === true || m.state === true || !!C.signals?.get?.(pr.out ?? pr.channel); }
    if (how === 'active' || how === 'there') return !m.inactive;
    if (how === 'open') return m.isOpen === true;
    if (owner === m) return true;
    const sz = Array.isArray(m.def?.size) ? m.def.size : [1, 1, 1]; const r = 0.5 * Math.hypot((+sz[0] || 1) * (m.scale?.x || 1), (+sz[2] || 1) * (m.scale?.z || 1)) + 1;
    const near = C.world?.entitiesInRadius?.(m.pos, r, (e) => e !== m && !e._static && e.alive !== false && !e.inactive && !!e.pos) || [];
    for (const e of near) { const t = topAt(m, e.pos.x, e.pos.z); if (t != null && e.pos.y >= t - 0.25 && e.pos.y <= t + 0.6) return true; }
    return false;
  }
  function pollSeen(cr) {
    const cam = W?.deps?.camera; if (!cam?.isCamera) return;
    const w = cr.r.when, maxD = num(w.dist, 45);
    cam.updateMatrixWorld?.(); _fr.setFromProjectionMatrix(_m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    let any = null;
    for (const m of groups.get(str(w.group))) {
      if (m.alive === false || m.inactive) continue;
      const c = centreOf(m, _v); const d = cam.position.distanceTo(c); if (d > maxD || !_fr.containsPoint(c)) continue;
      const dir = _w.subVectors(c, cam.position); let hit = null; try { hit = C.world?.raycast?.(cam.position, dir, Math.max(0.1, d - 0.6)); } catch (e) { hit = null; }
      if (hit && hit.collider?.owner !== m) continue;
      any = m; break;
    }
    const now = !!any; if (now && !cr.st.prev) trip(cr, { entity: any, groups: groups.namesOf(any) }, 'seen'); cr.st.prev = now;
  }
  function clockTriggers() {
    for (const cr of byTrig.get('timer') || []) { const w = cr.r.when; if (!cr.st.done && time >= num(w.value ?? w.after ?? w.seconds ?? w.every, 10)) { cr.st.done = true; trip(cr, {}, 'timer'); } }
    for (const cr of byTrig.get('every') || []) {
      const w = cr.r.when, ev = Math.max(0.05, num(w.every ?? w.value, 5)), st = cr.st;
      if (st.next == null) st.next = Math.max(0, num(w.start, ev));
      let k = 0; while (time + 1e-9 >= st.next && k++ < 4) { st.next += ev; st.n = (st.n || 0) + 1; trip(cr, { n: st.n }, 'every'); }
      if (time >= st.next) st.next = time + ev;
    }
  }
  function tickTimers(dt) {
    for (let i = timers.length - 1; i >= 0; i--) {
      const t = timers[i]; t.left -= dt;
      const s = Math.ceil(t.left);
      if (s !== t.lastSec) { t.lastSec = s; if (s <= 5 && s > 0) { try { C.audio?.play?.('blip', { pitch: s <= 3 ? 1.4 : 1.1 }); } catch (e) {} } }
      if (t.left <= 0) {
        timers.splice(i, 1);
        try { C.audio?.play?.('switch', { pitch: 0.6 }); C.events?.emit?.('ruleTimer', { name: t.name, left: 0, done: true }); } catch (e) {}
        note(`Countdown "${t.name}" ended`, 'info');
        fireRaw('timerEnd', { name: t.name });
        if (t.run) R.runRule(t.run);
      }
    }
  }

  // ------------------------------------------------------------------ appear animations (render frames)
  const backOut = (k) => { const c = 1.9; return 1 + (c + 1) * (k - 1) ** 3 + c * (k - 1) ** 2; };
  function tickAnims(dt) {
    for (let i = anims.length - 1; i >= 0; i--) {
      const a = anims[i], e = a.e; a.t += dt; const k = Math.min(1, a.t / a.dur);
      if (!e?.visScale || e.alive === false || e.inactive) { if (e?.visScale) e.visScale.set(1, 1, 1); anims.splice(i, 1); continue; }
      if (a.kind === 'build') e.visScale.set(1, Math.max(0.02, k * k * (3 - 2 * k)), 1);
      else if (a.kind === 'fade') e.visScale.setScalar(0.6 + 0.4 * (k * k * (3 - 2 * k)));
      else if (a.kind === 'drop') { const s = k < 0.7 ? 0.4 + 0.6 * (k / 0.7) : 1 + 0.12 * Math.sin(((k - 0.7) / 0.3) * Math.PI); e.visScale.set(1, s, 1); }
      else e.visScale.setScalar(Math.max(0.05, 0.25 + 0.75 * backOut(k)));
      if (k >= 1) { e.visScale.set(1, 1, 1); anims.splice(i, 1); }
      const o = e.object3D;
      if (o && e._static) { o.scale.set(e.scale.x * e.visScale.x, e.scale.y * e.visScale.y, e.scale.z * e.visScale.z); o.updateMatrix(); }
    }
  }

  // ------------------------------------------------------------------ public API
  let overlay = null;
  let lastControl = null;
  function checkControl(start = false) {
    if (!byTrig.get('controlMode')?.length) return;
    const input = C.input;
    const mode = input?.scheme === 'th' || (input?.scheme === 'auto' && input.family === 'th') ? 'hands' : 'keys';
    if (!start && lastControl === mode) return;
    lastControl = mode;
    fireRaw('controlMode', { value: mode });
  }
  const R = {
    name: 'rules', vars, flags, inventory: inv, groups, debugLog: log, rules: [], limits: LIMITS, stats, timers, _pulseTok: Object.create(null),
    get time() { return time; },
    get compiled() { return compiled; },
    // for a death that puts back some things only (play/stays.js): plain values, no rule hears of the change
    quiet: { vals, flags: flagMap, token: (e) => inv.collect(tokenOf(e)) },
    compile(list) {
      compiled = []; byId = new Map(); queue = []; deferred = []; timers.length = 0; started = false;
      groups.rebuild();
      const errors = [], warnings = [];
      asArr(list).forEach((r, i) => { try { addRule(r, i, errors, warnings, null); } catch (e) { errors.push(`Rule ${i + 1} skipped: ${e?.message || e}`); } });
      for (const e of C.entities || []) { if (typeof e.partRules === 'function') { e.__rulesAdded = false; addPartRules(e); } }
      ready = true;
      reindex();
      for (const w of warnings) push({ t: time, kind: 'warn', text: w, rule: null, trigger: null, actions: [] });
      for (const e of errors) push({ t: time, kind: 'error', text: e, rule: null, trigger: null, actions: [] });
      return { ok: errors.length === 0, errors, warnings };
    },
    add(rule, owner = null) {
      const errors = [], warnings = []; const cr = addRule(rule, compiled.length, errors, warnings, owner);
      if (!cr) { for (const e of errors) note(e, 'error'); return null; }
      reindex(); if (started && cr.r.when.on === 'varCompare') checkVar(str(cr.r.when.var));
      return cr.r.id;
    },
    remove(id) { const cr = findRule(id); if (!cr) return false; compiled = compiled.filter((c) => c !== cr); byId.delete(cr.r.id); reindex(); return true; },
    exportEvents(){return Object.fromEntries(compiled.filter(c=>c.fired||c.latched).map(c=>[JSON.stringify(c.r.id),{fired:c.fired,latched:c.latched,each:c.remembered||[]}]))},
    get(id) { const cr = findRule(id); return cr ? { rule: cr.r, name: cr.name, fired: cr.fired, latched: cr.latched, disabled: cr.disabled, why: cr.why, missing: cr.missing } : null; },
    setEnabled(id, onOff) { const cr = findRule(id); if (!cr) { note(`no rule called "${id}"`, 'warn'); return false; } cr.disabled = !onOff; cr.why = onOff ? null : 'off'; return true; },
    reset(id) { for (const cr of id == null ? compiled : [findRule(id)].filter(Boolean)) { cr.latched = false; cr.remembered=[]; if (cr.why === 'loop') { cr.disabled = false; cr.why = null; } } },
    runRule(id, payload) { const cr = findRule(id); if (!cr) { note(`no rule called "${id}"`, 'warn'); return false; } if (cr.disabled) return false; cr.latched = false; return trip(cr, payload || {}, 'runRule'); },
    test(id) { const cr = findRule(id); if (!cr) return false; push({ t: time, kind: 'test', rule: cr.r.id, name: cr.name, trigger: 'test', actions: cr.r.then.map((a) => a.do), text: `${cr.name} — test-fired` }); chain.push(cr); try { runList(cr.r.then, { cr, payload: {}, trigger: 'test', then: true }); } finally { chain.pop(); } return true; },
    fire(trigger, payload) {
      if (disposed) return 0;
      const p = payload && typeof payload === 'object' ? payload : {};
      const e = p.entity;
      if (e && !p._internal) {
        if (COLLECT.has(trigger)) return groups.markCollected(e) ? 1 : 0;
        if (DEFEAT.has(trigger)) return groups.markDefeated(e) ? 1 : 0;
        if (trigger === 'broken') return groups.markBroken(e) ? 1 : 0;
        if (trigger === 'hit') { onHit(e, p.hit || { kind: p.by }); return 1; }
      }
      if (trigger === 'varCompare' && p.var != null && !p._internal) { checkVar(str(p.var)); return 1; }
      if (trigger === 'levelStart') push({ t: time, kind: 'event', rule: null, name: null, trigger, actions: [], text: `Level started (${compiled.length} rule${compiled.length === 1 ? '' : 's'})` });
      const result = fireRaw(trigger, p);
      if (trigger === 'levelStart') checkControl(true);
      return result;
    },
    run(action, src) {
      if (!action || !ALL_ACTIONS.includes(action.do)) return false;
      push({ t: time, kind: 'test', rule: null, trigger: 'run', actions: [action.do], text: `test: ${action.do}` });
      runOne({ ...action }, { cr: null, payload: src?.payload || (src?.entity ? { entity: src.entity } : {}), trigger: 'run', then: true });
      return true;
    },
    startTimer({ name = 'Countdown', seconds = 30, run = null, label = '' } = {}) {
      name = str(name) || 'Countdown'; const i = timers.findIndex((t) => t.name === name); if (i >= 0) timers.splice(i, 1);
      const s = Math.max(0.5, num(seconds, 30)); timers.push({ name, label: label || name, left: s, total: s, run, lastSec: Math.ceil(s) });
      try { C.events?.emit?.('ruleTimer', { name, left: s, total: s, done: false }); } catch (e) {}
      return name;
    },
    stopTimer(name) { if (name == null) { timers.length = 0; return true; } const i = timers.findIndex((t) => t.name === str(name)); if (i < 0) return false; timers.splice(i, 1); try { C.events?.emit?.('ruleTimer', { name: str(name), left: 0, done: false, stopped: true }); } catch (e) {} return true; },
    timer(name) { return timers.find((t) => t.name === str(name)) || null; },
    // conditions asked for from outside a rule: a loot table (parts/lootRules.js)
    holds: (list, any = false) => conds({ r: { if: asArr(list), any } }, {})[0],
    explain(id) { const cr = findRule(id); return cr ? describeRule(cr.r) : ''; },
    describe: describeRule,
    onLog(fn) { if (typeof fn !== 'function') return () => {}; logSubs.add(fn); return () => logSubs.delete(fn); },
    // setProp fallback: rebuild the part with its new settings in place (keeps groups, hidden state and pose).
    _replace(e) {
      if (!e?.part || !C.spawn) return null;
      let part; try { part = structuredClone(e.part); } catch (err) { part = { ...e.part, props: { ...e.part.props } }; }
      e._ruleReplaced = true;
      const ne = C.spawn(part.type, { pos: e.pos.clone(), yawRad: e.yaw, scale: [e.scale.x, e.scale.y, e.scale.z], props: part.props });
      if (ne && e.inactive) ne.setActive?.(false, { fx: false });
      groups.drop?.(e); C.despawn?.(e);
      return ne;
    },
    update(dt) {
      if (disposed || !(dt > 0)) return;
      dt = Math.min(dt, 0.25); time += dt; frame++;
      // The action budget is per rendered frame (frameUpdate); without render frames (a bare simulation) it is per update.
      if (frameSeen > 0) frameSeen--; else budget = LIMITS.actionsPerFrame;
      if (overflow) { note(`Too much happened at once; ${overflow} action${overflow > 1 ? 's' : ''} waited a frame.`, 'budget'); overflow = 0; }
      if (deferred.length && budget > 0) { const d = deferred; deferred = []; let i = 0; for (; i < d.length && budget > 0; i++) runOne(d[i].a, d[i].info); if (i < d.length) deferred = d.slice(i).concat(deferred); }
      while (queue.length && queue[0].at <= time + 1e-9) { const q = queue.shift(); if (q.fn) { try { q.fn(); } catch (err) { console.error('[rules] scheduled', err); } } else runOne(q.a, q.info); }
      if (!started) { started = true; checkVar(null); }
      checkControl(); clockTriggers(); polls(dt); tickTimers(dt);
    },
    frameUpdate(dt) { if (disposed) return; budget = LIMITS.actionsPerFrame; frameSeen = 4; if (anims.length) tickAnims(Math.min(0.1, dt || 0)); overlay?.frame?.(dt); },
    dispose() {
      if (disposed) return; disposed = true;
      for (const u of subs) { try { u(); } catch (e) {} } subs.length = 0;
      if (Array.isArray(C.hitHooks)) { const i = C.hitHooks.indexOf(hook); if (i >= 0) C.hitHooks.splice(i, 1); }
      for (const a of anims) a.e?.visScale?.set?.(1, 1, 1); anims.length = 0;
      try { overlay?.dispose?.(); } catch (e) {} overlay = null;
      groups.dispose(); compiled = []; byTrig = new Map(); queue = []; deferred = []; timers.length = 0; R.rules = [];
    },
  };
  X.R = R;
  // checkpoint rewind (play/rewind.js): rules, timers, counters, flags and tokens go back; counters marked "keep" and lost lives do not
  C.rewind?.add({
    name: 'rules', roots: [vals, vspec, flagMap, keep.flags, tokens, timers, anims, stand, talk, stats],
    get: () => [rng, ready, time, frame, seq, started, overflow, showUntil, capTok, lastControl, queue, deferred, compiled, byTrig, byId, hitGroups, orderGroups],
    set: (v) => { [rng, ready, time, frame, seq, started, overflow, showUntil, capTok, lastControl, queue, deferred, compiled, byTrig, byId, hitGroups, orderGroups] = v; },
    keep: () => Object.keys(vals).filter((k) => vspec[k]?.keep || vspec[k]?.tries).map((k) => [k, vals[k]]),
    put: (list) => { for (const [k, v] of list) vals[k] = v; },
    after: () => { try { overlay?.refresh?.(); } catch (e) {} },
  });
  try { overlay = createOverlay(R, C); } catch (e) { console.error('[rules] overlay', e); overlay = null; }
  return R;
}
