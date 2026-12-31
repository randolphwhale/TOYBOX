import { bodyPoint, fromBody, modelPoint } from '../play/actorFrame.js';
import {sightLine} from '../play/firstPerson.js';
// S1 Combat owns. Inventory (ctx.equipment) + the per-player brain (class Loadout, owned by PlayerController).
//
// What Lad carries (systems/hands.js: at most 3 weapons, 2 if one of them takes both hands) and what else he owns:
//   list         the hand weapons he carries. activeIndex: the one in his right hand, the one he uses. C moves on to the next
//   left, stowed the one in his left hand and the one on his back: what follows in the list. A two-handed weapon in use leaves no left
//   back         gear that belongs on his back (jetpack, cape): then nothing is stowed there
//   bag          [{ id, left, look, dies, from, for }] weapons he owns but does not carry; he takes them along in the Weapons menu
//                (ui/hud/weapons.js). left: uses left (null: all), dies: what this one does when he dies, from: the piece it lay in,
//                for: the weapon it made room for
// ctx.equipment = createEquipment(ctx) (World builds it): { give(id, look, how), remove(id), has(id) (owns it), carries(id), active, activeRec,
//   start(ids), take(bag index), stow(id), hold(id), usesLeft(id), usesOf(id), wear(id), shatter(id),
//   cycle(dir), select(i), ammo(id) (reserve, Infinity = unlimited), clip(id) (rounds in clip),
//   addAmmo(id,n), useAmmo(id) -> bool, reload(id), dropActive(), reset(), version }
//   Events: 'equip' {id, label, slot, kind, ammo, clip, clipSize, active, list, back, removed?}
//           'ammo'  {id, ammo, clip, clipSize, reloading, fuel?}   (ammo = reserve, clip = rounds in clip; Infinity = unlimited)
//   Inventory survives death/respawn; World.restart() builds a fresh one.
//
// player.loadout = new Loadout(player, ctx): { carry, faceLock (yaw|null), aiming, blocking, hitstopT, frozen, charge 0..1,
//   step(dt, input), frame(dt), tuning(t), wantsAttack(), onHurt(), onRespawn(), tryBlock(proj) -> bool, blocksHit(opts) -> bool,
//   tryPickup() -> bool, canPound(), canWallSlide(), canDive(), hud() -> snapshot for HUD reads }
// Input map (armed): attack = use weapon (tap / hold for auto, bow charge, heavy charge, shield block), aim (RMB/V) =
// over-the-shoulder aim (camera.setMode('aim'), faceLock, speed x0.6), swap (T) = next hand item, drop (H) = drop the
// active item as a pickup (or put down the carried prop). Carrying: see _carryButtons.
// F3: aim also raises for spell casting (a spell in the deck); every aimed shot goes through systems/aim.js: muzzle ->
// crosshair target with an exact ballistic solution for arcing projectiles (combat.fire({aimed:true}) skips re-correction).
import {WeaponMotion,drawString} from './weaponMotion.js';
import * as THREE from 'three';
import { getWeapon, getProjectile } from './api.js';
import { Carry } from './carry.js';
import { heldMesh, weaponInfo, tierOf, TIERS, TRAITS, RANK_PERKS, FABLED, ARCHETYPES } from './weapons.js';
import { MASK } from '../core/constants.js';
import { handsOf, fitsHim, costsUse } from './hands.js';
import { usesOf, carryEffects, diesOf } from '../game/weaponsRecord.js';
import { getAim } from './aim.js';
import { weaponAttacks } from './weaponMoves.js';

const handTime = (ctx) => ctx.heroTime ?? ctx.time ?? 0; // the hero's own clock: his swings and shots keep their timing when the world is slow

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _e = new THREE.Vector3();
const HOLD_FAMS = new Set(['blades', 'greats', 'twins', 'polearms', 'flails', 'bats', 'fists', 'instruments']); // W3-12: families with a hold verb for onUse weapons
const DEG = Math.PI / 180;
const EL_COLOR = { fire: 0xff7a2a, frost: 0x8fe6ff, ice: 0x8fe6ff, storm: 0xfff04a, shock: 0xfff04a, bloom: 0x7dff6a, magic: 0xc58cff, water: 0x4fc3ff };
const emitSafe = (ctx, n, p) => { try { ctx.events?.emit(n, p); } catch (e) {} };
const play = (ctx, name, opts) => { try { ctx.audio?.play(name, opts); } catch (e) {} };
const fx = (ctx, kind, pos, opts) => { try { ctx.particles?.burst(kind, pos, opts); } catch (e) {} };
const fxb = fx; // particle helper for methods whose local `fx` is the rank-perk table
const toast = (ctx, t) => { try { if (ctx.game?.toast) ctx.game.toast(t); else ctx.events?.emit('toast', t); } catch (e) {} };
const fnv = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };

// ------------------------------------------------------------------ inventory
const registeredWeapon=getWeapon;
export function createEquipment(ctx) {
  const tune=ctx.level?.ext?.balance,variants=new Map();
  function getWeapon(id){
    const base=registeredWeapon(id);
    if(!tune||base?.kind!=='ranged')return base;
    if(!variants.has(id)){
      const v={...base};
      if(v.ammo>0&&Number.isFinite(v.ammo))v.ammo=Math.max(1,Math.round(v.ammo*(tune.reserve??1)));
      if(v.clip>0)v.clip=Math.max(1,Math.round(v.clip*(tune.mag??1)));
      if(v.fireRate>0)v.fireRate*=tune.rate??1;
      if(v.reload>0)v.reload*=tune.time??1;
      if(v.spread>0)v.spread*=tune.spread??1;
      variants.set(id,v);
    }
    return variants.get(id);
  }
  const ammo = new Map(), clips = new Map();
  const emit = (n, p) => emitSafe(ctx, n, p);
  const info = (id, extra) => {
    const rec = getWeapon(id);
    return { id, label: rec?.label ?? id, slot: rec?.slot, kind: rec?.kind, tool: rec?.tool ?? null, color: rec?.color, ammo: eq.ammo(id), clip: eq.clip(id), clipSize: rec?.clip || 0, active: eq.active, list: [...eq.list], back: eq.back, ...extra };
  };
  const maker = () => ctx.settings?.weapons; // game/weaponsRecord.js
  const two = (id) => handsOf(getWeapon(id)) === 2, lent = (id) => !!ctx.wardrobe?.lent?.(id);
  const fits = (ids) => fitsHim(ids.map(getWeapon)), say = (t) => toast(ctx, t);
  const load = (id) => { // full, the first time he gets one
    const rec = getWeapon(id);
    if (Number.isFinite(rec.ammo)) ammo.set(id, rec.ammo);
    if (rec.clip > 0) { const take = Math.min(rec.clip, eq.ammo(id)); clips.set(id, take); if (ammo.has(id)) ammo.set(id, ammo.get(id) - take); }
  };
  const setUses = (id, left) => { const most = eq.usesOf(id); if (most && left > 0 && left < most) eq.uses.set(id, left); else eq.uses.delete(id); };
  // out of his hands, or off his back; the next one in the row takes its turn
  const pull = (id) => {
    if (eq.back === id) { eq.back = null; return; }
    const i = eq.list.indexOf(id); if (i < 0) return;
    eq.list.splice(i, 1); if (i < eq.activeIndex) eq.activeIndex--; if (eq.activeIndex >= eq.list.length) eq.activeIndex = 0;
  };
  const put = (id) => { if (getWeapon(id).slot === 'back') eq.back = id; else eq.list.splice(eq.activeIndex, 0, id); }; // into his right hand: what was there goes to the left
  const one = (id, o = {}) => ({ id, left: o.left ?? null, look: o.look ?? null, dies: o.dies ?? null, from: o.from ?? null, for: o.for ?? null });
  const ofHis = (id) => one(id, { left: eq.uses.get(id), look: eq.looks.get(id), ...eq.notes.get(id) }); // one he carries, written down
  const know = (x) => { // and the other way round: what is known about the one he carries now
    setUses(x.id, x.left); if (x.look) eq.looks.set(x.id, x.look); else eq.looks.delete(x.id);
    if (x.dies || x.from) eq.notes.set(x.id, { dies: x.dies, from: x.from }); else eq.notes.delete(x.id);
  };
  const pack = (id, why = null) => { eq.bag.push({ ...ofHis(id), for: why }); eq.uses.delete(id); eq.notes.delete(id); pull(id); };
  const join = (x) => { const i = eq.bag.indexOf(x); if (i >= 0) eq.bag.splice(i, 1); know(x); if (getWeapon(x.id).slot === 'back') eq.back = x.id; else eq.list.push(x.id); }; // at the end of the row
  // what must go so that he can carry `id`: his right hand first, then the left. Null when that can't be done
  const making = (id, keep = () => false) => {
    const out = [], rest = () => eq.carried.filter((x) => !out.includes(x)), belongs = getWeapon(id).slot === 'back';
    const order = (belongs ? [eq.back, eq.stowed, eq.left, eq.active] : [eq.active, eq.left, eq.stowed, eq.back]).filter((x) => x && !eq.locked.has(x) && !keep(x));
    while (!fits([...rest(), id])) { const v = order.shift(); if (!v) return null; out.push(v); }
    return out;
  };
  let menu = null;
  const lying = []; // what he lost by dying and has not fetched yet: it stays out there, whatever goes back to a checkpoint
  const changed = (id, extra) => { eq.version++; emit('equip', info(id, extra)); };
  const eq = {
    list: [], back: null, activeIndex: 0, version: 0, bag: [], began: [], notes: new Map(), uses: new Map(), // began: what the level gives him; notes: { dies, from } of what he carries; uses: what is left of a weapon that wears out, once it is less than all
    get active() { return eq.list[eq.activeIndex] ?? null; },
    get activeRec() { const id = eq.list[eq.activeIndex]; return id ? getWeapon(id) : null; },
    get backRec() { return eq.back ? getWeapon(eq.back) : null; },
    get left() { const a = eq.active, n = eq.list.length; if (n < 2 || two(a)) return null; const id = eq.list[(eq.activeIndex + 1) % n]; return two(id) ? null : id; },
    get stowed() { return eq.list.find((id) => id !== eq.active && id !== eq.left) ?? null; },
    get carried() { return eq.back ? [...eq.list, eq.back] : [...eq.list]; },
    get ownsMore() { return maker()?.own === true; },
    carries: (id) => eq.list.includes(id) || eq.back === id,
    has: (id) => eq.carries(id) || eq.bag.some((x) => x.id === id), // is it his? Carried or not
    refuses: (id) => { const rec = getWeapon(id); return !!rec && !eq.has(id) && !eq.ownsMore && !making(id); }, // every place taken by weapons he can't let go of
    looks: new Map(), // the colours a weapon had where it lay: Lad holds it, and drops it, in the same ones
    // how: { found } he picked it up, bought it or was handed it: with no room for it, it goes to his Weapons menu if he may own more than he
    //      carries, and otherwise it takes the place of the one in his right hand, which drops. Without `found` it is needed now (an outfit's
    //      weapon, a minigame's bat): it goes into his hand, and what makes room waits in the menu until it is gone again.
    //      left: how many uses this one still has; dies: what becomes of this one when he dies; from: the piece it lay in
    give(id, look = null, { found = false, left = null, dies = null, from = null } = {}) {
      const x = one(id, { left, look, dies, from });
      const rec = getWeapon(id); if (!rec) { console.warn('[equipment] unknown weapon', id); return false; }
      if (eq.families && rec.slot !== 'back' && !eq.has(id)) { const inf = weaponInfo(rec); if (inf?.combat && !eq.families.has(inf.family)) { say(`${rec.label}: only ${[...eq.families].join(', ')} work here`); return false; } }
      if (eq.has(id)) {
        if (Number.isFinite(rec.ammo)) { ammo.set(id, (ammo.get(id) ?? 0) + rec.ammo); emit('ammo', { id, ammo: eq.ammo(id), clip: eq.clip(id), clipSize: rec.clip }); }
        if (found && eq.usesOf(id)) { if (eq.ownsMore) { eq.bag.push(x); eq.version++; } else setUses(id, Math.max(left || Infinity, eq.usesLeft(id))); } // one more of a kind that wears out
        if (!eq.carries(id) && (!found || fits([...eq.carried, id]))) eq.take(eq.bag.findIndex((x) => x.id === id), { why: id, quiet: true });
        else if (eq.list.includes(id) && !(found && eq.locked.has(eq.active))) { eq.activeIndex = eq.list.indexOf(id); changed(id); }
        return true;
      }
      const out = making(id, found ? undefined : lent);
      if (!out && found && !eq.ownsMore) return false;
      load(id);
      if (!out || (found && out.length && eq.ownsMore)) { eq.bag.push(x); changed(eq.active, { id, label: rec.label, gained: true, bag: true }); play(ctx, 'equip'); return true; }
      const held = eq.active;
      for (const o of out) if (found && !lent(o)) { eq._dropAsPickup(o); pull(o); eq._forget(o); } else pack(o, id);
      know(x); put(id); if (found && eq.locked.has(held) && eq.list.includes(held)) eq.activeIndex = eq.list.indexOf(held);
      changed(id, { gained: true }); play(ctx, 'equip');
      return true;
    },
    // what he begins with: as much of it as he can carry, the first in his right hand; the rest waits in the menu, together with what he
    // brought along if there is no room for both
    start(ids) {
      const known = [...new Set(ids)].filter((id) => getWeapon(id)); if (!known.length) return;
      const were = eq.carried; for (const id of were) if (!known.includes(id)) pack(id);
      for (const id of [...known, ...were]) {
        if (eq.carries(id)) continue;
        let x = eq.bag.find((q) => q.id === id); if (!x) { load(id); eq.bag.push(x = one(id)); }
        if (fits([...eq.carried, id])) join(x);
      }
      eq.began = known;
      eq.activeIndex = Math.max(0, eq.list.indexOf(known.find((id) => eq.list.includes(id)))); changed(eq.active, { gained: true });
    },
    // what he brings from the level before: as he carried it, as far as there is room beside what he has already; the rest waits in the menu
    bring(his, bag = []) {
      let n = 0; const add = (o, carry) => { const rec = o?.id && getWeapon(o.id); if (!rec) return; const known = eq.has(o.id); if (known && (carry || !eq.usesOf(o.id))) return; if (!known) load(o.id); const x = one(o.id, o); eq.bag.push(x); n++; if (carry && fits([...eq.carried, o.id])) join(x); };
      for (const o of his) add(o, true); for (const o of bag) add(o, false);
      if (n) changed(eq.active, { gained: true }); return n;
    },
    // his Weapons menu (ui/hud/weapons.js): there when he may own more than he carries, or something waits in it
    get hasMenu() { return eq.ownsMore || eq.bag.length > 0; },
    open() {
      if (menu || !eq.hasMenu) return menu; const was = ctx.paused; ctx.paused = true; const done = () => { menu = null; ctx.paused = was; }, mine = menu = { close: done }; // until the menu itself has loaded
      import('../ui/hud/weapons.js').then((m) => { if (menu !== mine) return; menu = m.openWeapons({ ctx, eq, onClose: done }) || (done(), null); }).catch((e) => { console.error('[weapons]', e); done(); });
      return menu;
    },
    dispose() { try { menu?.close(true); } catch (e) {} menu = null; },
    // from the menu into his hand; what makes room for it goes into the menu
    take(i, { why = null, quiet = false } = {}) {
      const x = eq.bag[i]; if (!x) return false;
      if (eq.carries(x.id)) { // two of a kind that wears out: he changes one for the other
        eq.bag[i] = ofHis(x.id); know(x); changed(x.id); return true;
      }
      const out = making(x.id, why ? lent : undefined) || (why ? making(x.id) : null); if (!out) { if (!quiet) say('What you are holding can\u2019t be put away here'); return false; }
      eq.bag.splice(i, 1); for (const o of out) pack(o, why);
      know(x); put(x.id); changed(x.id); if (!quiet) play(ctx, 'equip'); return true;
    },
    stow(id) { if (!eq.carries(id)) return false; if (eq.locked.has(id)) { say('This weapon is locked in your hands here'); return false; } pack(id); changed(eq.active, { put: id }); play(ctx, 'ui', { pitch: 0.9 }); return true; },
    hold(id) { if (eq.back === id) return true; const i = eq.list.indexOf(id); if (i >= 0) { eq.select(i); return true; } return eq.take(eq.bag.findIndex((x) => x.id === id), { why: id, quiet: true }); }, // something of his, into his right hand
    _forget(id) { if (!eq.has(id)) { ammo.delete(id); clips.delete(id); } if (!eq.carries(id)) { eq.uses.delete(id); eq.notes.delete(id); } },
    _back(id) { for (const x of eq.bag.filter((q) => q.for === id)) { x.for = null; if (!eq.carries(x.id) && fits([...eq.carried, x.id])) join(x); } }, // what made room for it returns
    remove(id) {
      if (!eq.has(id)) return;
      if (eq.carries(id)) pull(id); else eq.bag.splice(eq.bag.findIndex((x) => x.id === id), 1);
      eq._forget(id); eq._back(id);
      eq.version++;
      emit('equip', { ...info(eq.active), id, removed: true });
    },
    // ---- what dying does to his weapons: this very piece says so ($dies), or its kind (settings.weapons), or the rule for dying where he
    // was (game/dying.js: game, level, area, zone). 'rest': they go by "When the hero dies", like all else (play/rewind.js: weapons found
    // since the checkpoint lie where they lay). 'keep': he has them still. 'lose': what he carried is gone from his hands, and lies again
    // where he found it. What the level gives him to start with, an outfit's weapon and what waits in his menu are never lost.
    // World asks for note() before the level goes back, and hands it to settle() once he stands at the checkpoint
    note() {
      const rule = ctx.lives?.rule?.gear || 'rest', of = (id, x) => x?.dies || diesOf(maker(), id) || rule;
      return { of, his: [...eq.carried.map(ofHis), ...eq.bag.map((x) => ({ ...x }))], carried: eq.carried, active: eq.active, ammo: new Map(ammo), clips: new Map(clips) };
    },
    settle(n, { died = true } = {}) {
      if (!n) return; const keep = n.his.filter((x) => n.of(x.id, x) === 'keep' && !lent(x.id)), count = (l, id) => l.reduce((c, x) => c + (x.id === id), 0);
      let back = false; const now = [...eq.carried.map((id) => ({ id })), ...eq.bag];
      for (const x of [...keep].reverse()) {
        const e = x.from?.piece && ctx.worldRef?.byId?.get(x.from.piece); if (e && e.rec?.id === x.id && !e.collected && !e.stock) e.destroy(); // it is in his hands, not lying there again
        if (count(now, x.id) >= count(n.his, x.id)) continue;
        if (!eq.has(x.id)) { if (n.ammo.has(x.id)) ammo.set(x.id, n.ammo.get(x.id)); if (n.clips.has(x.id)) clips.set(x.id, n.clips.get(x.id)); }
        now.push(x); eq.bag.push({ ...x }); back = true;
      }
      if (back) { // in his hands what he held when he died
        const were = eq.carried; for (const id of were) if (!lent(id)) pack(id);
        for (const id of [...n.carried, ...were]) { const x = !eq.carries(id) && eq.bag.find((q) => q.id === id); if (x && fits([...eq.carried, id])) join(x); }
        eq.activeIndex = Math.max(0, eq.list.indexOf(n.active)); changed(eq.active, { kept: true });
      }
      if (died) for (const id of eq.carried) {
        const x = ofHis(id); if (n.of(id, x) !== 'lose' || eq.began.includes(id) || lent(id) || eq.locked.has(id)) continue;
        if (x.from && !lying.some((l) => l.at === x.from.at)) lying.push({ ...x.from, id, look: x.look, dies: x.dies, left: x.left });
        eq.remove(id); say(`The ${getWeapon(id)?.label ?? id} is gone`);
      }
      for (const l of lying) if (!l.ent || l.ent.alive === false) l.ent = ctx.spawn?.('gear_' + l.id, { pos: l.pos, yaw: l.yaw, props: { ...(l.look && { $look: l.look }), ...(l.dies && { $dies: l.dies }), ...(l.left && { $left: l.left }), $from: { at: l.at, pos: l.pos, yaw: l.yaw } } });
    },
    picked(from) { const i = lying.findIndex((l) => l.at === from?.at); if (i >= 0) lying.splice(i, 1); },
    // ---- weapons that wear out (game/weaponsRecord.js). The Loadout says when one was used, and breaks it once the blow is over
    usesOf: (id) => usesOf(maker(), id), // 0: it never breaks
    usesLeft: (id) => { const most = eq.usesOf(id); return most ? Math.min(most, eq.uses.get(id) ?? most) : Infinity; },
    wear(id, n = 1) { const left = eq.usesLeft(id); if (!eq.carries(id) || left === Infinity) return left; eq.uses.set(id, Math.max(0, left - n)); emit('weaponWorn', { id, left: eq.usesLeft(id), most: eq.usesOf(id) }); return eq.usesLeft(id); },
    shatter(id) { // the next one of its kind takes its place
      if (!eq.carries(id)) return; const rec = getWeapon(id), i = eq.bag.findIndex((x) => x.id === id), next = eq.bag[i];
      if (next) { eq.bag.splice(i, 1); know(next); changed(eq.active, { broke: id }); }
      else { eq.locked.delete(id); eq.remove(id); }
      const more = next ? 1 + eq.bag.filter((x) => x.id === id).length : 0; say(`The ${rec?.label ?? id} broke!${more ? ` ${more} left` : ''}`); emit('weaponBroke', { id, more });
    },
    select(i) { if (i >= 0 && i < eq.list.length && i !== eq.activeIndex) { eq.activeIndex = i; eq.version++; emit('equip', info(eq.active)); play(ctx, 'ui', { pitch: 1.3, volume: 0.5 }); } },
    cycle(dir = 1) { if (eq.list.length > 1 && !eq.locked.has(eq.active)) eq.select((eq.activeIndex + dir + eq.list.length) % eq.list.length); },
    ammo: (id) => (ammo.has(id) ? ammo.get(id) : Infinity),
    clip: (id) => (clips.has(id) ? clips.get(id) : 0),
    addAmmo(id, k) {
      const rec = getWeapon(id);
      if (!ammo.has(id)) { if (rec && Number.isFinite(rec.ammo)) ammo.set(id, 0); else return; }
      ammo.set(id, ammo.get(id) + k); emit('ammo', { id, ammo: eq.ammo(id), clip: eq.clip(id), clipSize: rec?.clip || 0 });
    },
    // consume one round: from the clip for clip weapons, from the reserve otherwise
    useAmmo(id) {
      const rec = getWeapon(id); if (!rec) return false;
      if (rec.clip > 0) { const c = clips.get(id) ?? 0; if (c <= 0) return false; clips.set(id, c - 1); }
      else if (ammo.has(id)) { const a = ammo.get(id); if (a <= 0) return false; ammo.set(id, a - 1); }
      emit('ammo', { id, ammo: eq.ammo(id), clip: eq.clip(id), clipSize: rec.clip });
      return true;
    },
    canReload(id) { const rec = getWeapon(id); return !!rec && rec.clip > 0 && eq.clip(id) < rec.clip && eq.ammo(id) > 0; },
    reload(id) {
      const rec = getWeapon(id); if (!rec || rec.clip <= 0) return;
      const need = rec.clip - eq.clip(id), take = Math.min(need, eq.ammo(id));
      clips.set(id, eq.clip(id) + take); if (ammo.has(id)) ammo.set(id, ammo.get(id) - take);
      emit('ammo', { id, ammo: eq.ammo(id), clip: eq.clip(id), clipSize: rec.clip, reloading: false });
    },
    // element imbue (realm fonts): every player weapon hit carries hit.element for `secs`; trails take the element colour
    imbueEl: null, imbueUntil: 0,
    imbue(el, secs = 30) { eq.imbueEl = el || null; eq.imbueUntil = (ctx.time || 0) + secs; eq.version++; emit('equip', info(eq.active, { element: el })); },
    imbued(id = eq.active) {
      const im=ctx.spells?.imbued;
      if(im?.weapon===id && im.hits>0 && im.until>(ctx.time||0))return im.el;
      return eq.imbueEl && (ctx.time || 0) < eq.imbueUntil ? eq.imbueEl : null; },
    dropActive() { const id = eq.active; if (!id || eq.locked.has(id)) return null; if (ctx.wardrobe?.lent(id)) { ctx.game?.toast?.('This belongs to his outfit'); return null; } eq._dropAsPickup(id); eq.uses.delete(id); eq.remove(id); return id; },
    _dropAsPickup(id) {
      const p = ctx.player; if (!p?.pos || !id || ctx.wardrobe?.lent(id)) return; // an outfit's own weapon goes back into the wardrobe
      const f = (p.radius ?? 0.4) + 1.1;
      try { ctx.spawn?.('gear_' + id, { pos: [p.pos.x + Math.sin(p.yaw) * f, p.pos.y + 0.1, p.pos.z + Math.cos(p.yaw) * f], props: { noPickT: 1.5, ...(eq.looks.has(id) && { $look: eq.looks.get(id) }), ...(eq.uses.has(id) && { $left: eq.uses.get(id) }), ...(eq.notes.get(id)?.dies && { $dies: eq.notes.get(id).dies }), ...(eq.notes.get(id)?.from && { $from: eq.notes.get(id).from }) } }); } catch (e) { console.error(e); }
    },
    reset() { eq.list.length = 0; eq.back = null; eq.bag.length = 0; eq.uses.clear(); eq.notes.clear(); eq.activeIndex = 0; ammo.clear(); clips.clear(); eq.version++; emit('equip', { id: null, active: null, list: [], back: null, removed: true }); },
    // ---- W3-12 tiers (B2.1), rank perks (B2.2), trait overrides, locks, fabled rules. Per run (GameSave 'inventory.gear' when a game runs).
    tiers: new Map(), ranks: new Map(), traitOv: new Map(), locked: new Set(),
    tierOf(id) { return eq.tiers.get(id) || 'stock'; },
    setTier(id, t) { const tr = tierOf(t); eq.tiers.set(id, tr.id); eq.version++; emit('equip', info(eq.active, { tier: tr.id, tierOf: id })); eq._save(); return tr.id; },
    ranksOf(id) { return eq.ranks.get(id) || [-1, -1, -1]; },
    // setRank(id, rank 0..2, choice 0|1): needs the rank to be unlocked by the tier (stock 1, tuned 2, prime/fabled 3)
    setRank(id, r, choice) { const rec = getWeapon(id), inf = rec && weaponInfo(rec); if (!inf?.combat) return false; const cap = tierOf(eq.tierOf(id)).ranks; if (r < 0 || r >= cap) return false; const a = [...eq.ranksOf(id)]; a[r] = choice ? 1 : 0; eq.ranks.set(id, a); eq.version++; emit('equip', info(eq.active, { ranks: a, ranksOf: id })); eq._save(); return true; },
    perkFx(id) {
      const rec = id && getWeapon(id), inf = rec && weaponInfo(rec); if (!inf?.combat) return {};
      const k = id + ':' + eq.version; if (eq._fxKey === k) return eq._fxVal;
      const out = {}, tree = RANK_PERKS[inf.family] || [], a = eq.ranksOf(id);
      a.forEach((c, r) => { const pk = c >= 0 ? tree[r]?.[c] : null; if (pk) for (const [kk, v] of Object.entries(pk.fx)) out[kk] = (out[kk] || 0) + v; });
      eq._fxKey = k; eq._fxVal = out; return out;
    },
    traitsOf(id) {
      const rec = id && getWeapon(id), inf = rec && weaponInfo(rec); if (!inf) return [];
      const ov = eq.traitOv.get(id); const n = tierOf(eq.tierOf(id)).traits;
      let t = (ov && ov.length ? ov : inf.traits).slice(0, 2);
      if (t.length < n && inf.combat) { const all = Object.keys(TRAITS); const extra = all[(fnv(id + '#2') % all.length)]; t = [...t, t.includes(extra) ? all[(all.indexOf(extra) + 7) % all.length] : extra]; }
      return t.slice(0, n);
    },
    setTraits(id, list) { const l = (Array.isArray(list) ? list : String(list || '').split(/[ ,]+/)).map((x) => x.trim().toLowerCase().replace(/[^a-z]/g, '')).filter((x) => TRAITS[x]).slice(0, 2); if (l.length) eq.traitOv.set(id, l); else eq.traitOv.delete(id); eq.version++; return l; },
    fabledOf(id) { return FABLED[fnv(id) % FABLED.length]; },
    lock(id, on = true) { if (on) eq.locked.add(id); else eq.locked.delete(id); eq.version++; },
    isLocked(id) { return eq.locked.has(id); },
    _save() { try { const sv = ctx.save; if (!sv?.setVar) return; sv.setVar('combat.gear', { tiers: Object.fromEntries(eq.tiers), ranks: Object.fromEntries(eq.ranks) }); } catch (e) {} },
    _load() { try { const g = ctx.save?.getVar?.('combat.gear'); if (!g || typeof g !== 'object') return; for (const [k, v] of Object.entries(g.tiers || {})) eq.tiers.set(k, v); for (const [k, v] of Object.entries(g.ranks || {})) if (Array.isArray(v)) eq.ranks.set(k, v); } catch (e) {} },
    snapshot: () => ({ list: [...eq.list], back: eq.back, active: eq.active, activeIndex: eq.activeIndex, ammo: eq.active ? eq.ammo(eq.active) : null, clip: eq.active ? eq.clip(eq.active) : null }),
    // the player's Loadout drives everything else (it runs inside PlayerController.fixedUpdate). Here: what he carries, and what carrying it does
    _felt: '',
    update() {
      const E = ctx.effects; if (!E?.set) return; const on = eq.carried, now = E.version + '|' + on.join(); if (now === eq._felt) return;
      const want = new Map(on.map((id) => ['carry:' + id, carryEffects(maker(), id)]).filter(([, l]) => l.length));
      for (const { source } of E.sources()) if (source.startsWith('carry:') && !want.has(source)) E.clear(source);
      for (const [k, l] of want) if (!E.get(k)) E.set(k, l);
      eq._felt = E.version + '|' + on.join();
    },
  };
  eq._load();
  // level settings (B1.5): families allow-list, startLoadout gains {tier, mods}
  try {
    const st = ctx.settings || {};
    eq.families = Array.isArray(st.families) && st.families.length ? new Set(st.families) : typeof st.families === 'string' && st.families ? new Set(st.families.split(/[ ,]+/)) : null;
  } catch (e) {}
  // an outfit goes on and he has its weapon already, but not with him: he takes it along
  ctx.events?.on?.('clothes', (e) => { if (e?.how !== 'on' || !e.key?.startsWith('outfit:')) return; const g = (ctx.wardrobe?.rec?.outfits?.[e.key.slice(7)]?.gear || []).filter((id) => eq.has(id)); for (const id of [...g].reverse()) if (!eq.carries(id) && making(id, (x) => g.includes(x) || lent(x))) eq.take(eq.bag.findIndex((x) => x.id === id), { why: id, quiet: true }); });
  ctx.rewind?.add({ name: 'ammo', roots: [ammo, clips, eq.looks] }); // checkpoint rewind (play/rewind.js)
  return eq;
}

// ------------------------------------------------------------------ per-player brain
const LIFT = 0.15; // seconds: a mere tap of Interact still lifts a thing before it flies
export class Loadout {
  constructor(player, ctx) {
    this.player = player; this.ctx = ctx; this.carry = new Carry(player, ctx);
    this.faceLock = null; this.aiming = false; this.blocking = false; this.hitstopT = 0;
    this.swing = null;        // {rec, step, i, t, hits:Set, heavy, hitAny}
    this.comboI = 0; this.comboT = 9; this.buffered = false;
    this.holdT = 0; this.holding = false; this.charge = 0;
    this.cd = 0; this.reloadT = 0; this.idleFireT = 0;
    this.grapple = null; this.rope = null;
    this.fuel = 1; this.fuelMax = 1; this._fuelEmitT = 0; this._thrustFxT = 0; this.jetOn = false;
    this.airT = 0; this._ver = -1; this._meshes = new Map(); this._shotEnts = [];
    this._lastInput = null; this._aimMode = false; this._useI = 0; this.blockT = 0;
  }
  get eq() { return this.ctx.equipment; }
  get activeRec() { return this.eq?.activeRec ?? null; }
  get backRec() { return this.eq?.backRec ?? null; }
  get frozen() { return this.hitstopT > 0; }
  attackList() { return weaponAttacks(this); } // the pause menu's Attacks page; null with empty hands
  _handsBusy() { const p = this.player; return p.isHeldBy?.('borrow') || p.isHeldBy?.('glass'); }
  _canUseGear() { const p = this.player, m = p.mounted; return !p.dead && p.climb?.kind !== 'net' && !this._handsBusy() && (!m || !!m.allowLoadout); }
  wantsAttack() {
    if (this.carry.item) return true;
    if (this.player.mounted) return !!(this.player.mounted.allowLoadout && this.activeRec);
    return !!this.activeRec;
  }
  canPound() { return !this.carry.item && !this.grapple; }
  canDive() { return !this.carry.item && !this.swing && !this.blocking; }
  canWallSlide() { return !this.carry.item && !this.grapple; }
  tryPickup() { if (this.carry.item) return false; const it = this.carry.findNearby(); return it ? this.carry.pickUp(it) : false; }

  // Interact is held to hold it and let go to throw it (aimed: with all his strength at the crosshair); attack puts it down. A prompt that takes
  // what he carries (someone who wants it) goes before the throw. In recordings from before the spin had its own button, and on a ride with
  // something he does not hold by the button (there Interact gets off), attack throws: held longer, it goes farther.
  _carryButtons(dt, input) {
    const c = this.carry, ctx = this.ctx, aim = () => (this.aiming ? ctx.combat?.aimRay?.() : null), k = input.attack;
    if (input.oldScheme || this.player.mounted && !c.byHand) {
      if (k?.pressed) { this.holding = true; this.holdT = 0; }
      if (!this.holding) return;
      this.holdT += dt; this.charge = Math.min(1, this.holdT / 0.6);
      if (!k?.held || k.released) { this.holding = false; c.throw(this.charge, aim()); this.charge = 0; }
      return;
    }
    if (k?.pressed) { this.player.attackSpent = true; c.drop(); return; }
    if (!c.letGo || c.t < LIFT) return;
    const H = ctx._npcHub, to = H?.near;
    if (to && !H.panel && !(H.cool > 0) && to.acceptsCarry?.(c.item)) { c.byHand = c.letGo = false; try { to.interact(); } catch (e) { console.error('[hand over]', e); } return; }
    c.throw(this.aiming ? 1 : 0, aim());
  }

  tuning(t) {
    const p = this.player;
    if (this.carry.item) t.runSpeed *= Math.max(0.5, 1 - 0.06 * (this.carry.item.mass ?? 1));
    if (this.aiming) t.runSpeed *= 0.6;
    if (this.blocking) t.runSpeed *= 0.5;
    if (this.swing?.heavy && !this._traits(this.activeRec).includes('skater')) t.runSpeed *= 0.5;
    const inf = this.activeRec ? this.famInfo(this.activeRec) : null, F = this._fam;
    if (inf?.family === 'greats') t.runSpeed *= 0.85;
    if (this.holding && inf?.combat && !this._traits(this.activeRec).includes('skater') && inf.archetype !== 'shortbow') t.runSpeed *= 0.8;
    if (F?.braceT > 0) t.runSpeed *= 0.1;
    if (this._marchT > 0) t.runSpeed *= 1.35;
    if (F?.channel && !this._fx(this.activeRec).chanMove) t.runSpeed *= 0.6;
    try { this.ctx.elements?.tunePlayer?.(t); } catch (e) {}
    if ((p._cbSpeedT || 0) > (this.ctx.time || 0)) t.runSpeed *= 1 + 0.3 * Math.max(1, p._cbSpeedN || 1);
    const a = this.activeRec, b = this.backRec;
    if (b?.tool === 'glider') { t.glide = true; t.glideFall = b.glideFall; t.glideSpeed *= 1.12; }
    try { a?.tuning?.(t, p); } catch (e) { console.error(e); }
    try { b?.tuning?.(t, p); } catch (e) { console.error(e); }
  }

  onHurt() {
    this._endLasso();
    if (this.carry.item) this.carry.drop();
    const F = this._fam, armour = F?.armorT > 0 || (this.activeRec && this._traits(this.activeRec).includes('anchored') && this.swing);
    if (F) { if (this.activeRec && this._traits(this.activeRec).includes('glass')) F.dulledT = 3; if (F.grabbed) { F.grabbed.carriedByFist = false; if ('stopT' in F.grabbed) F.grabbed.stopT = 0.3; F.grabbed = null; } F.channel = false; }
    if (armour) { const p = this.player, vx = p.vel.x, vz = p.vel.z; this._later(0, () => { p.vel.x = vx; p.vel.z = vz; p.controlLock = 0; }); return; } // super armour: keep swinging, no knockback
    this._interruptWindup();this._endGrapple(false); this.swing = null; this.holding = false; this.charge = 0; this.blocking = false;
    this.player.model?.swingAnim?.(null);
  }
  // Interrupt combat, including delayed family moves, without touching the
  // inventory, reserve, clip, pending reload, back-pack fuel or a carried prop.
  suspend() {
    this._interruptWindup();
    this.comboI=0;this.comboT=9;this.faceLock=null;
    if(this._fam){
      const f=this._fam;
      f.later.length=0;f.edgeNext=false;f.painted.length=0;f.dashHit=null;
      f.dashFwdT=f.braceT=f.pogoT=f.diveKickT=f.plungeT=f.dropGuardT=f.slamJumpT=0;
      f.channel=false;f.surf=false;f.tether=null;
      if(f.grabbed){f.grabbed.carriedByFist=false;f.grabbed=null;}
    }
    this._endLasso();
    this._endGrapple(false); this.swing = null; this.holding = false; this.charge = 0; this.blocking = false;
    this._setAim(false); this.jetOn = false; this.hitstopT = 0;
    this.player.model?.swingAnim?.(null);
  }
  onRespawn() {
    this.suspend();
    this.carry.release(); this.fuel = this.fuelMax;
  }

  _interruptWindup(){
    this.player.model?.drawPose?.(false); this.player.model?.blockPose?.(false);
    this.holding=this._useHold=this.buffered=this._chargeFx=this._specialHeld=false;
    this.charge=this._useHoldT=this.holdT=0;
    if(this._motion)this._motion.group.visible=false;
  }
  // ---------- held models
  _syncModels() {
    const eq = this.eq; if (!eq || eq.version === this._ver) return;
    this._ver = eq.version;this._cueFam=this.famInfo(eq.activeRec)?.family;
    if(this._lastWeapon!==eq.active){
      this._lastWeapon=eq.active;this._interruptWindup();this.comboI=0;this.comboT=9;
      if(this._fam){this._fam.painted.length=0;this._fam.edgeNext=false;}
    }
    const model = this.player.model, kit = this.ctx.kit;
    if (!model || !kit) return;
    const owned = new Set([...eq.list, eq.back].filter(Boolean));
    for (const [id, m] of this._meshes) if (!owned.has(id)) { m.obj.parent?.remove(m.obj); disposeObj(m.obj); this._meshes.delete(id); }
    const get = (id) => {
      let m = this._meshes.get(id); if (m && m.look !== eq.looks.get(id)) { m.obj.parent?.remove(m.obj); disposeObj(m.obj); this._meshes.delete(id); m = null; }
      if (!m) { const rec = getWeapon(id); if (!rec) return null; m = heldMesh(rec, kit, eq.looks.get(id)); m.rec = rec; m.look = eq.looks.get(id); this._meshes.set(id, m); }
      return m;
    };
    const a = eq.active ? get(eq.active) : null;
    const b = eq.back ? get(eq.back) : null;
    for (const [, m] of this._meshes) if (m !== a && m !== b) m.obj.parent?.remove(m.obj);
    model.setHeld?.(a ? a.obj : null, a?.rec ?? null, a);
    model.setBackItem?.(b ? b.obj : null, b?.rec ?? null);
    const left = eq.left ? get(eq.left) : null, back = !b && eq.stowed ? get(eq.stowed) : null;
    // A cached model may still be drawn, recoiling or trailing a grappling line.
    this._thrownSpare = null;
    for (const spare of [left, back]) if (spare) {
      spare.obj.live?.({ charge: 0, shot: 9, hit: 9, hold: 0, aim: false, hook: null, out: false });
      if (spare.rec.isOut) this._thrownSpare = spare;
    }
    model.setSpareWeapons?.(left, back);
    this.fuelMax = b?.rec?.tool === 'jetpack' ? 1 : this.fuelMax;
    if (!this._gearAims(a?.rec) && !this.carry.item && !this._spellAim()) this._setAim(false);
    this.swing = null; this.holding = false; this.charge = 0; this.reloadT = 0; this.blocking = false;
  }

  // F3: while aiming the hero faces what is under the crosshair (bearing hero -> aim point), not just the camera's yaw: the
  // over-the-shoulder lens sits 0.9 m to the side, so 'camera yaw' points beside the target (up to ~25 deg at 2 m). Code that
  // places things along the hero's facing (spell aimPoint helpers, fans, lunges) then lands on the crosshair too.
  // Kept within 40 deg of the camera yaw (looking steeply down at your own feet) and camera yaw under 0.8 m.
  // W4K hook: setFacingProvider(fn() -> yaw (rad) | null | undefined) overrides the aim facing while it returns a number (view kit:
  // side / top views face the aim cursor); null removes it. Returns an unset function.
  setFacingProvider(fn) { const f = typeof fn === 'function' ? fn : null; this._facingProvider = f; return () => { if (this._facingProvider === f) this._facingProvider = null; }; }
  _aimFacing() {
    if (this._facingProvider) { try { const y = this._facingProvider(); if (Number.isFinite(y)) return y; } catch (e) { /* provider failed */ } }
    const p = this.player, ctx = this.ctx, cy = ctx.camera?.yaw; let fy = Number.isFinite(cy) ? cy : p.yaw;
    try {
      const tr = getAim(ctx)?.trace();
      if (tr?.point) {
        const dx = tr.point.x - p.pos.x, dz = tr.point.z - p.pos.z;
        if (dx * dx + dz * dz > 0.64) { const b = Math.atan2(dx, dz), d = Math.atan2(Math.sin(b - fy), Math.cos(b - fy)); fy += Math.max(-0.7, Math.min(0.7, d)); }
      }
    } catch (e) {}
    return fy;
  }
  // gear that has a use for aim by itself; with anything else in hand, or nothing, aim is only raised for the spells
  _gearAims(rec) { return !!rec && (rec.kind === 'ranged' || rec.tool === 'lasso' || rec.tool === 'grapple' || rec.tool === 'shield'); }
  // the crosshair is up for a spell and nothing else, so the attack button casts it, armed or not (PlayerController.castsWithAttack).
  // aimHeld: the aim button is going down in this very poll, before step() has raised aim.
  aimsSpell(aimHeld = false) {
    const p = this.player, rec = this.activeRec;
    return (this.aiming || (aimHeld && !p.mounted && p.state !== 'swim' && this._canUseGear())) && !this.carry.item && (!rec || rec.kind === 'melee') && this._spellAim();
  }
  // spells aim with the crosshair too: RMB / aim key raises aim when a spell is in the deck (a shield keeps aim = block)
  _spellAim() { const rec = this.activeRec; return rec?.tool !== 'shield' && (this.ctx.spells?.deck?.length || 0) > 0; }
  _setAim(on) {
    if (on === this.aiming) return;
    this.aiming = on;
    const ctx = this.ctx;
    try { ctx.camera?.setMode?.(on ? 'aim' : 'follow'); } catch (e) {}
    if (ctx.aim) ctx.aim.active = on;
    this.player.model?.aimPose?.(on);
    if (!on) this.faceLock = null;
  }

  // ---------- per substep (called at the start of PlayerController._fixedUpdate)
  step(dt, input) {
    const p = this.player, ctx = this.ctx, eq = this.eq;
    this._lastInput = input;
    if (this.hitstopT > 0) this.hitstopT -= dt;
    this._syncModels();
    if (this._handsBusy()) {
      if (!this._suspended) this.suspend();
      this._suspended = true;
      return;
    }
    this._suspended = false;
    this.carry.step(dt);
    if (this.carry.byHand && p.actionUp) { // when he is busy it flies as soon as he can; on a ride with no room for that it stays in his arms
      if (p.mounted && !this._canUseGear()) this.carry.byHand = false; else this.carry.letGo = true;
    }
    this._specialHeld=false;
    if (this.lasso && (this.activeRec?.tool !== 'lasso' || !this._canUseGear() || this.carry.item)) this._endLasso();
    this.airT = p.grounded ? 0 : this.airT + dt;
    if (this.cd > 0) this.cd -= dt;
    if (!p.isSpinning) this.comboT += dt; // a spin between two swings keeps the combo's place
    if (p.grounded || p.state === 'swim') { this.fuel = Math.min(this.fuelMax, this.fuel + dt * 0.9); }
    if (p.dead) { this._interruptWindup();this._setAim(false); this.holding = false; this.blocking = false; return; }
    if (!this._canUseGear()) { this._interruptWindup();this._setAim(false); this.blocking = false; this.swing = null; return; }
    if (!eq) return;
    let rec = this.activeRec;

    // swap / drop
    if (input.swap?.pressed && !this.carry.item) {
      const from = eq.active, F = this._famInit();
      if (from && eq.isLocked?.(from)) toast(ctx, `${rec?.label ?? 'This weapon'} is locked in your hands here`);
      else { eq.cycle(1); if (eq.active !== from) { ctx.combat?.emit?.('weaponSwap', { from, to: eq.active }); if (handTime(ctx) - F.lastHitT < 0.5) this._swapStrikeT = 0.02; } }
    }
    if (input.drop?.pressed) { if (this.carry.item) this.carry.drop(); else if (eq.active) { if (eq.isLocked?.(eq.active)) toast(ctx, 'This weapon is locked in your hands here'); else { eq.dropActive(); play(ctx, 'ui', { pitch: 0.8 }); } } }
    if (this.eq.version !== this._ver) this._syncModels();

    if (this._breakWorn()) this._syncModels();

    rec = this.activeRec;
    if (rec && eq.usesLeft?.(rec.id) <= 0) input = { ...input, attack: { pressed: false, held: false, released: false } }; // its last blow is still under way
    if (this.lasso && rec?.tool !== 'lasso') this._endLasso();
    // aim
    const aimable = this.carry.item || this._gearAims(rec) || this._spellAim();
    const wantAim = !!input.aim?.held && !!aimable && !p.mounted && p.state !== 'swim';
    this._setAim(wantAim);
    if (this.aiming) { this.faceLock = this._aimFacing(); if (ctx.aim) ctx.aim.yaw = this.faceLock; }
    else this.faceLock = null;

    // grapple pull runs every step while active
    if (this.grapple?.anchor && rec?.tool !== 'lasso') this._endGrapple(false);
    if (this.grapple) this._grappleStep(dt, input);

    // back items
    const back = this.backRec;
    this.jetOn = false;
    if (back?.tool === 'jetpack') this._jetpack(dt, input, back);
    try { back?.passive?.(p, ctx, dt); } catch (e) { console.error(e); }
    try { rec?.passive?.(p, ctx, dt); } catch (e) { console.error(e); }

    if (this.carry.item) { this.carry.kickCheck?.(); this._carryButtons(dt, input); return; }
    this.carry.kickCheck?.();
    if (!rec) { this.holding = false; this.charge = 0; return; }
    if (rec.control) { rec.control(this, dt, input); return; } // a weapon that runs its own buttons (systems/discus.js)
    // W3-12 family layer: resources, special (aim tap), air / dash verbs, swap strike, springheel cancels
    const special = this._famStep(dt, input, rec);
    this._devicesStep(dt, rec);
    if (rec.tool === 'lasso') {
      this._swapStrikeT = 0;
      if (this.grapple) { if (input.attack?.pressed) this._endGrapple(true); return; }
      if (input.attack?.pressed && !this.lasso && this.cd <= 0) this._castLasso(rec);
      this._lassoStep(dt);
      return;
    }
    if (this._swapStrikeT > 0) { this._swapStrikeT = 0; this._swapStrike(rec); }
    if (this.swing && input.jump?.pressed && this._traits(rec).includes('springheel')) { this.swing = null; this.player.model?.swingAnim?.(null); }
    if (this._famDispatch(dt, input, rec, special)) return;

    // Sports bats use their own onUse animation, outside the combo
    // controller. Test only its forward contact frames, once per shot.
    const bat=this._returnSwing;
    if(bat){
      const elapsed=handTime(ctx)-bat.start;
      if(rec!==bat.rec||elapsed>bat.end||p.dead)this._returnSwing=null;
      else if(elapsed>=bat.begin)this._returnPitch(rec,bat.range);
    }
    // active swing
    if (this.swing) this._swingStep(dt, input);
    if (this.reloadT > 0) { this.reloadT -= dt; if (this.reloadT <= 0) { eq.reload(rec.id); play(ctx, rec.sfx.reload, { pos: p.pos, pitch: 1.2 }); } }

    const atk = input.attack || {};
    if (typeof rec.onHold === 'function' && atk.held) { try { rec.onHold(p, ctx, dt, this._aimInfo(rec)); } catch (e) { console.error(e); } }
    if (typeof rec.onUse === 'function') {
      if (rec.tool === 'shield') this._blockState(dt, atk, rec, false);
      // W3-12: tool-style weapons of a close-range family (instruments, fists, flails...) still get the family hold verb
      const hfi = !rec.auto && rec.tool !== 'shield' && rec.tool !== 'grapple' ? this.famInfo(rec) : null;
      if (hfi?.combat && HOLD_FAMS.has(hfi.family)) {
        if (atk.pressed) { this._useHold = true; this._useHoldT = 0; }
        else if (this._useHold && atk.held) { this._useHoldT += dt; this.charge = Math.min(1, this._useHoldT / (hfi.family==='bats'?1:hfi.family==='greats'?1.5*(this._fx(rec).chargeMul??1):.45)); }
        if (this._useHold && (!atk.held || atk.released)) { this._useHold = false; this.charge = 0; if (this._useHoldT >= 0.45) { this.holdT = this._useHoldT; this._famHeavy(rec, hfi, 1); this.cd = Math.max(this.cd, 0.3); return; } }
      }
      // A complete click can fall between polls. Preserve the leading
    // edge for automatic weapons as well as continuous held fire.
    const want = atk.pressed || (rec.auto && atk.held);
      if (want && this.cd <= 0 && !this.blocking) {
        this.cd = 1 / Math.max(0.5, rec.fireRate);
        if (ctx.combat) ctx.combat.watch = this._useOnHit(rec); // what it hits right away, or with a shot of its own
        this._famUse(rec);
        if(rec.id==='champ_baseball_bat'||rec.id==='champ_cricket_bat'){
          const step=rec.combo?.[0];
          this._returnSwing={rec,start:handTime(ctx),begin:step?.active?.[0]??.08,end:step?.active?.[1]??.2,range:step?.range??1.9};
        }
        const meleeish = rec.kind === 'melee' || rec.tool === 'shield' || rec.tool === 'pickaxe';
        if (meleeish) this._meleeAssist(rec.combo[0]?.range ?? 1.6);
        try { rec.onUse(p, ctx, this._aimInfo(rec)); } catch (e) { console.error(e); }
        if (ctx.combat) ctx.combat.watch = null;
        if (meleeish) {
          const st = rec.combo[this._useI % Math.max(1, rec.combo.length)] || null; this._useI = (this._useI + 1) | 0;
          p.model?.swingAnim?.({ anim: rec.tool === 'shield' ? 'bash' : st?.anim ?? 'slashR', dur: Math.min(0.45, st?.time ?? 0.3), active: st?.active ?? [0.04, 0.16], color: this.trailColor(rec), step: this._useI, kind: rec.kind });
          play(ctx, rec.sfx.swing, { pos: p.pos, pitch: 0.95 + Math.random() * 0.1 });
        } else p.model?.throwAnim?.();
      }
      return;
    }
    if (rec.tool === 'grapple') { if (atk.pressed && !this.grapple && this.cd <= 0) this._fireGrapple(rec); else if (atk.pressed && this.grapple) this._endGrapple(true); return; }
    if (rec.tool === 'shield') { this._shield(dt, atk, rec); return; }
    if (rec.kind === 'ranged') { this._ranged(dt, atk, rec); return; }
    this._melee(dt, atk, rec);
  }

  // A weapon that wears out: only a hit on an enemy or on something that breaks is a use (w), not a miss, a wall, a friend or a block it
  // cannot break. A swing, a shot or a throw is one use at most, however much it hits. blow: the swing's own set of what it hit
  _struck(rec, list, hit, blow = {}) { if (list.some((e) => costsUse(e, hit))) this._wear(rec, blow); }
  // the same for what lands later: goes along with a shot (projectileKit.js, discus.js) as `struck`
  _useOnHit(rec) { let done = false; return (e, hit) => { if (!done && costsUse(e, hit)) { done = true; this._wear(rec); } }; }
  _wear(rec, blow = null) {
    const eq = this.eq, now = handTime(this.ctx); if (!rec || !(eq?.usesLeft?.(rec.id) < Infinity)) return;
    if (blow) { if (blow === this._blow || (this._blowAt != null && now >= this._blowAt && now - this._blowAt < 0.2)) return; this._blow = blow; this._blowAt = now; }
    eq.wear(rec.id); this._wornAt = now;
  }
  // it breaks when the blow, the throw or the pull that used it up is over. True if something broke
  _breakWorn() {
    const eq = this.eq, now = handTime(this.ctx); if (!eq?.usesLeft) return false; let broke = false;
    for (const id of eq.carried) {
      if (eq.usesLeft(id) > 0) continue;
      if (id === eq.active) {
        this.buffered = false;
        if (this.swing || this.grapple || this.lasso || this._returnSwing || this._discus?.out || this._shotEnts.some((e) => e && e.alive !== false) || (now >= this._wornAt && now - this._wornAt < 0.25)) continue;
      }
      const p = this.player, at = _d.set(p.pos.x + Math.sin(p.yaw) * 0.4, p.pos.y + 1, p.pos.z + Math.cos(p.yaw) * 0.4), rec = getWeapon(id);
      fx(this.ctx, 'star', at, { count: 10, color: rec?.color }); fx(this.ctx, 'poof', at, { count: 6 }); play(this.ctx, 'break', { pos: p.pos });
      eq.shatter(id); broke = true;
    }
    return broke;
  }
  // spin + weapon: true until the current swing's hits are out; then a waiting spin may cut the rest of it short
  swingLanding() { const s = this.swing; return !!s && s.t < s.st.active[1]; }
  cancelSwing() {
    if (!this.swing) return;
    this.swing = null; this.buffered = false; this.comboT = 0; this.player.model?.swingAnim?.(null);
  }
  // ---------- melee
  _melee(dt, atk, rec) {
    const p = this.player;
    if (atk.pressed) {
      this.holding = true; this.holdT = 0;
      if (!this.swing) this._startSwing(rec, false);
      else {
        this.buffered = true;
        // Edge (blades): pressing on the glint (the end of a step) makes the next step x1.5
        const inf = this.famInfo(rec), sw = this.swing;
        if (inf?.family === 'blades' && sw && !sw.heavy) { const edge = (inf.arch?.p?.edge ?? 0.08) + (this._fx(rec).edge || 0) + (this.ctx.stylePerks?.().window ?? 0); if ((sw.st.time-sw.t)*sw.k <= edge + 0.04) { this._famInit().edgeNext = true; fx(this.ctx, 'sparkle', this._muzzle(_e).clone(), { count: 6, color: 0xffffff, size: 0.6 }); play(this.ctx, 'coin', { pos: p.pos, pitch: 2, volume: 0.35 }); this.ctx.combat?.emit?.('perfect', { weapon: rec.id, kind: 'edge' }); } }
      }
    }
    if (this.holding) {
      this.holdT += dt;
      const info = this.famInfo(rec), famHold = !rec.heavy && info?.combat;
      const full = info?.family === 'greats' ? 1.5 * (this._fx(rec).chargeMul ?? 1) : info?.family === 'bats' ? 1.0 : 0.45;
      if (rec.heavy || famHold) {
        this.charge = Math.min(1, this.holdT / Math.max(0.1, (rec.heavy ? rec.heavy.charge : full) * (this.ctx.stylePerks?.().chargeMul ?? 1)));
        if (this.charge >= 1 && !this._chargeFx) { this._chargeFx = true; play(this.ctx, 'powerup', { pos: p.pos, pitch: 1.8, volume: 0.4 }); fx(this.ctx, 'sparkle', _a.set(p.pos.x, p.pos.y + 1.2, p.pos.z), { count: 8, color: rec.color }); this.ctx.combat?.emit?.('chargeFull', { weapon: rec.id }); }
      }
      if (!atk.held || atk.released) {
        this.holding = false;
        if (rec.heavy && this.charge >= 1) { this.swing = null; this._startSwing(rec, true); }
        else if (famHold && this.holdT >= 0.45) { this.swing = null; this._famHeavy(rec, info, this.charge); }
        this.charge = 0; this._chargeFx = false;
      }
    }
  }
  _startSwing(rec, heavy) {
    const p = this.player, ctx = this.ctx;
    const info = this.famInfo(rec), A = info?.arch?.p || {}, F = this._famInit(), fx2 = this._fx(rec);
    // family string length: archetype steps (+ rank perk) extend the record's combo by cycling its steps
    const combo = info?.combat && ['blades', 'twins', 'fists'].includes(info.family) && (A.steps || fx2.steps) ? this._comboOf(rec, (A.steps || rec.combo.length) + (fx2.steps || 0)) : rec.combo;
    // blades alt finisher: pause a beat after step 2
    const alt = !heavy && info?.family === 'blades' && this.comboI === 2 && this.comboT >= 0.22 && this.comboT <= 0.45;
    if (!heavy && (this.comboT > 0.45 || this.comboI >= combo.length)) this.comboI = 0;
    let st = heavy ? rec.heavy : combo[this.comboI] || combo[0];
    if (!st) return;
    const i = heavy ? -1 : this.comboI;
    const finisher = !heavy && i === combo.length - 1;
    if (!heavy) this.comboI = (this.comboI + 1) % combo.length;
    let shape = heavy ? (A.shapes?.[A.shapes.length - 1] ?? 'arc') : (st.shape || (A.shapes ? A.shapes[Math.max(0, i) % A.shapes.length] : 'arc'));
    if (alt) { st = { ...st, damage: st.damage * 1.6, knock: 10, anim: 'spin', time: Math.max(st.time, 0.42) }; shape = 'cleave'; }
    const k = info?.family === 'twins' ? 1 / (1 + 0.06 * F.flurry) : 1 / (A.speed ?? 1);
    const base = { kind: st.hit, damage: st.damage * (A.dmg ?? 1), knock: st.knock, launch: alt ? 5 : 0, stagger: heavy ? st.damage * 2.5 : null, guardBreak: info?.family === 'greats' ? 1 : 0, flank: !!A.flank, precise: shape === 'line' };
    const hit = info?.combat ? this._famHit(rec, base, { finisher, heavy, alt }) : null;
    if(heavy && info?.family==='bats'){
      const full=st.charge*(ctx.stylePerks?.().chargeMul??1);
      const timed=this.holdT<=full+.12+(fx2.sweet||0);
      if(timed){
        hit.launch=/^(base_toy|squeaky)_mallet$/.test(rec.id)?13:7;hit.knock*=1.2;
        this._batReflect(rec,2.4,false,2);
        ctx.combat?.emit?.('perfect',{weapon:rec.id,kind:'sweet'});
        fx(ctx,'star',this._muzzle(_e).clone(),{count:8,color:rec.color});
      }
    }
    if (info?.family === 'flails') { F.momentum = Math.min(5, F.momentum + 1); F.momT = 1.2; }
    this.swing = { rec, st, i, t: 0, hits: new Set(), heavy, hitAny: false, n: heavy ? 3 : i, shape, hit, k, finisher, alt };
    if(info?.family==='blades'&&!heavy)this.swing.edgeTime=st.time-((A.edge??.08)+(fx2.edge||0)+(ctx.stylePerks?.().window??0)+.04)/k;
    if (info?.combat) ctx.combat?.emit?.('weaponSwing', { weapon: rec.id, step: i, shape, heavy, family: info.family, finisher, alt });
    if(finisher && hit?.edge && /^(base_)?wooden_sword$/.test(rec.id))this._groundWave(rec,4);
    if (finisher && (A.wave || fx2.wave)) this._groundWave(rec, A.wave || fx2.wave);
    this.buffered = false;
    this._meleeAssist(st.range);
    // lunge
    if (st.lunge > 0) { const f = Math.min(st.lunge, 6) * (p.grounded ? 1 : 0.4); p.vel.x += Math.sin(p.yaw) * f; p.vel.z += Math.cos(p.yaw) * f; }
    if (heavy || st.lock > 0) p.controlLock = Math.max(p.controlLock, heavy ? 0.25 : st.lock);
    const kk = this.swing.k;
    p.model?.swingAnim?.({ anim: st.anim, dur: st.time * kk, active: [st.active[0] * kk, st.active[1] * kk], color: this.trailColor(rec), heavy, step: i, kind: rec.kind });
    play(ctx, rec.sfx.swing, { pos: p.pos, pitch: (info?.fam?.pitch ?? 1) * (heavy ? 0.75 : 1) * (0.92 + 0.08 * (i % 3)) + Math.random() * 0.06 });
  }
  // snap toward a nearby enemy (generous melee assist) and step in when it is just out of reach
  _meleeAssist(range) {
    const p = this.player, ctx = this.ctx;
    if (this.faceLock != null) return null;
    const tgt = ctx.combat?.autoAim?.(_a.set(p.pos.x, p.pos.y + 0.8, p.pos.z), p.yaw, { deg: 70, range: range + 2.2 });
    if (tgt) {
      const dx = tgt.pos.x - p.pos.x, dz = tgt.pos.z - p.pos.z, d = Math.hypot(dx, dz);
      p.yaw = Math.atan2(dx, dz);
      const gap = d - (tgt.body?.radius ?? 0.4) * 0.7 - range * 0.75;
      if (gap > 0 && p.grounded) { const v = Math.min(9, gap * 7); p.vel.x += (dx / d) * v; p.vel.z += (dz / d) * v; }
    } else { const w = p._wish?.(this._lastInput || {}); if (w && w.mag > 0.3) p.yaw = Math.atan2(w.x, w.z); }
    return tgt;
  }
  // imbued element (realm fonts etc.: equipment.imbue(id, element, s)) overrides the weapon's own element
  element(rec) { const im = this.eq?.imbued?.(rec.id); return im || rec.element; }
  trailColor(rec) { const im = this.eq?.imbued?.(rec.id); return (im && EL_COLOR[im]) || rec.color; }
  _swingStep(dt, input) {
    const s = this.swing, st = s.st, p = this.player, ctx = this.ctx, rec = s.rec;
    s.t += dt / (s.k || 1);
    if (s.hit && s.t >= st.active[0] && s.t <= st.active[1] + dt) {
      // W3-12: family swings go through combat.sweep with the step's shape and the folded family hit
      const arc = st.anim === 'spin' ? 360 : st.arcDeg;
      const hits = this._sweep(rec, s.shape === 'arc' && st.anim === 'spin' ? 'ring' : s.shape, { range: st.range, arcDeg: arc, height: st.height, exclude: s.hits, hit: s.hit, heavy:s.heavy, finisher:s.finisher, reflect: !!rec.reflect, width: s.shape === 'cleave' ? 1.3 : undefined });
      if (hits.length) s.hitAny = true;
    } else if (s.t >= st.active[0] && s.t <= st.active[1] + dt) {
      const yaw = p.yaw;
      const origin = _b.set(p.pos.x - Math.sin(yaw) * 0.2, p.pos.y, p.pos.z - Math.cos(yaw) * 0.2);
      const arc = st.anim === 'spin' ? 360 : st.arcDeg;
      const before = s.hits.size;
      const kindStatic = rec.tool === 'pickaxe' ? 'crush' : st.hit === 'blunt' ? 'blunt' : st.hit;
      const hit = ctx.combat?.meleeArc?.(origin, yaw, { range: st.range + 0.2 * (p.scale - 1), arcDeg: arc, height: st.height, owner: p, exclude: s.hits,
        hit: { kind: st.hit, damage: st.damage, knock: st.knock, element: this.element(rec) }, knock: st.knock, reflect: !!rec.reflect, statics: true, staticKind: kindStatic, juice: false }) || [];
      if (s.hits.size > before && hit.length) { this._struck(rec, hit, { kind: kindStatic, element: this.element(rec) }, s.hits); this._onMeleeHit(s, hit); }
    }
    if (this.buffered && s.t > st.time * 0.45 && !s.heavy) { this.swing = null; this._startSwing(rec, false); return; }
    if (s.t >= st.time) { this.swing = null; this.comboT = 0; if (this.buffered) { this.buffered = false; this._startSwing(rec, false); } }
  }
  _onMeleeHit(s, list) {
    const ctx = this.ctx, p = this.player, st = s.st, rec = s.rec;
    let actor = null, metal = false;
    for (const e of list) { if (e.isProjectile) metal = true; else if (e.isActor && !e.isProp) actor = actor || e; }
    const pos = actor ? _c.set(actor.pos.x, actor.pos.y + (actor.body?.height ?? 1) * 0.55, actor.pos.z) : _c.set(p.pos.x + Math.sin(p.yaw) * st.range * 0.7, p.pos.y + 1, p.pos.z + Math.cos(p.yaw) * st.range * 0.7);
    this._hitAt = handTime(ctx);
    if (!s.hitAny) {
      s.hitAny = true;
      ctx.combat?.hitstop?.(s.heavy ? 0.07 : 0.04);
      try { ctx.camera?.shake?.(s.heavy ? 0.28 : 0.12, s.heavy ? 200 : 110); } catch (e) {}
    }
    const resisted = actor && (actor.resist?.[st.hit] === 0 || actor.armored || actor.shielded);
    play(ctx, metal || resisted ? 'clang' : st.hit === 'blunt' ? 'kick' : rec.sfx.hit, { pos, pitch: 0.9 + Math.random() * 0.2 });
    fx(ctx, 'slashArc', pos, { size: 0.9, color: rec.color });
    fx(ctx, st.hit === 'blunt' ? 'star' : 'sparkle', pos, { count: s.heavy ? 10 : 6, color: st.hit === 'blunt' ? undefined : 0xffffff, speed: 4 });
  }

  // ---------- shield: tap = bash, hold = block (+ reflect projectiles from the front)
  _shield(dt, atk, rec) {
    if (atk.pressed && !this.swing) this._startSwing(rec, false);
    this._blockState(dt, atk, rec, true);
  }
  // hold attack (> 0.18 s, when holdBlocks) or hold aim = block; the first rec.block.parry s of a block reflect anything
  _blockState(dt, atk, rec, holdBlocks) {
    if (atk.pressed) { this.holding = true; this.holdT = 0; }
    if (this.holding) { this.holdT += dt; if (!atk.held) this.holding = false; }
    if (this._blockTapT > 0) this._blockTapT -= dt;
    const F = this._famInit();
    const block = F.guardBrokenT <= 0 && ((holdBlocks && this.holding && this.holdT > 0.18) || this.aiming || this._blockTapT > 0);
    if (block && !this.blocking) this.blockT = 0;
    if (block) this.blockT = (this.blockT || 0) + dt;
    if (block !== this.blocking) { this.blocking = block; this.player.model?.blockPose?.(block); if (block) play(this.ctx, 'clang', { pos: this.player.pos, pitch: 1.6, volume: 0.25 }); }
  }
  _blockArc() { const b = this.activeRec?.block; return Math.cos(((b?.arcDeg ?? 120) * DEG) / 2); }
  _facingDot(from) {
    const p = this.player; if (!from) return 0;
    const dx = from.x - p.pos.x, dz = from.z - p.pos.z, l = Math.hypot(dx, dz) || 1;
    return (dx * Math.sin(p.yaw) + dz * Math.cos(p.yaw)) / l;
  }
  tryBlock(proj) {
    const F = this._famInit();
    if (F.deflectT > 0 || F.answerT > 0) {
      // blades Deflect / instrument Answer: reflect anything in front during the window
      const v0 = proj.body?.vel; if (v0 && this._facingDot(_d.set(proj.pos.x - v0.x, proj.pos.y, proj.pos.z - v0.z)) > -0.2) {
        this.ctx.combat?.reflect?.(proj, this.player); if (this.activeRec && this._fx(this.activeRec).deflectHome) proj.homingOverride = 6;
        F.parryT = handTime(this.ctx); this.ctx.combat?.hitstop?.(0.08); fx(this.ctx, 'ring', proj.pos, { color: 0xffffff, size: 0.8 }); play(this.ctx, 'bell', { pos: proj.pos, pitch: 1.6 });
        this.ctx.combat?.emit?.('parry', { weapon: this.activeRec?.id ?? null, source: proj.rec?.id ?? 'shot', kind: F.deflectT > 0 ? 'deflect' : 'answer' });
        if (this.famInfo()?.archetype === 'quickblade') F.edgeNext = true;
        return true;
      }
    }
    if (!this.blocking && !(this.swing && this.swing.rec.reflect && this.swing.t < this.swing.st.active[1] + 0.05)) return false;
    const v = proj.body?.vel; if (!v) return false;
    const src = _d.set(proj.pos.x - v.x, proj.pos.y, proj.pos.z - v.z);
    if (this._facingDot(src) < Math.min(0.25, this._blockArc())) return false;
    const rec = this.activeRec;
    const parry = rec?.block?.parry > 0 && this.blockT <= rec.block.parry;
    const archParry = this.famInfo(rec)?.family === 'shields' ? (this.famInfo(rec).arch?.p?.parry ?? 0.15) + (this._fx(rec).parry || 0) : 0;
    const parry2 = parry || (archParry > 0 && this.blocking && this.blockT <= archParry);
    if (this.blocking && !parry2 && this.famInfo(rec)?.family === 'shields') this._guardChip(rec);
    if (!this.blocking || rec?.reflect || parry2 || rec?.tool === 'shield' && rec?.reflect !== false) {
      this.ctx.combat?.reflect?.(proj, this.player);
      if (parry2) { this.ctx.combat?.hitstop?.(0.12); fx(this.ctx, 'ring', proj.pos, { color: 0xffffff, size: 0.8 }); play(this.ctx, 'bell', { pos: proj.pos, pitch: 1.4 }); this._onParry(rec, proj); }
    } else {
      // plain block: absorb the shot
      play(this.ctx, 'clang', { pos: proj.pos }); fx(this.ctx, 'sparkle', proj.pos, { count: 8, color: 0xffffff });
      proj.owner = this.player; proj.fromPlayerShot = true;
      try { proj.impact ? proj.impact(null, proj.pos.clone(), null) : proj.ctx?.world?.despawn?.(proj); } catch (e) {}
    }
    this.player.model?.squash?.(0.9);
    return true;
  }
  blocksHit(opts = {}) {
    // W3-12 fusion wards: Halo Ward absorbs 3 hits (dazzles the attacker); Cauterise ignites the next attacker
    const p0 = this.player, now0 = this.ctx.time || 0, src0 = opts.from?.isActor ? opts.from : (opts.source?.isActor ? opts.source : null);
    if (p0._cbCauterise > now0 && src0) { p0._cbCauterise = 0; try { this.ctx.elements?.ignite?.(src0, 5); } catch (e) {} }
    if (p0._cbHalo > 0) { p0._cbHalo--; if (src0) { try { this.ctx.elements?.setStatus?.(src0, 'dazzled', 3); } catch (e) {} } fx(this.ctx, 'ring', _d.set(p0.pos.x, p0.pos.y + 1, p0.pos.z), { color: 0xfff2a8, size: 1.4 }); play(this.ctx, 'bell', { pos: p0.pos, pitch: 1.6 }); return true; }
    if ((p0._cbSecondChance || 0) > now0) { const hl = this.ctx.game?.hearts ?? p0.hearts ?? 3, n0 = +opts.amount || +opts.n || 1; if (hl <= Math.max(1, n0)) { p0._cbSecondChance = 0; fx(this.ctx, 'star', _d.set(p0.pos.x, p0.pos.y + 1, p0.pos.z), { count: 14, color: 0xfff2a8 }); play(this.ctx, 'bell', { pos: p0.pos, pitch: 1.2 }); try { this.ctx.game?.toast?.('Second Chance!'); } catch (e) {} return true; } }
    if ((p0._cbAutoParry || 0) > now0 && opts.from && this.activeRec && this.famInfo(this.activeRec)?.family === 'shields') { this.blocking = true; this.blockT = 0; }
    if (!this.blocking || !opts.from) return false;
    const f = opts.from.isVector3 ? opts.from : opts.from.pos ?? (Array.isArray(opts.from) ? _d.set(opts.from[0], opts.from[1], opts.from[2]) : null);
    if (!f || this._facingDot(f) < Math.min(0.3, this._blockArc())) return false;
    const p = this.player, rec = this.activeRec;
    if (rec && this.famInfo(rec)?.family === 'shields') {
      const win = (this.famInfo(rec).arch?.p?.parry ?? 0.15) + (this._fx(rec).parry || 0) + (this.ctx.stylePerks?.().window ?? 0);
      if (this.blockT <= win || (p._cbAutoParry || 0) > (this.ctx.time || 0)) { this.ctx.combat?.hitstop?.(0.12); play(this.ctx, 'bell', { pos: p.pos, pitch: 1.4 }); this._onParry(rec, opts.from); const src = opts.from?.isActor ? opts.from : (opts.source?.isActor ? opts.source : null); if (src) { const d = src._cbDef; if (d) { d.poise = 0; d.stunT = 1.5; } if ('stopT' in src) src.stopT = Math.max(src.stopT || 0, 1.5); src._cbTele?.cancel?.(); } return true; }
      this._guardChip(rec);
    }
    p.vel.x -= Math.sin(p.yaw) * 5; p.vel.z -= Math.cos(p.yaw) * 5;
    play(this.ctx, 'clang', { pos: p.pos }); fx(this.ctx, 'sparkle', _d.set(p.pos.x + Math.sin(p.yaw) * 0.6, p.pos.y + 1, p.pos.z + Math.cos(p.yaw) * 0.6), { count: 8, color: 0xffffff });
    try { this.ctx.camera?.shake?.(0.1, 100); } catch (e) {}
    return true;
  }

  // ---------- ranged
  _aimInfo(rec) {
    const p = this.player, ctx = this.ctx;
    if (this.aiming) return ctx.combat?.aimRay?.() ?? null;
    const origin = _a.set(p.pos.x, p.pos.y + 1.0 * (p.scale || 1), p.pos.z);
    const tgt = ctx.combat?.autoAim?.(origin, p.yaw, { deg: rec?.aimAssist ?? 35, range: 25 });
    if (tgt) {
      const point = bodyPoint(ctx,tgt,(tgt.body?.height ?? 1)*.5,new THREE.Vector3());
      return { origin: origin.clone(), dir: point.clone().sub(origin).normalize(), point, entity: tgt, auto: true };
    }
    const dir = new THREE.Vector3(Math.sin(p.yaw), 0, Math.cos(p.yaw));
    return { origin: origin.clone(), dir, point: origin.clone().addScaledVector(dir, 30), entity: null, auto: false };
  }
  _muzzle(out) {
    const p=this.player;
    if (p.model?.heldTipWorld?.(out)) return modelPoint(this.ctx,p,out);
    return fromBody(this.ctx,p,out.set(Math.sin(p.yaw)*.6,1,Math.cos(p.yaw)*.6)).add(p.pos);
  }
  _hand(out) {
    const hand=this.player.model?.sockets?.handR;
    return hand ? modelPoint(this.ctx,this.player,hand.getWorldPosition(out)) : this._muzzle(out);
  }
  _ranged(dt, atk, rec) {
    const p = this.player, ctx = this.ctx, eq = this.eq, info = this.famInfo(rec), fam = info?.family, A = info?.arch?.p || {}, F = this._famInit(), fx2 = this._fx(rec);
    // bows draw even without a charge on the record (archetype draw time); lobbers / trappers fire on release (hold = cook / long throw)
    const chargeT = rec.charge > 0 ? rec.charge * (fam === 'bows' ? (fx2.drawMul ?? 1) : 1) : fam === 'bows' ? (A.draw ?? 0.8) * (fx2.drawMul ?? 1) : 0;
    if (chargeT > 0) {
      if (atk.pressed && this.cd <= 0 && this.reloadT <= 0) { this.holding = true; this.holdT = 0; p.model?.drawPose?.(true); play(ctx, 'bow', { pos: p.pos, pitch: 0.7, volume: 0.4 }); if (!p.grounded && fam === 'bows') F.slowFallT = 0.6; }
      if (this.holding) {
        this.holdT += dt; const was = this.charge; this.charge = Math.min(1, this.holdT / (chargeT * (ctx.stylePerks?.().chargeMul ?? 1)));
        if (was < 1 && this.charge >= 1) ctx.combat?.emit?.('chargeFull', { weapon: rec.id });
        if (!atk.held || atk.released) { this.holding = false; p.model?.drawPose?.(false); const full = this.charge >= 1; this._fire(rec, 0.5 + this.charge, full ? rec.chargeProjectile : null, { charge: full ? 3 : this.charge > 0.5 ? 2 : 1 }); if (full) { fx(ctx, 'ring', this._muzzle(_e), { color: rec.color, size: 0.8 }); try { ctx.camera?.shake?.(0.12, 90); } catch (e) {} } this.charge = 0; }
      }
      return;
    }
    if ((fam === 'lobbers' || fam === 'trappers') && !rec.auto) {
      if (atk.pressed && this.cd <= 0 && this.reloadT <= 0) { this.holding = true; this.holdT = 0; }
      if (this.holding) {
        this.holdT += dt; const cook = fam === 'lobbers' ? 1.2 * (fx2.cookMul ?? 1) : 0.6; this.charge = Math.min(1, Math.max(0, this.holdT - 0.12) / cook);
        if (!atk.held || atk.released) { this.holding = false; const k = this.charge; this.charge = 0; this._fire(rec, fam === 'lobbers' ? 1 - 0.35 * k : 1 + 0.6 * k, null, { cook: fam === 'lobbers' ? k : 0, long: fam === 'trappers' && k > 0.5 }); }
      }
      return;
    }
    if (fam === 'staves' && atk.held && this.holdT > 0.4 && (ctx.spells?.mana ?? 0) > 1) { this._channel(dt, rec, info); }
    if (atk.pressed) { this.holding = true; this.holdT = 0; } if (this.holding) { this.holdT += dt; if (!atk.held) { this.holding = false;
      // blaster overcharge: held >= 0.8 s then released dumps the rest of the clip into one shot
      if (fam === 'blasters' && !rec.auto && this.holdT >= 0.8) this._overcharge(rec, info);
      if (fam === 'returners' && this.holdT >= 0.35 && F.painted.length) this._fire(rec, 1, null, { path: F.painted.splice(0) });
    } }
    if (fam === 'returners' && this.holding && this.holdT >= 0.35) { if (((this.holdT * 4) | 0) !== (((this.holdT - dt) * 4) | 0)) { const t = ctx.combat?.softTarget?.() || this._aimInfo(rec)?.entity; if (t && !F.painted.includes(t) && F.painted.length < 4 + (fx2.paint || 0)) { F.painted.push(t); fx(ctx, 'sparkle', t.pos.clone().setY(t.pos.y + 1.4), { count: 6, color: rec.color }); play(ctx, 'ui', { pitch: 1.3 + F.painted.length * 0.15 }); } } return; }
    if (fam === 'streams' && atk.held && !p.grounded && F.tank > 0) { p.vel.y = Math.max(p.vel.y, 1.2); F.tank -= dt * (fx2.hoverCost ?? 1) * 0.6; }
    if (fam === 'streams' && atk.held && this.holdT >= 2 && !F.burstDone) { F.burstDone = true; this._sweep(rec, 'cleave', { range: 5, width: 1.6, base: { kind: info.arch?.p?.el === 'fire' ? 'fire' : 'water', element: info.arch?.p?.el ?? 'water', damage: 1.5, knock: 14 * (info.arch?.p?.push ?? 1), launch: fx2.burstKnock ? 5 : 0 } }); fx(ctx, 'splash', this._muzzle(_e).clone(), { count: 20, speed: 8 }); play(ctx, 'splash', { pos: p.pos, pitch: 0.7 }); }
    if (!atk.held) F.burstDone = false;
    const want = atk.pressed || (rec.auto && atk.held);
    if (!want) { this.idleFireT += dt; if (rec.clip > 0 && this.idleFireT > 1.6 && this.reloadT <= 0 && eq.canReload(rec.id)) this._startReload(rec); return; }
    this._fire(rec, 1);
  }
  _startReload(rec) {
    if (this.reloadT > 0 || !this.eq.canReload(rec.id)) return false;
    this.reloadT = rec.reload;
    play(this.ctx, rec.sfx.reload, { pos: this.player.pos, pitch: 0.8 });
    this.player.model?.reloadAnim?.(rec.reload);
    emitSafe(this.ctx, 'ammo', { id: rec.id, ammo: this.eq.ammo(rec.id), clip: this.eq.clip(rec.id), clipSize: rec.clip, reloading: true, reload: rec.reload });
    return true;
  }
  _fire(rec, power, projOverride = null, fo = {}) {
    const p = this.player, ctx = this.ctx, eq = this.eq;
    if (this.cd > 0 || this.reloadT > 0) return;
    if (!this._famCanFire(rec)) return;
    this.idleFireT = 0;
    if (rec.maxActive > 0) {
      this._shotEnts = this._shotEnts.filter((e) => e && e.alive !== false);
      if (this._shotEnts.length >= rec.maxActive) return;
    }
    if (!eq.useAmmo(rec.id)) {
      if (rec.clip > 0 && this._startReload(rec)) return;
      play(ctx, rec.sfx.empty, { pos: p.pos }); this.cd = 0.35; return;
    }
    this.cd = 1 / Math.max(0.5, rec.fireRate); const struck = this._useOnHit(rec); // one for all its pellets
    const fp=ctx.firstPerson?.active?ctx.firstPerson:null;
    const aim = fp?null:this._aimInfo(rec);
    const from = fp?new THREE.Vector3():this._muzzle(_b).clone();
    const projId = (projOverride && getProjectile(projOverride)) ? projOverride : rec.projectile;
    const prj = projId ? getProjectile(projId) : null;
    const nz = this.famInfo(rec)?.family === 'streams' ? (this._famInit().nozzle ? 1.3 : 0.85) : 1;
    power *= nz;
    const sp = (prj?.speed ?? 20) * (rec.speedMul ?? 1) * power;
    // direction: from the muzzle to the aim point (crosshair while aiming, assisted target otherwise), exact ballistic arc
    // for gravity projectiles (aim.js); plain facing (+ a small lob for arcing shots) when there is nothing to aim at
    const dir = _c;
    const svc = getAim(ctx);
    if(fp){sightLine(p,from,dir,fp);fp.shotAt=handTime(ctx)}
    else if (aim?.point && (this.aiming || aim.entity) && svc) { svc.shotDir(from, aim.point, sp, prj?.gravity || 0, dir); }
    else { dir.set(Math.sin(p.yaw), 0, Math.cos(p.yaw)); if (prj?.gravity > 0) { dir.y += 0.08; dir.normalize(); } }
    if (dir.lengthSq() < 1e-6) dir.set(Math.sin(p.yaw), 0, Math.cos(p.yaw));
    dir.normalize();
    if (!this.aiming || p.grounded) p.yaw = Math.atan2(dir.x, dir.z);
    for (let i = 0; i < rec.pellets; i++) {
      const d = _d.copy(dir);
      const spread = (fp&&this.aiming ? .44 : 1)*rec.spread + (this.famInfo(rec)?.family === 'streams' && !this._famInit().nozzle ? 16 : 0);
      if (spread > 0) {
        const sx = (Math.random() - 0.5) * spread * DEG, sy = (Math.random() - 0.5) * spread * DEG * 0.6;
        const yaw = Math.atan2(d.x, d.z) + sx, pitch = Math.asin(Math.max(-1, Math.min(1, d.y))) + sy;
        d.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
      }
      const inf = this.famInfo(rec), tierMul = inf?.combat ? tierOf(eq.tierOf?.(rec.id)).dmg : 1;
      const dm = (power / nz > 1.45 ? rec.chargeDamageMul : power / nz > 1.2 ? 1.5 : power / nz < 0.8 && !fo.cook ? 0.5 : 1) * tierMul;
      const e = ctx.combat?.fire?.(projId, { from, dir: d, owner: p, aimed: true, speedMul: (rec.speedMul ?? 1) * power, damageMul: dm*(ctx.level?.ext?.balance?.shot??1), hit: inf?.combat ? this._famHitExtra(rec) : undefined }); if (e) e.struck = struck;
      if (e && inf?.combat) {
        this._decorateShot(rec, e, { charge: fo.charge >= 3 });
        if (fo.charge >= 3 && inf.family === 'bows') { e.pierceLeft = (e.pierceLeft || 0) + 2; e._cbPin = 2; }
        if (fo.cook > 0) e._cbBlast = 1 + fo.cook;
        if (fo.path) e._cbPath = fo.path.slice();
        if (inf.family === 'returners' || rec.maxActive > 0) this._shotEnts.push(e);
      } else if (e && rec.maxActive > 0) this._shotEnts.push(e);
    }
    this._famConsume(rec);
    if (this.famInfo(rec)?.combat) ctx.combat?.emit?.('weaponShot', { weapon: rec.id, proj: projId, charge: fo.charge || 0, family: this.famInfo(rec).family });
    // juice
    play(ctx, rec.sfx.fire, { pos: from, pitch: 0.95 + Math.random() * 0.1 });
    fx(ctx, 'muzzle', from, { count: 4, size: 0.45, color: rec.color, speed: 2 });
    try { ctx.camera?.shake?.(Math.min(0.25, 0.04 + rec.recoil * 0.02), 70); } catch (e) {}
    if (rec.recoil > 0) {
      p.vel.x -= dir.x * rec.recoil; p.vel.z -= dir.z * rec.recoil;
      if (!p.grounded && dir.y < -0.3) p.vel.y = Math.max(p.vel.y, rec.recoil * 0.8);
    }
    this._shotAt = handTime(ctx);
    p.model?.recoilAnim?.(rec.kind === 'ranged' && rec.maxActive > 0 ? 'throw' : 'shot');
    if (rec.clip > 0 && eq.clip(rec.id) <= 0) this._startReload(rec);
  }

  // ---------- lasso. The anchored grapple moves Lad. This loop reels a
  // movable body through normal collision instead and cannot tow the hero.
  _lassoEligible(e) {
    if (!e?.body?.vel || !e.pos || e === this.player || e.dead || e.dying || e.alive === false ||
        e.heavy || e.isBoss || e.isBossy || e.inactive || e.friendly || e.isPal || e.isProjectile || e.carriedBy ||
        e.noPhysics || e.behavior?.kinematic || e._goneT > 0 || e.object3D?.visible === false) return false;
    if (e.isProp) return e.carryable && e.mass <= 4 && !e.rec?.fuse;
    return e.isEnemy && e.body.radius <= 0.95 && e.body.height <= 2.6;
  }
  _lassoBlocked(from, to, anchor = null) {
    const dir = _e.copy(to).sub(from), d = dir.length();
    if (d < 0.16) return false;
    return !!this.ctx.world?.raycast?.(from, dir.normalize(), d - 0.1, MASK.SOLID, anchor ? {ignore:anchor} : {});
  }
  _castLasso(rec) {
    const p = this.player, ctx = this.ctx, from = p.pos.clone();
    from.y += (p.height || 1.6) * 0.6;
    const aim = this.aiming && ctx.combat?.aimRay?.();
    const dir = aim?.point ? aim.point.clone().sub(from).normalize() : new THREE.Vector3(Math.sin(p.yaw), 0, Math.cos(p.yaw));
    const range = rec.range, point = from.clone().addScaledVector(dir, range);
    let target = null, best = Infinity;
    for (const e of ctx.world?.entitiesInRadius?.(p.pos, range + 1, x => x.def?.lassoAnchor || this._lassoEligible(x)) || []) {
      const post = e.def?.lassoAnchor;
      const center = e.pos.clone(); center.y += post ? 0.8 * (e.part?.scale?.[1] || 1) : e.body.height * 0.5;
      const offset = center.clone().sub(from), dist = offset.length(), along = offset.dot(dir);
      const lateral = Math.sqrt(Math.max(0, dist*dist-along*along));
      if (dist > range || along <= 0 || (aim?.entity !== e && lateral > (post ? 0.32 : e.body.radius) + 0.55 + along * (aim ? 0.06 : 0.24))) continue;
      const score = aim?.entity === e ? -1 : lateral + dist * 0.18;
      if (score >= best || this._lassoBlocked(from, center, post ? e : null)) continue;
      best = score; point.copy(center); target = e;
    }
    if (!target) {
      const hit = ctx.world?.raycast?.(from,dir,range,MASK.SOLID);
      if (hit?.point) point.copy(hit.point);
    }
    this.lasso = { target, point, time: 0, flight: 0.12 + from.distanceTo(point)/52, range, reel: 0 };
    this.cd = 0.45;
    p.model?.throwAnim?.();
    play(ctx,'whoosh',{pos:from,pitch:0.93});
  }
  _endLasso() {
    // Dropping the rope should never leave a full-speed projectile headed
    // at Lad, especially after a swap, a respawn or an occluded cast.
    const l = this.lasso, target = l?.target;
    if (l?.reel && target?.body?.vel && !target.dead && !target.carriedBy) {
      target.body.vel.x = 0; target.body.vel.z = 0;
    }
    this.lasso = null;
    if (this._lassoRig) this._lassoRig.root.visible = false;
  }
  _lassoStep(dt) {
    const l = this.lasso, p = this.player, ctx = this.ctx;
    if (!l) return;
    l.time += dt;
    const e = l.target;
    if (e?.def?.lassoAnchor) {
      if (e.inactive || e.alive === false || this._lassoBlocked(_a.copy(p.pos).setY(p.pos.y+0.95), l.point, e)) return this._endLasso();
      if (l.time >= l.flight) {
        this._endLasso();
        this._startPull(l.point,null,e);
      }
      return;
    }
    if (e) {
      if (!this._lassoEligible(e) || e.pos.distanceTo(p.pos) > l.range + 1) return this._endLasso();
      l.point.copy(e.pos); l.point.y += e.body.height * 0.5;
      if (this._lassoBlocked(_a.copy(p.pos).setY(p.pos.y + (p.height || 1.6)*0.6), l.point)) return this._endLasso();
    }
    if (l.time < l.flight) return;
    if (!e) {
      if (l.time > l.flight + 0.22) this._endLasso();
      return;
    }
    if (!l.reel) {
      play(ctx,'clang',{pos:e.pos,pitch:1.7,volume:0.4});
      fx(ctx,'ring',l.point,{color:0xffd275,size:0.85});
      e.wake?.(); e._cbTele?.cancel?.();
    }
    l.reel += dt;
    const dx = p.pos.x-e.pos.x, dz = p.pos.z-e.pos.z, d = Math.hypot(dx,dz);
    const gap = (p.radius || 0.4) + e.body.radius + (e.isProp ? 0.29 : 0.83);
    const v = e.body.vel;
    if (e.isEnemy) e.knockT = Math.max(e.knockT || 0, 0.7);
    if (d <= gap + 0.12 || l.reel > 1.3) {
      v.x = v.z = 0;
      if (e.isProp && d <= gap + 0.12 && Math.abs(e.pos.y-p.pos.y) < 1.3) this.carry.pickUp(e);
      else if (e.isEnemy) fx(ctx,'star',l.point,{count:4});
      this._endLasso();
      return;
    }
    const speed = Math.min(20, 8+l.reel*75, (d-gap)*14+1.2);
    v.x = dx/d*speed; v.z = dz/d*speed;
    if (e.isProp) {
      e.lastTouch = 'player';
      v.y = Math.max(-7,Math.min(7,(p.pos.y + 0.65 - e.pos.y)*9));
    }
  }
  _drawLasso(l) {
    const scene = this.ctx.root || this.ctx.scene;
    if (!scene) return;
    if (!this._lassoRig) {
      const root = new THREE.Group(); root.name = 'lassoCast';
      const mat = new THREE.MeshStandardMaterial({color:0xeab46b, roughness:0.86});
      const loop = new THREE.Mesh(new THREE.TorusGeometry(1,0.048,7,36),mat);
      loop.rotation.x = Math.PI/2; root.add(loop);
      const geo = new THREE.CylinderGeometry(0.026,0.026,1,6);
      const links = Array.from({length:12},()=>{const mesh = new THREE.Mesh(geo,mat);root.add(mesh);return mesh;});
      const knot = new THREE.Mesh(new THREE.SphereGeometry(0.071,8,6),mat); root.add(knot);
      scene.add(root);
      this._lassoRig={root,loop,knot,links,mat,geo};
    }
    const {root,loop,knot,links} = this._lassoRig; root.visible=true;
    const from = this._hand(_a);
    const t = l.reel ? 1 : Math.min(1,l.time/l.flight,1-Math.max(0,l.time-l.flight)/0.22);
    const arc = 4*t*(1-t);
    loop.position.copy(from).lerp(l.point,t); loop.position.y += arc * 0.9;
    // Tilt the loop toward the viewer during the cast, then flatten it
    // around the catch. Project the knot onto the same plane as the loop.
    const normal = _d.copy(from).sub(loop.position); normal.y = 0;
    normal.normalize().multiplyScalar(0.85 * arc); normal.y = 1; normal.normalize();
    loop.quaternion.setFromUnitVectors(_e.set(0,0,1),normal);
    const radius = l.reel ? (l.target.body.radius+0.08) : 0.18 + t*0.6 + arc*0.26;
    loop.scale.set(radius,radius,Math.max(radius,0.65));
    const near = _b.copy(from).sub(loop.position).projectOnPlane(normal);
    if (near.lengthSq() < 1e-8) near.set(1,0,0).projectOnPlane(normal);
    knot.position.copy(loop.position).addScaledVector(near.normalize(),radius);
    const last = _c.copy(from);
    for (let i=0;i<links.length;i++) {
      const u=(i+1)/links.length, next=_d.copy(from).lerp(knot.position,u);
      next.y -= (l.reel ? 0.08 : 0.33)*4*u*(1-u);
      const m=links[i]; m.position.copy(last).lerp(next,0.5);
      m.scale.y=last.distanceTo(next)+0.012;
      m.quaternion.setFromUnitVectors(_UP,_e.copy(next).sub(last).normalize());
      last.copy(next);
    }
  }

  // ---------- grapple
  _fireGrapple(rec) {
    const p = this.player, ctx = this.ctx;
    this.cd = 0.3;
    const from = this._hand(_b).clone();
    let point = null, entity = null, normal = null;
    if (this.aiming) {
      const r = ctx.combat?.aimRay?.();
      if (r && r.dist <= rec.range + 6) { point = r.point.clone(); entity = r.entity; normal = r.normal; }
    } else {
      const tgt = ctx.combat?.autoAim?.(from, p.yaw, { deg: 25, range: rec.range * 0.8 });
      if (tgt) { entity = tgt; point = tgt.pos.clone().setY(tgt.pos.y + (tgt.body?.height ?? 1) * 0.5); }
      else {
        // sweep a few upward angles in front: grab the first wall / ledge we can see
        for (const up of [0.35, 0.15, 0.6, 0]) {
          _d.set(Math.sin(p.yaw) * Math.cos(up), Math.sin(up), Math.cos(p.yaw) * Math.cos(up));
          let h = null; try { h = ctx.world?.raycast?.(from, _d, rec.range, MASK.SOLID); } catch (e) { h = null; }
          if (h) { point = h.point.clone(); normal = h.normal; break; }
        }
      }
    }
    play(ctx, 'whoosh', { pos: from, pitch: 1.5 }); this._shotAt = handTime(ctx);
    p.model?.recoilAnim?.('shot');
    if (!point) { this._ropeFx(from, _d.set(Math.sin(p.yaw), 0.25, Math.cos(p.yaw)).normalize().multiplyScalar(rec.range * 0.6).add(from), 0.25); play(ctx, 'empty', { pos: from }); return; }
    if (entity && !entity.isProp && entity.body?.vel) {
      // yank the enemy toward us
      _d.set(p.pos.x - entity.pos.x, 0, p.pos.z - entity.pos.z); const l = _d.length() || 1;
      entity.body.vel.set((_d.x / l) * 14, 7, (_d.z / l) * 14); entity.body.grounded = false;
      try { entity.onHit?.({ kind: 'blunt', damage: 0, from: p, dir: _d.clone().negate().normalize(), pos: point.clone(), grapple: true }, ctx); } catch (e) {} this._struck(rec, [entity], { kind: 'blunt' });
      this._ropeFx(from, point, 0.3); play(ctx, 'kick', { pos: point }); return;
    }
    if (entity?.isProp) { entity.impulse?.(_d.set(p.pos.x - entity.pos.x, 4, p.pos.z - entity.pos.z).normalize().multiplyScalar(14 * Math.max(1, entity.mass)), 'player'); this._ropeFx(from, point, 0.3); return; }
    this._startPull(point,normal);
  }
  _startPull(point,normal,anchor=null) {
    const p=this.player, ctx=this.ctx;
    this.grapple = { point, anchor, normal: normal ? new THREE.Vector3(normal.x, normal.y, normal.z) : null, t: 0, last: p.pos.clone(), stuckT: 0, speed: 24 };
    if (p.mounted) p.dismount?.(true);
    p.grounded = false; p.body.grounded = false; p.coyoteT = 1; p.diveUsed = false;
    p.setState?.('launched'); p.controlLock = 0.06;
    play(ctx, 'clang', { pos: point, pitch: 1.5, volume: 0.6 }); fx(ctx, 'sparkle', point, { count: 6 });
  }
  _grappleStep(dt, input) {
    const g = this.grapple, p = this.player;
    g.t += dt;
    const dx = g.point.x - p.pos.x, dy = g.point.y - (p.pos.y + 0.9), dz = g.point.z - p.pos.z, d = Math.hypot(dx, dy, dz);
    if (input.jump?.pressed) { this._endGrapple(true, true); return; }
    const moved = p.pos.distanceTo(g.last); g.last.copy(p.pos);
    if (g.t > 0.12 && moved < g.speed * dt * 0.2) g.stuckT += dt; else g.stuckT = 0;
    if (d < 1.1 || g.t > 1.8 || g.stuckT > 0.08 || p.dead || p.state === 'swim') { this._endGrapple(true); return; }
    const sp = Math.min(g.speed, 8 + g.t * 60);
    p.vel.set((dx / d) * sp, (dy / d) * sp, (dz / d) * sp);
    if (p.state !== 'launched') p.setState?.('launched');
    p.controlLock = Math.max(p.controlLock, 0.05);
    p.yaw = Math.atan2(dx, dz);
  }
  _endGrapple(hop, fling = false) {
    const g = this.grapple; if (!g) return;
    this.grapple = null;
    const p = this.player;
    if (!hop) return;
    if (fling) { p.vel.y = Math.max(p.vel.y, 12); p.vel.x *= 1.1; p.vel.z *= 1.1; p.bufferT = 0; play(this.ctx, 'jump2', { pos: p.pos, pitch: 1.2 }); }
    else {
      // arrive: hop up (mantle onto ledges) with a nudge toward the wall
      const n = g.normal; p.vel.x *= 0.25; p.vel.z *= 0.25; p.vel.y = Math.max(p.vel.y * 0.3, 10);
      if (n && Math.abs(n.y) < 0.6) { p.vel.x -= n.x * 3; p.vel.z -= n.z * 3; }
    }
    p.controlLock = 0; p.setState?.('jump'); p.jumpCutDone = true;
    p.model?.squash?.(1.2);
  }
  _ropeFx(from, to, life) { this._ropeFlash = { from: from.clone(), to: to.clone(), t: life }; }

  // ---------- jetpack (back)
  _jetpack(dt, input, rec) {
    const p = this.player;
    const can = !p.grounded && p.state !== 'swim' && !p.mounted && !this.grapple && p.state !== 'pound' && p.state !== 'hurt';
    if (can && input.jump?.held && this.airT > 0.18 && this.fuel > 0) {
      const t = p._t || {}; const g = (p.vel.y > 0 ? t.gravityUp ?? 38 : t.gravityDown ?? 62) * (p.ctx?.gravityScale ?? 1);
      p.vel.y = Math.min(p.vel.y + (g + rec.thrust * 0.4) * dt, 10);
      if (p.vel.y < -2) p.vel.y += 30 * dt;
      this.fuel = Math.max(0, this.fuel - dt / rec.fuel);
      this.jetOn = true;
      if (p.state === 'jump' || p.state === 'jump2') p.jumpCutDone = true;
      this._thrustFxT -= dt;
      if (this._thrustFxT <= 0) {
        this._thrustFxT = 0.035;
        const bx = p.pos.x - Math.sin(p.yaw) * 0.42, bz = p.pos.z - Math.cos(p.yaw) * 0.42;
        fx(this.ctx, 'fire', _e.set(bx, p.pos.y + 0.55, bz), { count: 2, speed: 1.5, size: 0.35 });
        if (Math.random() < 0.35) fx(this.ctx, 'smoke', _e.set(bx, p.pos.y + 0.3, bz), { count: 1, size: 0.4 });
        if (Math.random() < 0.18) play(this.ctx, 'thrust', { pos: p.pos, volume: 0.35, pitch: 0.9 + Math.random() * 0.2 });
      }
    }
    this._fuelEmitT -= dt;
    if (this._fuelEmitT <= 0 && (this.jetOn || this.fuel < this.fuelMax)) { this._fuelEmitT = 0.1; emitSafe(this.ctx, 'ammo', { id: rec.id, ammo: Math.round(this.fuel * 100), clip: Math.round(this.fuel * 100), clipSize: 100, fuel: this.fuel }); }
  }

  // ---------- per render frame: rope visual
  _timingCue(){
    const p=this.player,m=p.model,ctx=this.ctx,rec=this.activeRec,S=ctx.spells;
    if(this._motion)this._motion.group.visible=false;
    if(!m||!this._canUseGear()||this.carry.item)return;
    if(m.held?.stockDraw && !m.held.live) drawString(m.held,this.charge);
    const root=ctx.root||ctx.scene;
    if(!root)return;
    let tip=m.tipNode,q=this.charge,color=rec?.color,ready=q>=1;
    if(S?.charge>0){
      q=S.charge;tip=m.sockets?.handL;color=S.SCHOOLS?.[S.meta?.(S.current?.id)?.school]?.color;
      ready=q>.92&&S.mana>=S.costOf(S.selected,{overcast:true});
    }else if(!rec||m.held?.visible===false)return;
    else if(this.blocking&&this.blockT<(rec.block?.parry||.15)){
      q=1;ready=true;
    }else if(this.swing?.edgeTime!=null && this.swing.t>=this.swing.edgeTime){q=1;ready=true;color=0xfff3ab;}
    else if(!q&&this._cueFam==='instruments'){
      const b=this._beat();q=1-2*b.off/b.per;ready=b.off<=.09+(this._fx(rec).beatWin||0);
    }else if(!q&&S?.imbued?.weapon===rec.id){q=.45+.2*Math.sin(ctx.time*6);color=S.SCHOOLS?.[S.imbued.school]?.color;}
    else if(!q)return;
    if(!tip?.parent)return;
    if(this._cueFam==='bats'&&ready){
      const full=rec.heavy?rec.heavy.charge*(ctx.stylePerks?.().chargeMul??1):1;
      ready=(this._useHold?this._useHoldT:this.holdT)<=full+.12+(this._fx(rec).sweet||0);
    }
    if(ready)color=0xfff6bf;
    if(!this._motion)this._motion=new WeaponMotion(root);
    this._motion.update(ctx,tip,Math.max(0,Math.min(1,q)),color,ready);
  }
  // the moving parts of a remade weapon (gfx/weaponModels.js), and what Lad's stance needs to know (play/player/weaponStance.js)
  _live(dt) {
    const m = this.player.model, w = m?.held, L = this._liveS ||= { charge: 0, shot: 9, hold: 0, hit: 9, hook: null, aim: false, grapple: false, up: 0 }; if (!m) return; m.weaponLive = L;
    const t = handTime(this.ctx), since = (at) => (at == null || t < at ? 9 : Math.min(9, t - at));
    L.charge = this.charge || 0; L.shot = since(this._shotAt); L.hit = since(this._hitAt); L.hold = this.holding ? this.holdT : 0; L.aim = this.aiming; L.grapple = false; L.hook = null; L.out = !!this.activeRec?.isOut?.(this);
    const spare = this._thrownSpare;
    if (spare) spare.obj.visible = !spare.rec.isOut(this);
    if (!w?.live) return;
    if (this.activeRec?.tool === 'grapple') {
      const g = this.grapple, to = g ? g.point : this._ropeFlash?.to, p = this.player, H = this._hook ||= { k: 0, at: new THREE.Vector3() }; L.grapple = !!g;
      if (to) { H.at.copy(to); H.k = Math.min(1, H.k + dt / 0.07); } else H.k = Math.max(0, H.k - dt / 0.16); // out in a few frames, then the reel brings it home
      if (H.k > 0) { L.hook = this._hookIn(w); const y = H.at.y - (p.pos.y + 0.8); L.up = Math.atan2(y, Math.hypot(H.at.x - p.pos.x, H.at.z - p.pos.z)); }
    }
    w.live(L);
  }
  _hookIn(w) { const H = this._hook; w.updateWorldMatrix(true, false); return w.worldToLocal((H.v ||= new THREE.Vector3()).copy(H.at)).lerp(HOOK_HOME, 1 - H.k); } // where the hook is, in the space of the weapon it is drawn with
  // the same weapon as first person draws it (play/firstPerson.js): the hook is measured from there
  liveOn(w) { const L = this._liveS; if (!L || !w.live) return; const was = L.hook; if (was) L.hook = this._hookIn(w); w.live(L); L.hook = was; }
  frame(dt) {
    this._timingCue(); this._live(dt);
    if (this.lasso) this._drawLasso(this.lasso);
    const g = this.grapple, fl = this._ropeFlash;
    let from = null, to = null;
    if (g) { to = g.point; }
    else if (fl) { fl.t -= dt; if (fl.t <= 0) this._ropeFlash = null; else { to = fl.to; } }
    if (!to || this.player.model?.held?.live) { if (this.rope) this.rope.visible = false; return; } // the remade hook flies on its own rope
    from = this._hand(_a);
    const rope = this._ropeMesh(); if (!rope) return;
    rope.visible = true;
    const len = from.distanceTo(to);
    rope.position.copy(from).lerp(to, 0.5);
    rope.scale.set(1, Math.max(0.01, len), 1);
    rope.quaternion.setFromUnitVectors(_UP, _d.copy(to).sub(from).normalize());
  }
  _ropeMesh() {
    if (this.rope) return this.rope;
    const root = this.ctx.root || this.ctx.scene; if (!root) return null;
    const geo = new THREE.CylinderGeometry(0.035, 0.035, 1, 6); geo.userData.shared = false;
    const m = new THREE.Mesh(geo, this.ctx.kit?.mat ? this.ctx.kit.mat(0x6b4a2b) : new THREE.MeshBasicMaterial({ color: 0x6b4a2b }));
    m.castShadow = false; m.name = 'grappleRope'; m.visible = false;
    root.add(m); this.rope = m; return m;
  }

  hud() {
    const eq = this.eq, a = eq?.active, inf = this.activeRec ? this.famInfo(this.activeRec) : null;
    return { family: inf?.family ?? null, archetype: inf?.archetype ?? null, traits: a ? eq.traitsOf?.(a) ?? [] : [], tier: a ? eq.tierOf?.(a) ?? 'stock' : null,
      active: a, label: this.activeRec?.label ?? null, ammo: a ? eq.ammo(a) : null, clip: a ? eq.clip(a) : null, clipSize: this.activeRec?.clip ?? 0,
      reloading: this.reloadT > 0, back: eq?.back ?? null, fuel: this.fuel, charge: this.charge, aiming: this.aiming, blocking: this.blocking,
      carrying: this.carry.item ? (this.carry.item.rec?.label ?? 'prop') : null, list: eq ? [...eq.list] : [] };
  }
  dispose() {
    this._motion?.dispose();this._motion=null;
    for (const [, m] of this._meshes) { m.obj.parent?.remove(m.obj); disposeObj(m.obj); }
    this._meshes.clear();
    this._endLasso();
    if (this._lassoRig) {
      const {root,loop,knot,geo,mat}=this._lassoRig;
      root.parent?.remove(root); loop.geometry.dispose(); knot.geometry.dispose(); geo.dispose(); mat.dispose();
      this._lassoRig=null;
    }
    if (this.rope) { this.rope.parent?.remove(this.rope); this.rope.geometry.dispose(); this.rope = null; }
    this._setAim(false);
  }
}
const _UP = new THREE.Vector3(0, 1, 0), HOOK_HOME = new THREE.Vector3(0, 0.235, 0.33);
function disposeObj(o) { o.traverse((c) => { if (c.isMesh && c.geometry && !c.geometry.userData?.shared) c.geometry.dispose(); }); }

// =====================================================================================================================
// W3-12 FamilyVerbs (docs/design/mech_combat.md B0.1, B1, B2): what your hands do with each of the 16 weapon families.
// Inputs (both control schemes, through the existing actions): Attack tap / hold-release, Special = a quick TAP of Aim
// (press + release within 0.22 s; melee weapons without a spell deck: the press itself), air verb = Attack while airborne
// (once per jump, Featherstep twice), dash verb = Attack within 0.35 s of a dive / roll / long jump / slide or at a sprint,
// swap strike = Swap within 0.5 s of landing a hit (the incoming weapon performs its entry move).
// Resources per family (quiver, tank, shells, heat, guard pips, flurry, groove ...) are mirrored to the HUD ammo pips through
// the 'ammo' event when the weapon has no ammo of its own. Tiers / rank perks / traits / fabled rules: see weapons.js.
// =====================================================================================================================
const FAM_DASH_STATES = new Set(['dive', 'rollout', 'longjump', 'roll', 'crouchslide', 'slide', 'slopeslide']);
const TRAIT_EL = { chilling: 'ice', kindling: 'fire', soaking: 'water', jolting: 'shock', lantern: 'light' };
export const FamilyVerbs = {
  _famInit() {
    if (this._fam) return this._fam;
    this._fam = { airUses: 0, dashT: 0, aimDownT: 0, aimWasHeld: false, later: [], deflectT: 0, critNext: false, edgeNext: false, flurry: 0, flurryT: 0,
      momentum: 0, momT: 0, guardPips: 3, guardT: 0, guardBrokenT: 0, quiver: 12, quiverT: 0, tank: 4, tankRestT: 0, shells: 6, shellT: 0, heat: 0, overheatT: 0,
      devices: [], stickies: [], sticky: false, arrow: 0, nozzle: 0, groove: 0, heatCount: 0, braceT: 0, armorT: 0, dashFwdT: 0, dashHit: null, plungeT: 0, pogoT: 0,
      diveKickT: 0, dropGuardT: 0, tether: null, tetherT: 0, grabbed: null, thrown: [], idleT: 9, lastHitT: -9, attackN: 0, killN: 0, firstHitT: -99, parryT: -99,
      perfectClip: 0, jam: 0, surf: false, channel: false, auraT: 0, attune: null, answerT: 0, slowFallT: 0, emitT: 0, lastRes: '', dulledT: 0, slamJumpT: 0, hoverHits: 0, painted: [] };
    return this._fam;
  },
  famInfo(rec = this.activeRec) { return rec ? weaponInfo(rec) : null; },
  // merged rank-perk fx for the active weapon
  _fx(rec) { return this.eq?.perkFx?.(rec?.id) || {}; },
  _traits(rec) { return this.eq?.traitsOf?.(rec?.id) || this.famInfo(rec)?.traits || []; },
  _later(t, fn) { this._famInit().later.push({ t, fn }); },
  _fwd(out = new THREE.Vector3()) { const y = this.player.yaw; return out.set(Math.sin(y), 0, Math.cos(y)); },
  _beat() { const bpm = +this.ctx.beat?.bpm || +(this.ctx.settings?.bpm) || +(this.ctx.music?.bpm) || 120; const per = 60 / bpm, ph = this.ctx.beat?.phase ?? ((this.ctx.time || 0) % per) / per; return { per, off: Math.min(ph, 1 - ph) * per }; },
  _onBeat(extra = 0) { return this._beat().off <= 0.09 + extra; },
  // build the hit for a family move: tier / traits / fabled / resources folded into one vocabulary hit
  _famHit(rec, base = {}, o = {}) {
    const F = this._famInit(), info = this.famInfo(rec), traits = this._traits(rec), fx = this._fx(rec), p = this.player, ctx = this.ctx;
    const tier = tierOf(this.eq?.tierOf?.(rec.id)); let mul = (base.damage ?? 1) * tier.dmg;
    const h = { kind: 'slash', knock: 5, ...base, element: base.element ?? this.element(rec) ?? null, source: { type: 'weapon', id: rec.id, family: info?.family, archetype: info?.archetype }, traits: traits.slice() };
    for (const t of traits) { if (TRAIT_EL[t] && !h.element) h.element = TRAIT_EL[t]; }
    if (traits.includes('gust')) h.launch = (h.launch || 0) + 3;
    if (traits.includes('marking')) h.mark = true;
    if (traits.includes('piercer')) h.pierceArmor = true;
    if (traits.includes('key')) h.key = true;
    if (traits.includes('glass')) mul *= F.dulledT > 0 ? 1 : 2;
    if (traits.includes('patient') && F.idleT >= 2) mul *= 3;
    if (traits.includes('rhythm') && this._onBeat()) mul *= 1.5;
    if (traits.includes('wetwork') && (p.state === 'swim' || p.inWater)) mul *= 1.5;
    if (F.critNext) { mul *= 2; F.critNext = false; h.crit = true; }
    if (F.edgeNext) { mul *= 1.5; F.edgeNext = false; h.edge = true; }
    if (info?.family === 'flails') mul *= 1 + 0.15 * F.momentum;
    if (info?.family === 'instruments') mul *= 1 + 0.15 * F.groove;
    if (info?.family === 'fists' && o.finisher) { F.heatCount++; if (F.heatCount % 3 === 0) h.burst = true; }
    if (o.finisher) { h.finisher = true; if (fx.finLaunch) h.launch = Math.max(h.launch || 0, fx.finLaunch); }
    if (o.heavy || o.charge) { h.heavy = true; h.stagger = (h.stagger ?? (base.damage ?? 1) * 2.5); }
    // fabled rule (Fabled tier)
    const fab = tier.fabled ? this.eq?.fabledOf?.(rec.id) : null;
    if (fab) {
      const w = fab.when; F.attackN++;
      const ok = (w.every && F.attackN % w.every === 0) || w.always || (w.first && handTime(ctx) - F.firstHitT > 5) || (w.afterParry && handTime(ctx) - F.parryT < w.afterParry)
        || (w.lowHeart && (ctx.game?.hearts ?? 3) <= 1) || (w.wet && (p.state === 'swim' || p._es?.wet > 0)) || (w.idle && F.idleT >= w.idle) || (w.inAir && !p.grounded)
        || (w.running && Math.hypot(p.vel.x, p.vel.z) > 8) || (w.onBeat && this._onBeat()) || (w.finisher && o.finisher) || (w.style && (ctx.styleRank?.() ?? 0) >= w.style)
        || w.behind || w.airborne || w.armored || w.burning || w.chilled || w.unseen;
      if (ok) { h.fabled = { id: fab.id, when: ['behind', 'airborne', 'armored', 'burning', 'chilled', 'unseen'].find((k) => w[k]) || null, mul: fab.mul }; for (const t of fab.traits) if (!h.traits.includes(t)) h.traits.push(t); if (fab.status) h.status = { id: fab.status, t: 3 }; if (fab.pull) h.pull = fab.pull; if (!(w.behind || w.airborne || w.armored || w.burning || w.chilled || w.unseen)) mul *= fab.mul; for (const t of fab.traits) if (TRAIT_EL[t] && !h.element) h.element = TRAIT_EL[t]; }
    }
    h.damage = mul; F.idleT = 0;
    return h;
  },
  _sweep(rec, shape, o) {
    const p = this.player, yaw = o.yaw ?? p.yaw, info = this.famInfo(rec), traits = this._traits(rec), fx = this._fx(rec);
    const origin = o.origin || _a.set(p.pos.x - Math.sin(yaw) * 0.2, p.pos.y, p.pos.z - Math.cos(yaw) * 0.2);
    const reach = (o.range ?? 1.8) * (info?.arch?.p?.reach ?? 1) * (traits.includes('reach') ? 1.25 : 1) * (1 + (fx.reach || 0)) + 0.2 * ((p.scale || 1) - 1);
    const arc = (o.arcDeg ?? 110) + (traits.includes('wide') ? 35 : 0);
    const hit = o.hit || this._famHit(rec, o.base || {}, o);
    const staticKind = traits.includes('miner') || rec.tool === 'pickaxe' ? 'crush' : traits.includes('lumber') ? 'slash' : hit.kind === 'blunt' ? 'blunt' : hit.kind;
    const out = this.ctx.combat?.sweep?.(shape, { origin: origin.clone(), yaw, range: reach, arcDeg: arc, width: o.width, radius: o.radius, point: o.point, height: o.height ?? 1.8, owner: p, exclude: o.exclude || new Set(), hit, knock: hit.knock ?? 5, reflect: !!o.reflect, statics: o.statics !== false, staticKind, juice: false }) || [];
    if (out.length) { if (rec === this.activeRec && !this.ctx.combat.watch) this._struck(rec, out, { kind: staticKind, element: hit.element }, o.exclude || out); this._famOnHit(rec, out, hit, o); }
    return out;
  },
  _famOnHit(rec, out, hit, o = {}) {
    const F = this._famInit(), ctx = this.ctx, info = this.famInfo(rec), traits = this._traits(rec);
    const actors = out.filter((e) => e.isActor && !e.isProp && !e.isProjectile);
    if (!actors.length) return;
    F.lastHitT = handTime(ctx); F.firstHitT = handTime(ctx);
    if (info?.family === 'twins') { F.flurry = Math.min(10 + (this._fx(rec).flurryCap || 0), F.flurry + 1); F.flurryT = 1 + (this._fx(rec).flurryHold || 0); }
    if (traits.includes('sapping')) { try { ctx.spells?.addMana?.(4); } catch (e) {} }
    if (traits.includes('twin') && !o.twinEcho) this._later(0.1, () => { for (const e of actors) if (!e.dead) { try { e.onHit?.({ ...hit, damage: (hit.damage ?? 1) * 0.6, from: this.player, dir: this._fwd(), pos: e.pos.clone(), twinEcho: true }, ctx); } catch (err) {} } });
    // Imbue (B4): family-specific release of an absorbed spell
    const im = ctx.spells?.imbued;
    if (im && im.weapon === rec.id) {
      const fam = info?.family, at = actors[0].pos;
      if (fam === 'blades') { if (o.finisher || hit.finisher) { ctx.spells.releaseImbue('finisher', at, { r: 2.2 }); this._groundWave(rec,5); } }
      else if (fam === 'bats') { if (hit.heavy || o.heavy) ctx.spells.releaseImbue('batted', at, { r: 2 }); }
      else if (fam === 'shields' || fam === 'bows' || fam === 'lobbers' || fam === 'trappers') { /* parry / landing shot / painted points / blasts release it */ }
      else ctx.spells.releaseImbue('hit', at, { r: 1.2, zone: fam !== 'streams' && fam !== 'twins' && fam !== 'fists' });
    }
    if (hit.burst) { this.ctx.combat?.sweep?.('ring', { origin: this.player.pos.clone(), yaw: this.player.yaw, range: 2.6, owner: this.player, hit: { ...hit, burst: false, damage: (hit.damage ?? 1) * 1.2, knock: 9 }, juice: false }); fx(ctx, 'ring', _c.set(this.player.pos.x, this.player.pos.y + 0.5, this.player.pos.z), { color: 0xff8a3d, size: 2.6 }); }
    if (!this._hitJuiceT || handTime(ctx) - this._hitJuiceT > 0.05) {
      this._hitJuiceT = handTime(ctx); const a = actors[0], pos = _c.set(a.pos.x, a.pos.y + (a.body?.height ?? 1) * 0.55, a.pos.z);
      ctx.combat?.hitstop?.(Math.min(0.09, 0.035 + (hit.stagger ?? hit.damage ?? 1) * 0.008));
      try { ctx.camera?.shake?.(hit.heavy ? 0.26 : 0.12, hit.heavy ? 190 : 110); } catch (e) {}
      const band = info?.fam?.pitch ?? 1;
      play(ctx, hit.kind === 'blunt' ? 'kick' : rec.sfx.hit, { pos, pitch: band * (0.92 + Math.random() * 0.16) });
      fx(ctx, 'slashArc', pos, { size: 0.9, color: this.trailColor(rec) }); fx(ctx, hit.kind === 'blunt' ? 'star' : 'sparkle', pos, { count: hit.heavy ? 10 : 6, speed: 4, color: hit.edge || hit.crit ? 0xffd23f : 0xffffff });
      if (hit.launch > 0) { try { ctx.camera?.punch?.(0.06) ?? ctx.camera?.shake?.(0.2, 60); } catch (e) {} }
    }
  },
  // ---------------------------------------------------------------- per substep (called from Loadout.step)
  _famStep(dt, input, rec) {
    const F = this._famInit(), p = this.player, ctx = this.ctx, info = this.famInfo(rec), fam = info?.family, fx = this._fx(rec);
    F.idleT += dt; if (F.flurryT > 0) { F.flurryT -= dt; if (F.flurryT <= 0) F.flurry = 0; } if (F.momT > 0) { F.momT -= dt; if (F.momT <= 0) F.momentum = 0; }
    if (F.deflectT > 0) F.deflectT -= dt; if (F.armorT > 0) F.armorT -= dt; if (F.dulledT > 0) F.dulledT -= dt; if (F.answerT > 0) F.answerT -= dt;
    if (F.slamJumpT > 0) { F.slamJumpT -= dt; if (input.jump?.pressed && p.vel.y > 0) { p.vel.y *= 1.3 + (fx.slamJump || 0); F.slamJumpT = 0; fxb(ctx, 'ring', p.pos.clone(), { color: 0xb08a5a, size: 1.4 }); } }
    for (let i = F.later.length - 1; i >= 0; i--) { const l = F.later[i]; if ((l.t -= dt) <= 0) { F.later.splice(i, 1); try { l.fn(); } catch (e) { console.error('[loadout later]', e); } } }
    if (FAM_DASH_STATES.has(p.state) || Math.hypot(p.vel.x, p.vel.z) > 11) F.dashT = 0.35; else if (F.dashT > 0) F.dashT -= dt;
    if (p.grounded || p.state === 'swim' || p.state === 'climb' || p.state === 'ledge') { this._uppercutUsed=false;F.airUses = 0; F.hoverHits = 0; }
    // resources
    if (F.guardBrokenT > 0) F.guardBrokenT -= dt;
    else if (!this.blocking && F.guardPips < 3 + (fx.guard || 0)) { F.guardT += dt; if (F.guardT > 2) { F.guardT = 0; F.guardPips++; } }
    if (F.quiver < 12 + (fx.quiver || 0)) { F.quiverT += dt; if (F.quiverT > 1.5) { F.quiverT = 0; F.quiver++; } }
    if (F.shells < 6 + (fx.shells || 0)) { F.shellT += dt; if (F.shellT > 2) { F.shellT = 0; F.shells++; } }
    if (F.overheatT > 0) { F.overheatT -= dt; if (F.overheatT <= 0) F.heat = 0; } else F.heat = Math.max(0, F.heat - dt * 0.5);
    const tankMax = 4 + (fx.tank || 0);
    if (p.state === 'swim' || p.inWater) F.tank = tankMax; else if ((F.tankRestT += dt) > 1.5 && F.tank < tankMax) F.tank = Math.min(tankMax, F.tank + dt * (1 + (fx.refill || 0)));
    if (F.jam > 0) F.jam -= dt;
    this._specialHeld = !!input.attack?.held && !!rec; // Imbue: cast while holding Attack with a weapon out
    // special = quick tap of aim (melee without a spell deck: the press)
    let special = false;
    const aimable = this._gearAims(rec) || this._spellAim();
    if (input.aim?.pressed) { F.aimDownT = 0; if (!aimable) special = true; }
    if (input.aim?.held) F.aimDownT += dt;
    if (input.aim?.released && aimable && F.aimDownT < 0.22) special = true;
    // grabbed / tethered / thrown things
    this._famCarryStep(dt, input, rec);
    // channel / stream hover / aura
    if (fam === 'staves' && F.channel && !input.attack?.held) F.channel = false;
    if (F.surf && !(input.attack?.held || input.aim?.held)) F.surf = false;
    if (F.slowFallT > 0) { F.slowFallT -= dt; if (this.holding && !p.grounded) p.vel.y = Math.max(p.vel.y, -2); }
    if (F.plungeT > 0) { F.plungeT -= dt; if (p.grounded) { F.plungeT = 0; this._landSlam(rec, 3 + (fx.ring || 0)); } else p.vel.y = Math.min(p.vel.y, -22); }
    if (F.dropGuardT > 0) { F.dropGuardT -= dt; const hits = this._sweep(rec, 'ring', { range: 1.1, base: { kind: 'blunt', damage: 2, knock: 6 }, statics: false, origin: _a.set(p.pos.x, p.pos.y - 0.4, p.pos.z) }); if (hits.length) { p.vel.y = 14; F.dropGuardT = 0; F.airUses = 0; play(ctx, 'spring', { pos: p.pos }); } else if (p.grounded) F.dropGuardT = 0; }
    if (F.pogoT > 0) { F.pogoT -= dt; const hits = this._sweep(rec, 'ring', { range: 0.9, base: { kind: 'pierce', damage: 1.2, knock: 2, pierceArmor: !!fx.pogoArmor }, statics: false, origin: _a.set(p.pos.x, p.pos.y - 0.5, p.pos.z) }); if (hits.length) { p.vel.y = 13 * (info?.arch?.p?.pogo ?? 1); F.pogoT = 0.5; F.airUses = 0; play(ctx, 'spring', { pos: p.pos, pitch: 1.3 }); } else if (p.grounded) F.pogoT = 0; }
    if (F.diveKickT > 0) { F.diveKickT -= dt; const hits = this._sweep(rec, 'ring', { range: 1.0, base: { kind: 'blunt', damage: 1.4, knock: 6 }, statics: false, origin: _a.set(p.pos.x, p.pos.y - 0.2, p.pos.z) }); if (hits.length) { p.vel.y = 12 * (1 + (fx.bounce || 0)); p.vel.x *= 0.4; p.vel.z *= 0.4; F.diveKickT = 0; F.airUses = 0; play(ctx, 'spring', { pos: p.pos, pitch: 1.5 }); } else if (p.grounded) F.diveKickT = 0; }
    if (F.dashFwdT > 0) { F.dashFwdT -= dt; const d = F.dashHit; if (d) { this._sweep(rec, d.shape || 'line', { range: d.range ?? 1.6, width: d.width, base: d.base, exclude: d.exclude, statics: d.statics }); p.vel.x = d.vx; p.vel.z = d.vz; p.controlLock = Math.max(p.controlLock, 0.05); } }
    if (F.braceT > 0) { F.braceT -= dt; p.vel.x *= 0.5; p.vel.z *= 0.5; const hits = this._sweep(rec, 'line', { range: 2.4, base: { kind: 'pierce', damage: 2, stagger: 10, knock: 10 }, exclude: F.braceHit || (F.braceHit = new Set()) }); if (hits.length) { play(ctx, 'clang', { pos: p.pos, pitch: 0.7 }); for (const e of hits) if ('stopT' in e) e.stopT = Math.max(e.stopT || 0, 1.5 * (info?.arch?.p?.brace ?? 1)); } }
    if (F.surf) this._surfStep(dt, rec);
    if (fam === 'instruments' && ((this._useHold && this._useHoldT>.6)||(this.holding && this.holdT>.6))) { F.auraT += dt; try { ctx.spells?.addMana?.(dt * 4); } catch (e) {} if (F.auraT > 0.5) { F.auraT = 0; fxb(ctx, 'ring', _a.set(p.pos.x, p.pos.y + 0.3, p.pos.z), { color: 0xff6ad5, size: 3 + (fx.aura || 0) * 0.5 }); } }
    this._famResourceEmit(rec, info);
    return special;
  },
  // ---------------------------------------------------------------- dispatch: returns true when the family consumed the input
  _famDispatch(dt, input, rec, special) {
    if (special && (input.attack?.held || input.attack?.pressed) && rec && this.famInfo(rec)?.combat && this.ctx.style?.flourish?.(this.famInfo(rec).family)) { this._flourish(rec, this.famInfo(rec)); return true; }
    const F = this._famInit(), p = this.player, info = this.famInfo(rec), fam = info?.family; if (!info?.combat) return false;
    const atk = input.attack || {};
    if (special && !this.swing) { this._famSpecial(rec, info); }
    // tool-kind weapons with their own onUse (horns, wands, gadgets) keep that use on the button: no dash / air replacement
    if (typeof rec.onUse === 'function' && rec.kind !== 'melee' && rec.kind !== 'ranged') return false;
    if (atk.pressed && F.dashT > 0 && !this.swing && (p.grounded || FAM_DASH_STATES.has(p.state))) {
      if (this._famDash(rec, info)) { F.dashT = 0; return true; }
    }
    if (atk.pressed && !p.grounded && p.state !== 'swim' && !this.carry.item && F.airUses < (this._traits(rec).includes('featherstep') ? 2 : 1) + (fam === 'blades' ? 2 + (this._fx(rec).airHits || 0) : 0) && this.airT > 0.08) {
      if (this._famAir(rec, info)) { F.airUses++; return true; }
    }
    return false;
  },
  // ---------------------------------------------------------------- specials
  _famSpecial(rec, info) {
    const F = this._famInit(), p = this.player, ctx = this.ctx, fam = info.family, A = info.arch?.p || {}, fx = this._fx(rec);
    const fwd = this._fwd(_d);
    this.ctx.combat?.emit?.('weaponSpecial', { weapon: rec.id, family: fam });
    switch (fam) {
      case 'blades': F.deflectT = 0.18 + (A.edge ? 0.02 : 0); p.model?.swingAnim?.({ anim: 'bash', dur: 0.2, active: [0, 0.18], color: 0xffffff, kind: rec.kind }); play(ctx, 'swing', { pos: p.pos, pitch: 1.6 }); return;
      case 'greats': F.armorT = 0.35; F.dashHit = { vx: fwd.x * 14, vz: fwd.z * 14, base: { kind: 'blunt', damage: 1.5, knock: 12, guardBreak: fx.checkBreak ? 3 : 2, stagger: 4 }, exclude: new Set(), range: 1.4 }; F.dashFwdT = 0.25; p.controlLock = Math.max(p.controlLock, 0.25); play(ctx, 'whoosh', { pos: p.pos, pitch: 0.7 }); return;
      case 'twins': {
        const w = p._wish?.(this._lastInput || {}); const side = w && w.mag > 0.3 ? (Math.sign(w.x * fwd.z - w.z * fwd.x) || 1) : ((F._side = -(F._side || 1)));
        p.vel.x = fwd.z * 12 * side; p.vel.z = -fwd.x * 12 * side; p.iframes = Math.max(p.iframes || 0, 0.25); F.armorT = 0.25; F.critNext = true; play(ctx, 'whoosh', { pos: p.pos, pitch: 1.5 });
        if (A.fan) for (let i = 0; i < A.fan; i++) { const yaw = p.yaw + (i - 1) * 0.3; this.ctx.combat?.fire?.('cb_fan_blade', { owner: p, from: _b.set(p.pos.x, p.pos.y + 1, p.pos.z).clone(), dir: new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)), hit: this._famHitExtra(rec) }); }
        if (fx.decoy) this.ctx.spawn?.('cb_decoy', { pos: [p.pos.x, p.pos.y, p.pos.z] });
        return;
      }
      case 'polearms': F.braceT = 1.2; F.braceHit = new Set(); p.model?.blockPose?.(true); this._later(1.2, () => p.model?.blockPose?.(false)); play(ctx, 'clang', { pos: p.pos, pitch: 0.9, volume: 0.5 }); return;
      case 'flails': {
        if (F.tether) { this._releaseTether(rec); return; }
        const t = ctx.combat?.autoAim?.(_a.set(p.pos.x, p.pos.y + 0.8, p.pos.z), p.yaw, { deg: 50, range: 6 + (fx.chain || 0) }) || this._nearProp(6);
        if (t && !t.isBoss && !t.heavy) { F.tether = t; F.tetherT = 3; play(ctx, 'clang', { pos: t.pos, pitch: 1.4 }); this._ropeFx(this._muzzle(_b), t.pos.clone().setY(t.pos.y + 0.6), 0.25); if (t.isEnemy && 'stopT' in t) t.stopT = 3; }
        else play(ctx, 'empty', { pos: p.pos });
        return;
      }
      case 'bats': this._sweep(rec, 'arc', { range: 1.6, arcDeg: 90, base: { kind: 'blunt', damage: 0.3, knock: 0, launch: 3.5 }, bunt: true }).forEach((e) => { if (fx.buntHold && 'stopT' in e) e.stopT = 1; if (A.squash && e.isEnemy && !e.dead && 'stopT' in e) { e.stopT = Math.max(e.stopT || 0, A.squash); try { e.poke?.(-0.6); } catch (err) {} } }); p.model?.swingAnim?.({ anim: 'chop', dur: 0.22, active: [0.04, 0.14], color: this.trailColor(rec), kind: rec.kind }); return;
      case 'shields': this.blockT = 0; this._blockTapT = 0.2; return; // a quick guard = a parry attempt (aim held already guards)
      case 'bows': F.arrow = (F.arrow + 1) % 3; toast(ctx, ['Plain arrows', 'Rope arrows: make a tightrope where they land', 'Peg arrows: a foothold where they land'][F.arrow]); play(ctx, 'ui', { pitch: 1.2 + F.arrow * 0.2 }); return;
      case 'returners': { let n = 0; for (const e of this._shotEnts) if (e?.alive !== false && !e._done) { e.returning = true; e._cbReturn = true; e._cbRecallDrag = !!fx.recallDrag; if (e.body?.vel) e.body.vel.multiplyScalar(1.5); n++; } play(ctx, n ? 'whoosh' : 'empty', { pos: p.pos, pitch: 1.6 }); return; }
      case 'blasters': {
        if (this.reloadT > 0) {
          const k = 1 - this.reloadT / Math.max(0.05, rec.reload), w = 0.12 * (1 + (fx.reloadWin || 0));
          if (Math.abs(k - 0.5) < w) { this.reloadT = 0.001; F.perfectClip = Math.max(1, rec.clip || 6); play(ctx, 'coin', { pos: p.pos, pitch: 1.6 }); toast(ctx, 'Perfect reload! +25%'); this.ctx.combat?.emit?.('perfect', { weapon: rec.id, kind: 'reload' }); }
          else { this.reloadT += 0.6; F.jam = 0.6; play(ctx, 'empty', { pos: p.pos, pitch: 0.6 }); toast(ctx, 'Jammed!'); }
        } else if (rec.clip > 0) this._startReload(rec);
        else { F.perfectClip = 0; this.cd = 0.4; }
        return;
      }
      case 'streams': F.nozzle = 1 - F.nozzle; toast(ctx, F.nozzle ? 'Jet nozzle: long and narrow' : 'Cone nozzle: wide and short'); play(ctx, 'ui', { pitch: F.nozzle ? 1.4 : 1 }); return;
      case 'lobbers': {
        const live = F.stickies.filter((e) => e?.alive !== false && !e._done || e?.stuckT > 0);
        if (live.length) { for (const e of live) { const pos = e.center ? e.center(new THREE.Vector3()) : e.pos.clone(); try { ctx.combat?.explode?.(pos, 2.6 * (info.arch?.p?.blast ?? 1), { ...this._famHit(rec, { kind: 'explosion', damage: 2 }), owner: p }); } catch (err) {} e.stuckT = 0; try { e.destroy(); } catch (err) {} } F.stickies.length = 0; }
        else { F.sticky = !F.sticky; toast(ctx, F.sticky ? 'Sticky shells: they stay put until you detonate' : 'Impact shells'); play(ctx, 'ui', { pitch: 1.3 }); }
        return;
      }
      case 'trappers': { const n = F.devices.length; for (const d of F.devices.slice()) this._springDevice(rec, d, null); play(ctx, n ? 'spring' : 'empty', { pos: p.pos }); return; }
      case 'staves': { const el = this.element(rec) || 'magic'; F.attune = { el, n: 1 + (fx.attune || 0) }; if (ctx.spells) { ctx.spells.attune = F.attune; } toast(ctx, `Attuned: your next spell is free and carries ${el}`); fxb(ctx, 'magic', _a.set(p.pos.x, p.pos.y + 1, p.pos.z), { count: 14, color: this.trailColor(rec) }); return; }
      case 'fists': {
        if (F.grabbed) { this._throwGrabbed(rec, true); return; }
        const r = A.grab ?? 1.7, t = ctx.combat?.autoAim?.(_a.set(p.pos.x, p.pos.y + 0.8, p.pos.z), p.yaw, { deg: 60, range: r + 0.6 });
        const small = t && !t.isBoss && !t.heavy && ((t.body?.radius ?? 0.5) < 0.9 || t._cbDef?.stunT > 0 || (t.hp ?? 1) <= 2) && (!t._cbDef?.armor || fx.grabArmor);
        if (small) { F.grabbed = t; if ('stopT' in t) t.stopT = 99; t.carriedByFist = true; play(ctx, 'pickup', { pos: t.pos }); toast(ctx, 'Grabbed! Attack throws, Special pile-drives'); }
        else play(ctx, 'empty', { pos: p.pos });
        return;
      }
      case 'instruments': F.answerT = (info.arch?.p?.answer ?? 0.14) + (fx.beatWin || 0); this._answer(rec); return;
    }
  },
  _answer(rec) {
    // answer every foe telegraph that is about to commit (or committing) within 7 m: cancelled + stunned; shots in front reflect
    const ctx = this.ctx, p = this.player; let n = 0;
    for (const e of ctx.world?.entitiesInRadius?.(p.pos, 7, (x) => x.isEnemy && !x.dead) || []) {
      const T = e._cbTele; if (T && (T.phase === 'commit' || (T.phase === 'windup' && T.wind - T.t < 0.25))) { T.cancel(); if ('stopT' in e) e.stopT = Math.max(e.stopT || 0, 1.2); n++; fx(ctx, 'note', e.pos.clone().setY(e.pos.y + 1.4), { count: 4 }); }
    }
    play(ctx, 'bell', { pos: p.pos, pitch: n ? 1.5 : 1 }); fx(ctx, 'ring', _a.set(p.pos.x, p.pos.y + 0.6, p.pos.z), { color: 0xff6ad5, size: 2.5 });
    if (n) { this.ctx.combat?.emit?.('parry', { weapon: rec.id, source: 'answer', n }); this._famInit().parryT = handTime(ctx); }
  },
  // ---------------------------------------------------------------- air verbs
  _famAir(rec, info) {
    const F = this._famInit(), p = this.player, ctx = this.ctx, fam = info.family, A = info.arch?.p || {}, fx = this._fx(rec);
    switch (fam) {
      case 'blades': if (F.hoverHits >= 3 + (fx.airHits || 0)) return false; F.hoverHits++; p.vel.y = Math.max(p.vel.y, 1.5); this._sweep(rec, 'arc', { range: 1.9, base: { kind: 'slash', damage: 0.9, knock: 2 } }); p.model?.swingAnim?.({ anim: F.hoverHits % 2 ? 'slashR' : 'slashL', dur: 0.24, active: [0.03, 0.15], color: this.trailColor(rec), kind: rec.kind }); play(ctx, rec.sfx.swing, { pos: p.pos, pitch: 1.2 }); return true;
      case 'greats': case 'fists': if (p.vel.y > 6 && fam === 'fists') return false; F.plungeT = 1.2; p.vel.x *= 0.3; p.vel.z *= 0.3; p.vel.y = -22; play(ctx, 'whoosh', { pos: p.pos, pitch: 0.6 }); p.model?.swingAnim?.({ anim: 'chop', dur: 0.4, active: [0.1, 0.4], color: this.trailColor(rec), heavy: true, kind: rec.kind }); return true;
      case 'twins': { const f = this._fwd(_d); p.vel.x = f.x * 14; p.vel.z = f.z * 14; p.vel.y = -13; F.diveKickT = 0.8; play(ctx, 'whoosh', { pos: p.pos, pitch: 1.4 }); return true; }
      case 'polearms': p.vel.y = Math.min(p.vel.y, -10); F.pogoT = 0.9; p.model?.swingAnim?.({ anim: 'thrust', dur: 0.3, active: [0, 0.3], color: this.trailColor(rec), kind: rec.kind }); return true;
      case 'flails': this._fireGrapple({ ...rec, range: 9 + (fx.chain || 0) }); return true;
      case 'bats': p.vel.y = Math.max(p.vel.y, 3); this._sweep(rec, 'arc', { range: 2, base: { kind: 'blunt', damage: 1.3, knock: 3, launch: -6 } }); this._batReflect(rec, 2.2, true); p.model?.swingAnim?.({ anim: 'chop', dur: 0.26, active: [0.04, 0.16], color: this.trailColor(rec), kind: rec.kind }); return true;
      case 'shields': F.dropGuardT = 1.4; p.vel.y = -20; this.player.model?.blockPose?.(true); this._later(0.6, () => this.player.model?.blockPose?.(this.blocking)); return true;
      case 'bows': F.slowFallT = 0.6; return false; // the draw itself happens through the normal charge
      case 'returners': p.vel.y = Math.max(p.vel.y, 10); this.ctx.spawn?.('cb_temp_shape', { pos: [p.pos.x, p.pos.y - 0.25, p.pos.z], props: { shape: 'disc', life: 0.45, w: 1.1, h: 0.12, d: 1.1, color: this.trailColor(rec) } }); play(ctx, 'spring', { pos: p.pos, pitch: 1.7 }); return true;
      case 'blasters': { const e = this._famShot(rec, { dir: new THREE.Vector3(0, -1, 0), power: 1.2 }); if (!e) return false; p.vel.y = Math.max(p.vel.y, 9 * (A.hop ?? 1) + (fx.hop || 0)); return true; }
      case 'streams': return false; // hover runs while the stream is held in the air (_ranged)
      case 'lobbers': return !!this._famShot(rec, { dir: new THREE.Vector3(0, -1, 0), power: 0.6 });
      case 'trappers': this._placeDevice(rec, p.pos.clone().setY(p.pos.y - 0.3), { hold: 2 }); return true;
      case 'staves': return false;
      case 'instruments': p.vel.y = Math.max(p.vel.y, 2.5); this._sweep(rec, 'ring', { range: 2.5, base: { kind: 'blunt', damage: 0.8, knock: 7 }, statics: true }); fxb(ctx, 'ring', p.pos.clone(), { color: 0xff6ad5, size: 2.5 }); play(ctx, 'bell', { pos: p.pos, pitch: 1.2 }); return true;
    }
    return false;
  },
  _landSlam(rec, r) {
    const p = this.player, ctx = this.ctx, F = this._famInit();
    const pile = F.grabbed ? 2 : 1;
    if (F.grabbed) { const g = F.grabbed; F.grabbed = null; g.carriedByFist = false; if ('stopT' in g) g.stopT = 0.5; try { g.onHit?.({ ...this._famHit(rec, { kind: 'blunt', damage: 3 }), from: p, dir: this._fwd(), pos: g.pos.clone() }, ctx); } catch (e) {} this._struck(rec, [g]); }
    this._sweep(rec, 'slam', { point: p.pos.clone(), radius: r, base: { kind: 'blunt', damage: 1.6 * pile, knock: 9, stagger: 4, guardBreak: 1 }, staticKind: 'crush' });
    fx(ctx, 'ring', p.pos.clone(), { color: 0xb08a5a, size: r }); fx(ctx, 'dust', p.pos.clone(), { count: 14, speed: 5 }); play(ctx, 'stomp', { pos: p.pos, pitch: 0.7 });
    try { ctx.camera?.shake?.(0.3, 220); } catch (e) {}
    F.slamJumpT = 0.2;
  },
  // ---------------------------------------------------------------- dash verbs
  _famDash(rec, info) {
    const F = this._famInit(), p = this.player, ctx = this.ctx, fam = info.family, A = info.arch?.p || {}, fx = this._fx(rec), f = this._fwd(_d);
    const dashLine = (sp, t, base, shape = 'line', range = 1.6) => { F.dashHit = { vx: f.x * sp, vz: f.z * sp, base, exclude: new Set(), shape, range }; F.dashFwdT = t; p.controlLock = Math.max(p.controlLock, t); };
    switch (fam) {
      case 'blades': dashLine(16, 0.25, { kind: 'slash', damage: 1.4, knock: 6 }); p.model?.swingAnim?.({ anim: 'thrust', dur: 0.3, active: [0, 0.25], color: this.trailColor(rec), kind: rec.kind }); play(ctx, rec.sfx.swing, { pos: p.pos, pitch: 0.9 }); return true;
      case 'greats': this._sweep(rec, 'rise', { range: 2.2, base: { kind: 'blunt', damage: 1.8, launch: 9, stagger: 4 } }); p.model?.swingAnim?.({ anim: 'chop', dur: 0.4, active: [0.05, 0.25], color: this.trailColor(rec), heavy: true, kind: rec.kind }); return true;
      case 'twins': dashLine(13, 0.22, { kind: 'slash', damage: 1, knock: 4 }, 'cleave', 1.4); return true;
      case 'polearms': { if (!p.grounded) return false; const v = 15 * (A.vault ?? 1.6) / 1.6 * 1.6; p.vel.y = Math.min(24, v); p.grounded = false; p.body.grounded = false; p.setState?.('jump'); p.jumpCutDone = true; if (!fx.vaultCarry) { p.vel.x *= 0.85; p.vel.z *= 0.85; } play(ctx, 'jump2', { pos: p.pos, pitch: 0.9 }); fxb(ctx, 'dust', p.pos.clone(), { count: 8 }); this.ctx.combat?.emit?.('vault', { weapon: rec.id }); return true; }
      case 'flails': this._sweep(rec, 'ring', { range: 2.2, base: { kind: 'blunt', damage: 1.4, knock: 9 } }); p.model?.swingAnim?.({ anim: 'spin', dur: 0.4, active: [0.05, 0.35], color: this.trailColor(rec), kind: rec.kind }); return true;
      case 'bats': dashLine(11, 0.2, { kind: 'blunt', damage: 1.4, knock: 6, launch: 6 }, 'cleave', 1.8); this._batReflect(rec, 2.2); return true;
      case 'shields': dashLine(14, 0.28, { kind: 'blunt', damage: 1.2, knock: 12, guardBreak: 1, stagger: 3 }); F.armorT = 0.3; F.surf = true; return true;
      case 'bows': case 'blasters': case 'returners': case 'lobbers': {
        if (fam === 'blasters') { for (const da of [-0.25, 0, 0.25]) this._famShot(rec, { yawOff: da, free: da !== 0 }); return true; }
        if (fam === 'lobbers') return !!this._famShot(rec, { dir: new THREE.Vector3(f.x, 0.05, f.z), power: 0.6, roll: true });
        return !!this._famShot(rec, { dir: new THREE.Vector3(f.x, fam === 'returners' ? -0.02 : 0, f.z), power: 1.2 });
      }
      case 'streams': { const kind = info.arch?.p?.surface || 'puddle'; for (let i = 0; i < 4; i++) this._later(i * 0.12, () => { try { ctx.elements?.surface?.(this.player.pos.clone(), 1.1, kind === 'paint' ? 'slick' : kind === 'flame' ? 'flame' : kind === 'ice' ? 'ice' : 'puddle', 5 * (1 + (fx.surfaceMul || 0))); } catch (e) {} }); return true; }
      case 'trappers': for (let i = 0; i < 3; i++) this._placeDevice(rec, _a.set(p.pos.x - f.x * (i * 1.2), p.pos.y, p.pos.z - f.z * (i * 1.2)).clone(), {}); return true;
      case 'staves': { const to = _a.set(p.pos.x + f.x * 2.2, p.pos.y + 0.1, p.pos.z + f.z * 2.2); let ok = true; try { ok = !ctx.world?.raycast?.(_b.set(p.pos.x, p.pos.y + 0.8, p.pos.z), f, 2.4, MASK.SOLID); } catch (e) {} if (!ok) return false; fxb(ctx, 'magic', p.pos.clone().setY(p.pos.y + 1), { count: 10, color: this.trailColor(rec) }); p.pos.copy(to); fxb(ctx, 'magic', p.pos.clone().setY(p.pos.y + 1), { count: 10, color: this.trailColor(rec) }); play(ctx, 'warp', { pos: p.pos }); return true; }
      case 'fists': dashLine(18 * (A.rocket ?? 1), 0.3, { kind: 'blunt', damage: 1.8, knock: 12, stagger: 4 }); play(ctx, 'thrust', { pos: p.pos }); p.model?.swingAnim?.({ anim: 'thrust', dur: 0.35, active: [0, 0.3], color: this.trailColor(rec), kind: rec.kind }); return true;
      case 'instruments': this._marchT = 1.5; this._sweep(rec, 'ring', { range: 2.4, base: { kind: 'blunt', damage: 0.6, knock: 8 } }); play(ctx, 'bell', { pos: p.pos, pitch: 0.9 }); return true;
    }
    return false;
  },
  // ---------------------------------------------------------------- hold verbs for melee weapons without their own heavy
  _famHeavy(rec, info, charge) {
    const F = this._famInit(), p = this.player, ctx = this.ctx, fam = info.family, A = info.arch?.p || {}, fx = this._fx(rec);
    const anim = (a, dur = 0.42) => p.model?.swingAnim?.({ anim: a, dur, active: [0.06, dur * 0.7], color: this.trailColor(rec), heavy: true, kind: rec.kind });
    this.ctx.combat?.emit?.('weaponSwing', { weapon: rec.id, step: -1, shape: 'heavy', heavy: true, family: fam });
    switch (fam) {
      case 'blades': anim('chop'); this._sweep(rec, 'rise', { range: 2, base: { kind: 'slash', damage: 1.5, launch: 7, stagger: 3 }, charge: true }); return;
      case 'greats': {
        const tier = this.holdT >= 1.5 * (fx.chargeMul ?? 1) ? 3 : this.holdT >= 1.0 * (fx.chargeMul ?? 1) ? 2 : 1;
        anim(tier === 3 ? 'chop' : 'slashR', 0.5);
        if (tier === 1) this._sweep(rec, 'cleave', { range: 2.4, width: 1.6, base: { kind: 'blunt', damage: 1.5, knock: 9, stagger: 4 }, charge: true });
        else { const r = tier === 3 ? (A.ring ?? 3) + (fx.ring || 0) : 2.2; const pt = _b.set(p.pos.x + Math.sin(p.yaw) * 1.4, p.pos.y, p.pos.z + Math.cos(p.yaw) * 1.4).clone();
          this._sweep(rec, 'slam', { point: pt, radius: r, base: { kind: 'blunt', damage: tier === 3 ? 2.6 : 2, knock: 10, guardBreak: tier === 3 ? 2 : 1, stagger: tier * 2.5, flip: tier === 3 || !!fx.flip }, staticKind: 'crush', charge: true });
          fxb(ctx, 'ring', pt, { color: 0xb08a5a, size: r }); fxb(ctx, 'dust', pt, { count: 12, speed: 5 }); try { ctx.camera?.shake?.(0.3, 220); } catch (e) {} F.slamJumpT = tier === 3 ? 0.22 : 0;
          if (A.plant && tier === 3) this.ctx.spawn?.('cb_temp_shape', { pos: [pt.x, pt.y, pt.z], props: { shape: 'pillar', life: 8, w: 0.7, h: 2, d: 0.7, color: 0x8a7a6a } });
          if (fx.crack && tier === 3) try { ctx.elements?.surface?.(pt, r * 0.8, 'mud', 6); } catch (e) {} }
        return;
      }
      case 'twins': { const f = this._fwd(_d); F.dashHit = { vx: f.x * 20, vz: f.z * 20, base: { kind: 'slash', damage: 1.3, knock: 3, backstab: fx.backstab ? 3 : 2, pull: A.drag ? 6 : 0 }, exclude: new Set(), range: 1.3 }; F.dashFwdT = 0.2; p.iframes = Math.max(p.iframes || 0, 0.2); anim('thrust', 0.3); play(ctx, 'whoosh', { pos: p.pos, pitch: 1.6 }); return; }
      case 'polearms': anim('spin', 0.45); for (let i = 0; i < (A.sweepHits ?? 1); i++) this._later(i * 0.15, () => this._sweep(rec, 'ring', { range: 2.5, base: { kind: 'blunt', damage: 1.1, knock: 10, pull: fx.sweepPull ? -1 : 0 }, charge: true })); return;
      case 'flails': { anim('spin', 0.5); const pt = _b.set(p.pos.x + Math.sin(p.yaw) * (6 + (fx.chain || 0)), p.pos.y, p.pos.z + Math.cos(p.yaw) * (6 + (fx.chain || 0))).clone(); this._ropeFx(this._muzzle(_c), pt.clone().setY(pt.y + 0.5), 0.35);
        this._later(0.15, () => { this._sweep(rec, 'slam', { point: pt, radius: 1.6, base: { kind: 'blunt', damage: 1.8, knock: 8, stagger: 4 }, charge: true }); fxb(ctx, 'dust', pt, { count: 8 }); play(ctx, 'stomp', { pos: pt }); if (A.chain) this.ctx.spawn?.('cb_temp_shape', { pos: [pt.x, pt.y, pt.z], props: { shape: 'pole', life: A.chain, w: 0.3, h: 4, d: 0.3, color: 0x8a8f99 } }); });
        return; }
      case 'bats': { const k = Math.min(1, this.holdT / 1.0), sweet = this.holdT >= 1.0 && this.holdT <= 1.1 + (fx.sweet || 0); anim('slashR', 0.38);
        this._sweep(rec, 'cleave', { range: 2.2, width: 1.4, base: { kind: 'blunt', damage: (1.2 + k) * (sweet ? 2 : 1), knock: 8 + k * 8, launch: 3 + k * 6 * (A.launch ?? 1), stagger: 3 }, charge: true });
        this._batReflect(rec, 2.4, false, sweet ? 2 : 1 + k * 0.5); if (sweet) { play(ctx, 'clang', { pos: p.pos, pitch: 1.8 }); toast(ctx, 'CRACK!'); this.ctx.combat?.emit?.('perfect', { weapon: rec.id, kind: 'sweet' }); } return; }
      case 'fists': if (this._uppercutUsed && !p.grounded) return; anim('chop', 0.35); this._sweep(rec, 'rise', { range: 1.6, base: { kind: 'blunt', damage: 1.6, launch: 9, stagger: 4 }, charge: true }); p.vel.y = Math.max(p.vel.y, 13 * (1 + (fx.upper || 0))); p.grounded = false; p.body.grounded = false; p.setState?.('jump'); this._uppercutUsed = true; return;
      case 'shields': this._sweep(rec, 'cleave', { range: 1.6, width: 1.2, base: { kind: 'blunt', damage: 1.5, knock: 12, guardBreak: 1, stagger: 4 }, charge: true }); anim('bash', 0.35); return;
      case 'instruments': this._sweep(rec, info.archetype === 'horn' ? 'cleave' : 'ring', { range: info.archetype === 'horn' ? (A.cone ?? 6) : (A.ring ?? 3.5), width: 2, base: { kind: 'blunt', damage: 1, knock: 12 }, charge: true }); fxb(ctx, 'ring', p.pos.clone(), { color: 0xff6ad5, size: 3.5 }); return;
    }
    // default heavy: a stronger version of the first step
    this._sweep(rec, 'arc', { range: (rec.combo[0]?.range ?? 1.8) * 1.15, base: { kind: rec.combo[0]?.hit ?? 'slash', damage: 2, knock: 10 }, charge: true });
  },
  _returnPitch(rec,range){
    const ctx=this.ctx,p=this.player,center=p.pos.clone().setY(p.pos.y+1);
    const x=Math.sin(p.yaw),z=Math.cos(p.yaw);
    for(const shot of ctx.world.entitiesInRadius(center,range,e=>e.isProjectile&&!e.fromPlayer&&!e.fromPlayerShot&&!e._done&&e.alive!==false)){
      const v=shot.body?.vel;
      if(!v||shot.owner===p||shot.spawner===p)continue;
      const d=shot.pos.clone().sub(center);
      if(d.dot(v)>=0||x*d.x+z*d.z<.5*Math.hypot(d.x,d.z))continue;
      ctx.combat.reflect(shot,p);
      ctx.combat.emit?.('batted',{weapon:rec.id,n:1});
      fx(ctx,'star',shot.pos.clone(),{count:6});
    }
  },
  _batReflect(rec, r, down = false, mul = 1) {
    // bats turn shots / balls / bombs into the player's projectiles, aimed where the camera looks (Racket: exactly at the crosshair)
    const p = this.player, ctx = this.ctx; let n = 0;
    for (const e of ctx.world?.entitiesInRadius?.(_a.set(p.pos.x + Math.sin(p.yaw), p.pos.y + 1, p.pos.z + Math.cos(p.yaw)), r, (x) => x.isProjectile && x.alive !== false && !x._done) || []) {
      const v = e.body?.vel; if (!v) continue;
      const sp = Math.max(14, v.length()) * 1.3 * mul;
      let dir; const tr = getAim(ctx)?.trace?.();
      if (down) dir = new THREE.Vector3(Math.sin(p.yaw) * 0.4, -1, Math.cos(p.yaw) * 0.4).normalize();
      else if (tr?.point && (this.famInfo(rec)?.archetype === 'racket' || this.aiming)) dir = tr.point.clone().sub(e.pos).normalize();
      else dir = new THREE.Vector3(Math.sin(p.yaw), 0.15, Math.cos(p.yaw)).normalize();
      v.copy(dir).multiplyScalar(sp); e.owner = p; e.spawner = null; e.fromPlayerShot = true; e.hitSet?.clear?.(); e.life = Math.max(e.life ?? 1, 2);
      if (this._fx(rec).batPierce) e.pierceLeft = 99;
      e.hitOverride = { ...(e.hitOverride || {}), ...this._famHitExtra(rec), damage: (e.rec?.hit?.damage ?? 1) * 1.5 * mul };
      n++; fx(ctx, 'star', e.pos.clone(), { count: 6 }); play(ctx, 'kick', { pos: e.pos, pitch: 1.4 });
    }
    if (n) this.ctx.combat?.emit?.('batted', { weapon: rec.id, n });
    return n;
  },
  // ---------------------------------------------------------------- grab / tether / thrown
  _nearProp(r) { const p = this.player; let best = null, bd = r; for (const e of this.ctx.world?.entitiesInRadius?.(p.pos, r, (x) => x.isProp && !x.heavy) || []) { const d = e.pos.distanceTo(p.pos); if (d < bd) { bd = d; best = e; } } return best; },
  _famCarryStep(dt, input, rec) {
    const F = this._famInit(), p = this.player, ctx = this.ctx;
    if (F.tether) {
      const t = F.tether; F.tetherT -= dt;
      if (!t || t.dead || t.alive === false || F.tetherT <= 0) { F.tether = null; if (t && 'stopT' in t) t.stopT = 0; }
      else {
        const ang = (ctx.time || 0) * 5, R = 3, tx = p.pos.x + Math.sin(ang) * R, tz = p.pos.z + Math.cos(ang) * R;
        if (t.body?.vel) { t.body.vel.set((tx - t.pos.x) * 10, (p.pos.y + 1.2 - t.pos.y) * 8, (tz - t.pos.z) * 10); }
        else if (t.isProp && t.pos) { t.pos.x += (tx - t.pos.x) * Math.min(1, dt * 10); t.pos.z += (tz - t.pos.z) * Math.min(1, dt * 10); }
        this._ropeFlash = { from: p.pos.clone(), to: t.pos.clone().setY(t.pos.y + 0.6), t: 0.05 };
        if (rec && this.famInfo(rec)?.family === 'flails') { const ex = (F.tetherEx ||= new Set([t])); this.ctx.combat?.sweep?.('ring', { origin: t.pos.clone(), yaw: 0, range: 1.0, owner: p, exclude: ex, hit: this._famHit(rec, { kind: 'blunt', damage: 1.5, knock: 10 }), juice: false }); }
        if (input.attack?.pressed) this._releaseTether(rec);
      }
    }
    if (F.grabbed) {
      const g = F.grabbed;
      if (!g || g.dead || g.alive === false) { F.grabbed = null; }
      else { g.pos.set(p.pos.x, p.pos.y + (p.height ?? 1.6) + 0.2, p.pos.z); if (g.body?.vel) g.body.vel.set(0, 0, 0); if (input.attack?.pressed) this._throwGrabbed(rec, false); }
    }
    for (let i = F.thrown.length - 1; i >= 0; i--) {
      const t = F.thrown[i]; t.t -= dt;
      if (!t.e || t.e.dead || t.t <= 0) { F.thrown.splice(i, 1); continue; }
      const hits = this.ctx.combat?.sweep?.('ring', { origin: t.e.pos.clone(), yaw: 0, range: 1.1, owner: p, exclude: t.ex, hit: t.hit, juice: false }) || [];
      if (hits.length || (t.e.body?.grounded && t.t < t.t0 - 0.15)) { try { t.e.onHit?.({ ...t.hit, from: p, dir: this._fwd(), pos: t.e.pos.clone() }, ctx); } catch (e) {} if (t.boom) try { ctx.combat?.explode?.(t.e.pos.clone(), 2.2, { ...t.hit, owner: p }); } catch (e) {} F.thrown.splice(i, 1); }
    }
  },
  _releaseTether(rec) {
    const F = this._famInit(), t = F.tether, p = this.player; F.tether = null; F.tetherEx = null; if (!t) return;
    const f = this._fwd(_d), sp = 16 * (1 + (this._fx(rec).fling || 0));
    if (t.body?.vel) { t.body.vel.set(f.x * sp, 6, f.z * sp); t.body.grounded = false; }
    else if (t.impulse) t.impulse(new THREE.Vector3(f.x * sp, 6, f.z * sp).multiplyScalar(t.mass ?? 1), p);
    if ('stopT' in t) t.stopT = 0.6;
    F.thrown.push({ e: t, t: 1.2, t0: 1.2, ex: new Set([t]), hit: this._famHit(rec, { kind: 'blunt', damage: 2, knock: 10 }), boom: !!this._fx(rec).wreckRing });
    play(this.ctx, 'whoosh', { pos: p.pos, pitch: 0.8 });
  },
  _throwGrabbed(rec, pile) {
    const F = this._famInit(), g = F.grabbed, p = this.player; if (!g) return;
    if (pile) { p.vel.y = Math.max(p.vel.y, 10); F.plungeT = 1.4; this._later(0.25, () => { if (!p.grounded) p.vel.y = -22; }); return; } // grabbed foe stays held until the landing slam
    F.grabbed = null; g.carriedByFist = false;
    const f = this._fwd(_d), sp = 16 * (1 + (this._fx(rec).throwMul || 0));
    if (g.body?.vel) { g.body.vel.set(f.x * sp, 5, f.z * sp); g.body.grounded = false; }
    if ('stopT' in g) g.stopT = 0.8;
    F.thrown.push({ e: g, t: 1.2, t0: 1.2, ex: new Set([g]), hit: this._famHit(rec, { kind: 'blunt', damage: 2.2, knock: 10 }) });
    play(this.ctx, 'whoosh', { pos: p.pos, pitch: 0.9 });
  },
  // ---------------------------------------------------------------- ranged helpers
  _famHitExtra(rec) {
    // the non-damage part of the family hit for projectiles (damage itself goes through damageMul)
    const h = this._famHit(rec, { damage: 1 }); const { damage, kind, knock, ...rest } = h; void damage; void kind; void knock;
    return rest;
  },
  _famShot(rec, o = {}) {
    const p = this.player, ctx = this.ctx, projId = rec.projectile; if (!projId) return null;
    const prj = getProjectile(projId); if (!prj) return null;
    const from = this._muzzle(_b).clone();
    let dir = o.dir ? o.dir.clone() : null;
    if (!dir) { const aim = this._aimInfo(rec); const sp = prj.speed * (rec.speedMul ?? 1) * (o.power ?? 1); dir = new THREE.Vector3(); if (aim?.point && (this.aiming || aim.entity)) getAim(ctx)?.shotDir(from, aim.point, sp, prj.gravity || 0, dir); else dir.set(Math.sin(p.yaw), prj.gravity > 0 ? 0.08 : 0, Math.cos(p.yaw)); }
    if (o.yawOff) { const y = Math.atan2(dir.x, dir.z) + o.yawOff, l = Math.hypot(dir.x, dir.z); dir.set(Math.sin(y) * l, dir.y, Math.cos(y) * l); }
    dir.normalize();
    const e = ctx.combat?.fire?.(projId, { from, dir, owner: p, aimed: true, speedMul: (rec.speedMul ?? 1) * (o.power ?? 1), damageMul: tierOf(this.eq?.tierOf?.(rec.id)).dmg, hit: this._famHitExtra(rec) });
    if (e) { e.struck = this._useOnHit(rec); this._shotAt = handTime(ctx); this._decorateShot(rec, e, o); play(ctx, rec.sfx.fire, { pos: from, pitch: 1.05 }); fx(ctx, 'muzzle', from, { count: 3, size: 0.4, color: rec.color }); this.ctx.combat?.emit?.('weaponShot', { weapon: rec.id, proj: projId, charge: 0, family: this.famInfo(rec)?.family }); }
    return e;
  },
  // per-shot instance flags read by projectileKit (traits, family resources, arrows, stickies, devices)
  _decorateShot(rec, e, o = {}) {
    const F = this._famInit(), info = this.famInfo(rec), traits = this._traits(rec), fx = this._fx(rec), fam = info?.family;
    if (o.charge&&/^(base_)?slingshot$/.test(rec.id))e.bouncesLeft=(e.bouncesLeft||0)+2;
    if (traits.includes('ricochet')) e.bouncesLeft = (e.bouncesLeft || 0) + 2;
    if (traits.includes('splitting') || (o.charge && fx.split3)) e._cbSplit = 3;
    if (traits.includes('returning')) e._cbReturn = true;
    if (traits.includes('burrowing')) e._cbBurrow = 1.2;
    if (info?.arch?.p?.ricochet) e.bouncesLeft = Math.max(e.bouncesLeft || 0, info.arch.p.ricochet);
    if (info?.arch?.p?.pierce) e.pierceLeft = Math.max(e.pierceLeft || 0, info.arch.p.pierce);
    if (F.perfectClip > 0 && fam === 'blasters') { F.perfectClip--; e.damageMul = (e.damageMul ?? 1) * 1.25; if (fx.perfectEl) e.hitOverride = { ...(e.hitOverride || {}), element: e.hitOverride?.element || 'shock' }; }
    if (fam === 'bows') {
      if (F.arrow === 1 || info.archetype === 'crossbow' && F.arrow === 0 && o.charge) e._cbImpact = (proj, hit) => { if (hit.entity || !hit.point) return; this._ropeAt(hit.point, hit.normal, 6 + (fx.rope || 0)); };
      if (F.arrow === 2) e._cbImpact = (proj, hit) => { if (hit.entity || !hit.point) return; const n = hit.normal || { x: 0, y: 0, z: 0 }; this.ctx.spawn?.('cb_temp_shape', { pos: [hit.point.x + n.x * 0.35, hit.point.y - 0.1, hit.point.z + n.z * 0.35], props: { shape: 'peg', life: 8 + (fx.peg || 0), w: 0.7, h: 0.18, d: 0.7, color: 0xc9a46a } }); };
      if (o.charge && info.archetype === 'longbow') e.hitOverride = { ...(e.hitOverride || {}), weakMul: info.arch.p.snipe ?? 4, precise: true, pierceArmor: true };
    }
    if (fam === 'lobbers') {
      if (F.sticky && F.stickies.filter((x) => x?.alive !== false).length < 3 + (fx.stickies || 0)) { e._cbSticky = true; F.stickies.push(e); }
      const surf = info.archetype === 'seedpod' ? 'grow' : fx.puddle ? 'oil' : null; if (surf) e._cbSurface = surf;
      if (info.archetype === 'cluster' || o.cluster) e._cbSplit = (info.arch?.p?.split ?? 3) + (fx.cluster || 0);
      if (o.roll) e._cbRoll = true;
    }
    if (fam === 'trappers') e._cbDevice = { rec, kind: info.archetype };
    if (fam === 'streams') { const s = info.arch?.p?.surface; if (s) e._cbSurface = s === 'paint' ? 'slick' : s; }
    const im = this.ctx.spells?.imbued;
    if (im && im.weapon === rec.id && (fam === 'bows' || fam === 'lobbers' || fam === 'blasters' || fam === 'staves' || fam === 'trappers')) {
      const prev = e._cbImpact; e._cbImpact = (proj, hit) => { try { prev?.(proj, hit); } catch (err) {} const at = hit.entity?.pos || hit.point; if (at && this.ctx.spells?.imbued===im) this.ctx.spells.releaseImbue('shot', at, { r: fam === 'bows' ? 2 : 1.4 }); };
    }
    if (fam === 'returners') { if (fx.flight && e.body?.vel) e.body.vel.multiplyScalar(1 + fx.flight); e._cbCatch = () => { const ctx = this.ctx; this.cd = 0; this.ctx.combat?.emit?.('catch', { weapon: rec.id }); fxb(ctx, 'sparkle', this.player.pos.clone().setY(this.player.pos.y + 1.2), { count: 8, color: rec.color }); if (fx.catchDash) F.dashT = 0.5; }; }
  },
  _ropeAt(point, normal, len) {
    // a tightrope: a narrow walkable plank from the arrow back toward the hero, at the arrow's height
    const p = this.player, dx = p.pos.x - point.x, dz = p.pos.z - point.z, l = Math.hypot(dx, dz) || 1, L = Math.min(len, l);
    const cx = point.x + (dx / l) * L / 2 + (normal?.x ?? 0) * 0.2, cz = point.z + (dz / l) * L / 2 + (normal?.z ?? 0) * 0.2;
    this.ctx.spawn?.('cb_temp_shape', { pos: [cx, point.y - 0.12, cz], yawRad: Math.atan2(dx, dz), props: { shape: 'rope', life: 10, w: 0.4, h: 0.12, d: L, color: 0xd8b878 } });
  },
  _placeDevice(rec, pos, o = {}) {
    const F = this._famInit(), max = 3 + (this._fx(rec).devices || 0);
    while (F.devices.length >= max) { const d = F.devices.shift(); try { d.mesh?.destroy?.(); } catch (e) {} }
    const kind = this.famInfo(rec)?.archetype || 'net';
    const mesh = this.ctx.spawn?.('cb_temp_shape', { pos: [pos.x, pos.y, pos.z], props: { shape: 'device', solid: false, life: 12, w: 0.5, h: 0.25, d: 0.5, color: this.trailColor(rec) } });
    const d = { pos: pos.clone(), kind, life: 12, hold: o.hold ?? 3 * (1 + (this._fx(rec).holdMul || 0)), mesh, armed: this._fx(rec).arm ? 0 : 0.6, rearm: this._fx(rec).rearm ? 1 : 0 };
    F.devices.push(d); play(this.ctx, 'land', { pos, pitch: 1.6 });
    return d;
  },
  _springDevice(rec, d, victim) {
    const F = this._famInit(), ctx = this.ctx, p = this.player;
    const list = victim ? [victim] : (ctx.world?.entitiesInRadius?.(d.pos, 1.8, (x) => x.isEnemy && !x.dead && !x.friendly) || []);
    const h = this._famHit(rec, { kind: 'blunt', damage: d.kind === 'deployable' ? 1.5 : 0.5, knock: 0 });
    for (const e of list) {
      try { e.onHit?.({ ...h, from: p, dir: this._fwd(), pos: e.pos.clone() }, ctx); } catch (err) {}
      this._struck(rec, [e]); if ('stopT' in e) e.stopT = Math.max(e.stopT || 0, d.hold);
      if (d.kind === 'net') { e._cbNetted = d.hold; try { ctx.elements?.setStatus?.(e, 'rooted', d.hold); } catch (err) {} }
    }
    if (d.kind === 'glue') try { ctx.elements?.surface?.(d.pos, 1.4, 'sticky', 8); } catch (err) {}
    if (d.kind === 'bola' && list.length >= 1) { const o = ctx.world?.entitiesInRadius?.(d.pos, 5, (x) => x.isEnemy && !x.dead && !list.includes(x))?.[0]; if (o && list[0]) { const a = list[0]; const mx = (a.pos.x + o.pos.x) / 2, mz = (a.pos.z + o.pos.z) / 2; for (const x of [a, o]) if (x.body?.vel) x.body.vel.set((mx - x.pos.x) * 4, 3, (mz - x.pos.z) * 4); } }
    fx(ctx, 'ring', d.pos.clone(), { color: this.trailColor(rec), size: 1.6 }); play(ctx, 'spring', { pos: d.pos });
    if (d.rearm > 0) { d.rearm--; d.armed = 1; return; }
    const i = F.devices.indexOf(d); if (i >= 0) F.devices.splice(i, 1); try { d.mesh?.destroy?.(); } catch (e) {}
    this.ctx.combat?.emit?.('trapSprung', { weapon: rec.id, n: list.length });
  },
  _devicesStep(dt, rec) {
    const F = this._famInit();
    for (const d of F.devices.slice()) {
      d.life -= dt; if (d.armed > 0) { d.armed -= dt; continue; }
      if (d.life <= 0) { const i = F.devices.indexOf(d); if (i >= 0) F.devices.splice(i, 1); try { d.mesh?.destroy?.(); } catch (e) {} continue; }
      const v = this.ctx.world?.entitiesInRadius?.(d.pos, 1.3, (x) => x.isEnemy && !x.dead && !x.friendly)?.[0];
      if (v && rec) this._springDevice(rec, d, null);
      else if (d.kind === 'deployable' && rec && ((d.fireT = (d.fireT ?? 0.8) - dt) <= 0)) { d.fireT = 0.9; const t = this.ctx.combat?.autoAim?.(d.pos.clone().setY(d.pos.y + 0.5), 0, { deg: 180, range: 9 }); if (t && rec.projectile) { const dir = t.pos.clone().setY(t.pos.y + 0.6).sub(d.pos).normalize(); this.ctx.combat?.fire?.(rec.projectile, { from: d.pos.clone().setY(d.pos.y + 0.5), dir, owner: this.player, aimed: true, damageMul: 0.6 }); } }
    }
  },
  _surfStep(dt, rec) {
    const p = this.player, F = this._famInit(), sp = Math.hypot(p.vel.x, p.vel.z);
    if (!p.grounded || sp < 4) { if (p.grounded && sp < 3) F.surf = false; return; }
    const tgt = 13 * (1 + (this._fx(rec).surf || 0));
    if (sp < tgt) { p.vel.x *= 1 + dt * 1.2; p.vel.z *= 1 + dt * 1.2; }
    this.blocking = true;
    if (this._fx(rec).surfHit || true) this._sweep(rec, 'ring', { range: 1.1, base: { kind: 'blunt', damage: 1, knock: 9 }, exclude: (F.surfEx ||= new Set()), statics: false });
    if (Math.random() < dt * 20) fx(this.ctx, 'dust', p.pos.clone(), { count: 1, size: 0.5 });
  },
  _famResourceEmit(rec, info) {
    // mirror the family resource into the HUD ammo pips when the weapon has no ammo / clip of its own
    const F = this._famInit(); if (!rec || !info?.combat) return;
    if ((F.emitT -= 1 / 60) > 0) return; F.emitT = 0.1;
    if (rec.clip > 0 || Number.isFinite(this.eq?.ammo?.(rec.id))) return;
    const fx = this._fx(rec); let v = null, max = 0;
    switch (info.family) { case 'bows': v = F.quiver; max = 12 + (fx.quiver || 0); break; case 'streams': v = Math.round(F.tank * 10); max = Math.round((4 + (fx.tank || 0)) * 10); break; case 'lobbers': v = F.shells; max = 6 + (fx.shells || 0); break;
      case 'shields': v = F.guardPips; max = 3 + (fx.guard || 0); break; case 'twins': v = F.flurry; max = 10 + (fx.flurryCap || 0); break; case 'instruments': v = F.groove; max = 4 + (fx.groove || 0); break;
      case 'flails': v = F.momentum; max = 5; break; case 'blasters': if (info.archetype === 'repeater') { v = Math.round((1 - F.heat) * 10); max = 10; } break; case 'trappers': v = (3 + (fx.devices || 0)) - F.devices.length; max = 3 + (fx.devices || 0); break; }
    if (v == null) return;
    const key = rec.id + ':' + v + '/' + max; if (key === F.lastRes) return; F.lastRes = key;
    emitSafe(this.ctx, 'ammo', { id: rec.id, ammo: Infinity, clip: v, clipSize: max, family: info.family, resource: true });
  },
};
Object.assign(FamilyVerbs, {
  _comboOf(rec, n) {
    const key = rec.id + ':' + n; if (this._comboKey === key) return this._comboVal;
    const base = rec.combo, out = [];
    for (let i = 0; i < Math.max(1, n); i++) { const st = base[i % base.length]; out.push(i < base.length ? st : { ...st, damage: st.damage * 0.8, anim: ['slashR', 'slashL', 'thrust'][i % 3] }); }
    if (n > base.length) out[n - 1] = { ...out[n - 1], damage: Math.max(out[n - 1].damage, base[base.length - 1].damage), knock: Math.max(out[n - 1].knock, 8) };
    this._comboKey = key; this._comboVal = out; return out;
  },
  _groundWave(rec, len) {
    // Echo Blade finisher: a ground wave that travels `len` m in four slam pulses
    const p = this.player, yaw = p.yaw, o = p.pos.clone(), ex = new Set();
    for (let i = 1; i <= 4; i++) this._later(0.06 * i, () => { const d = (len / 4) * i, pt = new THREE.Vector3(o.x + Math.sin(yaw) * d, o.y, o.z + Math.cos(yaw) * d); this._sweep(rec, 'slam', { point: pt, radius: 1.1, base: { kind: 'slash', damage: 1, knock: 6, launch: 3 }, exclude: ex }); fx(this.ctx, 'slashArc', pt.clone().setY(pt.y + 0.3), { size: 1, color: this.trailColor(rec) }); fx(this.ctx, 'dust', pt, { count: 4 }); });
  },
  _swapStrike(rec) {
    // the incoming weapon's entry move (B0.1): melee = a quick wide arc, ranged = an instant shot
    const info = this.famInfo(rec); if (!info?.combat) return;
    if (rec.kind === 'ranged' && rec.projectile) this._famShot(rec, { power: 1.1 });
    else { const st = rec.combo[0] || { range: 1.8 }; this._sweep(rec, 'arc', { range: st.range, arcDeg: 160, base: { kind: st.hit || 'slash', damage: 1.3, knock: 7 } }); this.player.model?.swingAnim?.({ anim: 'spin', dur: 0.3, active: [0.02, 0.2], color: this.trailColor(rec), kind: rec.kind }); }
    fx(this.ctx, 'sparkle', this.player.pos.clone().setY(this.player.pos.y + 1), { count: 10, color: rec.color }); play(this.ctx, 'whoosh', { pos: this.player.pos, pitch: 1.3 });
    this.ctx.combat?.emit?.('swapStrike', { weapon: rec.id, family: info.family });
  },
  _famUse(rec) {
    // onUse weapons still feed family resources: instrument groove (on / off beat), flail momentum, fist heat
    const info = this.famInfo(rec), F = this._famInit(); if (!info?.combat) return;
    if (info.family === 'instruments') { const on = this._onBeat(this._fx(rec).beatWin || 0); F.groove = on ? Math.min(4 + (this._fx(rec).groove || 0), F.groove + 1) : Math.max(0, F.groove - 1); if (on) { fx(this.ctx, 'ring', this.player.pos.clone().setY(this.player.pos.y + 0.4), { color: 0xff6ad5, size: 1.4 + F.groove * 0.4 }); this.ctx.combat?.emit?.('perfect', { weapon: rec.id, kind: 'beat' }); if (F.groove >= 4 + (this._fx(rec).groove || 0) && this._fx(rec).grooveSpell && this.ctx.spells) { this.ctx.spells.freeNext = (this.ctx.spells.freeNext || 0) + 1; F.groove = 0; toast(this.ctx, 'Full Groove: your next spell is free'); } } }
    if (info.family === 'flails') { F.momentum = Math.min(5, F.momentum + 1); F.momT = 1.2; }
    if (info.family === 'instruments' && (info.archetype === 'strings' || info.archetype === 'bell')) this._noteVerb(rec, info);
    this.ctx.combat?.emit?.('weaponSwing', { weapon: rec.id, step: 0, shape: 'use', heavy: false, family: info.family });
  },
  // Strings: a note that targets one creature (stun, longer on the beat); Bell: a short ring that answers (staggers) on the beat
  _noteVerb(rec, info) {
    const p = this.player, ctx = this.ctx, on = this._onBeat(this._fx(rec).beatWin || 0);
    if (info.archetype === 'bell') { if (on) this._sweep(rec, 'ring', { range: 1.8, base: { kind: 'blunt', damage: 0.6, knock: 5, stagger: 2 } }); return; }
    let best = null, bs = -Infinity; const fx0 = Math.sin(p.yaw), fz0 = Math.cos(p.yaw);
    for (const e of ctx.world?.entitiesInRadius?.(p.pos, 7, (x) => x.isActor && x !== p && !x.dead && !x.isPal && !x.friendly && !x.isProjectile) || []) { const dx = e.pos.x - p.pos.x, dz = e.pos.z - p.pos.z, d = Math.hypot(dx, dz) || 1; const dot = (dx * fx0 + dz * fz0) / d; if (dot < 0.5) continue; const sc = dot * 2 - d / 7; if (sc > bs) { bs = sc; best = e; } }
    if (!best) return;
    try { best.onHit?.({ kind: 'blunt', damage: on ? 1 : 0.5, knock: 1, from: p, dir: _a.set(Math.sin(p.yaw), 0, Math.cos(p.yaw)).clone(), pos: best.pos.clone(), weapon: rec.id }, ctx); } catch (e) { console.error(e); } this._struck(rec, [best]);
    if ('stopT' in best) best.stopT = Math.max(best.stopT || 0, on ? 2 : 0.8);
    fx(ctx, 'star', _b.set(best.pos.x, best.pos.y + (best.height || 1.2) + 0.3, best.pos.z), { count: on ? 6 : 3, color: 0xff6ad5 });
  },
  _guardChip(rec) {
    const F = this._famInit(); F.guardT = 0; F.guardPips = Math.max(0, F.guardPips - 1);
    if (F.guardPips <= 0) { F.guardBrokenT = 1.2; F.guardPips = 0; this.blocking = false; this.player.model?.blockPose?.(false); try { this.player.stun?.(1); } catch (e) {} play(this.ctx, 'break', { pos: this.player.pos, pitch: 0.8 }); toast(this.ctx, 'Guard broken!'); this._later(1.2, () => { F.guardPips = 3 + (this._fx(rec).guard || 0); }); }
  },
  _onParry(rec, src) {
    const F = this._famInit(), ctx = this.ctx; F.parryT = handTime(ctx);
    try { ctx.spells?.addMana?.(20); } catch (e) {}
    ctx.combat?.emit?.('parry', { weapon: rec?.id ?? null, source: src?.rec?.id ?? src?.part?.type ?? 'hit', kind: 'guard' });
    if (rec && this._fx(rec).parryCone) this._sweep(rec, 'cleave', { range: 3.5, width: 1.4, base: { kind: 'shock', element: 'shock', damage: 1.5, knock: 10 } });
    const cast = ctx.spells?.imbued; if (cast?.family === 'shields' && cast.weapon===rec?.id) ctx.spells.releaseImbue?.('parry');
  },
  _famCanFire(rec) {
    const info = this.famInfo(rec), F = this._famInit(); if (!info?.combat) return true;
    const infinite = !Number.isFinite(this.eq?.ammo?.(rec.id)) && !(rec.clip > 0);
    const no = (why) => { if (!this._noT || handTime(this.ctx) - this._noT > 0.4) { this._noT = handTime(this.ctx); play(this.ctx, 'empty', { pos: this.player.pos }); if (why) toast(this.ctx, why); } this.cd = 0.25; return false; };
    if (F.jam > 0) return no(null);
    if (info.family === 'bows' && infinite && F.quiver <= 0) return no('Quiver empty: it refills over time');
    if (info.family === 'streams' && F.tank <= 0.05) return no(null);
    if (info.family === 'lobbers' && infinite && F.shells <= 0) return no('Out of shells');
    if (info.archetype === 'repeater' && F.overheatT > 0) return no(null);
    if (info.family === 'trappers' && F.devices.length >= 3 + (this._fx(rec).devices || 0) + 1) return no(null);
    return true;
  },
  _famConsume(rec) {
    const info = this.famInfo(rec), F = this._famInit(); if (!info?.combat) return;
    const infinite = !Number.isFinite(this.eq?.ammo?.(rec.id)) && !(rec.clip > 0);
    if (info.family === 'bows' && infinite) F.quiver = Math.max(0, F.quiver - 1);
    if (info.family === 'streams') { F.tank = Math.max(0, F.tank - 1 / Math.max(1, rec.fireRate)); F.tankRestT = 0; }
    if (info.family === 'lobbers' && infinite) F.shells = Math.max(0, F.shells - 1);
    if (info.archetype === 'repeater' || (info.family === 'blasters' && rec.auto)) { F.heat += 0.06; if (F.heat >= 1) { F.overheatT = 1.2; toast(this.ctx, 'Overheated!'); play(this.ctx, 'fire', { pos: this.player.pos, pitch: 1.6 }); if (this._fx(rec).vent) this._sweep(rec, 'ring', { range: 2.6, base: { kind: 'fire', element: 'fire', damage: 1.2, knock: 8 } }); } }
  },
  _overcharge(rec, info) {
    const eq = this.eq, ctx = this.ctx, p = this.player, n = Math.max(2, rec.clip > 0 ? eq.clip(rec.id) : 4);
    if (rec.clip > 0 && eq.clip(rec.id) <= 0) return;
    const e = this._famShot(rec, { power: 1.3 });
    if (!e) return;
    e.damageMul = (e.damageMul ?? 1) * n * 0.8; e.pierceLeft = (e.pierceLeft || 0) + (this._fx(rec).overPierce ? 4 : 1);
    if (e.object3D) e.object3D.scale.setScalar(1.6);
    if (rec.clip > 0) { for (let i = 0; i < n; i++) eq.useAmmo(rec.id); this._startReload(rec); }
    const f = this._fwd(_d); if (!p.grounded) p.vel.y = Math.max(p.vel.y, 7 * (info.arch?.p?.hop ?? 1)); p.vel.x -= f.x * 6; p.vel.z -= f.z * 6;
    try { ctx.camera?.shake?.(0.3, 160); } catch (err) {} fx(ctx, 'ring', this._muzzle(_e).clone(), { color: rec.color, size: 1.2 }); play(ctx, 'explode', { pos: p.pos, pitch: 1.4, volume: 0.6 });
    ctx.combat?.emit?.('overcharge', { weapon: rec.id, n });
  },
  _channel(dt, rec, info) {
    const F = this._famInit(), ctx = this.ctx, p = this.player, S = ctx.spells, A = info.arch?.p || {};
    F.channel = true; S.mana = Math.max(0, S.mana - dt * 12 * (1 + (this._fx(rec).chanCost || 0)));
    if (!p.grounded) p.vel.y = Math.max(p.vel.y, -1);
    if ((F.chanT = (F.chanT ?? 0) - dt) > 0) return; F.chanT = 0.12;
    const el = this.element(rec) || 'magic';
    if (A.cloud) { const tr = this._aimInfo(rec); const pt = tr?.point ? tr.point.clone() : p.pos.clone().add(this._fwd(_d).multiplyScalar(4)); this._sweep(rec, 'slam', { point: pt, radius: 2, base: { kind: el === 'magic' ? 'magic' : el, element: el === 'magic' ? null : el, damage: 0.35, knock: 1 } }); fx(ctx, 'smoke', pt, { count: 3, color: this.trailColor(rec) }); }
    else { this._sweep(rec, 'line', { range: 8, width: 0.6, base: { kind: el === 'magic' ? 'magic' : el, element: el === 'magic' ? null : el, damage: 0.35, knock: 1 }, yaw: this.aiming ? this.faceLock ?? p.yaw : p.yaw }); const m = this._muzzle(_e); for (let i = 1; i <= 6; i++) fx(ctx, 'magic', new THREE.Vector3(m.x + Math.sin(p.yaw) * i * 1.3, m.y, m.z + Math.cos(p.yaw) * i * 1.3), { count: 1, size: 0.6, color: this.trailColor(rec) }); }
    try { ctx.emit?.('mana', { mana: S.mana, maxMana: S.maxMana }); ctx.events?.emit('mana', { mana: S.mana, maxMana: S.maxMana }); } catch (e) {}
  },
});
Object.assign(Loadout.prototype, FamilyVerbs);

// ---------------------------------------------------------------- W3-12 (B6): Flourish finishers (Attack + Special while a style pip is
// held; ctx.style.flourish(family) spends it). One per family: the only way to do each family's biggest move.
Object.assign(Loadout.prototype, {
  _flourish(rec, info) {
    const p = this.player, ctx = this.ctx, fam = info.family, F = this._famInit(), now = ctx.time || 0;
    const foes = (r) => (ctx.world?.entitiesInRadius?.(p.pos, r, (e) => e.isActor && e !== p && !e.dead && !e.dying && !e.isPal && !e.friendly && !e.isProjectile && !e.isProp) || []).sort((a, b) => a.pos.distanceTo(p.pos) - b.pos.distanceTo(p.pos));
    const big = (o) => ({ kind: 'slash', damage: 3, knock: 10, stagger: 12, guardBreak: 3, finisher: true, flourish: fam, ...o });
    const hitE = (e, o) => { try { e.onHit?.({ ...this._famHit(rec, big(o), { finisher: true }), from: p, dir: _b.set(e.pos.x - p.pos.x, 0, e.pos.z - p.pos.z).normalize().clone(), pos: e.pos.clone() }, ctx); } catch (err) { console.error(err); } this._struck(rec, [e]); };
    const ring = (r, col) => fxb(ctx, 'ring', _c.set(p.pos.x, p.pos.y + 0.6, p.pos.z), { color: col ?? rec.color, size: r });
    p.iframes = Math.max(p.iframes || 0, 0.8); ctx.combat?.hitstop?.(0.12); try { ctx.camera?.shake?.(0.35, 260); } catch (e) {}
    play(ctx, 'crit', { pos: p.pos, pitch: 0.9 }); ring(2.4, 0xffd23f);
    const later = (t, fn) => this._later(t, fn);
    switch (fam) {
      case 'blades': { const list = foes(6).slice(0, 6); list.forEach((e, i) => later(i * 0.09, () => { if (e.dead) return; const d = _a.set(e.pos.x - p.pos.x, 0, e.pos.z - p.pos.z).normalize(); const to = e.pos.clone().addScaledVector(d, 1.3); if (p.teleport) p.teleport(to, Math.atan2(d.x, d.z)); hitE(e, { damage: 3 }); fxb(ctx, 'slashArc', e.pos.clone().setY(e.pos.y + 1), { size: 1.6, color: 0xffffff }); })); break; }
      case 'greats': { this._sweep(rec, 'line', { range: 8, width: 1.6, base: big({ kind: 'blunt', damage: 4, launch: 8 }) }); for (let i = 1; i <= 4; i++) ctx.elements?.surface?.(p.pos.clone().addScaledVector(this._fwd(), i * 2), 1.1, 'mud', 6); break; }
      case 'twins': { for (let i = 0; i < 12; i++) later(i * 0.1, () => this._sweep(rec, 'ring', { range: 2.6, base: { kind: 'slash', damage: 0.6, knock: 1, finisher: i === 11 }, exclude: new Set() })); break; }
      case 'polearms': { this._sweep(rec, 'rise', { range: 3, base: big({ kind: 'pierce', launch: 14 }) }); for (const e of foes(3.5)) ctx.elements?.setStatus?.(e, 'lofted', 2); p.vel.y = Math.max(p.vel.y, 14); break; }
      case 'flails': { for (let i = 0; i < 6; i++) later(i * 0.25, () => { this._sweep(rec, 'ring', { range: 4, base: { kind: 'blunt', damage: 1.2, knock: 9 }, exclude: new Set() }); ring(4, rec.color); }); break; }
      case 'bats': { F.parkNext = now + 4; this._sweep(rec, 'cleave', { range: 3, width: 1.6, base: big({ kind: 'blunt', damage: 3, knock: 30, launch: 10 }) }); this._batReflect?.(rec, 3, false, 3); break; }
      case 'shields': { p._cbAutoParry = now + 2; toast(ctx, 'Encore Guard: auto-parry 2 s'); break; }
      case 'bows': { const list = foes(28).filter((e) => this._facingDot(e.pos) > 0.2).slice(0, 8); let prev = this._muzzle(_e).clone(); list.forEach((e, i) => later(i * 0.08, () => { if (e.dead) return; const c = e.pos.clone().setY(e.pos.y + (e.body?.height ?? 1) * 0.8); for (let k = 0; k <= 6; k++) fxb(ctx, 'sparkle', prev.clone().lerp(c, k / 6), { count: 1, color: 0xfff6c8, size: 0.5 }); prev = c; hitE(e, { kind: 'pierce', damage: 3, precise: true, pierceArmor: true, weakMul: 4, pos: c }); })); break; }
      case 'returners': { for (let i = 0; i < 8; i++) later(i * 0.12, () => { const a = (i / 8) * Math.PI * 2; const q = _a.set(p.pos.x + Math.cos(a) * 5, p.pos.y + 1, p.pos.z + Math.sin(a) * 5).clone(); fxb(ctx, 'sparkle', q, { count: 4, color: rec.color }); this._sweep(rec, 'slam', { point: q, radius: 1.8, base: { kind: 'slash', damage: 1.5, knock: 6 }, exclude: new Set() }); }); break; }
      case 'blasters': { for (let i = 0; i < 4; i++) later(i * 0.12, () => this._sweep(rec, 'arc', { range: 12, arcDeg: 50, base: { kind: 'shot', damage: 1.2, knock: 5 }, exclude: new Set() })); break; }
      case 'streams': { const el = this.element(rec) || 'water'; const kind = { fire: 'flame', ice: 'ice', shock: 'charged', water: 'puddle' }[el] || 'puddle'; for (let i = 1; i <= 4; i++) ctx.elements?.surface?.(p.pos.clone().addScaledVector(this._fwd(), i * 2.2), 1.6, kind, 8); this._sweep(rec, 'arc', { range: 9, arcDeg: 60, base: { kind: el, element: el, damage: 1.5, knock: 12 } }); break; }
      case 'lobbers': { const f = this._fwd(); for (let i = 1; i <= 5; i++) later(i * 0.12, () => { try { ctx.combat?.explode?.(p.pos.clone().addScaledVector(f, 2 + i * 2.5), 2.4, { owner: p, damage: 2.5, selfPush: false }); } catch (e) {} }); break; }
      case 'trappers': { for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; const q = p.pos.clone().add(_a.set(Math.cos(a) * 4, 0, Math.sin(a) * 4)); later(0.6 + i * 0.08, () => { try { ctx.combat?.explode?.(q, 2, { owner: p, damage: 2, selfPush: false }); } catch (e) {} }); fxb(ctx, 'sparkle', q.clone().setY(q.y + 0.3), { count: 6, color: 0xff4d4d }); } break; }
      case 'staves': { if (ctx.spells) ctx.spells.freeNext = (ctx.spells.freeNext || 0) + 3; this._sweep(rec, 'ring', { range: 4.5, base: { kind: 'magic', element: this.element(rec) || 'magic', damage: 2, knock: 10 } }); toast(ctx, 'Grand Conduit: next 3 spells are free'); break; }
      case 'fists': { for (let i = 0; i < 10; i++) later(i * 0.08, () => this._sweep(rec, 'arc', { range: 2.2, arcDeg: 90, base: { kind: 'blunt', damage: 0.5, knock: 1 }, exclude: new Set() })); later(0.9, () => this._sweep(rec, 'arc', { range: 2.4, arcDeg: 100, base: big({ kind: 'blunt', damage: 3, launch: 12 }) })); break; }
      case 'instruments': { for (const e of foes(8)) { if ('stopT' in e) e.stopT = Math.max(e.stopT || 0, 2); } try { ctx.signals?.pulse?.('beat'); ctx.events?.emit('crescendo', { pos: p.pos.clone() }); } catch (e) {} for (let i = 0; i < 4; i++) later(i * 0.15, () => ring(3 + i * 2, 0xff6ad5)); if (ctx.spells) ctx.spells.addMana(40); break; }
      default: this._sweep(rec, 'ring', { range: 3, base: big({}) });
    }
    try { ctx.events?.emit('flourish', { family: fam, weapon: rec.id }); } catch (e) {}
  },
});
