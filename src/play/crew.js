// ctx.crew: the party. The hero and the people who joined (piece party_member, core/party.js), and the player plays any one of them.
//   list [{ id, name, who, level, hearts, played, ... }], the hero first    others: how many joined    any    played: the id of the one played ('me' = the hero)
//   join(member) -> '' or why not    leave(id)    has(id)    be(id) -> '' or why not now    next(d)    whyNot()    says(id)
//   events 'party' has the party games, so this one sends 'crew' { joined | left | played }     rules: trigger 'partyJoined', action 'party', condition { played }
// Each has a health, clothes, XP, level, stats and skills of their own (growth.js keeps those by id). Weapons, coins, the bag and quests belong to all.
// Saved with the game: data.crew = { now, me: { wear, outfit, hearts }, list: [member + { hearts }], gone: [ids a rule sent away] }.
// Nobody but the one played is in the level: the others wait in the party page. Lad and Lass are two bodies, so a switch between them builds the other.
import { MOST_MEMBERS, cleanMember, memberOf } from '../core/party.js';
import { matchesSchedule } from '../systems/calendar.js';
import { featuresOf } from '../core/features.js';
import { cleanWear } from './player/ladwear.js';
import { getBindings } from '../input/Bindings.js';
import { anyOpen } from '../input/uiStack.js';

const ME = 'me', keys = () => { try { return getBindings()?.codesFor?.('party', 'foot') || []; } catch (e) { return []; } };
export function createCrew(ctx) {
  const mem = (ctx._crewMem ||= {}), outfits = () => ctx.wardrobe?.rec?.outfits, hero = () => ctx.player?.model?.who;
  const S = () => { const d = ctx.save?.data || mem; if (!d.crew || typeof d.crew !== 'object') d.crew = {}; const c = d.crew; c.now ||= ME; c.me ||= {}; c.gone = Array.isArray(c.gone) ? c.gone : []; if (!Array.isArray(c.list)) c.list = []; return c; };
  let now = ME, ready = false, heroWho = null, turn = 0; const looks = new Map(); // looks: what each has on, also over a rewind, as the wardrobe does
  const recOf = (id) => (id === ME ? S().me : S().list.find((m) => m.id === id)), third = (hearts, most) => hearts <= Math.max(1, most / 3);
  const nameOf = (id) => (id === ME ? (heroWho === 'lass' ? 'Lass' : 'Lad') : recOf(id)?.name || '');
  // ---- the body and the clothes
  const original = featuresOf(ctx.level?.parts?.find(p => p.type === 'start')?.props);
  function body(who, features) {
    const p = ctx.player, old = p?.model; if (!old || (old.who === who && JSON.stringify(old.features || {}) === JSON.stringify(features)) || !old.root) return; const home = old.root.parent, L = old.look || {}, m = new old.constructor(ctx.kit, ctx, who, features);
    m.root.position.copy(p.pos); m.root.rotation.y = p.yaw; m.setHeroLook(L.hero || null); m.setCostume?.(L.costume || null); if (L.outfit) m.setOutfit(L.outfit); home?.add(m.root); for (const x of [m.shadow, m.trail]) if (x && !x.parent) home?.add(x);
    old.setHeld?.(null, null); old.setBackItem?.(null, null); p.model = m; p.object3D = m.root; m.setPowerups((p.powerups || []).map((x) => x.id), Object.fromEntries((p.powerups || []).map((x) => [x.id, x.worn]))); if (p.loadout) p.loadout._ver = -1; old.dispose();
  }
  function dress(id) {
    const W = ctx.wardrobe, r = looks.get(id) || recOf(id); if (!W || !r?.wear) return; if (W.S.outfit && W.S.outfit !== r.outfit) W.wearOutfit(null);
    W.S.wear = structuredClone(r.wear); W.S.outfit = outfits()?.[r.outfit] ? r.outfit : null; for (const [slot, v] of Object.entries(r.wear)) if (v) W.S.own[slot + ':' + v[0]] ??= v[1] || 1; W.apply(); W.rearm();
  }
  const keep = (id) => { const W = ctx.wardrobe, r = recOf(id); if (!r) return; if (W) { r.wear = structuredClone(W.S.wear); r.outfit = W.S.outfit; looks.set(id, { wear: structuredClone(W.S.wear), outfit: W.S.outfit }); } if (ctx.game) r.hearts = ctx.game.hearts; };
  function step(id, { clothes = true, hearts = null } = {}) { // everything that is theirs, on
    const r = recOf(id), g = ctx.game; now = S().now = id; body(id === ME ? heroWho : r.who, id === ME ? original : featuresOf(r)); if (clothes) dress(id); else ctx.wardrobe?.apply();
    if (id !== ME && r.buffs?.length) ctx.effects?.set('member', r.buffs); else ctx.effects?.clear('member'); ctx.growth?.be(id === ME ? ME : id, r.level);
    if (g && hearts !== null) { g._heartDebt = 0; g.hearts = Math.min(g.maxHearts, hearts > 0 ? hearts : g.maxHearts); }
  }
  const full = () => { for (const r of [S().me, ...S().list]) delete r.hearts; };
  // those the level has with him from the start, and whoever the save says is played
  function begin() {
    ready = true; heroWho ||= hero() || 'lad'; const c = S(), lad = (ctx.level?.parts || []).find((p) => p?.type === 'start')?.props; if (c.now !== ME && ctx.wardrobe && (lad?.wear || lad?.outfit) && JSON.stringify(ctx.wardrobe.S.wear) === JSON.stringify(cleanWear(outfits()?.[lad.outfit]?.wear || lad.wear) || {})) Object.assign(c.me, { wear: structuredClone(ctx.wardrobe.S.wear), outfit: ctx.wardrobe.S.outfit }); // this level dresses the hero anew
    c.list = c.list.map(cleanMember).filter(Boolean).slice(0, MOST_MEMBERS);
    for (const part of ctx.level?.parts || []) if (part?.type === 'party_member' && part.props?.joins === 'start') { const m = memberOf(part, outfits()); if (!C.has(m.id) && !c.gone.includes(m.id)) add(m); }
    if (c.now !== ME && recOf(c.now)) { const g = ctx.game, h = recOf(c.now).hearts; now = c.now; step(now, { hearts: h ?? 0 }); if (!g) return; } else now = c.now = ME;
  }
  function add(m) { const c = S(); c.list.push({ ...structuredClone(m) }); c.gone = c.gone.filter((id) => id !== m.id); ctx.growth?.meet(m.id, m.level); C.version++; }
  const spot = () => { const p = ctx.player; return p.pos.clone().setY(p.pos.y + 0.9); };
  const C = {
    rewindSkip: true, version: 0, get played() { return now; }, get others() { return S().list.length; }, get any() { return S().list.length > 0; }, has: (id) => S().list.some((m) => m.id === id), nameOf,
    get list() { const g = ctx.game; return [ME, ...S().list.map((m) => m.id)].map((id) => { const r = recOf(id), played = id === now; return { ...(id === ME ? original : featuresOf(r)), id, name: nameOf(id), who: id === ME ? heroWho || hero() : r.who, wear: played ? ctx.wardrobe?.worn || {} : looks.get(id)?.wear || r.wear || {}, buffs: r.buffs || [], level: ctx.growth?.levelOf?.(id) || 1, hearts: played ? g?.hearts : r.hearts ?? null, points: ctx.growth?.pointsOf?.(id) || 0, played }; }); },
    join(m) {
      if (!m || C.has(m.id)) return 'here'; if (S().list.length >= MOST_MEMBERS) { ctx.game?.toast?.('The party is full.'); return 'full'; }
      add(m); if (ctx.player?.pos) { ctx.game?.toast?.(`${m.name} joins the party!`); ctx.audio?.play?.('cheer'); ctx.particles?.burst?.('confetti', spot(), { count: 24 }); }
      ctx.events?.emit('crew', { joined: m.id }); ctx.rules?.fire?.('partyJoined', { value: m.id, group: m.id, groups: [m.id, m.name] }); return '';
    },
    // only a rule sends someone away. What they learned stays theirs, for when they come back
    leave(id) { const c = S(), m = recOf(id); if (id === ME || !m) return false; if (now === id) C.be(ME, true); c.list.splice(c.list.indexOf(m), 1); if (!c.gone.includes(id)) c.gone.push(id); looks.delete(id); C.version++; ctx.game?.toast?.(`${m.name} leaves the party.`); ctx.events?.emit('crew', { left: id }); return true; },
    whyNot() { const p = ctx.player, lo = p?.loadout; if (!p || p.dead || ctx.game?.finished) return 'Not now'; if (p.mounted) return 'Get off first'; if (p.suit) return 'Not in this suit'; if (lo?.carry?.item) return 'Put it down first'; if (p.held || p.hiddenExt || p.ledge?.col || p.climb || p.strike || p.punch) return 'Not at this moment'; return ''; },
    be(id, forced = false) {
      if (!ready) begin(); if (id === now) return ''; if (!recOf(id)) return 'Not in the party'; const why = forced ? '' : C.whyNot(); if (why) return why;
      const r = recOf(id); keep(now); step(id, { hearts: r.hearts ?? 0 }); if (id !== ME && !looks.has(id)) looks.set(id, { wear: structuredClone(r.wear), outfit: r.outfit }); C.version++;
      const p = ctx.player; ctx.particles?.burst?.('poof', spot(), { count: 12 }); ctx.audio?.play?.('equip', { pos: p.pos }); p.model?.squash?.(1.25); ctx.events?.emit('crew', { played: id }); return '';
    },
    next(d = 1) { const ids = C.list.map((m) => m.id); if (ids.length < 2) return ''; const id = ids[(ids.indexOf(now) + d + ids.length) % ids.length], why = C.be(id); ctx.game?.toast?.(why ? why + '.' : nameOf(id)); if (why) ctx.audio?.play?.('ui_back'); return why; },
    says(id) {
      const m = recOf(id), all = m?.says || [], g = ctx.game, p = ctx.player; if (id === ME || !all.length) return ''; const hp = id === now ? g?.hearts : m.hearts;
      const flag = (n) => !!(ctx.rules?.flags?.get ? ctx.rules.flags.get(n) : ctx.save?.getFlag?.(n)), is = { hurt: () => third(g.hearts, g.maxHearts), tired: () => hp != null && third(hp, g.maxHearts), foes: () => (ctx.world?.entitiesInRadius?.(p.pos, 12, (e) => (e.isEnemy || e.def?.category === 'enemies') && !e.friendly && !e.isPal && !e.dead && e.alive !== false) || []).length > 0, played: () => id === now, points: () => ctx.growth?.pointsOf?.(id) > 0,
        water: () => p.state === 'swim', night: () => ctx.clock?.phase === 'night' || !!matchesSchedule('night', ctx.clock, ctx.weather?.kind, ctx.save), quest: (n) => ctx.quests?.state?.(n) === 'active', done: (n) => ctx.quests?.state?.(n) === 'done', flag };
      const at = (s) => { try { return !!is[s.when]?.(s.name); } catch (e) { return false; } }, fits = all.filter((s) => s.when && at(s)), plain = all.filter((s) => !s.when); if (fits.length) return fits[0].text; return plain.length ? plain[turn % plain.length].text : '';
    },
    talked() { turn++; }, update() { if (!ready && ctx.player?.pos) begin(); },
    dispose() { off?.(); if (typeof removeEventListener === 'function') globalThis.removeEventListener('keydown', key); ctx.effects?.clear('member'); },
  };
  const key = (e) => { if (e.repeat || !C.any || ctx.paused || anyOpen() || !keys().includes(e.code)) return; const t = e.target; if (t && (/^(INPUT|TEXTAREA)$/.test(t.tagName) || t.isContentEditable)) return; e.preventDefault(); C.next(e.shiftKey ? -1 : 1); };
  if (typeof document !== 'undefined' && typeof globalThis.addEventListener === 'function') globalThis.addEventListener('keydown', key);
  // everyone is well again after he comes back from a defeat
  const off = ctx.events?.on?.('respawn', full);
  // after a rewind the save says who is in the party. The one played stays, as clothes he chose do, if they had joined by then
  ctx.rewind?.add({ name: 'crew', after() { if (!ready) return; const c = S(), stay = now !== ME && C.has(now) ? now : ME, was = now; full(); C.version++; c.now = stay; if (was === stay) step(stay, { clothes: false }); else step(stay); if (ctx.game?.hearts > 0) ctx.game.hearts = ctx.game.maxHearts; } });
  return C;
}
