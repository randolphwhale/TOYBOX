// ctx.wardrobe: what Pip owns, what he has on, and when he may change. The clothes themselves are in successor/models/wardrobe, his model
// puts them on (play/player/pipwear.js), what they do goes through ctx.effects, and the menu is ui/hud/wardrobe.js.
//   owns(key)  give(key, { colours, wear })  take(key)          key = 'hat:cap', or 'outfit:<id>'
//   wear(slot, [garment, colours] | null | undefined)           undefined = his own again     wearing(key)
//   wearOutfit(id)   outfit   outfits() -> [{ id, name, wear, ... , mine }]   choices(slot) -> [[garment, colours], ...]
//   mayChange()      in play, by the player   something() is there anything to change into?
//   open({ pick: [outfit ids], must })                           the menu; with `pick` a choice between those (a rule: "choose your class")
// Saved with the game (save.data.wardrobe), so he keeps what he owns and wears from level to level. Events: 'clothes' { key, how }
import { mergeWardrobe, cleanWardrobe, clothesKey, clothesHere } from '../game/wardrobeRecord.js';
import { cleanWear, garmentOf, SLOTS, OWN } from '../play/player/pipwear.js';
import { WARDROBE } from '../successor/models/wardrobe/index.js';

const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
export function createWardrobe(ctx, before = null) { // before: the wardrobe of the run that is started again
  const rec = cleanWardrobe(ctx.level?.settings?.wardrobe) || {}, pip = (ctx.level?.parts || []).find((p) => p?.type === 'start')?.props || {};
  const outfit = (id) => rec.outfits?.[id] || null, starts = outfit(pip.outfit) ? pip.outfit : null, look = starts ? cleanWear(outfit(starts).wear) || {} : cleanWear(pip.wear);
  const saved = ctx.save?.data?.wardrobe, now = saved && typeof saved === 'object' ? structuredClone(saved) : {}, at = ctx.save?._journey?.level || ctx.gameInfo?.levelId || 'test';
  // the same level from the start: he owns what he owned then (the clothes lie there again) and wears what he had chosen, if it is still his
  const old = before ? { ...now, own: structuredClone(before.first.own), once: [...before.first.once], at: null } : now;
  const piece = old.at === at ? null : look; // coming back from another area of this level he keeps what he has on
  // own: key -> its colours, or 1. once: outfits whose gear he was given for good
  const S = { own: { ...old.own }, wear: piece || cleanWear(old.wear) || {}, outfit: piece ? starts : old.outfit || null, once: (ctx.journey?.store?.('gear') && old.once) || [], gear: [] }, first = structuredClone({ own: S.own, once: S.once });
  for (const k of rec.owns || []) S.own[k] ??= 1;
  let inRoom = 0;
  const store = () => { if (ctx.save?.data) ctx.save.data.wardrobe = structuredClone({ own: S.own, wear: S.wear, outfit: S.outfit, once: S.once, at }); W.version++; };
  const tell = (key, how) => { try { ctx.events?.emit('clothes', { key, how }); } catch (e) {} };
  // the model, and what the clothes do
  function apply() {
    try { ctx.player?.model?.setWear?.(Object.keys(S.wear).length ? S.wear : null); } catch (e) { console.error('[wardrobe]', e); }
    const E = ctx.effects; if (!E) return;
    for (const slot of SLOTS) {
      const list = rec.effects && S.wear[slot] ? rec.clothes?.[clothesKey(slot, S.wear[slot])] : null, src = 'wear:' + slot;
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
  const W = {
    version: 0, rec, S, first, rewindSkip: true,
    lent: (id, spell = false) => S.gear.some((g) => (spell ? g.spell : g.id) === id), // came with the outfit: goes when the outfit goes
    rearm() { const o = outfit(S.outfit); if (o && !(o.once && S.once.includes(S.outfit))) arm(o, S.outfit); store(); },
    get outfit() { return S.outfit; }, get worn() { return S.wear; },
    owns: (key) => (key.startsWith('outfit:') ? W.outfits().some((o) => 'outfit:' + o.id === key && o.mine) : !!S.own[key] || OWN[key.split(':')[0]]?.[0] === key.split(':')[1]),
    wearing(key) { const [slot, id] = key.split(':'); if (slot === 'outfit') return S.outfit === id; const v = S.wear[slot]; return v === undefined ? OWN[slot]?.[0] === id : v?.[0] === id; },
    give(key, { colours = null, wear = false } = {}) {
      const [slot, id] = key.split(':'); if (slot === 'outfit' ? !outfit(id) : !garmentOf(slot, id)) return false;
      S.own[key] = colours || S.own[key] || 1; store(); tell(key, 'own'); if (wear) slot === 'outfit' ? W.wearOutfit(id) : W.wear(slot, colours ? [id, colours] : [id]); return true;
    },
    take(key) { if (!S.own[key]) return false; delete S.own[key]; const [slot, id] = key.split(':'); if (W.wearing(key)) slot === 'outfit' ? W.wearOutfit(null) : W.wear(slot, undefined); store(); tell(key, 'lost'); return true; },
    wear(slot, v) {
      if (!SLOTS.includes(slot) || (v && !garmentOf(slot, v))) return false;
      const next = { ...S.wear }; if (v === undefined) delete next[slot]; else next[slot] = v === null ? null : cleanWear({ [slot]: v })[slot];
      if (same(next, S.wear)) return true; if (S.outfit) { arm(null); S.outfit = null; } // his own mix now, not the outfit
      S.wear = next; apply(); store(); tell(clothesKey(slot, v ?? 'none'), v ? 'on' : 'off'); return true;
    },
    // every slot the outfit does not name goes back to his own clothes
    wearOutfit(id) {
      const o = outfit(id); if (id && !o) return false; if (id === S.outfit) return true;
      arm(o, id); S.outfit = id || null; S.wear = o ? cleanWear(o.wear) || {} : {}; apply(); store(); tell('outfit:' + (id || 'none'), 'on'); return true;
    },
    outfits: () => Object.entries(rec.outfits || {}).map(([id, o]) => ({ id, ...o, mine: !!S.own['outfit:' + id] || (rec.from || 'found') !== 'found' || Object.entries(cleanWear(o.wear) || {}).every(([slot, v]) => !v || W.owns(clothesKey(slot, v))) })),
    // what he can put on in one slot, his own first
    choices(slot) {
      const own = OWN[slot] ? [[OWN[slot][0]]] : []; if (rec.from === 'outfits') return [];
      return [...own, ...Object.keys(WARDROBE[slot] || {}).filter((id) => id !== OWN[slot]?.[0] && (rec.from === 'all' || S.own[slot + ':' + id])).map((id) => { const c = S.own[slot + ':' + id]; return c && c !== 1 ? [id, c] : [id]; })];
    },
    something: () => rec.from === 'all' || W.outfits().some((o) => o.mine) || (rec.from !== 'outfits' && Object.keys(S.own).some((k) => S.own[k] && !k.startsWith('outfit:'))),
    get when() { const w = rec.when || 'auto'; return w === 'never' && clothesHere(ctx.level) ? 'auto' : w; }, // clothes to find always come with a way to wear them
    mayChange() { const w = W.when, p = ctx.player; return !!p && !p.dead && !p.mounted && !ctx.game?.finished && W.something() && (w === 'auto' || w === 'any' || (w === 'rooms' && inRoom > ctx.time)); },
    atRoom() { inRoom = (ctx.time || 0) + 0.25; }, // a changing room says so while he stands in it
    open(o = {}) {
      if (W.menu) return W.menu; const was = ctx.paused, pick = o.pick?.length ? W.outfits().filter((x) => o.pick.includes(x.id)) : null; if (o.pick?.length && !pick.length) return null;
      ctx.paused = true; const done = () => { W.menu = null; ctx.paused = was; try { o.onClose?.(); } catch (e) { console.error(e); } };
      W.menu = { close: done }; // until the menu itself has loaded
      import('../ui/hud/wardrobe.js').then((m) => { if (!W.menu || W.disposed) return; W.menu = m.openWardrobe({ ctx, W, pick, must: !!o.must, onClose: done }) || (done(), null); }).catch((e) => { console.error('[wardrobe]', e); done(); });
      return W.menu;
    },
    apply, dispose() { W.disposed = true; try { W.menu?.close(true); } catch (e) {} },
  };
  // may he still wear this? After a rewind or a restart clothes he found since are gone again, but what he chose from the rest stays on
  const his = (wear, id) => (id ? W.outfits().some((o) => o.id === id && o.mine) : Object.entries(wear).every(([slot, v]) => !v || rec.from === 'all' || W.owns(clothesKey(slot, v))));
  let chosen = null;
  ctx.rewind?.add({ name: 'wardrobe', get: () => structuredClone(S), set: (v) => { chosen = { wear: S.wear, outfit: S.outfit }; Object.assign(S, structuredClone(v)); },
    after: () => { const c = chosen; chosen = null; if (c && !(same(c.wear, S.wear) && c.outfit === S.outfit) && his(c.wear, c.outfit)) { if (c.outfit !== S.outfit) arm(outfit(c.outfit), c.outfit); Object.assign(S, c); } store(); apply(); } });
  if (S.outfit && !outfit(S.outfit)) S.outfit = null;
  if (before && !piece && !his(S.wear, S.outfit)) { S.wear = {}; S.outfit = null; }
  apply(); // his weapons come a moment later: World calls rearm() once his own are back
  return W;
}
