// W7-07 Hatchery and pal evolution. Built and ticked by systems/pals.js (ctx.pals.hatch = createHatchery(ctx, P)), so it runs in
// every level that has the pals system (all of them) without touching World.js.
// Persistence: the game's save (game/gameStore.js); a level played on its own: localStorage 'toybox.pals.v1' (try/catch; module-memory fallback when storage is blocked)
//   = {v:1, nextUid, roster:[rec], active:[uid], eggs:[{id, fr, species, k}]}
//   rec = the Pal record from pals.js tame() plus {uid, lvl, xp, spicy, sweet, fight, roam, treats, branch, stage, born}.
//   Max MAX_ROSTER pals in the roster (the lowest-level resting one leaves when full), up to 3 follow you (pals.MAX_PALS).
// XP / levels (1..MAX_LV, xpNeed(lv) to the next): fighting alongside you (pal hits +1, enemy defeated near a pal +6), treats a pal
//   eats (+10, x2 for the hatchery treats, Growth Gummy = a whole level) and time together (+1 per 3 s moving with you, petting +3).
// Evolution: at level EVO_LV[0] (5) a pal picks a branch from how it was raised, fierce = spicy treats x10 + fight XP / 2 vs
//   gentle = sweet treats x10 + roam XP / 2: 'blaze' (Cinder -> Blazewing: fire bites, Flare Burst AoE) or 'bloom' (Puffbloom ->
//   Dawnpetal: heals you, quick revive, wider fetch, Lullaby Pulse calms enemies). EVO_LV[1] (10) grows it into the second form.
//   A 2.6 s cutscene (spin, glow, sparkle spiral, HUD banner + flash), then the pal is respawned bigger with procedural extras.
// Eggs: hatch_egg_<franchise> pickups go to your egg pouch (max POUCH, persisted) and warm up as you walk (EGG_WALK metres);
//   a hatchery_nest takes them from the pouch when you stand at it and hatches them over props.hatchTime seconds (x2 with its
//   heat lamp or a fire source nearby). Hatchlings are franchise critters that join you at level 1.
// Pal Den (hatch_pal_den): stand at it to see your roster (HUD); keys 1-6 toggle who follows, E flips the page.
// HUD: src/ui/hud/pals.js (self-mounting overlay) driven from frameUpdate.
import * as THREE from 'three';
import { palsUI } from '../ui/hud/pals.js';
import { FRANCHISES } from '../core/constants.js';
import { gameStore } from '../game/gameStore.js';

export const STORE_KEY = 'toybox.pals.v1';
export const MAX_ROSTER = 12;
export const POUCH = 3;
export const MAX_LV = 15;
export const EVO_LV = [5, 10];
export const EGG_WALK = 90;
export const xpNeed = (lv) => 12 + lv * 8;
// franchise treats sorted by flavour (pal_treat_<fr> rec.treat = franchise id)
export const SPICY = new Set(['realm', 'gulch', 'volt', 'champ', 'fern', 'dune', 'stomp', 'hatch_spicy']);
export const SWEET = new Set(['meadow', 'star', 'gloom', 'tide', 'crumb', 'frost', 'fold', 'cloud', 'carni', 'hatch_sweet']);
export const BRANCHES = {
  blaze: {
    label: 'Fiery', glyph: '♨', color: 0xff7a2a, ring: 0xff6a2a, forms: ['Cinder', 'Blazewing'],
    abilities: ['Ember Bite + Flare Burst', 'Blazewing: mega Flare Burst'],
    text: ['Bites burn and it lets out a fiery Flare Burst in fights', 'Huge Flare Burst every 5 s, harder bites, more hp'],
  },
  bloom: {
    label: 'Gentle', glyph: '✿', color: 0x7fe07a, ring: 0x9ff2a0, forms: ['Puffbloom', 'Dawnpetal'],
    abilities: ['Soothing Song (heals you)', 'Dawn Halo + Lullaby Pulse'],
    text: ['Sings you back to health, fetches from further, bounces back fast', 'Heals more often and its Lullaby Pulse calms nearby enemies'],
  },
};
export const EGG_NAMES = {
  meadow: 'Clover Egg', star: 'Comet Egg', realm: 'Ember Egg', tide: 'Pearl Egg', gulch: 'Brass Egg', gloom: 'Moonlit Egg', fern: 'Fern Egg', volt: 'Neon Egg',
  champ: 'Trophy Egg', crumb: 'Sugar Egg', frost: 'Frost Egg', fold: 'Paper Egg', dune: 'Sun Egg', stomp: 'Titan Egg', carni: 'Carnival Egg', cloud: 'Cloud Egg',
};
// small, friendly critters per franchise (filtered by what the registry has); others fall back to a registry search
export const SPECIES = {
  meadow: ['enemy_walker', 'enemy_mole', 'enemy_bouncer'], star: ['star_comet_pup', 'star_rock_mite', 'star_blip'], realm: ['realm_bog_slimelet', 'realm_hex_imp', 'realm_gobbin'],
  tide: ['tide_deckhand_crab', 'tide_urchin', 'tide_powder_monkey'], gulch: ['gulch_rattle_coil', 'gulch_tumble_rustler'], gloom: ['gloom_pumpkin_hopper', 'gloom_candle_imp', 'gloom_shylight'],
  fern: ['fern_compy', 'fern_sabre_cub', 'fern_trilo_roller'], volt: ['volt_volt_hound', 'volt_courier_bot'], champ: ['champ_puck_pup', 'champ_shuttle_birdie'],
  crumb: ['crumb_sugar_mite', 'crumb_chili_imp', 'crumb_jelly_wobbler'], frost: ['frost_crag_marmot', 'frost_frostbite_fox', 'frost_penguin_courier'], fold: ['fold_crumple_ball', 'fold_ink_blot'],
  dune: ['dune_canopic_hopper', 'dune_sun_wisp'], stomp: ['stomp_cone_hopper', 'stomp_windup_mecha'],
};
export const frColor = (fr) => FRANCHISES.find((f) => f.id === fr)?.color ?? 0xf2efe6;
export const frAccent = (fr) => FRANCHISES.find((f) => f.id === fr)?.accent ?? 0xffd23f;

// ------------------------------------------------------------------ records
let UID = 1;
export function normRec(r) {
  if (!r || typeof r !== 'object') return r;
  if (!r.uid) r.uid = 'p' + Date.now().toString(36) + (UID++).toString(36);
  r.lvl = Math.max(1, Math.min(MAX_LV, (r.lvl | 0) || 1)); r.xp = Math.max(0, +r.xp || 0);
  for (const k of ['spicy', 'sweet', 'fight', 'roam', 'treats']) r[k] = Math.max(0, +r[k] || 0);
  if (!BRANCHES[r.branch]) r.branch = null;
  r.stage = r.branch ? Math.max(1, Math.min(2, r.stage | 0)) : 0;
  return r;
}
export const formName = (r) => (r?.branch && r.stage ? BRANCHES[r.branch].forms[r.stage - 1] : 'Baby');
export const formScale = (r) => (r?.stage === 2 ? 1.42 : r?.stage === 1 ? 1.2 : 1);
export function leaning(r) {
  const fierce = (r?.spicy || 0) * 10 + (r?.fight || 0) * 0.5, gentle = (r?.sweet || 0) * 10 + (r?.roam || 0) * 0.5;
  const tot = fierce + gentle;
  return { fierce, gentle, k: tot > 0 ? (fierce - gentle) / tot : 0, branch: fierce > gentle ? 'blaze' : 'bloom' };
}
export const canEvolve = (r) => !!r && r.stage < 2 && r.lvl >= EVO_LV[r.stage | 0];

// ------------------------------------------------------------------ persistence
let MEM = null;
const blank = () => ({ v: 1, roster: [], active: [], eggs: [] });
function sanitize(d) {
  const out = blank();
  if (!d || typeof d !== 'object') return out;
  if (Array.isArray(d.roster)) for (const r of d.roster.slice(0, MAX_ROSTER)) if (r && typeof r.src === 'string') out.roster.push(normRec({ ...r, props: r.props && typeof r.props === 'object' ? r.props : {} }));
  if (Array.isArray(d.active)) for (const u of d.active) if (typeof u === 'string' && out.roster.some((r) => r.uid === u) && !out.active.includes(u)) out.active.push(u);
  if (Array.isArray(d.eggs)) for (const e of d.eggs.slice(0, POUCH * 2)) if (e && typeof e.fr === 'string') out.eggs.push({ id: e.id || 'e' + (UID++), fr: e.fr, species: typeof e.species === 'string' ? e.species : '', k: Math.max(0, Math.min(0.999, +e.k || 0)) });
  return out;
}
export function loadPals() {
  try {
    const raw = globalThis.localStorage?.getItem(STORE_KEY);
    if (raw) return sanitize(JSON.parse(raw));
  } catch (e) {}
  try { return MEM ? sanitize(JSON.parse(MEM)) : blank(); } catch (e) { return blank(); }
}
export function savePals(data) {
  let s = null;
  try { s = JSON.stringify({ v: 1, roster: data.roster, active: data.active, eggs: data.eggs.map((e) => ({ id: e.id, fr: e.fr, species: e.species, k: e.k })) }); } catch (e) { return; }
  MEM = s;
  try { globalThis.localStorage?.setItem(STORE_KEY, s); } catch (e) {}
}

// ------------------------------------------------------------------ meshes
// a speckled egg (bottom-centre origin, ~0.62 tall at s = 1) in franchise colours
export function buildEgg(kit, fr, s = 1) {
  const g = kit.group(); const c = frColor(fr), a = frAccent(fr);
  const shell = kit.blob(0.3 * s, 0xfff7ea, undefined, 0.92, 1.18, 0.92); g.add(shell);
  const band = kit.blob(0.285 * s, c, undefined, 0.97, 0.34, 0.97); band.position.y = 0.2 * s; g.add(band);
  const n = 7;
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2, y = (i % 2 ? 0.46 : 0.12) * s;
    const sp = kit.sphere(0.05 * s, i % 3 === 0 ? a : c); sp.position.set(Math.sin(t) * 0.255 * s, y, Math.cos(t) * 0.255 * s); sp.scale.set(1, 1, 0.45); sp.lookAt(0, y, 0); g.add(sp);
  }
  const shine = kit.sphere(0.045 * s, kit.glow(0xffffff, { opacity: 0.85 })); shine.position.set(0.1 * s, 0.5 * s, 0.17 * s); shine.castShadow = false; g.add(shine);
  return g;
}
// evolution extras on a Pal (added to rig.inner; local units = the pal's unscaled size)
export function decoratePal(pal, kit) {
  const r = pal.rec; if (!r?.branch || !r.stage || !kit) return null;
  const h = Math.max(0.5, r.height || 1), rad = Math.max(0.3, r.radius || 0.5);
  const host = pal.rig?.inner || pal.object3D;
  const g = kit.group(); g.name = 'palEvo';
  const anim = { flames: [], wings: [], orbit: null, halo: null };
  const st = r.stage;
  if (r.branch === 'blaze') {
    // flame crest + horns + tail flame
    for (let i = 0; i < 3 + st; i++) {
      const k = i - (2 + st) / 2;
      const f = kit.cone(0.09 + 0.03 * st, (0.3 + 0.12 * st) * (1 - Math.abs(k) * 0.18), kit.glow(i % 2 ? 0xffd23f : 0xff7a2a), 8);
      f.position.set(k * 0.1, h * 0.92, -0.04 - Math.abs(k) * 0.05); f.rotation.x = -0.25; f.castShadow = false; g.add(f); anim.flames.push(f);
    }
    for (const sx of [-1, 1]) { const hn = kit.cone(0.06, 0.22 + 0.08 * st, 0x3a1a12, 8); hn.position.set(sx * rad * 0.5, h * 0.84, rad * 0.25); hn.rotation.z = -sx * 0.55; g.add(hn); }
    const tail = kit.cone(0.1, 0.34, kit.glow(0xff9a3a), 8); tail.position.set(0, h * 0.35, -rad - 0.05); tail.rotation.x = -1.1; tail.castShadow = false; g.add(tail); anim.flames.push(tail);
    const collar = kit.torus(rad * 0.62, 0.05, 0x8a2a12); collar.position.y = h * 0.42; collar.rotation.x = Math.PI / 2; g.add(collar);
    if (st >= 2) {
      for (const sx of [-1, 1]) {
        const w = kit.group(); w.position.set(sx * rad * 0.75, h * 0.62, -rad * 0.2);
        for (let j = 0; j < 3; j++) { const fe = kit.cone(0.1, 0.55 - j * 0.1, kit.glow(j === 1 ? 0xffd23f : 0xff6a2a, { opacity: 0.85 }), 6); fe.position.set(sx * (0.12 + j * 0.16), 0.05 - j * 0.07, -j * 0.08); fe.rotation.z = -sx * (1.15 + j * 0.2); fe.castShadow = false; w.add(fe); }
        g.add(w); anim.wings.push({ o: w, sx });
      }
      const orb = kit.group(); orb.position.y = h * 0.55;
      for (let j = 0; j < 3; j++) { const e = kit.sphere(0.07, kit.glow(0xffb03a)); const a = (j / 3) * Math.PI * 2; e.position.set(Math.sin(a) * (rad + 0.35), 0, Math.cos(a) * (rad + 0.35)); e.castShadow = false; orb.add(e); }
      g.add(orb); anim.orbit = orb;
    }
  } else {
    // flower crown + fluffy mane + leaf ears
    const crown = kit.group(); crown.position.y = h * 0.9;
    const np = 5 + st;
    for (let i = 0; i < np; i++) {
      const a = (i / np) * Math.PI * 2; const pc = i % 2 ? 0xff9ad0 : 0xfff0f6;
      const p = kit.blob(0.08, pc, undefined, 1, 0.55, 1.5); p.position.set(Math.sin(a) * rad * 0.45, 0, Math.cos(a) * rad * 0.45); p.rotation.y = a; crown.add(p);
    }
    const ctr = kit.sphere(0.07, 0xffd23f); ctr.position.y = 0.02; crown.add(ctr);
    g.add(crown);
    for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2; const m = kit.blob(0.13 + 0.02 * st, 0xfffaf2, undefined, 1, 0.8, 1); m.position.set(Math.sin(a) * rad * 0.7, h * 0.36, Math.cos(a) * rad * 0.7); g.add(m); }
    for (const sx of [-1, 1]) { const lf = kit.blob(0.09, 0x6fd06a, undefined, 0.5, 1.7, 1); lf.position.set(sx * rad * 0.55, h * 0.78, 0); lf.rotation.z = -sx * 0.7; g.add(lf); anim.flames.push(lf); }
    if (st >= 2) {
      for (const sx of [-1, 1]) {
        const w = kit.group(); w.position.set(sx * rad * 0.7, h * 0.6, -rad * 0.25);
        const a = kit.blob(0.32, kit.glow(0xffc8e8, { opacity: 0.7 }), undefined, 1.25, 0.9, 0.18); a.position.x = sx * 0.3; a.castShadow = false; w.add(a);
        const b = kit.blob(0.22, kit.glow(0xd8f8ff, { opacity: 0.7 }), undefined, 1.2, 0.8, 0.16); b.position.set(sx * 0.26, -0.22, -0.04); b.castShadow = false; w.add(b);
        g.add(w); anim.wings.push({ o: w, sx });
      }
      const halo = kit.torus(rad * 0.45, 0.035, kit.glow(0xfff2a8)); halo.rotation.x = Math.PI / 2; halo.position.y = h * 1.12; halo.castShadow = false; g.add(halo); anim.halo = halo;
      const orb = kit.group(); orb.position.y = h * 0.6;
      for (let j = 0; j < 4; j++) { const e = kit.sphere(0.05, kit.glow(j % 2 ? 0xfff2a8 : 0xffb8e0)); const a = (j / 4) * Math.PI * 2; e.position.set(Math.sin(a) * (rad + 0.4), Math.sin(a * 2) * 0.15, Math.cos(a) * (rad + 0.4)); e.castShadow = false; orb.add(e); }
      g.add(orb); anim.orbit = orb;
    }
  }
  host.add(g);
  return anim;
}
export function animateDecor(anim, t, dt) {
  if (!anim) return;
  for (let i = 0; i < anim.flames.length; i++) { const f = anim.flames[i]; const s = 1 + Math.sin(t * 9 + i * 1.7) * 0.12; f.scale.set(s, 1 + Math.sin(t * 11 + i) * 0.18, s); }
  for (const w of anim.wings) w.o.rotation.z = w.sx * Math.sin(t * 7) * 0.35;
  if (anim.orbit) anim.orbit.rotation.y += dt * 2.2;
  if (anim.halo) anim.halo.position.y += Math.sin(t * 3) * 0.002;
}

// ------------------------------------------------------------------ helpers
const toast = (ctx, t) => { try { ctx.game?.toast?.(t); } catch (e) {} };
const sfx = (ctx, n, pos, o) => { try { ctx.audio?.play(n, { pos, ...(o || {}) }); } catch (e) {} };
const fx = (ctx, k, pos, o) => { try { ctx.particles?.burst(k, pos, o || {}); } catch (e) {} };
const _v = new THREE.Vector3();
const DEN_TYPES = new Set(['hatch_pal_den', 'hatchery_nest']);
export const levelHasHatchery = (ctx) => { try { return (ctx.level?.parts || []).some((p) => DEN_TYPES.has(p?.type)); } catch (e) { return false; } };

export function pickSpecies(ctx, fr, seed = Math.random()) {
  const reg = ctx.registry;
  let list = (SPECIES[fr] || []).filter((id) => reg?.getDef?.(id));
  if (!list.length) {
    try {
      list = (reg?.allDefs?.() || []).filter((d) => d.category === 'enemies' && d.franchise === fr && !d.hidden && !d.boss && d.tameable !== false && !d.mount
        && (d.size?.[0] ?? 1) <= 1.4 && (d.size?.[1] ?? 1) <= 1.6 && (d.size?.[2] ?? 1) <= 1.6).map((d) => d.id);
    } catch (e) { list = []; }
  }
  if (!list.length) list = ['enemy_walker'];
  return list[Math.floor(seed * list.length) % list.length];
}

// ------------------------------------------------------------------ the system
export function createHatchery(ctx, P) {
  const store = gameStore(ctx, 'pals', sanitize, loadPals, savePals), data = store.data;
  const ui = palsUI();
  const nests = new Set();
  let den = null, denT = 0, denPage = 0, saveT = 0, dirty = false, bannerT = 0, banner = null, flashT = 0, lvlFlash = null, lvlFlashT = 0;
  let lastPos = null, eggToastT = -9, hatchCount = 0;
  const save = () => { dirty = false; store.save(); };
  const mark = () => { dirty = true; };
  const recByUid = (u) => data.roster.find((r) => r.uid === u) || null;
  const pouch = () => data.eggs.filter((e) => !e.nest);

  const H = {
    data, nests,
    get den() { return den; },
    save, mark, recByUid,
    // ---- roster
    adoptRec(rec) {
      normRec(rec);
      if (!data.roster.includes(rec)) {
        const ex = recByUid(rec.uid);
        if (ex) { const i = data.roster.indexOf(ex); data.roster[i] = rec; }
        else {
          data.roster.push(rec);
          while (data.roster.length > MAX_ROSTER) {
            // the lowest-level pal that isn't following leaves for the wild
            const resting = data.roster.filter((r) => !P.list.some((p) => p.rec === r) && r !== rec);
            const gone = (resting.length ? resting : data.roster.filter((r) => r !== rec)).reduce((a, b) => (b.lvl < a.lvl ? b : a));
            data.roster.splice(data.roster.indexOf(gone), 1);
            toast(ctx, `${gone.name} wanders off to the wild (roster max ${MAX_ROSTER})`);
          }
        }
      }
      H.syncActive(); return rec;
    },
    // resolve a session record (pals store) to the persisted one
    resolve(rec) { normRec(rec); const ex = recByUid(rec.uid); if (ex && ex !== rec) return ex; if (!ex) H.adoptRec(rec); return rec; },
    activeRecs() { return data.active.map(recByUid).filter(Boolean); },
    syncActive() { data.active = P.list.map((p) => p.rec?.uid).filter(Boolean); mark(); },
    // ---- XP
    giveXp(pal, n, kind) {
      const r = pal?.rec; if (!r || !(n > 0) || pal.released) return;
      normRec(r);
      if (kind === 'fight') r.fight += n; else if (kind === 'roam') r.roam += n;
      if (r.lvl >= MAX_LV) { mark(); return; }
      r.xp += n;
      let up = false;
      while (r.lvl < MAX_LV && r.xp >= xpNeed(r.lvl)) { r.xp -= xpNeed(r.lvl); r.lvl++; up = true; }
      if (r.lvl >= MAX_LV) r.xp = 0;
      if (up) H.levelUp(pal);
      mark();
    },
    levelUp(pal) {
      const r = pal.rec, p = pal.pos.clone().setY(pal.pos.y + (pal.body?.height ?? 1) + 0.3);
      fx(ctx, 'sparkle', p, { count: 18, color: 0xffd23f }); fx(ctx, 'ring', pal.pos.clone().setY(pal.pos.y + 0.1), { size: 1.4, color: 0xffd23f });
      sfx(ctx, 'powerup', pal.pos, { pitch: 1.3, volume: 0.7 });
      try { pal.P?.icons.show(pal, 't:LV ' + r.lvl, 1.6, 0.6); pal.poke?.(0.6); } catch (e) {}
      lvlFlash = `${r.name} reached level ${r.lvl}!`; lvlFlashT = 2.2;
      if (canEvolve(r)) lvlFlash += '  Something is stirring...';
      try { ctx.events?.emit?.('palLevel', { pal, rec: r, lvl: r.lvl }); } catch (e) {}
      save();
    },
    // treats eaten by a pal
    feed(pal, trec) {
      const r = pal?.rec; if (!r) return;
      const kind = trec?.treat;
      const gummy = !!trec?.palLevelUp;
      const dbl = kind === 'hatch_spicy' || kind === 'hatch_sweet';
      r.treats++;
      if (SPICY.has(kind)) r.spicy += dbl ? 2 : 1;
      else if (SWEET.has(kind)) r.sweet += dbl ? 2 : 1;
      const fav = P.favourite?.(pal, kind);
      const mouth = pal.pos.clone().setY(pal.pos.y + (pal.body?.height ?? 1) * 0.7);
      fx(ctx, 'sparkle', mouth, { count: 12, color: SPICY.has(kind) ? 0xff7a2a : SWEET.has(kind) ? 0xff9ad0 : 0xffd23f });
      if (SPICY.has(kind)) fx(ctx, 'ember', mouth, { count: 8 });
      sfx(ctx, 'coin', mouth, { pitch: 1.7, volume: 0.6 });
      try { pal.P?.icons.show(pal, 'heart', 1, 0.6); pal.poke?.(0.5); } catch (e) {}
      if (gummy) { const need = xpNeed(r.lvl) - r.xp; H.giveXp(pal, Math.max(1, need), 'treat'); }
      else H.giveXp(pal, (dbl ? 20 : 10) * (fav ? 1.5 : 1), 'treat');
      const L = leaning(r);
      if (!r.branch && !gummy && (SPICY.has(kind) || SWEET.has(kind))) { lvlFlash = lvlFlash && lvlFlashT > 0.8 ? lvlFlash : `${r.name} feels ${L.branch === 'blaze' ? 'fiery' : 'gentle'} (${BRANCHES[L.branch].glyph})`; lvlFlashT = Math.max(lvlFlashT, 1.6); }
      save();
    },
    // ---- evolution banner (pals.js drives the actor animation)
    evolveStart(pal) {
      const r = pal.rec; const br = r.branch || leaning(r).branch;
      banner = { title: `${r.name} is glowing!`, sub: 'A growth spurt is coming...', color: BRANCHES[br].color, k: 0 }; bannerT = 3.2;
      sfx(ctx, 'cast', pal.pos, { pitch: 0.8 });
      try { ctx.camera?.shake?.(0.12, 400); } catch (e) {}
    },
    evolveDone(rec, pal) {
      const B = BRANCHES[rec.branch];
      banner = { title: `${rec.name} became a ${B.forms[rec.stage - 1]}!`, sub: `${B.glyph} ${B.label} form · new: ${B.abilities[rec.stage - 1]}`, color: B.color, k: 1 }; bannerT = 3.6; flashT = 0.5;
      toast(ctx, `${rec.name} evolved into ${B.forms[rec.stage - 1]}! ${B.text[rec.stage - 1]}`);
      try { ctx.events?.emit?.('palEvolved', { pal, rec, branch: rec.branch, stage: rec.stage }); } catch (e) {}
      save();
    },
    // ---- eggs
    pouchCount() { return pouch().length; },
    addEgg(fr, species = '', pos = null) {
      if (pouch().length >= POUCH) {
        if (ctx.time - eggToastT > 2.5) { eggToastT = ctx.time; toast(ctx, `Egg pouch full (${POUCH}): put eggs in a Hatchery Nest or walk them warm`); }
        return false;
      }
      const e = { id: 'e' + Date.now().toString(36) + (UID++).toString(36), fr, species: species || '', k: 0 };
      data.eggs.push(e); save();
      toast(ctx, `${EGG_NAMES[fr] || 'Egg'} tucked in your pouch (${pouch().length}/${POUCH}): walk with it or warm it in a nest`);
      lvlFlash = 'Egg found!'; lvlFlashT = 1.4;
      if (pos) fx(ctx, 'sparkle', pos, { count: 16, color: frAccent(fr) });
      return true;
    },
    // nests pull pouch eggs
    nestTake(nest, max) {
      const free = pouch(); let n = 0;
      for (const e of free) { if (n >= max) break; e.nest = nest; n++; }
      if (n) save();
      return free.slice(0, n);
    },
    nestRelease(nest) { for (const e of data.eggs) if (e.nest === nest) e.nest = null; },
    addNest(n) { nests.add(n); }, removeNest(n) { nests.delete(n); H.nestRelease(n); },
    // hatch an egg at pos: spawns a franchise critter and tames it
    hatch(egg, pos) {
      const i = data.eggs.indexOf(egg); if (i >= 0) data.eggs.splice(i, 1);
      const fr = egg.fr || 'meadow';
      let type = egg.species && ctx.registry?.getDef?.(egg.species) ? egg.species : pickSpecies(ctx, fr);
      let pal = P.hatchPal?.(type, pos);
      if (!pal && type !== 'enemy_walker') pal = P.hatchPal?.('enemy_walker', pos);
      fx(ctx, 'debris', pos.clone().setY(pos.y + 0.4), { count: 12, color: 0xfff7ea }); fx(ctx, 'confetti', pos.clone().setY(pos.y + 0.8), { count: 26, speed: 5 });
      fx(ctx, 'sparkle', pos.clone().setY(pos.y + 0.8), { count: 20, color: frAccent(fr) }); fx(ctx, 'ring', pos.clone().setY(pos.y + 0.1), { size: 2, color: frColor(fr) });
      sfx(ctx, 'break', pos, { pitch: 1.6, volume: 0.6 }); sfx(ctx, 'oneup', pos, { pitch: 1.2 });
      hatchCount++;
      if (pal) {
        pal.rec.born = 'egg'; pal.rec.lvl = 1; pal.rec.xp = 0;
        banner = { title: 'It hatched!', sub: `Say hello to ${pal.rec.name} (${EGG_NAMES[fr] || 'egg'})`, color: frAccent(fr), k: 2 }; bannerT = 2.8;
        try { ctx.events?.emit?.('palHatched', { pal, rec: pal.rec, fr }); } catch (e) {}
      } else toast(ctx, 'The egg was empty... just a lucky shell!');
      save();
      return pal;
    },
    // ---- den
    denNear(d) { den = d; denT = 0.3; },
    denToggle(i) {
      const r = data.roster[denPage * 6 + i]; if (!r) return false;
      const live = P.list.find((p) => p.rec === r || p.rec?.uid === r.uid);
      const at = den?.pos || ctx.player?.pos;
      if (live) { P.release(live, false, true); toast(ctx, `${r.name} curls up in the den for a nap`); sfx(ctx, 'whoosh', at, { pitch: 1.3 }); }
      else {
        if (P.list.length >= P.max) { const old = P.list[0]; P.release(old, false, true); toast(ctx, `${old.name} swaps out with ${r.name}`); }
        else toast(ctx, `${r.name} bounds out of the den!`);
        const p = ctx.player?.pos || at; P._spawn(r, _v.set(p.x + (Math.random() - 0.5), p.y + 0.4, p.z + (Math.random() - 0.5)), ctx.player?.yaw ?? 0);
        sfx(ctx, 'pickup', at, { pitch: 1.4 });
      }
      H.syncActive(); save(); return true;
    },
    denNextPage() { const pages = Math.max(1, Math.ceil(data.roster.length / 6)); denPage = (denPage + 1) % pages; sfx(ctx, 'ui', ctx.player?.pos); },
    // ---- per-substep
    update(dt) {
      if (denT > 0) { denT -= dt; if (denT <= 0) den = null; }
      if (bannerT > 0) bannerT -= dt; if (flashT > 0) flashT -= dt; if (lvlFlashT > 0) lvlFlashT -= dt;
      // walking warms pouch eggs (horizontal distance, clamped against teleports)
      const p = ctx.player;
      if (p?.pos && !p.dead) {
        if (lastPos) {
          const d = Math.hypot(p.pos.x - lastPos.x, p.pos.z - lastPos.z);
          const eggs = pouch();
          if (eggs.length && d < 2) {
            for (const e of eggs) {
              e.k = Math.min(1, e.k + d / EGG_WALK + dt / 600);
              if (e.k >= 1) { H.hatch(e, p.pos.clone().add(_v.set(Math.sin(p.yaw ?? 0) * 1.4, 0.2, Math.cos(p.yaw ?? 0) * 1.4))); break; }
            }
            if (d > 0.001) mark();
          }
          lastPos.copy(p.pos);
        } else lastPos = p.pos.clone();
      }
      if (dirty && (saveT += dt) > 4) { saveT = 0; save(); }
    },
    hudState() {
      const pals = P.list.filter((x) => x.alive !== false).map((x) => {
        const r = x.rec; const L = leaning(r);
        return { uid: r.uid, name: r.name, verb: r.verb, lvl: r.lvl, xp: r.xp, need: xpNeed(r.lvl), max: r.lvl >= MAX_LV, branch: r.branch, stage: r.stage, form: formName(r), lean: L.k,
          ko: x.ko > 0 ? Math.ceil(x.ko) : 0, hp: x.hp, maxHp: x.maxHp, evolving: !!x.evo, ready: canEvolve(r), ability: r.branch ? BRANCHES[r.branch].abilities[r.stage - 1] : null };
      });
      const eggs = data.eggs.map((e) => ({ fr: e.fr, k: e.k, nest: !!e.nest, color: frColor(e.fr), accent: frAccent(e.fr) }));
      let roster = null;
      if (den) {
        const pages = Math.max(1, Math.ceil(data.roster.length / 6)); if (denPage >= pages) denPage = 0;
        roster = { page: denPage, pages, total: data.roster.length, rows: data.roster.slice(denPage * 6, denPage * 6 + 6).map((r) => ({ name: r.name, lvl: r.lvl, form: formName(r), branch: r.branch, on: P.list.some((p) => p.rec === r), lean: leaning(r).k })) };
      }
      return { pals, eggs, roster, banner: bannerT > 0 ? banner : null, flash: flashT > 0, msg: lvlFlashT > 0 ? lvlFlash : null };
    },
    frameUpdate() { try { ui.update(H.hudState()); } catch (e) {} },
    dispose() {
      for (const e of data.eggs) e.nest = null;
      H.syncActive(); save();
      nests.clear(); den = null;
      try { ui.hide(); } catch (e) {}
    },
  };
  void hatchCount;
  ctx.rewind?.add({ name: 'hatchery', roots: [nests], get: () => [den, denT, denPage, dirty, bannerT, banner, flashT, lvlFlash, lvlFlashT, lastPos, eggToastT, hatchCount], set: (v) => { [den, denT, denPage, dirty, bannerT, banner, flashT, lvlFlash, lvlFlashT, lastPos, eggToastT, hatchCount] = v; } }); // checkpoint rewind (play/rewind.js)
  return H;
}
