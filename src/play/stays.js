// A death that puts back some things and leaves others as they are (settings.comeBack, props.$dies: deathRule.js). rewind.js puts everything
// back to the checkpoint, always; this file then sets what stays to how it was a moment before. It does nothing in a level where all of it
// goes back or all of it stays.
//
// What stays: every piece whose kind (or whose own $dies) says so, dead or alive; what came out of one, whatever kind it is, so that a key
// from a beaten enemy is not lost; and what one has set off: the signals it switched, the rules it fired and what those opened, showed or
// counted. Otherwise a door that opened for beaten enemies would shut again with nobody left to beat.
// Counters are added up by where each coin, key and star came from. That needs a note at the time: as(e, fn) says who is acting, and
// note() writes down what changed. World time never goes back here, or the timers of what stays would wait for a time long past.
import { GROUP_IDS, comeBack, presetOf, groupOf } from './deathRule.js';

const ACTS = ['die', 'collect', 'onHit', 'onPlayerContact', 'onSignal', 'onPlayerInteract', 'interactWith', 'open', 'update'];
const CHANNEL = /channel|signal|^(in|out|input|output|when|opens|sets|a|b)\d?$/i;
const HOOKS = { // state that a kind owns, by the name its system gave it (ctx.rewind.add)
  owned: ['wardrobe'], garage: ['garage'],
  pickups: ['ammo', 'satchel', 'bag', 'spells', 'fusion', 'making', 'hatchery', 'effects'],
  props: ['stable'],
  quests: ['rules', 'objectives', 'quests', 'helpers', 'crew', 'quest', 'puzzle', 'battle', 'challenge', 'pals'],
};
const COUNTS = { coins: 'currency', found: 'currency', stars: 'stars', keys: 'doors' };
const SAVED = { quests: ['flags', 'vars', 'quests', 'goals', 'helpers', 'crew', 'achieving', 'party', 'battle'], home: ['cards', 'home'], pickups: ['inventory', 'satchel', 'bag', 'bonuses', 'opened', 'gear'], owned: ['wardrobe'] };
const SHOWS = new Set(['appear', 'vanish', 'toggle']), WORKS = new Set(['open', 'close', 'lock', 'unlock', 'motionStart', 'motionStop', 'motionReverse', 'waterLevel', 'drain', 'setProp', 'setBehaviour', 'setSpeed']);
const own = (e) => { const v = e?.part?.props?.$dies; return v === 'stay' || v === 'back' ? v : null; };
const shot = (e) => !!e?.isProjectile || /^proj_/.test(e?.part?.type || '');
const plain = (o) => !!o && typeof o === 'object';

export function createStays(world, { Image, skipSet, hooks }) {
  const all = comeBack(world.level), stay = Object.fromEntries(GROUP_IDS.map((k) => [k, all[k] === 'stay']));
  const base = presetOf(all), said = new Set(); // what single pieces say, held ones too
  const look = (v) => { if (!plain(v)) return; if (v.$dies === 'stay' || v.$dies === 'back') said.add(v.$dies); if (v.$inside || v.items) for (const it of [].concat(v.$inside?.items || [], v.items || [])) look(it?.props); };
  for (const p of world.level?.parts || []) look(p?.props);
  const mixed = !base || said.has(base === 'keep' ? 'back' : 'stay');
  let rows = [], acting = [], paying = false, from = new WeakMap(), wrapped = new WeakSet();

  // who does what: only while it matters
  const as = (e, fn) => { if (!mixed || !e) return fn(); acting.push(e); try { return fn(); } finally { acting.pop(); } };
  const wrap = (e) => {
    if (!mixed || !e?.part || e._static || shot(e) || e === world.player || wrapped.has(e)) return; wrapped.add(e);
    for (const k of ACTS) { const f = e[k]; if (typeof f === 'function') e[k] = function (...a) { acting.push(e); try { return f.apply(this, a); } finally { acting.pop(); } }; }
  };
  const actor = () => acting[acting.length - 1] || null;
  const keeps = (e, seen = 0) => {
    if (!e?.part || shot(e)) return false;
    const src = from.get(e); if (src && seen < 8 && keeps(src, seen + 1)) return true;
    return (own(e) ?? (stay[groupOf(e.def)] ? 'stay' : 'back')) === 'stay';
  };
  const gone = (e) => e.alive === false;

  const S = {
    rewindSkip: true, mixed, any: mixed || base === 'checkpoint', all, keeps, as,
    born(e) { if (mixed && actor()) from.set(e, actor()); },
    note(what, n, why = null, more = null) { if (mixed && n) rows.push({ what, n, why: paying ? 'dying' : why, e: actor(), ...more }); },
    fired(cr, e, on) { if (mixed) rows.push({ what: 'rule', cr, on, e: e?.part ? e : actor() }); },
    paying(fn) { paying = true; try { return fn(); } finally { paying = false; } },
    // a checkpoint is recorded: from here on it counts what changes
    mark(im) { if (mixed) { im.row = rows.length; const g = world.game; im.counts = Object.fromEntries(Object.keys(COUNTS).map((k) => [k, g[k]])); for (const e of world.entities) wrap(e); } },
    reset() { rows = []; acting = []; from = new WeakMap(); wrapped = new WeakSet(); },

    before(im) {
      const ctx = world.ctx, g = world.game, p = world.player, sig = world.signals, had = new Set(im.entities), R = ctx.rules, G = R?.groups;
      const since = rows.slice(im.row), set = new Set(im.entities.filter((e) => keeps(e))), sync = new Set();
      const keepsRow = (r) => (r.why === 'dying' ? false : r.why === 'spend' ? stay[r.buys] ?? stay.pickups : r.e ? set.has(r.e) || keeps(r.e) : r.what === 'rule' ? stay.quests : r.what === 'goal' ? goalStays(r.i) : stay[COUNTS[r.what]]);
      const goalStays = (i) => { const o = ctx.objectives?.list[i]; return !!o && (o.survives ? o.survives === 'yes' : stay[o.type === 'defeat' ? 'enemies' : o.type !== 'collect' ? 'quests' : o.tag === 'key' ? 'doors' : ['token', 'mana', 'wisp'].includes(o.tag) ? 'pickups' : /star/.test(o.tag) ? 'stars' : 'currency']); };

      // what he holds or rides, when that goes back and he does not
      if (stay.pickups && p) {
        const held = p.loadout?.carry?.item; if (held && !keeps(held)) { try { p.loadout.carry.release?.(); } catch (e) { console.error(e); } }
        if (p.mounted && !keeps(p.mounted)) { try { p.dismount?.(true); } catch (e) { console.error(e); } }
      }
      // what they set off, and what that set off in turn
      const channels = new Set(), rules = new Set(), vars = new Set(), flags = new Set(), changed = new Set([...Object.keys(sig.state), ...Object.keys(im.sig.state)].filter((c) => !!sig.state[c] !== !!im.sig.state[c]));
      const chansOf = (e) => { const out = []; for (const [k, v] of Object.entries(e.part?.props || {})) if (CHANNEL.test(k)) for (const c of [].concat(v)) if (typeof c === 'string' && changed.has(c.trim())) out.push(c.trim()); return out; };
      if (stay.doors) for (const c of changed) channels.add(c);
      for (const e of set) if (gone(e) || e.dead || e.collected || groupOf(e.def) === 'doors' || e._static === false && e.inactive) for (const c of chansOf(e)) channels.add(c);
      const goals = since.filter((r) => r.what === 'goal' && keepsRow(r)); for (const r of goals) { const o = ctx.objectives.list[r.i]; if (o.doneAt != null && changed.has(o.reward)) channels.add(o.reward); }
      for (let more = true, n = 0; more && n < 12; n++) {
        const size = channels.size + rules.size + set.size + sync.size;
        for (const r of since) if (r.what === 'rule' && !rules.has(r.cr) && (keepsRow(r) || channels.has(String(r.cr.r.when.channel || '').trim()))) {
          rules.add(r.cr);
          for (const a of [...r.cr.r.then, ...r.cr.r.else]) {
            if (a.channel && changed.has(String(a.channel).trim())) channels.add(String(a.channel).trim());
            if (a.do === 'setVar' || a.do === 'addVar') vars.add(String(a.var ?? a.name ?? '').trim()); if (a.do === 'setGameFlag') flags.add(String(a.flag ?? a.value ?? '').trim());
            const who = SHOWS.has(a.do) || WORKS.has(a.do) ? [].concat(a.group ?? a.target ?? []).flatMap((t) => (/^@?(self|it|trigger)$/.test(t) ? r.e || [] : G?.get(t) || [])) : [];
            for (const e of who) if (had.has(e)) { if (SHOWS.has(a.do) && ['enemies', 'currency', 'stars', 'owned', 'garage', 'pickups'].includes(groupOf(e.def))) sync.add(e); else set.add(e); }
          }
        }
        for (const e of im.entities) if (!set.has(e) && !e.isActor && !own(e) && ['doors', 'props'].includes(groupOf(e.def)) && chansOf(e).some((c) => channels.has(c))) { set.add(e); for (const c of chansOf(e)) channels.add(c); }
        more = channels.size + rules.size + set.size + sync.size > size;
      }
      for (const e of set) sync.delete(e);

      // spawned since. Creatures are made anew where they are, so that every system knows them; the rest is left lying
      const lying = [], fresh = [];
      for (const e of world.entities) {
        if (had.has(e) || gone(e) || e.dead || e.dying || e.carriedBy || !keeps(e)) continue;
        if (e.isActor && !e.isProp) fresh.push({ type: e.part.type, src: from.get(e), o: { pos: e.pos.toArray(), yawRad: e.yaw, scale: e.scale.toArray(), props: structuredClone(e.part.props || {}) } }); else lying.push(e);
      }

      // how all of that is now
      const hold = new Set([...set, ...lying]), skip = skipSet(), hookNames = new Set([...Object.keys(HOOKS).flatMap((k) => (stay[k] ? HOOKS[k] : [])), ...(stay.quests || stay.enemies ? ['growth'] : [])]);
      for (const e of world.entities) if (!hold.has(e)) skip.add(e); for (const e of im.entities) if (!hold.has(e)) skip.add(e);
      for (const v of Object.values(Object.getOwnPropertyDescriptors(ctx))) if (plain(v.value)) skip.add(v.value);
      for (const list of Object.values(world._sys)) for (const r of list) skip.add(r.sys);
      for (const k of ['gravity', 'pipes', 'borrow', 'game', 'player']) if (world[k]) skip.add(world[k]); skip.add(p?.body);
      const mine = [...hooks].filter((h) => hookNames.has(h.name));
      for (const h of hooks) if (!mine.includes(h)) { try { for (const o of typeof h.roots === 'function' ? h.roots() : h.roots || []) if (plain(o)) skip.add(o); } catch (e) { /* it has none now */ } }
      const hero = stay.pickups && p ? [p, p.body, ctx.equipment, ctx.spells, ctx.effects].filter(plain) : []; for (const o of hero) skip.delete(o);
      const now = new Image(world, skip), inside = ctx.inside?.staying?.((e) => hold.has(e));
      for (const e of hold) if (!e._static) now.visit(e); for (const o of hero) now.visit(o); for (const r of inside?.recs || []) now.visit(r);
      const states = mine.map((h) => { for (const o of typeof h.roots === 'function' ? h.roots() : h.roots || []) now.visit(o); const v = h.get?.(); now.visit(v); return [h, v]; });
      if (!stay.quests) for (const cr of rules) now.visit(cr);
      const data = im.save?.data, saves = data ? [...Object.keys(SAVED).flatMap((k) => (stay[k] ? SAVED[k] : [])), ...(stay.quests || stay.enemies ? ['growth'] : [])].filter((k) => k in data).map((k) => { now.visit(data[k]); return [k, data[k]]; }) : [];
      now.drain(); now.weakTables([...hold]); const solid = new Set(world.col.all); // a tilted world keeps solids of its own (gravity.js): those are not put among these
      const still = [...set].filter((e) => e._static && !gone(e)).map((e) => ({ e, on: !e.inactive, cols: e.colliders.map((c) => [c, c.enabled]) })), shown = [...sync].map((e) => [e, !e.inactive]);
      const dead = [...set].filter(gone), kinds = new Map(dead.map((e) => [e, G?.isGone(e)])), sigs = [...(stay.doors ? new Set([...Object.keys(sig.state), ...Object.keys(sig._vals)]) : channels)].map((c) => [c, !!sig.state[c], sig._vals[c]]);
      const q = R?.quiet, counts = Object.fromEntries(Object.keys(COUNTS).map((k) => [k, g[k]])), hearts = g.baseHearts, times = [ctx.time, ctx.heroTime, ctx.tick], list = (ctx.objectives?.list || []).map((o) => ({ ...o }));
      const vals = q && !stay.quests ? [...vars].filter((k) => k in q.vals).map((k) => [k, q.vals[k]]) : [], flagged = q && !stay.quests ? [...flags].filter((k) => q.flags.has(k)).map((k) => [k, q.flags.get(k)]) : [];

      return {
        holds: (e) => lying.includes(e),
        // the level is as it was at the checkpoint
        after() {
          const cw = world.col;
          for (const e of dead) world._remove(e);
          now.apply();
          for (let i = 0; i < now.cols.length; i += 3) { const c = now.cols[i]; cw._unbucket(c); cw.all.delete(c); }
          now.finishColliders();
          for (let i = 0; i < now.cols.length; i += 3) { const c = now.cols[i]; if (solid.has(c) && !c.removed && !cw.all.has(c)) { cw.all.add(c); cw._insert(c); } }
          for (const c of [...cw.all]) { const e = c.owner; if (e?.part && gone(e) && !e._static || set.has(e) && !e._static && !e.colliders.includes(c)) { cw._unbucket(c); cw.all.delete(c); c.removed = true; c.enabled = false; } } // solids it had at the checkpoint and has no more, and the shell of a mount that is gone (bouncy.js)
          world.entities = world.entities.filter((e) => !gone(e)); for (const e of dead) if (e.id && world.byId.get(e.id) === e) world.byId.delete(e.id);
          for (const e of lying) { world.entities.push(e); if (e.id) world.byId.set(e.id, e); if (e.object3D && !e.object3D.parent) world.root.add(e.object3D); G?.add(e); }
          for (const { e, on, cols } of still) { if (!e.inactive !== on) world.setEntityActive(e, on, { fx: false }); for (const [c, x] of cols) if (!c.removed && c.enabled !== x) { c.enabled = x; cw.refresh(c); } }
          for (const [e, on] of shown) if (!gone(e) && !e.inactive !== on) world.setEntityActive(e, on, { fx: false });
          world._partition = null; world._dynSrc = null; world._acSrc = null; world._egDirty = true;
          [ctx.time, ctx.heroTime, ctx.tick] = times;
          for (const [c, on, v] of sigs) { sig._touch(c); sig.state[c] = on; if (v !== undefined) sig._vals[c] = v; }
          for (const [h, v] of states) h.set?.(v);
          for (const [e, kind] of kinds) { G?.stay(e, kind); if (kind === 'collected' && !stay.quests) q?.token(e); }
          for (const [k, v] of vals) q.vals[k] = v; for (const [k, v] of flagged) q.flags.set(k, v);
          for (const [k, v] of saves) data[k] = v;
          inside?.after();
          if (stay.pickups) g.baseHearts = hearts;
          count(list);
        },
        spawn() { for (const f of fresh) { const e = as(f.src, () => ctx.spawn(f.type, f.o)); if (e?.isActor) e._borrowGrace = ctx.time + 1; } },
      };

      // coins, keys, stars and goals: what the checkpoint had, and what came from things that stay
      function count(were) {
        const left = rows.slice(0, im.row);
        // A single rule can count both a returning enemy and a permanently defeated one.
        // Start at the checkpoint count and replay only the increments that survive.
        if (data && !stay.quests) for (const r of since) {
          if (r.what !== 'achievement' || data.achieved?.[r.id] || !(r.e ? keepsRow(r) : rules.has(r.cr))) continue;
          const progress = (data.achieving ??= {});
          progress[r.id] = Math.max(0, (progress[r.id] || 0) + r.n);
          left.push(r);
        }
        for (const [k, kind] of Object.entries(COUNTS)) {
          const mineRows = since.filter((r) => r.what === k), rest = counts[k] - im.counts[k] - mineRows.reduce((a, r) => a + r.n, 0); // rest: changed by something that left no note
          const kept = mineRows.filter(keepsRow); let n = kept.reduce((a, r) => a + r.n, 0);
          if (rest && stay[kind]) { n += rest; left.push({ what: k, n: rest, e: null, why: null }); }
          g[k] = Math.max(0, g[k] + n); left.push(...kept, ...mineRows.filter((r) => r.why === 'dying'));
        }
        g.countFound(g.found);
        const goalRows = since.filter((r) => r.what === 'goal'), O = ctx.objectives;
        if (O && !stay.quests) {
          for (const r of goals) { const o = O.list[r.i]; o[r.field] = Math.min(o.count, o[r.field] + r.n); }
          for (const i of new Set(goals.map((r) => r.i))) { const o = O.list[i]; if (were[i].doneAt != null && o.n >= o.count) { Object.assign(o, were[i]); O.list.forEach((x, k) => { if (x.group && x.group === o.group) x.active = were[k].active; }); } }
        }
        left.push(...(stay.quests ? goalRows : goals), ...since.filter((r) => r.what === 'rule' && (stay.quests || rules.has(r.cr))));
        rows = left; from = keepFrom(from);
      }
      function keepFrom(m) { return m; }
    },
  };
  if (mixed) world.events?.on?.('entitySpawned', wrap);
  return S;
}
