// W6-08 Sticker Book: feats as data, a persistent store (localStorage 'toybox.stickers.v1') and a per-play tracker that
// listens to existing ctx.events (no edits to Collection.js or any engine file; Collection is only read).
//
// Feat record: { id, page, label, desc, event: 'name' | ['a','b'], test(S, p, ctx) -> bool, stat?, goal?, icon, shape, fr? }
//   S = the store's data {got:{id:ms}, stats:{key:n}, sets:{key:{id:1}}}; p = the event payload. stat/goal (optional) drive
//   the "3/10" progress on locked stickers (default test = stats[stat] >= goal).
// PAGES: [{id, label, kind:'general'|'franchise', fr?, color, accent, feats:[ids]}] (one page per franchise + 3 general).
// API:
//   FEATS, PAGES, getFeat(id), store() -> { data, has(id), unlock(id, ctx) -> bool, count(), total(), progress(feat) -> {cur, goal, frac},
//     pageProgress(page) -> {got, total}, onUnlock(fn) -> off, onChange(fn) -> off, reset() }
//   installStickers(ctx) -> tracker (idempotent per ctx; re-registers its tick system after World.restart()).
//   Tracker listens to: coin key star checkpoint win score enemyDied playerHurt playerDied respawn spell equip mount palTamed photo
//   purchase race match teamWin token unlock note lightning weather time objective shard heal fernIdol fernRoar champScore hype
//   stompRampage tideMapComplete veil flow; per-substep tick (phase 'post'): play time, distance, altitude, air time.
//   On attach it scores the level's franchise mix (visit feats) and the Field Guide sightings (Collection.seenIds, read only).
import { Vector3 } from 'three';
import { FRANCHISES, FRANCHISE_IDS } from '../core/constants.js';
import { collection } from '../core/Collection.js';

const KEY = 'toybox.stickers.v1';
const FR = Object.fromEntries(FRANCHISES.map((f) => [f.id, f]));
const hex = (n) => '#' + (n >>> 0).toString(16).padStart(6, '0').slice(-6);

// ------------------------------------------------------------------ feats
const F = [];
const st = (S, k) => S.stats[k] || 0;
const setN = (S, k) => Object.keys(S.sets[k] || {}).length;
// counter feat helper
const C = (id, page, label, desc, event, stat, goal, icon, shape, extra = {}) => F.push({ id, page, label, desc, event, stat, goal, icon, shape, test: (S) => st(S, stat) >= goal, ...extra });
// set-size feat helper (distinct things)
const D = (id, page, label, desc, event, set, goal, icon, shape) => F.push({ id, page, label, desc, event, set, goal, icon, shape, test: (S) => setN(S, set) >= goal });
// one-shot feat (payload test)
const O = (id, page, label, desc, event, test, icon, shape, extra = {}) => F.push({ id, page, label, desc, event, icon, shape, test, ...extra });

// --- Adventurer I: first steps
C('first_steps', 'gen1', 'First Steps', 'Start playing any level', 'play', 'plays', 1, 'boot', 'circle');
C('first_coin', 'gen1', 'Shiny!', 'Grab your very first coin', 'coin', 'coins', 1, 'coin', 'scallop');
C('coin_500', 'gen1', 'Coin Collector', 'Collect 500 coins in total', 'coin', 'coins', 500, 'coin', 'burst');
O('coin_100_level', 'gen1', 'Pocket Full', 'Hold 100 coins in a single level', 'coin', (S, p) => (p?.coins || 0) >= 100, 'bag', 'shield', { stat: 'maxCoinsLevel', goal: 100 });
C('stomp_first', 'gen1', 'Boing!', 'Stomp a foe flat', 'enemyDied', 'stomps', 1, 'boot', 'star');
C('stomp_50', 'gen1', 'Bounce House', 'Stomp 50 foes', 'enemyDied', 'stomps', 50, 'boot', 'burst');
C('foes_100', 'gen1', 'Toy Defender', 'Defeat 100 foes', 'enemyDied', 'kills', 100, 'sword', 'shield');
C('boss_1', 'gen1', 'Giant Slayer', 'Defeat a boss', 'enemyDied', 'bosses', 1, 'crown', 'star');
C('boss_5', 'gen1', 'Boss Buster', 'Defeat 5 bosses', 'enemyDied', 'bosses', 5, 'crown', 'burst');
C('key_10', 'gen1', 'Key Keeper', 'Pick up 10 keys', 'key', 'keys', 10, 'key', 'ticket');
C('checkpoint_10', 'gen1', 'Safe and Sound', 'Touch 10 checkpoints', 'checkpoint', 'checkpoints', 10, 'flag', 'hex');
C('star_first', 'gen1', 'Wish Upon', 'Collect a star', 'star', 'stars', 1, 'star', 'circle');
// --- Adventurer II: winning and style
C('win_first', 'gen2', 'Level Clear!', 'Finish a level', 'win', 'wins', 1, 'trophy', 'shield');
C('win_10', 'gen2', 'Box Champion', 'Finish 10 levels', 'win', 'wins', 10, 'trophy', 'burst');
O('win_flawless', 'gen2', 'Not a Scratch', 'Finish a level without getting hurt', 'win', (S, p, c, T) => T && T.sess.hurt === 0, 'heart', 'heart');
O('win_speedy', 'gen2', 'Speedy Toes', 'Finish a level in under 60 seconds', 'win', (S, p) => p && p.time > 0 && p.time < 60, 'clock', 'circle');
O('win_rich', 'gen2', 'Treasure Run', 'Finish a level holding 50+ coins', 'win', (S, p) => (p?.coins || 0) >= 50, 'coin', 'scallop');
C('deaths_25', 'gen2', 'Never Give Up', 'Bounce back from 25 knock-outs', 'playerDied', 'deaths', 25, 'bandage', 'cloud');
C('falls_10', 'gen2', 'Gravity Tester', 'Fall off the world 10 times', 'playerDied', 'falls', 10, 'drop', 'diamond');
C('air_2', 'gen2', 'Hang Time', 'Stay in the air for 2 seconds', 'tick', 'maxAir10', 20, 'wings', 'cloud');
C('alt_40', 'gen2', 'Sky High', 'Climb 40 m above the ground plane', 'tick', 'maxAlt', 40, 'mountain', 'diamond');
C('dist_5k', 'gen2', 'Long Walk', 'Travel 5 km on foot, hoof or wheel', 'tick', 'dist', 5000, 'steps', 'ticket');
C('time_30', 'gen2', 'Toy Time', 'Play for 30 minutes in total', 'tick', 'playSec', 1800, 'clock', 'hex');
C('objective_10', 'gen2', 'Checklist Hero', 'Complete 10 level goals', 'objective', 'objectives', 10, 'list', 'shield');
// --- Adventurer III: toys and friends
C('spell_first', 'gen3', 'Abracadabra', 'Cast a spell', 'spell', 'casts', 1, 'swirl', 'star');
C('spell_100', 'gen3', 'Spell Slinger', 'Cast 100 spells', 'spell', 'casts', 100, 'swirl', 'burst');
D('gear_8', 'gen3', 'Toy Chest', 'Equip 8 different pieces of gear', 'equip', 'gear', 8, 'sword', 'hex');
C('ride_first', 'gen3', 'Giddy-up', 'Ride a mount or vehicle', 'mount', 'rides', 1, 'horseshoe', 'circle');
C('craft_first', 'gen3', 'Lift-off', 'Pilot a flying craft', 'mount', 'crafts', 1, 'rocket', 'diamond');
C('pal_first', 'gen3', 'New Pal', 'Befriend a pal', 'palTamed', 'pals', 1, 'paw', 'heart');
C('photo_first', 'gen3', 'Say Cheese', 'Snap a photo with a camera part', 'photo', 'photos', 1, 'camera', 'ticket');
C('purchase_first', 'gen3', 'Big Spender', 'Buy something at a vendor stall', 'purchase', 'purchases', 1, 'bag', 'scallop');
O('race_win', 'gen3', 'First Past the Flag', 'Win a race', 'race', (S, p) => p?.finished && p.place === 1, 'flag', 'shield', { stat: 'raceWins', goal: 1 });
O('match_win', 'gen3', 'Final Whistle', 'Win a Match Day game', 'match', (S, p) => !!p?.won, 'ball', 'circle', { stat: 'matchWins', goal: 1 });
C('notes_50', 'gen4', 'Toy Orchestra', 'Play 50 musical notes', 'note', 'notes', 50, 'note', 'cloud');
O('storm', 'gen4', 'Storm Chaser', 'See lightning strike', 'lightning', () => true, 'cloudbolt', 'burst');
O('night', 'gen4', 'Night Owl', 'Stay up until nightfall', 'time', (S, p) => p === 'night', 'moon', 'circle');
C('tokens_10', 'gen4', 'Token Trove', 'Collect 10 franchise tokens', 'token', 'tokens', 10, 'token', 'scallop');
D('fr_visit_7', 'gen4', 'Globetrotter', 'Play levels from 7 different worlds', 'visit', 'visited', 7, 'globe', 'star');
C('seen_150', 'gen4', 'Field Scientist', 'Spot 150 parts in the Field Guide', 'seen', 'seenTotal', 150, 'eye', 'hex');
// (gen4 = Explorer: notes, storm, night, tokens, globetrotter, field scientist)
// --- per franchise (6 each)
const SIG = {
  meadow: ['meadow_bloom', 'Wobble Whisperer', 'Stomp 25 foes in any world', 'enemyDied', 'stomps', 25, 'flower'],
  star: ['star_ace', 'Ace Pilot', 'Fly a Starhopper craft', 'mount', 'ride.star', 1, 'rocket'],
  realm: ['realm_squire', "Squire's Oath", 'Equip an Emberhold weapon', 'equip', 'gear.realm', 1, 'sword'],
  tide: ['tide_xmarks', 'X Marks the Spot', 'Complete a treasure map', 'tideMapComplete', 'tideMaps', 1, 'map'],
  gulch: ['gulch_saddle', 'Saddle Up, Partner', 'Ride something from the Gulch', 'mount', 'ride.gulch', 1, 'horseshoe'],
  gloom: ['gloom_veil', 'Through the Veil', 'Step into the spirit veil', 'veil', 'veils', 1, 'ghost'],
  fern: ['fern_idols', 'Idol Hands', 'Collect 3 golden idols', 'fernIdol', 'fernIdols', 3, 'idol'],
  volt: ['volt_flow', 'Max Flow', 'Fill all five Flow pips', 'flow', 'flowMax', 5, 'bolt'],
  champ: ['champ_golden', 'Golden Hype', 'Whip the crowd into Golden Hype', 'hype', 'goldenHype', 1, 'trophy'],
  crumb: ['crumb_recipe', 'Secret Recipe', 'Cast a Crumb Kingdom spell', 'spell', 'cast.crumb', 1, 'cupcake'],
  frost: ['frost_ride', 'Snow Rider', 'Ride something from Frostfiddle Peaks', 'mount', 'ride.frost', 1, 'snowflake'],
  fold: ['fold_magic', 'Paper Magic', 'Cast a Paperfold spell', 'spell', 'cast.fold', 1, 'crane'],
  dune: ['dune_sun', 'Sun-Touched', 'Equip Sunscript Dunes gear', 'equip', 'gear.dune', 1, 'pyramid'],
  stomp: ['stomp_rampage', 'Rampage!', 'Smash 25 things in a giant rampage', 'stompRampage', 'rampage', 25, 'monster'],
  carni: ['carni_wound', 'Wound Up', 'Ride something from the Cogwork Carnival', 'mount', 'ride.carni', 1, 'star'],
  cloud: ['cloud_wings', 'Earned Your Wings', 'Ride something from Cloudcastle Cadets', 'mount', 'ride.cloud', 1, 'star'],
};
export const FR_ICON = { meadow: 'flower', star: 'rocket', realm: 'castle', tide: 'anchor', gulch: 'gear', gloom: 'ghost', fern: 'footprint', volt: 'bolt', champ: 'ball', crumb: 'cupcake', frost: 'snowflake', fold: 'crane', dune: 'pyramid', stomp: 'monster', carni: 'star', cloud: 'star' };
for (const f of FRANCHISES) {
  const id = f.id, L = f.label, pg = 'fr_' + id, ex = { fr: id };
  C(id + '_visit', pg, 'Welcome!', `Play a level built from ${L} parts`, 'visit', 'visit.' + id, 1, FR_ICON[id] || 'star', 'circle', ex);
  C(id + '_foes', pg, 'Local Hero', `Defeat 10 ${L} foes`, 'enemyDied', 'kill.' + id, 10, 'foe', 'burst', ex);
  C(id + '_clear', pg, 'Conqueror', `Finish a level made mostly of ${L} parts`, 'win', 'win.' + id, 1, 'flag', 'shield', ex);
  C(id + '_spot', pg, 'Field Notes', `Spot 15 ${L} parts in the Field Guide`, 'seen', 'seen.' + id, 15, 'eye', 'hex', ex);
  C(id + '_token', pg, 'Token Hunter', `Collect a ${L} token`, ['token', 'unlock'], 'token.' + id, 1, 'token', 'scallop', ex);
  const s = SIG[id]; if (s) C(s[0], pg, s[1], s[2], s[3], s[4], s[5], s[6], 'star', ex);
}
const schoolTracks = ['Basics','Motion','Rules','Land and Water','Enemies and Camera','Make a Game','Kits','Take It Apart'];
for (const [i,label] of schoolTracks.entries()) O('school_B'+(i+1),'school',label,'Finish the '+label+' track in Maker School','schoolAward',()=>false,'star','star');
O('school_diploma','school','Maker Diploma','Finish all eight Maker School tracks','schoolAward',()=>false,'trophy','star');
export const FEATS = F;
const BY_ID = new Map(F.map((f) => [f.id, f]));
export const getFeat = (id) => BY_ID.get(id) || null;
const BY_EVENT = new Map();
for (const f of F) for (const e of [].concat(f.event)) { if (!BY_EVENT.has(e)) BY_EVENT.set(e, []); BY_EVENT.get(e).push(f); }

export const PAGES = [
  { id: 'gen1', label: 'Adventurer', sub: 'First steps in the toy box', kind: 'general', icon: 'boot', color: 0xff7a59, accent: 0xffd23f },
  { id: 'gen2', label: 'Daredevil', sub: 'Wins, wipeouts and wild jumps', kind: 'general', icon: 'trophy', color: 0x4d8dff, accent: 0xffc61a },
  { id: 'gen3', label: 'Toymaster', sub: 'Gear, spells, pals and friends', kind: 'general', icon: 'swirl', color: 0x9b6bff, accent: 0x52d06a },
  { id: 'gen4', label: 'Explorer', sub: 'Weather, wonders and far-off worlds', kind: 'general', icon: 'globe', color: 0x2ec4b6, accent: 0xffd23f },
  { id:'school', label:'Maker School', sub:'Eight tracks and the Maker Diploma', kind:'general', icon:'star', color:0x4966ce, accent:0xffce47 },
  ...FRANCHISES.map((f) => ({ id: 'fr_' + f.id, label: f.label, sub: f.blurb, kind: 'franchise', fr: f.id, icon: FR_ICON[f.id], color: f.color, accent: f.accent })),
];
for (const p of PAGES) { p.feats = F.filter((f) => f.page === p.id).map((f) => f.id); p.css = hex(p.color); p.cssAccent = hex(p.accent); }
for (const f of F) { const p = PAGES.find((q) => q.id === f.page); f.color = p.color; f.accent = p.accent; }

// ------------------------------------------------------------------ store
function load() {
  try { const s = globalThis.localStorage?.getItem(KEY); const d = s ? JSON.parse(s) : null; if (d && typeof d === 'object') return { got: d.got && typeof d.got === 'object' ? d.got : {}, stats: d.stats && typeof d.stats === 'object' ? d.stats : {}, sets: d.sets && typeof d.sets === 'object' ? d.sets : {}, fresh: Array.isArray(d.fresh) ? d.fresh : [] }; } catch (e) {}
  return { got: {}, stats: {}, sets: {}, fresh: [] };
}
let _store = null;
export function store() {
  if (_store) return _store;
  const data = load();
  const subs = new Set(), chg = new Set();
  let saveT = 0;
  const saveNow = () => { saveT = 0; try { globalThis.localStorage?.setItem(KEY, JSON.stringify(data)); } catch (e) {} };
  const fire = (set, a) => { for (const f of [...set]) { try { f(a); } catch (e) { console.error(e); } } };
  const S = {
    data,
    has: (id) => !!data.got[id],
    count: () => F.reduce((n, f) => n + (data.got[f.id] ? 1 : 0), 0),
    total: () => F.length,
    unlock(id, ctx = null) {
      const f = BY_ID.get(id); if (!f || data.got[id]) return false;
      data.got[id] = Date.now(); data.fresh.push(id); if (data.fresh.length > 40) data.fresh.shift();
      saveNow(); fire(subs, { feat: f, ctx }); fire(chg, S);
      try { ctx?.events?.emit?.('sticker', { id, label: f.label, page: f.page }); } catch (e) {}
      return true;
    },
    isFresh: (id) => data.fresh.includes(id),
    clearFresh() { if (data.fresh.length) { data.fresh.length = 0; saveNow(); } },
    progress(f) {
      if (data.got[f.id]) return { cur: f.goal || 1, goal: f.goal || 1, frac: 1 };
      const goal = f.goal || 1; const cur = f.set ? Object.keys(data.sets[f.set] || {}).length : f.stat ? data.stats[f.stat] || 0 : 0;
      return { cur: Math.min(goal, Math.floor(cur)), goal, frac: Math.max(0, Math.min(1, cur / goal)) };
    },
    pageProgress(p) { const ids = p.feats || []; return { got: ids.reduce((n, id) => n + (data.got[id] ? 1 : 0), 0), total: ids.length }; },
    bump(k, n = 1) { data.stats[k] = (data.stats[k] || 0) + n; S.dirty(); return data.stats[k]; },
    max(k, v) { if (v > (data.stats[k] || 0)) { data.stats[k] = v; S.dirty(); } return data.stats[k] || 0; },
    addSet(k, id) { if (!id) return false; const s = (data.sets[k] ||= {}); if (s[id]) return false; s[id] = 1; S.dirty(); return true; },
    dirty() { if (!saveT) saveT = setTimeout(saveNow, 1500); },
    flush() { if (saveT) { clearTimeout(saveT); saveNow(); } },
    onUnlock(fn) { if (typeof fn !== 'function') return () => {}; subs.add(fn); return () => subs.delete(fn); },
    onChange(fn) { if (typeof fn !== 'function') return () => {}; chg.add(fn); return () => chg.delete(fn); },
    reset() { data.got = {}; data.stats = {}; data.sets = {}; data.fresh = []; saveNow(); fire(chg, S); },
  };
  _store = S;
  const award = d => {
    for (let i=1;i<=8;i++) if (d?.stickers?.['B'+i]) S.unlock('school_B'+i);
    if (d?.diploma) S.unlock('school_diploma');
  };
  try { award(JSON.parse(globalThis.localStorage?.getItem('toybox.school.v1') || 'null')); } catch {}
  globalThis.addEventListener?.('toybox-school-award', e => award(e.detail));
  return S;
}

// ------------------------------------------------------------------ tracker
const frOfId = (id) => { if (typeof id !== 'string') return null; const p = id.split('_')[0]; return FRANCHISE_IDS.includes(p) ? p : null; };
function frOf(ctx, type, ...alts) {
  const reg = ctx?.registry;
  for (const t of [type, ...alts]) { if (!t) continue; const d = reg?.getDef?.(t); if (d?.franchise) return d.franchise; }
  return frOfId(type) || 'meadow';
}
const TRACKERS = new WeakMap();

export function installStickers(ctx) {
  if (!ctx?.events?.on) return null;
  let T = TRACKERS.get(ctx);
  if (T) { T.ensureSystem(); return T; }
  const S = store(), D = S.data;
  const offs = [];
  T = {
    ctx, sess: { hurt: 0, air: 0, coins: 0, last: null, fr: null }, sysOn: false,
    check(ev, p) {
      const list = BY_EVENT.get(ev); if (!list) return;
      for (const f of list) { if (D.got[f.id]) continue; let ok = false; try { ok = !!f.test(D, p, ctx, T, ev); } catch (e) {} if (ok) S.unlock(f.id, ctx); }
    },
    on(ev, fn) { offs.push(ctx.events.on(ev, (...a) => { try { fn(...a); } catch (e) { console.error('[stickers]', ev, e); } T.check(ev, a[0]); })); },
    sys: null,
    ensureSystem() {
      if (T.sysOn || typeof ctx.registerSystem !== 'function') return;
      T.sysOn = true; T.resetSession();
      ctx.registerSystem(T.sys, { phase: 'post', name: 'stickers', builtin: true });
    },
    resetSession() { T.sess.hurt = 0; T.sess.air = 0; T.sess.coins = 0; T.sess.last = null; T.sess.acc = 0; },
    dispose() { for (const o of offs) { try { o(); } catch (e) {} } offs.length = 0; T.offSeen?.(); S.flush(); TRACKERS.delete(ctx); },
  };
  TRACKERS.set(ctx, T);
  // Measure travel in the local ground plane. A room turning at rest
  // pivots the feet around the body midpoint without taking a step.
  const up=new Vector3(),lastUp=new Vector3(),delta=new Vector3();
  let tickAcc = 0;
  T.sys = {
    name: 'stickers',
    update(dt) {
      const p = ctx.player; if (!p?.pos || p.dead) { T.sess.last = null; T.sess.air=0; return; }
      D.stats.playSec = (D.stats.playSec || 0) + dt;
      const s=T.sess,y=p.pos.y;
      up.set(0,1,0);
      if(p.gravityFrame)up.applyQuaternion(p.gravityFrame.q);
      if(!s.last)s.last=new Vector3();
      else if(lastUp.dot(up)>.98){
        delta.subVectors(p.pos,s.last);
        if(delta.lengthSq()<9){
          const d=delta.addScaledVector(up,-delta.dot(up)).length();
          D.stats.dist=(D.stats.dist||0)+d;
        }
      }
      s.last.copy(p.pos);lastUp.copy(up);
      if (y > (D.stats.maxAlt || 0)) D.stats.maxAlt = y;
      // The controller distinguishes water, grips, walls, rides and
      // holds. Swing and Spark still have air controls while tethered.
      const air=!p.grounded&&p.stateClass==='air'&&p.state!=='swing'&&p.state!=='spark'&&
        !ctx.worldRef?.pipes?.ride&&!ctx.borrow?.host;
      s.air = air ? s.air + dt : 0;
      const a10 = Math.floor(s.air * 10+1e-8); if (a10 > (D.stats.maxAir10 || 0)) D.stats.maxAir10 = a10;
      if ((tickAcc += dt) >= 1) { tickAcc = 0; S.dirty(); T.check('tick', null); }
    },
    // World.restart drops systems: the watcher re-registers us. World.dispose (worldRef._disposed): drop the Field Guide
    // onSeen subscription too, or the global collection keeps every played world alive (R4-B soak: ~20 MB per level)
    dispose() { T.sysOn = false; T.sess.last = null; if (ctx.worldRef?._disposed) T.dispose(); },
  };
  T.ensureSystem();

  // ---- event handlers (stat bookkeeping; the feats' tests run right after each one)
  const sess = T.sess;
  T.on('coin', (p) => { const n = +p?.added || 0; if (n > 0) S.bump('coins', n); S.max('maxCoinsLevel', p?.coins || 0); });
  T.on('key', () => S.bump('keys'));
  T.on('star', () => S.bump('stars'));
  T.on('checkpoint', () => S.bump('checkpoints'));
  T.on('win', () => { S.bump('wins'); if (sess.fr) S.bump('win.' + sess.fr); });
  T.on('enemyDied', (p) => {
    const e = p?.entity; if (e && (e.isPal || e.team === 'player' || e.friendly)) return;
    S.bump('kills'); const fr = frOf(ctx, p?.type || e?.part?.type); S.bump('kill.' + fr);
    if (p?.style === 'squash') S.bump('stomps');
    const def = ctx.registry?.getDef?.(p?.type);
    if (e?.isBoss || def?.boss || p?.style === 'boss' || /\bboss\b/i.test(def?.label || '')) { S.bump('bosses'); S.bump('boss.' + fr); }
  });
  T.on('playerHurt', (p) => { if ((p?.amount ?? 1) > 0) { sess.hurt++; S.bump('hurts'); } });
  T.on('playerDied', (p) => { S.bump('deaths'); if (p?.reason === 'fall') S.bump('falls'); sess.hurt++; });
  T.on('spell', (p) => { if (!p?.cast) return; S.bump('casts'); S.bump('cast.' + frOf(ctx, 'spell_' + p.cast, p.cast)); S.addSet('spells', p.cast); });
  T.on('equip', (p) => { if (!p?.gained || !p.id) return; S.addSet('gear', p.id); const fr = frOf(ctx, 'gear_' + p.id, p.id); S.bump('gear.' + fr); });
  T.on('mount', (p) => {
    if (!p?.on || p.hull != null && !p.tamed && sess.lastMount === p.entity) return; // flight re-emits hull updates while ridden
    sess.lastMount = p.entity; const fr = frOf(ctx, p.entity?.part?.type);
    S.bump('rides'); S.bump('ride.' + fr); if (p.kind === 'craft') S.bump('crafts');
  });
  T.on('palTamed', () => S.bump('pals'));
  T.on('photo', () => S.bump('photos'));
  T.on('purchase', () => S.bump('purchases'));
  T.on('race', (p) => { if (p?.finished && p.place === 1) S.bump('raceWins'); });
  T.on('match', (p) => { if (p?.won) S.bump('matchWins'); });
  T.on('token', (p) => { const fr = p?.franchise; const n = +(p?.worth ?? p?.n ?? 1) || 1; S.bump('tokens', n); if (fr) S.bump('token.' + fr, n); });
  T.on('unlock', (p) => { if (p?.franchise && !(D.stats['token.' + p.franchise] > 0)) S.bump('token.' + p.franchise); });
  T.on('note', () => S.bump('notes'));
  T.on('lightning', () => S.bump('lightning'));
  T.on('time', (ph) => { if (ph === 'night') S.bump('nights'); });
  T.on('objective', (p) => { if (p?.done) S.bump('objectives'); });
  T.on('shard', () => S.bump('shards'));
  T.on('fernIdol', () => S.bump('fernIdols'));
  T.on('champScore', () => S.bump('champGoals'));
  T.on('hype', (p) => { if (p?.golden) S.bump('goldenHype'); });
  T.on('stompRampage', () => S.bump('rampage'));
  T.on('tideMapComplete', () => S.bump('tideMaps'));
  T.on('veil', (p) => { if (p?.on) S.bump('veils'); });
  T.on('flow', (p) => S.max('flowMax', p?.pips || 0));
  T.on('respawn', () => { sess.air = 0; sess.last = null; });

  // ---- level scan: franchise mix (visit / clear feats)
  try {
    const parts = ctx.level?.parts || [], cnt = {};
    for (const p of parts) { const fr = frOf(ctx, p?.type); cnt[fr] = (cnt[fr] || 0) + 1; }
    let best = null, bn = 0; for (const k in cnt) if (k !== 'meadow' && cnt[k] > bn) { best = k; bn = cnt[k]; }
    if (!best || bn < 8) best = (cnt.meadow || 0) >= 8 ? 'meadow' : best;
    sess.fr = best && (cnt[best] || 0) >= 8 ? best : null;
    S.bump('plays');
    for (const k in cnt) if (cnt[k] >= 10) { if (!(D.stats['visit.' + k] > 0)) S.bump('visit.' + k); S.addSet('visited', k); }
    T.check('play', null); T.check('visit', null);
  } catch (e) { console.error('[stickers] level scan', e); }

  // ---- Field Guide sightings (Collection is read only)
  const countSeen = (ids) => {
    let any = false;
    for (const id of ids || []) {
      if (typeof id !== 'string') continue;
      if (!S.addSet('seen', id)) continue;
      S.bump('seenTotal'); S.bump('seen.' + frOf(ctx, id)); any = true;
    }
    if (any) T.check('seen', null);
  };
  try {
    const col = collection();
    // first install ever: back-fill from everything already in the Field Guide
    countSeen(col.seenIds?.() || []);
    T.offSeen = col.onSeen?.((ids) => countSeen(ids));
  } catch (e) {}
  return T;
}

// Re-check every feat against the stored stats (e.g. after loading an old save). Safe without a ctx.
export function recheckAll(ctx = null) {
  const S = store(); let n = 0;
  for (const f of F) { if (S.has(f.id) || !(f.stat || f.set)) continue; if (S.progress(f).frac >= 1 && S.unlock(f.id, ctx)) n++; }
  return n;
}
