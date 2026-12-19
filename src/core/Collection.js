// S2 Magic & rules owns. Token collection & unlock tiers (PLAN2 3g).
// localStorage 'toybox.collection.v1' = {tokens:{[franchise]:n}, unlockAll, seen:[]}. Tier thresholds 0/5/15/30 tokens.
// W5a-INFRA I13 (V3_WAVE5 14 decision 5): unlockAll defaults to TRUE (makers get every part; tokens are cosmetic). Only an explicit
// unlockAll: false (the maker switched "Unlock everything" off) brings the tier locks back.
// API (never throws):
//   tokens(fr) -> n                 addTokens(fr, n=1, events?) -> new total; when a tier is crossed it notifies onUnlock
//                                   listeners and, if `events` (ctx.events) is given, emits 'unlock' {franchise, tier, prevTier, tokens}
//   tierOf(fr) -> 0..3              isUnlocked(def) (meadow / tier 0 / unlockAll => true)
//   progress(fr) -> {tokens, tier, next (tokens needed for next tier | null), nextAt, frac 0..1}
//   unlockAll (get/set)             setUnlockAll(v) (editor "Unlock everything" toggle)  onChange(fn) -> unsubscribe (any change)
//   onUnlock(fn) -> unsubscribe     fn({franchise, tier, prevTier, tokens})
//   markSeen(id), isSeen(id)        reset() (clears everything; for tests / a settings button)
//   W4 Field Guide: markSeenMany(ids) -> newly seen ids (one save), seenIds() -> [ids], seenCount(), onSeen(fn(ids)) -> unsubscribe,
//   seenAt(id) -> ms timestamp of first sighting (0 if unknown)
const KEY = 'toybox.collection.v1';
export const TIER_TOKENS = [0, 5, 15, 30];
export const TIER_NAMES = ['Starter', 'Bronze', 'Silver', 'Gold'];
function load() { try { const s = localStorage.getItem(KEY); const d = s ? JSON.parse(s) : null; if (d && typeof d === 'object') return { tokens: d.tokens && typeof d.tokens === 'object' ? d.tokens : {}, unlockAll: d.unlockAll !== false, seen: Array.isArray(d.seen) ? d.seen : [], seenAt: d.seenAt && typeof d.seenAt === 'object' ? d.seenAt : {} }; } catch (e) {} return { tokens: {}, unlockAll: true, seen: [], seenAt: {} }; }
const tierFor = (t) => { let k = 0; for (let i = 0; i < TIER_TOKENS.length; i++) if (t >= TIER_TOKENS[i]) k = i; return k; };
export function createCollection() {
  const data = load();
  const seen = new Set(data.seen);
  const subs = new Set(), unlockSubs = new Set();
  const seenSubs = new Set();
  data.seenAt = data.seenAt && typeof data.seenAt === 'object' ? data.seenAt : {};
  const save = () => { try { data.seen = [...seen].slice(-6000); localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) {} };
  const fire = (set, arg) => { for (const f of [...set]) { try { f(arg); } catch (e) { console.error(e); } } };
  const C = {
    data,
    TIER_TOKENS,
    tokens: (fr) => data.tokens[fr] | 0,
    addTokens(fr, n = 1, events = null) {
      if (!fr) return 0;
      n = Number.isFinite(+n) ? Math.round(+n) : 1;
      const before = C.tokens(fr), prevTier = tierFor(before);
      data.tokens[fr] = Math.max(0, before + n); save();
      const tier = tierFor(data.tokens[fr]);
      if (tier > prevTier && !data.unlockAll) {
        const info = { franchise: fr, tier, prevTier, tokens: data.tokens[fr] };
        fire(unlockSubs, info);
        try { events?.emit?.('unlock', info); } catch (e) {}
      }
      fire(subs, C);
      return data.tokens[fr];
    },
    tierOf: (fr) => tierFor(C.tokens(fr)),
    progress(fr) {
      const t = C.tokens(fr), tier = tierFor(t), nextAt = TIER_TOKENS[tier + 1] ?? null;
      const lo = TIER_TOKENS[tier];
      return { tokens: t, tier, nextAt, next: nextAt == null ? null : nextAt - t, frac: nextAt == null ? 1 : (t - lo) / (nextAt - lo) };
    },
    isUnlocked(def) { if (!def || data.unlockAll || !def.tier || def.franchise === 'meadow' || !def.franchise) return true; return C.tierOf(def.franchise) >= def.tier; },
    get unlockAll() { return data.unlockAll; },
    set unlockAll(v) { C.setUnlockAll(v); },
    setUnlockAll(v) { v = !!v; if (data.unlockAll === v) return; data.unlockAll = v; save(); fire(subs, C); },
    onChange(fn) { if (typeof fn !== 'function') return () => {}; subs.add(fn); return () => subs.delete(fn); },
    onUnlock(fn) { if (typeof fn !== 'function') return () => {}; unlockSubs.add(fn); return () => unlockSubs.delete(fn); },
    markSeen(id) { return C.markSeenMany([id]).length > 0; },
    markSeenMany(ids) {
      const fresh = []; const now = Date.now();
      for (const id of ids || []) if (typeof id === 'string' && id && !seen.has(id)) { seen.add(id); data.seenAt[id] = now; fresh.push(id); }
      if (fresh.length) { save(); fire(seenSubs, fresh); }
      return fresh;
    },
    isSeen: (id) => seen.has(id),
    seenIds: () => [...seen],
    seenCount: () => seen.size,
    seenAt: (id) => +data.seenAt?.[id] || 0,
    onSeen(fn) { if (typeof fn !== 'function') return () => {}; seenSubs.add(fn); return () => seenSubs.delete(fn); },
    reset() { data.tokens = {}; data.unlockAll = false; seen.clear(); data.seenAt = {}; save(); fire(subs, C); },
  };
  return C;
}
let shared = null;
export const collection = () => (shared ||= createCollection());
