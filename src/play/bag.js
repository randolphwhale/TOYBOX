// ctx.bag: Lad's one bag. Everything he keeps and does not wear or hold is in it: potions, meals, bombs, things to bring to someone, crafting
// materials (systems/satchel.js uses this bag too). It is there in every level and needs no other part; the journal shows it once something
// is in it. It stands back where the older RPG kit runs, which has a bag of its own.
//   things { id: how many }   count(id)  add(id, n, { quiet }) -> how many fitted  take(id, n)  use(id) -> '' or why not   does(id) -> what it does here
//   gear [{ uid, key, id, name, gives, on }]   weapons and clothes with a bonus of their own, and charms (systems/items/bonus.js)
//     key 'weapon:<id>' | 'clothes:<slot>:<garment>' | 'charm:<id>'    found(key, bonus, label)   wear(uid): this one counts from now on   his(rec): does he have it?
//     A bonus is felt while he carries the weapon or wears the garment. Of two of a kind one counts. Two charms count at once.
//   buffs() -> what he ate and drank that still works      events 'bag' { id, n }; rules see it through 'itemHeld' and the condition `item`
// Kept in the save: data.bag, data.bonuses, data.opened. A death treats them like weapons and tools (play/stays.js).
import * as THREE from 'three';
import { itemInfo, itemDoes, STACK } from '../systems/items/items.js';
import { rollBonus } from '../systems/items/bonus.js';
import { getWeapon } from '../systems/api.js';
import { effectText, lentMoves } from './effects.js';

const CHARMS = 2, BACK = 5, V = THREE.Vector3; // charms that count at once; seconds Rewind Sand goes back
export function createBag(ctx) {
  const mem = (ctx._bagMem ||= {}), data = () => ctx.save?.data || mem, isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v), rng = () => ctx.rng();
  const things = () => { const d = data(); if (!isObj(d.bag)) d.bag = {}; return d.bag; }, gear = () => { const d = data(); if (!Array.isArray(d.bonuses)) d.bonuses = []; return d.bonuses; };
  const tell = (p) => { B.version++; ctx.events?.emit('bag', p); }, play = (n, o) => ctx.audio?.play?.(n, o), burst = (k, at, o) => ctx.particles?.burst?.(k, at, o);
  const G = () => ctx.growth, uses = () => ({ health: ctx.game?.healthKind, stats: (G()?.stats || []).map((s) => s.id), levels: !!G()?.hasLevels, spells: !!ctx.spells?.deck?.length, map: !!ctx.map?.reveal, friends: !!ctx.pals?.list?.length, helpers: !!ctx.helpers?.list.length });
  const says = (list) => effectText(list, ctx.game?.healthKind); let felt = '', trail = [], tick = 0, regen = 0;
  const wearing = (r) => { const [kind, ...rest] = r.key.split(':'), id = rest.join(':'); return kind === 'charm' || (kind === 'weapon' ? !!ctx.equipment?.carries?.(id) : !!ctx.wardrobe?.wearing?.(id)); };
  const his = (r) => { const [kind, ...rest] = r.key.split(':'), id = rest.join(':'); return kind === 'charm' || (kind === 'weapon' ? !!ctx.equipment?.has?.(id) : !!(ctx.wardrobe?.owns?.(id) || ctx.wardrobe?.wearing?.(id))); };
  const feel = () => { const list = gear().filter((r) => r.on && his(r) && wearing(r)), k = JSON.stringify(list.map((r) => [r.uid, r.gives])); if (k === felt) return; felt = k; if (list.length) ctx.effects?.set('gear', list.flatMap((r) => r.gives)); else ctx.effects?.clear('gear'); };
  { const lent = lentMoves(ctx.level); if (lent.length) ctx.effects?.set('lent', lent.map((id) => ({ id, value: false }))); }
  const B = {
    rewindSkip: true, version: 0, get things() { return things(); }, get gear() { return gear().filter(his); }, get any() { return Object.values(things()).some((n) => n > 0) || B.gear.length > 0; }, uses, wearing,
    once(key, look = false) { const d = data(); if (!isObj(d.opened)) d.opened = {}; if (d.opened[key]) return false; if (!look) d.opened[key] = 1; return true; }, // a chest that opens once in a save
    count: (id) => Math.max(0, things()[id] | 0),
    add(id, n = 1, { quiet = false } = {}) {
      const info = itemInfo(id); if (!info || !(n > 0)) return 0; const had = B.count(id), got = Math.min(STACK[info.group] || 99, had + Math.round(n)) - had; if (got <= 0) return 0; const first = !B.any;
      things()[id] = had + got; tell({ id, n: got }); if (!quiet) { ctx.game?.toast?.(`${info.label}${got > 1 ? ' \u00d7' + got : ''}${first ? ': it is in your bag, in the journal' : ''}`); play('pickup'); }
      return got;
    },
    take(id, n = 1) { if (B.count(id) < n) return false; const t = things(); t[id] -= n; if (t[id] <= 0) delete t[id]; tell({ id, n: -n }); return true; },
    does: (id) => itemDoes(itemInfo(id), uses(), says),
    use(id) {
      const info = itemInfo(id), p = ctx.player, g = ctx.game, d = B.does(id), u = info?.use || {}; if (!info?.use) return 'This is to keep'; if (B.count(id) < 1) return 'You have none left'; if (!p || p.dead) return 'Not now'; if (!d.works) return 'It does nothing here';
      if (d.hearts && g.hearts >= g.maxHearts && !d.list.length && !d.random && Object.keys(u).filter((k) => !['heal', 't', 'meal'].includes(k)).length === 0) return 'Nothing to heal';
      if (u.warp === 'rewind' && !trail.length) return 'Not yet';
      if (d.hearts) { g.heal(d.hearts === Infinity ? g.maxHearts : d.hearts); burst('sparkle', p.pos.clone().setY(p.pos.y + 1), { count: 16, color: 0xff5f8f }); play('heal'); }
      if (d.secs) { let list = d.list; if (d.random) { const s = G().stats; list = [...list, { id: 'stat:' + s[Math.floor(rng() * s.length)].id, value: d.random }]; } ctx.effects?.set(d.meal ? 'meal' : 'brew:' + id, list, { secs: d.secs }); named[d.meal ? 'meal' : 'brew:' + id] = id; }
      if (u.mana) ctx.spells?.addMana?.(u.mana); if (u.cooldowns) for (const s of ctx.spells?.deck || []) s.cd = 0; if (u.air) p.refillAir?.(); if (u.powerup) p.givePowerup?.(u.powerup); if (u.luckroll) { ctx.effects?.set('brew:' + id, [{ id: 'rareDrops', value: 200 }], { secs: 60 }); named['brew:' + id] = id; } if (u.xp) G()?.giveXp(u.xp, 'item');
      if (u.cure) { const s = ctx.elements?.status?.(p); if (s) { s.burn = 0; s.wet = 0; s.stun = 0; } ctx.elements?.extinguish?.(p); }
      if (u.checkpoint) { g.setCheckpoint?.(p.pos.clone(), p.yaw); ctx.save?.commit?.(); } if (u.reveal) ctx.map?.reveal?.(u.reveal); if (u.companion) { ctx.pals?.healAll?.(); ctx.helpers?.item(u); }
      if (u.warp) { const to = u.warp === 'home' ? (g.respawnPoint?.() || g.checkpoint || ctx.worldRef?.spawnPoint)?.pos : trail[0]; if (to) { burst('poof', p.pos.clone(), { count: 14 }); p.teleport ? p.teleport(to) : p.pos.copy(to); burst('sparkle', p.pos.clone().setY(p.pos.y + 1), { count: 20 }); } trail = []; }
      if (u.throw) toss(u.throw); B.take(id); play(info.group === 'throw' ? 'whoosh' : 'pickup', { pitch: 1.2 }); ctx.events?.emit('itemUsed', { id }); return '';
    },
    // a weapon, garment or charm he just got, with what this one does. A better one of the same kind waits beside the old one: he picks in the journal
    found(key, bonus, label = '') {
      const b = rollBonus(bonus, label, rng, { stats: G()?.stats, levels: !!G()?.hasLevels, spells: !!ctx.spells?.deck?.length }); if (!b?.gives.length) return null; const list = gear(), twin = list.find((r) => r.key === key && JSON.stringify(r.gives) === JSON.stringify(b.gives)); if (twin) return twin;
      const uid = 1 + list.reduce((m, r) => Math.max(m, r.uid || 0), 0), r = { uid, key, name: b.name, gives: b.gives, on: false }; list.push(r); const rivals = list.filter((x) => x !== r && x.on && (key.startsWith('charm:') ? x.key.startsWith('charm:') : x.key === key) && his(x)).length;
      if (rivals < (key.startsWith('charm:') ? CHARMS : 1)) r.on = true; feel(); tell({ gear: uid }); return r;
    },
    wear(uid) {
      const r = gear().find((x) => x.uid === uid); if (!r) return false; const charm = r.key.startsWith('charm:');
      if (r.on) r.on = false; else { const same = gear().filter((x) => x.on && (charm ? x.key.startsWith('charm:') : x.key === r.key)); while (same.length >= (charm ? CHARMS : 1)) same.shift().on = false; r.on = true; }
      feel(); tell({ gear: uid }); return true;
    },
    // a placed piece he picked up (parts/): the bonus its maker gave it
    picked(e) { const p = e?.part?.props; if (!p?.$bonus) return null; const id = e.rec?.id && getWeapon(e.rec.id) ? e.rec.id : null; if (id) return B.found('weapon:' + id, p.$bonus, e.rec.label); return p.gives ? B.found('clothes:' + p.gives, p.$bonus, e.def?.label) : null; },
    // what rules and doors gave him by a name of their own: only to keep
    named: () => Object.entries(ctx.rules?.inventory?.all?.() || {}).filter(([k, n]) => n > 0 && ctx.rules.inventory.own?.(k)).map(([label, n]) => ({ label, n })),
    buffs: () => (ctx.effects?.sources() || []).filter((s) => s.source === 'meal' || s.source.startsWith('brew:')).map((s) => ({ id: named[s.source] || s.source.slice(5), left: s.left, text: says(s.list) })),
    update(dt) {
      feel(); const p = ctx.player; if (!p || p.dead) return; if ((tick += dt) >= 0.5) { tick = 0; if (p.grounded) { trail.push(p.pos.clone()); while (trail.length > BACK * 2) trail.shift(); } }
      const r = ctx.effects?.total('regen') || 0, g = ctx.game; if (r > 0 && g.hearts < g.maxHearts) { regen += (r * dt) / 60; const step = g.healthKind?.points ? 1 / g.healthKind.hit : 1; if (regen >= step) { const n = Math.floor(regen / step) * step; regen -= n; g.heal(n); } } else regen = 0;
    },
    dispose() { for (const f of offs) f?.(); ctx.effects?.clear('gear'); },
  };
  const named = {}; // which item gave a timed effect
  // thrown ahead of him, at a foe if one is near there
  function toss(t) {
    const p = ctx.player, at = p.pos.clone().add(new V(Math.sin(p.yaw), 0, Math.cos(p.yaw)).multiplyScalar(3.2)); at.y += 0.4; const foes = (c, r) => [...(ctx.world?.entitiesInRadius?.(c, r, (e) => e.isEnemy && !e.dead && !e.inactive && !e.isPal && !e.friendly) || [])];
    const near = foes(at, 6).sort((a, b) => a.pos.distanceTo(at) - b.pos.distanceTo(at))[0]; if (near) at.copy(near.pos).setY(near.pos.y + 0.4);
    burst(t.fx || 'poof', at, { count: 22, size: t.r / 2 }); burst('ring', at.clone().setY(at.y - 0.3), { size: t.r / 2.5 }); play(t.kind === 'explosion' ? 'explosion' : 'pop', { pos: at });
    for (const f of foes(at, t.r)) { if (t.dmg > 0) try { f.onHit?.({ kind: t.kind === 'explosion' ? 'blunt' : t.kind, element: t.element, damage: t.dmg, from: p, knock: t.knock || 6, dir: f.pos.clone().sub(at).setY(0).normalize() }, ctx); } catch (e) { console.error('[bag]', e); } if (t.stun && !f.dead) f.knockT = Math.max(f.knockT || 0, t.stun); }
  }
  const offs = [ctx.events?.on?.('respawn', () => { trail = []; })];
  ctx.rewind?.add({ name: 'bag', after: () => { felt = ''; trail = []; feel(); B.version++; } });
  feel(); return B;
}
