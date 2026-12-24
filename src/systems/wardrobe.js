// ctx.wardrobe: what Lad owns, what he has on, and when he may change. The clothes themselves are in successor/models/wardrobe, his model
// puts them on (play/player/ladwear.js), what they do goes through ctx.effects, and the menu is ui/hud/wardrobe.js.
//   owns(key)  give(key, { colours, wear })  take(key)          key = 'hat:cap', or 'outfit:<id>'
//   wear(slot, [garment, colours] | null | undefined)           undefined = his own again     wearing(key)
//   putOn(key, colours)   takeOff(key)                         by name, for rules and pieces
//   wearOutfit(id)   outfit   outfits() -> [{ id, name, wear, ... , mine }]   choices(slot) -> [[garment, colours], ...]
//   mayChange()      in play, by the player   something() is there anything to change into?
//   open({ pick: [outfit ids], must })                           the menu; with `pick` a choice between those (a rule: "choose your class")
// Saved with the game (save.data.wardrobe), so he keeps what he owns and wears from level to level. Events: 'clothes' { key, how: 'on' | 'off' | 'own' | 'lost' }
import { cleanWardrobe, clothesKey, whenHere } from '../game/wardrobeRecord.js';
import { cleanWear, garmentOf, SLOTS, ownOf, wardrobeOf } from '../play/player/ladwear.js';

const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
export function createWardrobe(ctx, before = null) { // before: the wardrobe of the run that is started again
  const rec = cleanWardrobe(ctx.level?.settings?.wardrobe) || {}, lad = (ctx.level?.parts || []).find((p) => p?.type === 'start')?.props || {};
  const outfit = (id) => rec.outfits?.[id] || null, starts = outfit(lad.outfit) ? lad.outfit : null, look = starts ? cleanWear(outfit(starts).wear) || {} : cleanWear(lad.wear);
  const saved = ctx.save?.data?.wardrobe, now = saved && typeof saved === 'object' ? structuredClone(saved) : {}, at = ctx.save?._journey?.level || ctx.gameInfo?.levelId || 'test';
  // the same level from the start: he owns what he owned then (the clothes lie there again) and wears what he had chosen, if it is still his
  const old = before ? { ...now, own: structuredClone(before.first.own), once: [...before.first.once], at: null } : now;
  const piece = old.at === at ? null : look; // coming back from another area of this level he keeps what he has on
  // own: key -> its colours, or 1. once: outfits whose gear he was given for good
  const S = { own: { ...old.own }, wear: piece || cleanWear(old.wear) || {}, outfit: piece ? starts : old.outfit || null, once: (ctx.journey?.store?.('gear') && old.once) || [], gear: [] }, first = structuredClone({ own: S.own, once: S.once });
  for (const k of rec.owns || []) S.own[k] ??= 1;
  const who = () => ctx.player?.model?.who || lad.who, ownId = (slot) => ownOf(who())[slot]?.[0]; // whose own clothes: Lad's or Lass's
  let inRoom = 0, whenNow = null;
  const store = () => { if (ctx.save?.data) ctx.save.data.wardrobe = structuredClone({ own: S.own, wear: S.wear, outfit: S.outfit, once: S.once, at }); W.version++; };
  const tell = (key, how) => { try { ctx.events?.emit('clothes', { key, how }); } catch (e) {} };
  // RPG gear he has on (kits/rpg/engine.js: ctx.wearables) shows over his own clothes; taking it off shows them again. "Never": a maker who
  // fixed his look keeps it, and gear only counts
  const full = () => (ctx.wearables && W.when !== 'never' ? { ...S.wear, ...cleanWear(ctx.wearables.worn()) } : S.wear);
  let shown = null; const packed = () => !!ctx.equipment?.back;
  // the model, and what the clothes do
  function apply() {
    const w = shown = full(), look = w.back && packed() ? { ...w, back: undefined } : w; // a jetpack or a shield on his back covers a cape
    try { ctx.player?.model?.setWear?.(Object.keys(look).length ? look : null); } catch (e) { console.error('[wardrobe]', e); }
    const E = ctx.effects; if (!E) return;
    for (const slot of SLOTS) {
      const list = rec.effects && w[slot] ? rec.clothes?.[clothesKey(slot, w[slot])] : null, src = 'wear:' + slot;
      if (list?.length) { if (!same(E.get(src), list)) E.set(src, list); } else E.clear(src);
    }
    const o = rec.effects ? outfit(S.outfit)?.effects : null; if (o?.length) { if (!same(E.get('wear:outfit'), o)) E.set('wear:outfit', o); } else E.clear('wear:outfit');
  }
  // an outfit's weapons and spells come with it and go with it; what he found himself stays
  function arm(o, id) {
    const eq = ctx.equipment, sp = ctx.spells;
    for (const g of S.gear) try { if (g.spell) { const i = sp?.deck?.findIndex((d) => d.id === g.spell) ?? -1; if (i >= 0) sp.remove(i); } else { eq?.locked?.delete(g.id); if (eq?.has?.(g.id)) eq.remove(g.id); } } catch (e) { console.error('[wardrobe gear]', e); }
    S.gear = []; if (!o || (o.once && S.once.includes(id))) return;
    for (const g of o.gear || []) if (!eq?.has?.(g) && eq?.give?.(g) !== false && !o.once) S.gear.push({ id: g });
    for (const s of o.spells || []) if (sp && !sp.deck?.some((d) => d.id === s) && sp.add?.(s) !== false && !o.once) S.gear.push({ spell: s });
    if (o.once && !S.once.includes(id)) S.once.push(id);
    if (o.lock) for (const g of o.gear || []) eq?.locked?.add(g);
    if (o.gear?.length && eq?.list) { const i = eq.list.indexOf(o.gear[0]); if (i >= 0) eq.select?.(i); }
  }
  // new clothes on. Everyone hears what came off and what went on: each piece, and the outfit
  let quiet = false; const on = (wear, slot) => (wear[slot] === undefined ? ownId(slot) : wear[slot]?.[0]) || null;
  function change(wear, id, slots = []) { // slots: where he chose something himself, so gear there comes off
    const was = shown || full(), old = S.outfit; S.wear = wear; S.outfit = id; quiet = true; try { ctx.wearables?.off(slots); } finally { quiet = false; } apply(); store();
    if (old && old !== id) tell('outfit:' + old, 'off');
    for (const slot of SLOTS) { const a = on(was, slot), b = on(shown, slot); if (a === b) continue; if (a) tell(slot + ':' + a, 'off'); if (b) tell(slot + ':' + b, 'on'); }
    if (id && old !== id) tell('outfit:' + id, 'on');
  }
  const W = {
    version: 0, rec, S, first, rewindSkip: true,
    lent: (id, spell = false) => S.gear.some((g) => (spell ? g.spell : g.id) === id), // came with the outfit: goes when the outfit goes
    rearm() { const o = outfit(S.outfit); if (o && !(o.once && S.once.includes(S.outfit))) arm(o, S.outfit); store(); },
    get outfit() { return S.outfit; }, get worn() { return full(); }, gear: (slot) => (rec.from !== 'outfits' && W.when !== 'never' && ctx.wearables?.list(slot)) || [],
    gearMoved() { if (!quiet) change(S.wear, S.outfit); }, // the RPG kit: he put gear on or took it off
    owns: (key) => (key.startsWith('outfit:') ? W.outfits().some((o) => 'outfit:' + o.id === key && o.mine) : !!S.own[key] || (rec.from === 'all' && !!garmentOf(...key.split(':'))) || ownId(key.split(':')[0]) === key.split(':')[1]),
    wearing(key) { const [slot, id] = key.split(':'); if (slot === 'outfit') return S.outfit === id; return on(full(), slot) === id; },
    // off with this one: his own clothes again, or nothing there if it was his own
    takeOff(key) { const [slot, id] = key.split(':'); if (!W.wearing(key)) return false; return slot === 'outfit' ? W.wearOutfit(null) : W.wear(slot, ownId(slot) === id ? null : undefined); },
    // a rule or an item dresses him, whether it is his or not
    putOn(key, colours = null) { const [slot, id] = key.split(':'); return slot === 'outfit' ? !!outfit(id) && W.wearOutfit(id) : W.wear(slot, colours ? [id, colours] : S.own[key] && S.own[key] !== 1 ? [id, S.own[key]] : [id]); },
    give(key, { colours = null, wear = false } = {}) {
      const [slot, id] = key.split(':'); if (slot === 'outfit' ? !outfit(id) : !garmentOf(slot, id)) return false;
      S.own[key] = colours || S.own[key] || 1; store(); tell(key, 'own'); if (wear) slot === 'outfit' ? W.wearOutfit(id) : W.wear(slot, colours ? [id, colours] : [id]); return true;
    },
    take(key) { if (!S.own[key]) return false; delete S.own[key]; const [slot, id] = key.split(':'); if (slot === 'outfit' ? S.outfit === id : on(S.wear, slot) === id) { if (slot === 'outfit') W.wearOutfit(null); else { const w = { ...S.wear }; delete w[slot]; if (S.outfit) arm(null); change(w, null); } } store(); tell(key, 'lost'); return true; },
    wear(slot, v) {
      if (!SLOTS.includes(slot) || (v && !garmentOf(slot, v))) return false;
      const next = { ...S.wear }; if (v === undefined) delete next[slot]; else next[slot] = v === null ? null : cleanWear({ [slot]: v })[slot];
      const gear = ctx.wearables?.worn()[slot]; if (same(next, S.wear)) { if (gear) change(S.wear, S.outfit, [slot]); return true; }
      if (S.outfit) arm(null); change(next, null, [slot]); return true; // his own mix now, not the outfit
    },
    // every slot the outfit does not name goes back to his own clothes
    wearOutfit(id, { plain = false } = {}) { // plain: 'My own clothes', gear off too
      const o = outfit(id); if (id && !o) return false; const wear = (o && cleanWear(o.wear)) || {}, slots = id ? Object.keys(wear) : plain ? SLOTS : [];
      if ((id || null) === (S.outfit || null) && !slots.some((s) => ctx.wearables?.worn()[s])) { if (id || !Object.keys(S.wear).length) return true; }
      if ((id || null) !== (S.outfit || null)) arm(o, id); change(wear, id || null, slots); return true;
    },
    outfits: () => Object.entries(rec.outfits || {}).map(([id, o]) => ({ id, ...o, mine: !!S.own['outfit:' + id] || (rec.from || 'found') !== 'found' || Object.entries(cleanWear(o.wear) || {}).every(([slot, v]) => !v || W.owns(clothesKey(slot, v))) })),
    // what he can put on in one slot, his own first
    choices(slot) {
      const mine = ownId(slot), own = mine ? [[mine]] : []; if (rec.from === 'outfits') return [];
      return [...own, ...Object.keys(wardrobeOf(slot, who())).filter((id) => id !== mine && (rec.from === 'all' || S.own[slot + ':' + id])).map((id) => { const c = S.own[slot + ':' + id]; return c && c !== 1 ? [id, c] : [id]; })];
    },
    something: () => rec.from === 'all' || (rec.from !== 'outfits' && !!ctx.wearables?.any()) || W.outfits().some((o) => o.mine) || (rec.from !== 'outfits' && Object.keys(S.own).some((k) => S.own[k] && !k.startsWith('outfit:'))),
    get when() { return (whenNow ??= whenHere(rec, ctx.level)); }, // clothes to find always come with a way to wear them
    mayChange() { const w = W.when, p = ctx.player; return !!p && !p.dead && !p.mounted && !ctx.game?.finished && W.something() && (w === 'auto' || w === 'any' || (w === 'rooms' && inRoom > ctx.time)); },
    atRoom() { inRoom = (ctx.time || 0) + 0.25; }, // a changing room says so while he stands in it
    open(o = {}) {
      if (W.menu) return W.menu;
      if (!ctx.time && ctx.registerSystem) { const off = ctx.registerSystem({ name: 'wardrobeOpens', update: () => { off(); if (!W.disposed) W.open(o); } }, { phase: 'post' }); return null; } // asked while the level is still being built
      const was = ctx.paused, pick = o.pick?.length ? W.outfits().filter((x) => o.pick.includes(x.id)) : null; if (o.pick?.length && !pick.length) return null;
      ctx.paused = true; const done = () => { W.menu = null; ctx.paused = was; try { o.onClose?.(); } catch (e) { console.error(e); } };
      W.menu = { close: done }; // until the menu itself has loaded
      import('../ui/hud/wardrobe.js').then((m) => { if (!W.menu || W.disposed) return; W.menu = m.openWardrobe({ ctx, W, pick, must: !!o.must, chose: (id) => { S.picked = id; store(); }, onClose: done }) || (done(), null); }).catch((e) => { console.error('[wardrobe]', e); done(); });
      return W.menu;
    },
    apply, dispose() { W.disposed = true; offBack?.(); try { W.menu?.close(true); } catch (e) {} },
  };
  // may he still wear this? After a rewind or a restart clothes he found since are gone again, but what he chose from the rest stays on
  const his = (wear, id) => (id ? W.outfits().some((o) => o.id === id && o.mine) : Object.entries(wear).every(([slot, v]) => !v || W.owns(clothesKey(slot, v))));
  let chosen = null;
  ctx.rewind?.add({ name: 'wardrobe', get: () => structuredClone(S), set: (v) => { chosen = { wear: S.wear, outfit: S.outfit, picked: S.picked }; Object.assign(S, structuredClone(v)); },
    after: () => { const c = chosen; chosen = null; if (c && !(same(c.wear, S.wear) && c.outfit === S.outfit) && (his(c.wear, c.outfit) || (c.outfit && c.outfit === c.picked))) { if (c.outfit !== S.outfit) arm(outfit(c.outfit), c.outfit); Object.assign(S, c); } store(); apply(); } });
  if (S.outfit && !outfit(S.outfit)) S.outfit = null;
  if (before && !piece && !his(S.wear, S.outfit)) { S.wear = {}; S.outfit = null; }
  let had = packed(); const offBack = ctx.events?.on?.('equip', () => { if (packed() !== had) { had = !had; if (shown?.back) apply(); } });
  apply(); // his weapons come a moment later: World calls rearm() once his own are back
  return W;
}
