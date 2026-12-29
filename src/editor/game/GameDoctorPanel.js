import {roomLinks} from '../../game/Areas.js';
import { linkOf, doorwayOf, arrivals, arrivalPart, entryParts, doorName } from '../../game/doorways.js';
// V2-08 Game editor. Game Doctor (editor_ux.md 12.8): a checklist of everything that would make the game feel broken, each line with
// a **Fix** and / or **Show me** button. Runs when the board opens, before Play and before Share. Builds on src/game gameDoctor
// (same reachability rules) and adds editor-only checks.
//
//   runDoctor(game, { registry?, usage? }) -> [{ id, severity: 'error'|'warn'|'info', msg, level?, world?, fix?: {label, run(ctx)},
//                                                show?: {label, run(ctx)}, pick?: {label, options:[{value,label}], run(ctx, value)} }]
//     ctx (supplied by the board): { game, commit(label), openLevel(id), highlight(ids[]), exportCode(), levelChanged(id), addLevel(worldId) }
//     node-safe; fix.run mutates ctx.game and calls ctx.commit(label) (tests pass a stub ctx).
//   doctorSummary(findings) -> { errors, warns, total, worst: 'error'|'warn'|null, byLevel: {[levelId]: 'error'|'warn'} }
//   renderDoctor(el, ctx, { findings?, onChange? })   draws the checklist into el (DOM)
import { allLevelIds, levelIds, levelStats, getLevel, putLevel, isHub, isUnlocked, reachableSave, gameDoctor, findWorld, worldOf } from '../../game/GameProject.js';
import { FRANCHISES } from '../../core/constants.js';
import { needsOf, setNeeds, findLoops, maxStarsFor, maxGotFor, maxWorldStars, removeArrow, arrowsOf } from './UnlockRules.js';

const arr = (v) => (Array.isArray(v) ? v : v == null || v === '' ? [] : [v]);
const nameOf = (game, id) => findWorld(game, id)?.name || levelStats(game, id)?.name || id;
const DOOR_TYPES = new Set(['progress_door']);
const START_TYPE = 'start';
const FR_IDS = new Set((FRANCHISES || []).map((f) => f.id));

// edit a level stored in the game (not the one in the editor: the board reloads the editor when that level changes)
export function editStoredLevel(game, id, fn) {
  const lvl = getLevel(game, id); if (!lvl) return false;
  fn(lvl); const name = game.levels[id].name; putLevel(game, id, lvl); game.levels[id].name = name || lvl.name; return true;
}
const nextId = (lvl) => { let n = lvl.parts.length + 1; const ids = new Set(lvl.parts.map((p) => p.id)); while (ids.has('d' + n)) n++; return 'd' + n; };
const topOf = (p, registry) => { const d = registry?.getDef?.(p.type); const sy = (d?.size?.[1] ?? 1) * (p.scale?.[1] ?? 1); return p.pos[1] + (Number.isFinite(sy) ? sy : 1); };
const isFloor = (p, registry) => { const d = registry?.getDef?.(p.type); return d ? d.category === 'land' && (d.size?.[0] ?? 0) * (p.scale?.[0] ?? 1) >= 2 : /ground|block|slab|platform/.test(p.type); };
function floorNear(lvl, x, z, registry) {
  let best = null, bd = Infinity;
  for (const p of lvl.parts) if (isFloor(p, registry)) { const d = Math.hypot(p.pos[0] - x, p.pos[2] - z); if (d < bd) { bd = d; best = p; } }
  return best;
}
function placeStart(lvl, registry) {
  const goal = lvl.parts.find((p) => /goal|finish/.test(p.type));
  let f = floorNear(lvl, 0, 0, registry);
  if (goal) { let far = null, fd = -1; for (const p of lvl.parts) if (isFloor(p, registry)) { const d = Math.hypot(p.pos[0] - goal.pos[0], p.pos[2] - goal.pos[2]); if (d > fd) { fd = d; far = p; } } f = far || f; }
  const at = f ? [f.pos[0], topOf(f, registry), f.pos[2]] : [0, 1, 0];
  lvl.parts.push({ id: nextId(lvl), type: START_TYPE, pos: at, rot: 0, yaw: 0, scale: [1, 1, 1], props: {} });
  return at;
}
function placeGoal(lvl, registry) {
  const s = lvl.parts.find((p) => p.type === START_TYPE); const o = s ? s.pos : [0, 0, 0];
  let far = null, fd = -1; for (const p of lvl.parts) if (isFloor(p, registry)) { const d = Math.hypot(p.pos[0] - o[0], p.pos[2] - o[2]); if (d > fd) { fd = d; far = p; } }
  const at = far ? [far.pos[0], topOf(far, registry), far.pos[2]] : [o[0], o[1], o[2] + 6];
  lvl.parts.push({ id: nextId(lvl), type: 'goal_star', pos: at, rot: 0, yaw: 0, scale: [1, 1, 1], props: {} });
  return at;
}
// a Level Door (plus an Entrance in front of it named from-<target>) on a ring around the hub's Start
export function addHubDoor(lvl, target, color, registry) {
  const s = lvl.parts.find((p) => p.type === START_TYPE); const c = s ? s.pos : [0, 1, 0];
  const doors = lvl.parts.filter((p) => DOOR_TYPES.has(p.type));
  const a = (doors.length * 0.9 + 0.6) * (doors.length % 2 ? -1 : 1);
  const r = 9 + Math.floor(doors.length / 6) * 4;
  const x = c[0] + Math.sin(a) * r, z = c[2] + Math.cos(a) * r;
  const f = floorNear(lvl, x, z, registry); const y = f ? topOf(f, registry) : c[1];
  const yaw = Math.round((a * 180) / Math.PI) + 180;
  lvl.parts.push({ id: nextId(lvl), type: 'progress_door', pos: [+x.toFixed(2), y, +z.toFixed(2)], rot: 0, yaw, scale: [1, 1, 1], props: { target, color: color ?? 0x9b6bff } });
  // an Entrance left behind by a deleted door moves in front of the new one (never two with one name)
  lvl.parts = lvl.parts.filter((p) => !(p.type === 'entry_point' && p.props?.name === 'from-' + target));
  lvl.parts.push({ id: nextId(lvl), type: 'entry_point', pos: [+(x - Math.sin(a) * 3.2).toFixed(2), y, +(z - Math.cos(a) * 3.2).toFixed(2)], rot: 0, yaw, scale: [1, 1, 1], props: { name: 'from-' + target } });
}
function groupNames(lvl, registry) {
  const s = new Set(['@self', '@hero', '@owner', 'hero', 'player']);
  for (const p of lvl.parts) {
    s.add('#' + p.type); const d = registry?.getDef?.(p.type); if (d?.category) s.add('cat:' + d.category);
    for (const g of arr(p.props?.$group)) s.add(String(g)); for (const t of arr(p.props?.$tags)) s.add('tag:' + t);
    if (typeof p.props?.name === 'string' && p.props.name.trim()) s.add(p.props.name.trim());
  }
  return s;
}

export function runDoctor(game, o = {}) {
  const out = []; const reg = o.registry || null; let seq = 0;
  const add = (f) => { out.push({ id: 'f' + ++seq, severity: 'warn', ...f }); };
  if (!game || !Object.keys(game.levels || {}).length) { add({ severity: 'error', msg: 'The game has no levels yet', fix: { label: 'Add a level', run: (c) => c.addLevel?.(game?.worlds?.[0]?.id) } }); return out; }
  const show = (id) => ({ label: 'Show me', run: (c) => c.openLevel(id) });
  const levelOpts = () => allLevelIds(game).map((id) => ({ value: id, label: nameOf(game, id) + (isHub(game, id) ? ' (hub)' : '') }));
  const defOf = (type) => reg?.getDef?.(type);
  const levels = new Map(); for (const id of allLevelIds(game)) levels.set(id, getLevel(game, id));
  // ---- per level
  for (const [id, lvl] of levels) {
    const nm = nameOf(game, id);
    if (!lvl) { add({ severity: 'error', level: id, msg: `${nm} cannot be read (damaged data)` }); continue; }
    if (!lvl.parts.length) { add({ severity: 'error', level: id, msg: `${nm} is empty`, show: { label: 'Build it', run: (c) => c.openLevel(id) } }); continue; }
    const starts = lvl.parts.filter((p) => p.type === START_TYPE);
    if (!starts.length) add({ level: id, msg: `${nm} has no Lad: he appears in the middle`, fix: { label: 'Place Lad', run: (c) => { editStoredLevel(game, id, (l) => placeStart(l, reg)); c.levelChanged?.(id); c.commit('Place Lad'); } }, show: show(id) });
    const hasGoal = levelStats(game, id)?.hasGoal;
    if (!isHub(game, id) && !hasGoal) add({ level: id, msg: `${nm} has no goal marker. Check how players complete or leave it.`, fix: { label: 'Add a Goal Star', run: (c) => { editStoredLevel(game, id, (l) => placeGoal(l, reg)); c.levelChanged?.(id); c.commit('Add a Goal Star'); } }, show: show(id) });
    // doors
    for(const problem of roomLinks(lvl).issues)add({level:id,msg:nm+' · '+problem,show:show(id)});
    const names = new Map();
    for (const p of lvl.parts) {
      if (p.type === 'entry_point') { const n = String(p.props?.name || '').trim(); names.set(n, (names.get(n) || 0) + 1); }
      const way = doorwayOf(p, defOf); if (!way) continue;
      const link = linkOf(p, defOf, (x) => !!game.levels[x]), t = link.id, door = DOOR_TYPES.has(p.type) ? 'A Level Door' : doorName(p, lvl.parts, defOf);
      if (link.kind === 'area') continue; // roomLinks, above
      const other = levelOpts().filter((x) => x.value !== id);
      const change = (c, props, label) => { editStoredLevel(game, id, (l) => { const q = l.parts.find((x) => x.id === p.id); if (q) q.props = { ...q.props, ...props }; }); c.levelChanged?.(id); c.commit(label); };
      const setTarget = (c, v) => change(c, { [way.prop || 'target']: v, entrance: '' }, 'Link the door');
      const lead = { pick: { label: 'Lead to…', options: other, run: setTarget }, show: show(id) };
      if (link.kind === 'none') { if (DOOR_TYPES.has(p.type)) add({ level: id, severity: 'info', msg: `A Level Door in ${nm} leads nowhere: it is only for show`, ...lead }); }
      else if (link.kind === 'outside' && (/^(slot:|@|mode:)/.test(t) || FR_IDS.has(t.split('#')[0]))) add({ severity: 'info', level: id, msg: `${door} in ${nm} leads outside this game (${t})`, ...lead });
      else if (link.kind !== 'here' && !game.levels[t]) add({ severity: 'error', level: id, msg: `${door} in ${nm} leads to a level that is not in the game ("${t}")`, ...lead });
      else {
        const there = link.kind === 'here' ? lvl.parts : entryParts(levels.get(t));
        if (link.arrive && !arrivalPart(there, link.arrive, defOf)) add({ level: id, msg: link.arrive[0] === '@' ? `${door} in ${nm} leads to a door that is gone` : `${door} in ${nm} leads to entrance "${link.arrive}", which ${link.kind === 'here' ? nm : nameOf(game, t)} does not have`,
          pick: { label: 'Arrive at…', options: [{ value: '', label: 'Where Lad starts' }, ...arrivals(there, defOf, link.kind === 'here' ? p.id : null).map(({ value, label }) => ({ value, label }))], run: (c, v) => change(c, { entrance: v, ...(link.kind === 'level' ? { [way.prop || 'target']: t } : {}) }, 'Door entrance') }, show: show(id) });
      }
    }
    for (const [n, k] of names) if (k > 1) add({ level: id, msg: `${nm} has ${k} Entrances named "${n || '(blank)'}": doors cannot tell them apart`, show: show(id) });
    // rules pointing at groups that no longer exist
    const groups = groupNames(lvl, reg); const missing = new Set();
    for (const r of lvl.ext?.rules || []) {
      if (!r || r.enabled === false) continue;
      // Card events match names supplied by the event, independent of part groups.
      const eventName = ['duelWon','duelLost','cardGot','setComplete','packOpened'].includes(r.when?.on);
      const refs = [eventName ? null : r.when?.group, ...arr(r.then).map((a) => a?.group ?? a?.target), ...arr(r.else).map((a) => a?.group ?? a?.target)];
      for (const g of refs) if (typeof g === 'string' && g && !groups.has(g) && !/^(@|channel:|zone:)/.test(g)) missing.add(g);
    }
    if (missing.size) add({ level: id, msg: `A rule in ${nm} points at ${[...missing].map((g) => `"${g}"`).join(', ')}, which no longer exists`, show: { label: 'Open the rule', run: (c) => { c.openLevel(id); try { c.openRules?.(); } catch (e) {} } } });
  }
  // ---- doors missing from hubs
  for (const w of game.worlds || []) {
    if (!w.hub || !levels.get(w.hub)) { if (!w.hub && !w.levels.length) add({ world: w.id, msg: `${w.name} is empty`, fix: { label: 'Add a level', run: (c) => c.addLevel?.(w.id) } }); continue; }
    if (w.select !== 'hub') continue;
    const hub = levels.get(w.hub); const goes = (l) => (l?.parts || []).map((p) => linkOf(p, defOf, (x) => !!game.levels[x])).filter((x) => x?.kind === 'level').map((x) => x.id), targets = new Set(goes(hub));
    // A hub may lead to a street that in turn leads to its interiors.
    const local = new Set(w.levels);
    for (const id of targets) if (local.has(id)) {
      for (const to of goes(levels.get(id))) targets.add(to);
    }
    const lack = w.levels.filter((id) => !targets.has(id));
    if (lack.length) add({ level: w.hub, world: w.id, msg: lack.length === 1 ? `${nameOf(game, w.hub)} has no door to ${nameOf(game, lack[0])}` : `${nameOf(game, w.hub)} has no doors to ${lack.length} of its levels (${lack.map((x) => nameOf(game, x)).join(', ')})`,
      fix: { label: lack.length === 1 ? 'Add a door' : `Add ${lack.length} doors`, run: (c) => { editStoredLevel(game, w.hub, (l) => { for (const t of lack) addHubDoor(l, t, w.color, reg); }); c.levelChanged?.(w.hub); c.commit('Add doors to the hub'); } }, show: show(w.hub) });
  }
  // ---- unlocks that ask for more than exists
  for (const u of [...(game.unlocks || [])]) {
    const t = u.target; const tn = nameOf(game, t); const n = needsOf(game, t);
    const lower = (patch, label) => ({ label, run: (c) => { setNeeds(game, t, { ...needsOf(game, t), ...patch }); c.commit('Lower the unlock'); } });
    const ms = maxStarsFor(game, t); if (n.stars > ms) add({ severity: 'error', level: findWorld(game, t) ? null : t, world: findWorld(game, t) ? t : null, msg: `${tn} needs ${n.stars} ★ but only ${ms} exist outside it`, fix: lower({ stars: ms || undefined }, ms ? `Lower to ${ms}` : 'Remove the star need') });
    const mg = maxGotFor(game, t); if (n.got > mg) add({ severity: 'error', level: findWorld(game, t) ? null : t, world: findWorld(game, t) ? t : null, msg: `${tn} needs ${n.got} treasures but only ${mg} exist outside it`, fix: lower({ got: mg || undefined }, mg ? `Lower to ${mg}` : 'Remove the treasure need') });
    if (n.worldStars) { const mw = maxWorldStars(game, n.worldStars.world); if (n.worldStars.n > mw) add({ severity: 'error', world: findWorld(game, t) ? t : null, level: findWorld(game, t) ? null : t, msg: `${tn} needs ${n.worldStars.n} ★ from ${nameOf(game, n.worldStars.world)}, which only has ${mw}`, fix: lower({ worldStars: mw ? { world: n.worldStars.world, n: mw } : undefined }, mw ? `Lower to ${mw}` : 'Remove the star need') }); }
    if (n.world && findWorld(game, n.world) && !findWorld(game, n.world).levels.length) add({ world: findWorld(game, t) ? t : null, level: findWorld(game, t) ? null : t, msg: `${tn} waits for all of ${nameOf(game, n.world)}, which has no levels`, fix: { label: 'Drop that need', run: (c) => { const m = needsOf(game, t); delete m.world; setNeeds(game, t, m); c.commit('Drop the world need'); } } });
  }
  // ---- loops
  const seenLoop = new Set();
  for (const loop of findLoops(game)) {
    const ids = loop.filter((x) => game.levels[x] || findWorld(game, x)); if (ids.length < 2) continue;
    const k = [...ids].sort().join('|'); if (seenLoop.has(k)) continue; seenLoop.add(k);
    add({ severity: 'error', msg: `Unlock loop: ${[...ids, ids[0]].map((x) => nameOf(game, x)).join(' needs ')}`, show: { label: 'Show the arrows', run: (c) => c.highlight?.(ids) },
      fix: { label: 'Break the loop', run: (c) => { const a = arrowsOf(game).find((x) => !x.implicit && ids.includes(x.to) && ids.includes(x.from)); if (a) removeArrow(game, a); else setNeeds(game, ids[0], null); c.commit('Break the unlock loop'); } } });
  }
  // ---- reachability (every flag set, every star found: what can still never open?)
  const fake = reachableSave(game);
  const inLoop = new Set([...seenLoop].flatMap((k) => k.split('|')));
  for (const id of allLevelIds(game)) if (!fake.cleared[id] && !inLoop.has(id)) {
    const w = worldOf(game, id); const blocker = w && !isUnlocked(game, fake, w.id) ? w.id : id;
    add({ severity: 'error', level: id, msg: blocker === id ? `${nameOf(game, id)} can never be reached (its unlock can never be met)` : `${nameOf(game, id)} can never be reached: ${nameOf(game, blocker)} never opens`,
      fix: { label: blocker === id ? 'Clear its unlock' : `Clear ${nameOf(game, blocker)}'s unlock`, run: (c) => { setNeeds(game, blocker, null); c.commit('Clear the unlock'); } }, show: { label: 'Show the arrows', run: (c) => c.highlight?.([blocker]) } });
  }
  // ---- leftovers from the core doctor that none of the above covers
  for (const f of gameDoctor(game)) if (!out.some((x) => x.level === f.level && x.severity === f.severity) && !/can never be reached|needs \d+ ★|has no goal|has no Lad|is empty/.test(f.msg)) add({ severity: f.severity, level: f.level, msg: f.msg, show: f.level ? show(f.level) : undefined });
  // ---- storage
  const u = o.usage; if (u && u.frac > 0.8) add({ severity: u.frac > 0.95 ? 'error' : 'warn', msg: `Browser storage is ${Math.round(u.frac * 100)} % full: export the game code so nothing is lost`, fix: { label: 'Copy the game code', run: (c) => c.exportCode?.() } });
  if (u && u.reachable === false) add({ severity: 'warn', msg: 'This browser refuses storage here: the game only lives until the page closes. Export the game code to keep it', fix: { label: 'Copy the game code', run: (c) => c.exportCode?.() } });
  const rank = { error: 0, warn: 1, info: 2 }; out.sort((a, b) => rank[a.severity] - rank[b.severity]);
  return out;
}

export function doctorSummary(f) {
  const byLevel = {}; let errors = 0, warns = 0;
  for (const x of f || []) {
    if (x.severity === 'error') errors++; else if (x.severity === 'warn') warns++; else continue;
    for (const id of [x.level, x.world].filter(Boolean)) if (byLevel[id] !== 'error') byLevel[id] = x.severity;
  }
  return { errors, warns, total: errors + warns, worst: errors ? 'error' : warns ? 'warn' : null, byLevel };
}

// ------------------------------------------------------------------ DOM
export function renderDoctor(el, ctx, opts = {}) {
  const { h, icon } = ctx.ui; const game = ctx.game;
  const findings = opts.findings || runDoctor(game, { registry: ctx.registry, usage: ctx.usage?.() });
  const sum = doctorSummary(findings);
  const rerun = () => { renderDoctor(el, ctx, { onChange: opts.onChange }); opts.onChange?.(); };
  const done = (label) => { ctx.toast?.(label, 'good', 1600); rerun(); };
  const lines = findings.map((f) => {
    const btns = [];
    if (f.pick) {
      const sel = h('select', { class: 'gb-select', 'aria-label': f.pick.label }, h('option', { value: '__', selected: true, disabled: true }, f.pick.label), f.pick.options.map((x) => h('option', { value: x.value }, x.label)));
      sel.addEventListener('change', () => { if (sel.value === '__') return; try { f.pick.run(ctx, sel.value); } catch (e) { console.error(e); } done('Fixed'); });
      btns.push(sel);
    }
    if (f.fix) btns.push(h('button', { class: 'gb-btn gb-fix', onclick: () => { try { f.fix.run(ctx); } catch (e) { console.error('[doctor fix]', e); } done(f.fix.label + ': done'); }, html: icon('sparkle', 14) + f.fix.label }));
    if (f.show) btns.push(h('button', { class: 'gb-btn', onclick: () => { try { f.show.run(ctx); } catch (e) { console.error(e); } }, html: icon('focus', 14) + f.show.label }));
    return h('div', { class: 'gb-doc-line ' + f.severity },
      h('span', { class: 'gb-doc-dot', html: icon(f.severity === 'error' ? 'warn' : f.severity === 'warn' ? 'info' : 'qmark', 15) }),
      h('div', { class: 'gb-doc-msg' }, h('div', {}, f.msg), f.level || f.world ? h('small', {}, (f.world && !f.level ? 'World · ' : '') + nameOf(game, f.level || f.world)) : null),
      h('div', { class: 'gb-doc-acts' }, btns));
  });
  el.replaceChildren(
    h('div', { class: 'gb-doc-head ' + (sum.worst || 'ok') },
      h('span', { class: 'gb-doc-big', html: icon(sum.worst ? 'warn' : 'check', 26) }),
      h('div', {}, h('b', {}, sum.total ? `${sum.total} thing${sum.total === 1 ? '' : 's'} to look at` : 'All clear!'),
        h('small', {}, sum.total ? `${sum.errors} would break the game · ${sum.warns} would feel off` : `${levelIds(game).length} levels checked: every level can be reached, started and won`)),
      h('button', { class: 'gb-btn', onclick: rerun, html: icon('restart', 14) + 'Check again' })),
    h('div', { class: 'gb-doc-list' }, lines.length ? lines : h('div', { class: 'gb-doc-empty', html: icon('starFill', 40) + '<span>Nothing to fix. Go play it!</span>' })));
  return { findings, summary: sum };
}
