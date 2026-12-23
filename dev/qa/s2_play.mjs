// Sweep S2 (play systems). Headless "does it work" checker over EVERYTHING the hero does in play, enumerated from the registry by
// category so nothing is skipped. Each section is a class of defect the v3 sweep found or must keep away:
//   mounts      every mountable: get on (from 4 sides), drive (fwd / steer / hop), get off, walk away, get back on; no NaN, no falling through
//   watercraft  every mountable parked on deep water: it floats at the waterline (crafts used to sink to the bed), ride, get off
//   enemies     every enemy: 6 s of AI (no NaN / fall-through), killable by some hero attack (or a known mechanic boss), removed cleanly
//               (no orphan scene objects); territory: an enemy placed in a camp chases inside and returns (never > 3.5 m outside)
//   gear        every gear pickup: pick up, attack x5, hold, aimed shots, jump, drop, re-pick; no stuck aim / faceLock / control lock
//   spells      every spell card: add, cast x4 + aimed, 25 s for effects / summons to end; hero ends walkable, visible, normal size
//   items       every item / powerup: touch + interact + 10 s of play + restart, no errors; carryables: pick up, throw, drop
//   contraptions every contraption / obstacle / logic / water / sports part: hero rides it then plays on it 15 s: never NaN,
//               never below the floor, never embedded in a solid for > 0.75 s
//   ride        every $motion kind on a block and a moving_platform: the hero stays put relative to it (carry)
//   water       pools / blobs / tubes / sea / currents: swim (surface, under, blob), then get out
//   climb       every climbable from 4 sides (+ on movers): grabs, climbs, lets go; Retry / teleport / an entity moving the hero
//               off a ladder never snaps them back onto it (stale contact lists)
//   checkpoint  respawn follows a checkpoint on a moving platform, skips one whose platform vanished or that hangs over the void
//               (no death loop), both respawn paths
//   logic       every logic gate fires as documented
//   objectives  collect all / defeat all / reach goal gate / survive win the level
//   longrun     the Party showcase played 40 s by a bot: entity count stays bounded (knocked pins used to pile up)
// Usage: node dev/qa/s2_play.mjs [--only=mounts,enemies] [--sample=N (every Nth def)] [--json] [--soft]
//   --only tokens that are not section names shard the defs: a franchise id ('tide') or an id prefix ('kart_', 'pz_'), e.g.
//   --only=enemies,tide (enemies of tide only) or --only=realm (every def section, realm defs only; fixed scenes skipped). Takes a heavy-test slot (lib.mjs).
import { finish, log, opt, silence, seedRandom, showcases, makeWorld, heavySlot, onlyTokens, defMatches } from './lib.mjs';
heavySlot('s2_play');
import { mkWorld, P, flat, registry, quiet, THREE, lcg } from '../A/movement.lib.mjs';

await registry.ensureAll?.();
const SECTIONS = ['mounts', 'watercraft', 'enemies', 'territory', 'gear', 'spells', 'items', 'contraptions', 'ride', 'water', 'climb', 'checkpoint', 'logic', 'objectives', 'longrun'];
const ALL_ONLY = (opt('only', '') || '').split(',').filter(Boolean);
const ONLY = ALL_ONLY.filter((x) => SECTIONS.includes(x)); // sections
const SHARD = onlyTokens(SECTIONS); // franchise ids / id prefixes
const SAMPLE = Math.max(1, +opt('sample', 1) || 1);
// sections that enumerate defs; a shard-only run (--only=tide) runs just these, so parallel shards do not repeat the fixed scenes
const DEF_SECTIONS = ['mounts', 'watercraft', 'enemies', 'territory', 'gear', 'spells', 'items', 'contraptions'];
const want = (s) => (ONLY.length ? ONLY.includes(s) : !SHARD.length || DEF_SECTIONS.includes(s));
const sample = (arr) => arr.filter((d) => !d?.id || defMatches(d, SHARD)).filter((_, i) => i % SAMPLE === 0);
const fin = (v) => !!v && Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z);
const defsOf = (...cats) => sample(registry.allDefs().filter((d) => cats.includes(d.category) && !d.hidden));
const tap = (s, k) => s.run(2, (f) => (f === 0 ? s.inp.press(k) : s.inp.release(k)));
const results = []; const offenders = []; const metrics = {};
const section = (name, fn) => {
  if (!want(name)) return;
  const t0 = Date.now(); const bad = [];
  let n = 0; try { n = fn(bad) || 0; } catch (e) { bad.push('section threw: ' + (e.stack || e).toString().slice(0, 300)); }
  const secs = ((Date.now() - t0) / 1000).toFixed(0);
  results.push({ name, n, bad: bad.length }); metrics[name] = { checked: n, bad: bad.length, secs: +secs };
  log(`${bad.length ? 'FAIL' : 'PASS'} ${name}: ${n} checked, ${bad.length} bad (${secs} s)`);
  for (const b of bad) { log('   - ' + b); offenders.push(name + ': ' + b); }
};
const dispose = (w) => quiet(() => w.dispose());
// wait until a left-alone mount has come to rest (still for 2 s): rail carts pause at the rail end, then reappear at home
const settle = (s, ent, max = 900) => { const q = ent.pos.clone(); let still = 0; for (let k = 0; k < max && still < 200; k += 10) { s.run(10); still = ent.pos.distanceTo(q) < 0.02 ? still + 10 : 0; q.copy(ent.pos); } };

// ------------------------------------------------------------------ mounts
section('mounts', (bad) => {
  let n = 0;
  for (const d of defsOf('mounts', 'vehicles')) {
    let s; try { s = mkWorld([...flat(400), P(d.id, [0, 0, 2.2])], [0, 0.05, 0], 0, { silent: true }); } catch (e) { bad.push(d.id + ': construct ' + e.message); continue; }
    const { w, p, inp } = s; const ent = w.entities.find((e) => e.part?.type === d.id);
    if (!ent?.mountable) { dispose(w); continue; }
    n++; const issues = []; s.run(30);
    // from four sides: walk at it and press Interact once close
    for (const ang of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      if (p.mounted) { s.run(30); tap(s, 'action'); s.run(40); if (p.mounted) { issues.push('Interact does not get off'); break; } }
      settle(s, ent); // rail carts etc. roll back home once left: approach where it ends up, not where it was
      p.teleport([ent.pos.x + Math.sin(ang) * 5, ent.pos.y + 0.05, ent.pos.z - Math.cos(ang) * 5], 0); s.run(5);
      let got = false;
      // walk up to it like a player (stop within 1.6 m of its centre, settle, press Interact)
      // (3 tries: wild mounts shy away and wander, so a player would simply walk up again)
      for (let tries = 0; tries < 3 && !got; tries++) {
        for (let k = 0; k < 300; k++) {
          const dx = ent.pos.x - p.pos.x, dz = ent.pos.z - p.pos.z, dd = Math.hypot(dx, dz) || 1;
          if (dd < 1.6) break;
          inp.move.x = -dx / dd * 0.5; inp.move.z = dz / dd * 0.5; s.run(1);
        }
        inp.move.x = inp.move.z = 0; s.run(tries ? 2 : 15); tap(s, 'action'); s.run(5); got = !!p.mounted;
      }
      inp.move.x = inp.move.z = 0;
      if (!got) issues.push('cannot get on from ' + Math.round(ang * 57.3) + ' deg');
    }
    if (p.mounted) {
      const m = p.mounted, p0 = (m.pos || p.pos).clone();
      // drive (fliers cruise on with no throttle, so the test floor is 800 m wide: getting off must land on it, not off the world)
      const thr = () => 1;
      s.run(150, () => { inp.move.z = thr(); inp.move.x = 0; });
      s.run(60, (f) => { inp.move.z = thr(); inp.move.x = f < 30 ? 1 : -1; });
      tap(s, 'jump'); s.run(60, () => { inp.move.z = thr(); inp.move.x = 0; }); inp.move.z = inp.move.x = 0; s.run(90);
      const moved = (m.pos || p.pos).distanceTo(p0);
      const rail = /cart|handcar|minecart|boat/.test(d.id); // needs rails / water
      if (!fin(p.pos) || (m.pos && !fin(m.pos))) issues.push('NaN');
      if (moved < 1 && !rail) issues.push('barely moved ' + moved.toFixed(2));
      if ((m.pos?.y ?? p.pos.y) < -5) issues.push('fell through the floor');
      tap(s, 'action'); s.run(60);
      if (p.mounted) { s.run(40, () => { inp.action.held = true; }); inp.release('action'); s.run(5); }
      if (p.mounted) issues.push('cannot get off');
      else {
        const q0 = p.pos.clone(); s.run(60, () => { inp.move.z = -1; }); inp.move.z = 0;
        if (p.pos.distanceTo(q0) < 1) issues.push('stuck after getting off (' + p.state + ')');
        if (!p.grounded) { s.run(120); if (!p.grounded) issues.push('not grounded after getting off (' + p.state + ')'); }
        if (!p.model?.root?.visible) issues.push('hero invisible after getting off');
        s.run(30); const fy = m.yaw || 0; p.teleport([m.pos.x - Math.sin(fy) * 1.2, m.pos.y + 0.05, m.pos.z - Math.cos(fy) * 1.2], fy); s.run(3);
        tap(s, 'action'); s.run(10); if (!p.mounted) issues.push('cannot get back on'); else { tap(s, 'action'); s.run(30); }
      }
    }
    if (s.errs.length) issues.push('errors: ' + s.errs[0].slice(0, 160));
    if (issues.length) bad.push(d.id + ': ' + issues.join('; '));
    dispose(w);
  }
  return n;
});

// ------------------------------------------------------------------ watercraft (everything rideable parked on deep water)
section('watercraft', (bad) => {
  let n = 0;
  for (const d of defsOf('mounts', 'vehicles')) {
    if (d.id === 'hang_glider') continue; // parts/vehicles.js Glider: no water handling (HOOKS3 sweep request)
    const s = mkWorld([P('block', [0, -12, 0], { scale: [80, 1, 80] }), P('water_sea', [0, 0, 0]), P(d.id, [0, 0.1, 2.2])], [0, 0.3, 0], 0, { silent: true });
    const { w, p, inp } = s; const e = w.entities.find((x) => x.part?.type === d.id);
    if (!e?.mountable) { dispose(w); continue; }
    n++; const issues = []; s.run(60);
    if (e.pos.y < -2.5) issues.push('parked on water it sinks to y ' + e.pos.y.toFixed(1));
    p.teleport([e.pos.x, e.pos.y + 0.2, e.pos.z - 1.2], 0); s.run(3); tap(s, 'action'); s.run(10);
    if (p.mounted) {
      s.run(180, () => { inp.move.z = 1; }); inp.move.z = 0; s.run(30);
      if (!fin(e.pos)) issues.push('NaN'); else if (e.pos.y < -3) issues.push('ridden it dives under water to y ' + e.pos.y.toFixed(1));
      tap(s, 'action'); s.run(90); if (p.mounted) issues.push('cannot get off');
    }
    if (s.errs.length) issues.push('errors: ' + s.errs[0].slice(0, 160));
    if (issues.length) bad.push(d.id + ': ' + issues.join('; '));
    dispose(w);
  }
  return n;
});

// ------------------------------------------------------------------ enemies
const KINDS = ['slash', 'stomp', 'pound', 'fire', 'explosion', 'dive', 'shot', 'blunt', 'ice'];
// mechanic bosses / hazards that ignore plain hits by design (they have a puzzle or are indestructible)
const MECHANIC = new Set(['tide_eel_dart', 'volt_taser_cable', 'volt_firewall']);
section('enemies', (bad) => {
  let n = 0;
  for (const d of defsOf('enemies')) {
    let s; try { s = mkWorld([...flat(100), P(d.id, [0, 0, 8])], [0, 0.05, 0], 0, { silent: true }); } catch (e) { bad.push(d.id + ': construct ' + e.message); continue; }
    const { w, p } = s; const e = w.entities.find((x) => x.part?.type === d.id);
    if (!e?.isEnemy || typeof e.onHit !== 'function') { if (s.errs.length) bad.push(d.id + ': errors ' + s.errs[0].slice(0, 160)); dispose(w); continue; }
    n++; p.hp = p.maxHp = 99; const issues = []; const root = w.ctx.root || w.ctx.scene;
    s.run(30); const kids0 = new Set(root.children);
    let minY = 1e9;
    for (let f = 0; f < 360; f++) { s.run(1); if (p.dead) p.respawn(); if (!e.dead && e.pos) minY = Math.min(minY, e.pos.y); }
    if (!fin(e.pos)) issues.push('NaN position');
    if (minY < -3) issues.push('fell through the floor (y ' + minY.toFixed(1) + ')');
    let how = null;
    for (const kind of KINDS) {
      for (let k = 0; k < 30 && !e.dead && !e._removed; k++) {
        if (fin(e.pos)) { p.pos.set(e.pos.x, Math.max(0, e.pos.y), e.pos.z - 2); p.vel.set(0, 0, 0); }
        quiet(() => e.onHit({ kind, damage: 3, from: p, dir: e.pos.clone().sub(p.pos).setY(0).normalize() }, w.ctx)); s.run(12);
        if (p.dead) p.respawn();
      }
      if (e.dead || e._removed) { how = kind; break; }
    }
    if (!how && !e.isBoss && !MECHANIC.has(d.id)) issues.push('no hero attack can defeat it');
    s.run(300);
    if (e.dead && w.entities.includes(e)) issues.push('dead but not removed after 5 s');
    if (e.dead && e.object3D?.parent) issues.push('mesh left in the scene after death');
    const ents = new Set(w.entities.map((x) => x.object3D));
    const orphans = root.children.filter((x) => !kids0.has(x) && !ents.has(x) && x.visible !== false && !/^inst/.test(x.name || ''));
    if (orphans.length > 2) issues.push('orphan scene objects ' + orphans.length);
    if (s.errs.length) issues.push('errors: ' + s.errs[0].slice(0, 160));
    if (issues.length) bad.push(d.id + ': ' + issues.join('; '));
    dispose(w);
  }
  return n;
});
section('territory', (bad) => {
  let n = 0;
  const outDist = (z, pos) => { if (z.contains(pos, 0)) return 0; const q = pos.clone(); z.clampInside(q, 0); return Math.hypot(q.x - pos.x, q.z - pos.z); };
  for (const d of defsOf('enemies')) {
    if (d.id === 'territory' || d.id === 'formation') continue;
    let s; try { s = mkWorld([...flat(120), P('territory', [0, 0, 0], { scale: [1.5, 2, 1.5], props: { name: 'camp' } }), P(d.id, [0, 0, 0])], [0, 0.05, -16], 0, { silent: true }); } catch (e) { continue; }
    const { w, p } = s; const e = w.entities.find((x) => x.part?.type === d.id);
    if (!e?.isEnemy || e.isBoss) { dispose(w); continue; }
    s.run(2); const z = e.behavior?.zone; if (!z) { dispose(w); continue; }
    n++; p.hp = p.maxHp = 999;
    let maxOut = 0, outT = 0, maxOutT = 0;
    const step = (frames, at) => { for (let f = 0; f < frames && !e.dead; f++) { p.pos.set(at[0], 0.05, at[2]); p.vel.set(0, 0, 0); s.run(1); if (p.dead) p.respawn(); const o = outDist(z, e.pos); maxOut = Math.max(maxOut, o); if (o > 1.5) { outT += 1 / 60; maxOutT = Math.max(maxOutT, outT); } else outT = 0; } };
    step(240, [0, 0, -16]); step(300, [2, 0, -2]); step(600, [0, 0, -22]);
    const endOut = e.dead ? 0 : outDist(z, e.pos);
    if (!e.dead && (maxOut > 3.5 || endOut > 1 || maxOutT > 9)) bad.push(d.id + ': leaves its territory (max ' + maxOut.toFixed(1) + ' m out, ends ' + endOut.toFixed(1) + ' m out)');
    if (s.errs.length) bad.push(d.id + ': errors ' + s.errs[0].slice(0, 160));
    dispose(w);
  }
  return n;
});

// ------------------------------------------------------------------ gear
section('gear', (bad) => {
  let n = 0;
  for (const d of defsOf('gear')) {
    if (!d.weaponId) continue;
    const rec = registry.getWeapon(d.weaponId); const issues = [];
    const s = mkWorld([...flat(80), P(d.id, [0, 0, 1.5]), P('enemy_walker', [0, 0, 4.5])], [0, 0.05, 0], 0, { silent: true });
    s.w.level.settings.onDeath = 'keep'; // the idle hero may die on the way; this checks the drop, not the rewind
    const { w, p, inp } = s; n++; p.hp = p.maxHp = 99; const eq = w.ctx.equipment;
    s.run(40, () => { inp.move.z = 0.5; }); inp.move.z = 0; s.run(10);
    if (!eq?.has?.(d.weaponId)) issues.push('not picked up');
    else {
      p.teleport([0, 0.05, 2.6], 0); s.run(5);
      for (let k = 0; k < 5; k++) { tap(s, 'attack'); s.run(30); }
      s.run(90, () => { inp.attack.held = true; }); inp.release('attack'); s.run(30);
      for (let k = 0; k < 3; k++) { s.run(2, (f) => { inp.aim.held = true; if (f === 0) inp.press('attack'); else inp.release('attack'); }); s.run(25, () => { inp.aim.held = true; }); }
      inp.release('aim'); s.run(10);
      tap(s, 'jump'); s.run(60, () => { inp.jump.held = true; }); inp.release('jump'); s.run(360);
      if (!fin(p.pos)) issues.push('hero NaN'); else if (p.pos.y > 30) issues.push('hero flew away');
      const live = w.entities.filter((x) => x.isProjectile && x.owner === p && x.alive !== false && !x.dead).length;
      if (live) issues.push(live + ' hero projectiles still alive after 6 s');
      tap(s, 'drop'); s.run(20);
      if (!eq.has(d.weaponId)) {
        const pk = w.entities.find((x) => x.rec?.id === d.weaponId && x.alive !== false && !x.collected);
        if (!pk) issues.push('dropped but no pickup left in the world');
        else { s.run(120); p.teleport([pk.pos.x, pk.pos.y + 0.05, pk.pos.z]); s.run(20); if (!eq.has(d.weaponId)) issues.push('cannot pick the dropped item back up'); }
      }
      if (!p.grounded && !p.dead) { s.run(200); if (!p.grounded && p.stateClass !== 'swim') issues.push('hero never lands (' + p.state + ')'); }
      if (p.loadout?.aiming) issues.push('aim stuck on');
      if (p.loadout?.faceLock != null) issues.push('faceLock stuck');
      if (p.controlLock > 0.5) issues.push('control locked');
    }
    if (s.errs.length) issues.push('errors: ' + s.errs[0].slice(0, 160));
    if (issues.length) bad.push(d.id + ' [' + rec?.kind + ']: ' + issues.join('; '));
    dispose(w);
  }
  return n;
});

// ------------------------------------------------------------------ spells
section('spells', (bad) => {
  let n = 0;
  for (const d of defsOf('spells')) {
    const s = mkWorld([...flat(80), P(d.id, [0, 0, 1.5]), P('enemy_walker', [0, 0, 6])], [0, 0.05, 0], 0, { silent: true });
    const { w, p, inp } = s; const card = w.entities.find((x) => x.part?.type === d.id);
    if (card?.constructor?.name !== 'SpellPickup') { dispose(w); continue; }
    n++; p.hp = p.maxHp = 99; const issues = []; const sp = w.ctx.spells;
    const en = w.entities.find((x) => x.part?.type === 'enemy_walker'); en.think = () => en.stopH(1 / 60, 60);
    s.run(40, () => { inp.move.z = 0.5; }); inp.move.z = 0; s.run(10);
    const idx = sp.deck.findIndex((c) => c.id === card.rec.id);
    if (idx < 0) issues.push('not added to the deck');
    else {
      sp.select?.(idx); p.teleport([0, 0.05, 2.5], 0); s.run(3);
      for (let k = 0; k < 4; k++) { sp.mana = sp.maxMana; tap(s, 'cast'); s.run(80); }
      sp.mana = sp.maxMana; s.run(2, (f) => { inp.aim.held = true; if (f === 0) inp.press('cast'); else inp.release('cast'); }); s.run(30, () => { inp.aim.held = true; }); inp.release('aim');
      s.run(60 * 25);
      if (!fin(p.pos)) issues.push('hero NaN'); else if (p.pos.y > 40 || p.pos.y < -5) issues.push('hero ended at y ' + p.pos.y.toFixed(1));
      const live = w.entities.filter((x) => x.isProjectile && x.owner === p && x.alive !== false && !x.dead).length;
      if (live) issues.push(live + ' projectiles alive after 25 s');
      if (Math.abs((p.scale ?? 1) - 1) > 0.01) issues.push('hero size stuck at ' + p.scale);
      if (p.invincible) issues.push('hero still invincible after 25 s');
      if (!p.model?.root?.visible) issues.push('hero invisible');
      if (p.controlLock > 0.5) issues.push('control locked');
      en.dead || en.setActive?.(false, { fx: false });
      // a summon-a-ride spell (Wave Rider) leaves the hero riding, as designed: get off the way a player does, then walk (a ride's
      // own driving is the mounts section's job; W3-01 class rides such as boards do not reverse, so 'back' there is a brake)
      if (p.mounted) { tap(s, 'action'); s.run(30); if (p.mounted) issues.push('cannot get off the summoned ride'); }
      const q0 = p.pos.clone(); s.run(60, () => { inp.move.z = -1; }); inp.move.z = 0; if (p.pos.distanceTo(q0) < 1) issues.push('hero cannot walk afterwards (' + p.state + ')');
    }
    if (s.errs.length) issues.push('errors: ' + s.errs[0].slice(0, 160));
    if (issues.length) bad.push(d.id + ': ' + issues.join('; '));
    dispose(w);
  }
  return n;
});

// ------------------------------------------------------------------ items, powerups, carryables
section('items', (bad) => {
  let n = 0;
  for (const d of defsOf('items', 'powerups')) {
    if (d.id === 'start') continue;
    const s = mkWorld([...flat(80), P(d.id, [0, 0, 2])], [0, 0.05, 0], 0, { silent: true });
    const { w, p, inp } = s; const issues = []; n++;
    const e = w.entities.find((x) => x.part?.type === d.id);
    if (!e) { bad.push(d.id + ': builds no entity'); dispose(w); continue; }
    s.run(20); s.run(50, () => { inp.move.z = 0.6; }); inp.move.z = 0; s.run(30); tap(s, 'action'); s.run(30);
    s.run(600, (f) => { inp.move.x = Math.sin(f / 30); inp.move.z = Math.cos(f / 40); if (f % 90 === 0) inp.press('jump'); else inp.release('jump'); });
    inp.move.x = inp.move.z = 0; s.run(240);
    if (!fin(p.pos)) issues.push('hero NaN'); else if (p.pos.y < -5) issues.push('hero fell through the floor');
    if (p.dead) { s.run(200); if (p.dead) issues.push('hero dead and never respawned'); }
    quiet(() => w.restart()); s.run(20);
    if (w.player.powerups?.length) issues.push('powerups survive a restart');
    if (s.errs.length) issues.push('errors: ' + s.errs[0].slice(0, 160));
    if (issues.length) bad.push(d.id + ': ' + issues.join('; '));
    dispose(w);
  }
  // carry: pick up, carry + jump, throw (tap / charged), pick up again, drop
  for (const d of defsOf('items', 'sports', 'obstacles', 'gear', 'contraptions')) {
    const s = mkWorld([...flat(80), P(d.id, [0, 0, 1.3])], [0, 0.05, 0], 0, { silent: true });
    const { w, p, inp } = s; const e = w.entities.find((x) => x.part?.type === d.id);
    if (!e?.carryable) { dispose(w); continue; }
    n++; const issues = []; s.run(20); p.teleport([0, 0.05, 0], 0); s.run(2); tap(s, 'action'); s.run(20);
    const c = p.loadout?.carry;
    if (c?.item !== e) issues.push('cannot pick it up');
    else {
      s.run(60, () => { inp.move.z = 1; }); tap(s, 'jump'); s.run(40); inp.move.z = 0; s.run(30);
      const p0 = e.pos.clone(); tap(s, 'attack'); s.run(10);
      if (c.item === e) { s.run(40, () => { inp.attack.held = true; }); inp.release('attack'); s.run(10); }
      if (c.item === e) issues.push('throw does nothing');
      s.run(240);
      if (!e.dead && e.alive !== false && w.entities.includes(e)) {
        if (!fin(e.pos)) issues.push('prop NaN'); else if (e.pos.y < -3) issues.push('thrown prop fell through the floor'); else if (e.pos.distanceTo(p0) < 1.5) issues.push('throw moved it only ' + e.pos.distanceTo(p0).toFixed(2) + ' m');
        if (e.pos.y > -1) { p.teleport([e.pos.x, 0.05, e.pos.z - 1.1], 0); s.run(30); tap(s, 'action'); s.run(20); if (c.item === e) { tap(s, 'action'); s.run(60); if (c.item) issues.push('Interact does not put it down'); } }
      }
    }
    if (s.errs.length) issues.push('errors: ' + s.errs[0].slice(0, 160));
    if (issues.length) bad.push(d.id + ' (carry): ' + issues.join('; '));
    dispose(w);
  }
  return n;
});

// ------------------------------------------------------------------ contraptions & co: ride it, play on it
section('contraptions', (bad) => {
  let n = 0;
  for (const d of defsOf('contraptions', 'obstacles', 'logic', 'water', 'sports')) {
    let s; try { s = mkWorld([...flat(100), P(d.id, [0, 0, 0])], [0, 0.05, -6], 0, { silent: true }); } catch (e) { bad.push(d.id + ': construct ' + e.message); continue; }
    const { w, p, inp } = s; n++; const issues = []; p.hp = p.maxHp = 999;
    const e = w.entities.find((x) => x.part?.type === d.id);
    s.run(10);
    const g = w.col.groundAt(0.3, 0.2, 60, 60);
    if (g && g.y > 0.3 && g.y < 40) p.teleport([0.3, g.y + 0.05, 0.2]);
    let inside = 0, maxInside = 0, fell = false; const rnd = lcg(7); const probe = new THREE.Vector3();
    for (let f = 0; f < 900; f++) {
      s.run(1, () => {
        if (f < 240) { inp.move.x = 0; inp.move.z = 0; } else { if (f % 40 === 0) { inp.move.x = rnd() * 2 - 1; inp.move.z = rnd() * 2 - 1; } if (f % 70 === 0) inp.press('jump'); else if (f % 70 === 20) inp.release('jump'); }
        if (f > 240 && Math.hypot(p.pos.x, p.pos.z) > 12) { inp.move.x = Math.sign(p.pos.x) * 0.8; inp.move.z = -Math.sign(p.pos.z) * 0.8; }
      });
      if (!fin(p.pos)) { issues.push('hero NaN'); break; }
      if (p.pos.y < -8 && !p.dead) fell = true;
      if (!p.dead && !p.mounted && p.stateClass !== 'climb' && p.stateClass !== 'swim') {
        const ok = w.ctx.world.canStand?.(probe.set(p.pos.x, p.pos.y + 0.15, p.pos.z), p.radius * 0.7, Math.max(0.4, (p.body?.height ?? 1.5) - 0.3), { ignore: p });
        if (ok === false) { inside++; maxInside = Math.max(maxInside, inside); } else inside = 0;
      } else inside = 0;
    }
    if (fell) issues.push('hero fell below the floor');
    if (maxInside > 45) issues.push('hero embedded in a solid for ' + maxInside + ' frames');
    if (e?.pos && !fin(e.pos)) issues.push('part NaN');
    quiet(() => w.restart()); s.run(5);
    if (s.errs.length) issues.push('errors: ' + s.errs[0].slice(0, 160));
    if (issues.length) bad.push(d.id + ': ' + issues.join('; '));
    dispose(w);
  }
  return n;
});

// ------------------------------------------------------------------ ride: every $motion kind carries the hero
section('ride', (bad) => {
  const specs = {
    line: { kind: 'line', to: [8, 0, 0], speed: 3 }, lineUp: { kind: 'line', to: [0, 6, 0], speed: 3 }, lineDown: { kind: 'line', to: [0, -2.5, 0], speed: 4 },
    path: { kind: 'path', pts: [[0, 0, 0], [6, 0, 0], [6, 2, 6], [0, 0, 6]], closed: true, speed: 3, curve: 'smooth' },
    orbit: { kind: 'orbit', radius: 5, period: 8 }, orbitFollow: { kind: 'orbit', radius: 5, period: 6, orient: 'follow' },
    spin: { kind: 'spin', period: 6 }, spinFast: { kind: 'spin', period: 2.5 }, bob: { kind: 'bob', amp: 1.5, period: 2 },
    swing: { kind: 'swing', amp: 30, period: 3 }, wave: { kind: 'wave', amp: 1, length: 8, period: 4 }, pivot: { kind: 'pivot', angle: 90, time: 1.2 },
  };
  let n = 0;
  for (const [name, m] of Object.entries(specs)) for (const type of ['block', 'moving_platform']) {
    const s = mkWorld([...flat(80), P(type, [0, 3, 0], { scale: type === 'block' ? [4, 0.5, 4] : [1, 1, 1], props: { $motion: m } })], [0, 0.05, -20], 0, { silent: true });
    const { w, p } = s; n++; const e = w.entities.find((x) => x.part?.type === type && x.part.pos[1] > 1);
    s.run(5); const g = w.col.groundAt(e.pos.x + 0.6, e.pos.z + 0.4, e.pos.y + 3, 10);
    if (!g) { bad.push(name + '/' + type + ': no top to stand on'); dispose(w); continue; }
    p.teleport([e.pos.x + 0.6, g.y + 0.02, e.pos.z + 0.4]); s.run(10);
    const loc = (o) => { const dx = p.pos.x - e.pos.x, dz = p.pos.z - e.pos.z, c = Math.cos(-e.yaw), sn = Math.sin(-e.yaw); return o.set(dx * c + dz * sn, p.pos.y - e.pos.y, -dx * sn + dz * c); };
    const l0 = loc(new THREE.Vector3()), l = new THREE.Vector3(); let drift = 0, off = false;
    for (let f = 0; f < 600; f++) { s.run(1); loc(l); drift = Math.max(drift, Math.hypot(l.x - l0.x, l.z - l0.z)); if (p.pos.y < 1) off = true; }
    if (off || drift > 0.25) bad.push(name + '/' + type + ': rider not carried (drift ' + drift.toFixed(2) + ' m' + (off ? ', fell off' : '') + ')');
    if (s.errs.length) bad.push(name + '/' + type + ': errors ' + s.errs[0].slice(0, 160));
    dispose(w);
  }
  return n;
});

// ------------------------------------------------------------------ water bodies
section('water', (bad) => {
  const cases = {
    pool: [P('water', [0, 0, 0], { scale: [3, 2, 3] })], round: [P('water_round', [0, 0, 0], { scale: [3, 2, 3] })], poly: [P('water_poly', [0, 0, 0], { scale: [1.5, 1, 1.5] })],
    blob: [P('water_blob', [0, 4, 0], { scale: [1.5, 1.5, 1.5] })], blobMoving: [P('water_blob', [0, 4, 0], { scale: [1.5, 1.5, 1.5], props: { $motion: { kind: 'line', to: [10, 0, 0], speed: 3 } } })],
    blobOrbit: [P('water_blob', [0, 4, 0], { scale: [1.2, 1.2, 1.2], props: { $motion: { kind: 'orbit', radius: 6, period: 8 } } })], tube: [P('water_tube', [0, 0, 0])],
    poolCurrent: [P('water', [0, 0, 0], { scale: [4, 2, 4] }), P('current', [0, 0, 0], { props: { speed: 4 } })], poolWhirl: [P('water', [0, 0, 0], { scale: [4, 2, 4] }), P('whirl', [0, 0, 0])],
    waterfall: [P('water', [0, 0, 0], { scale: [3, 1, 3] }), P('waterfall', [0, 0, 0])],
    poolDeep: [P('water', [0, -6, 0], { scale: [3, 8, 3] })], sea: [P('water_sea', [0, -1, 0])], bubbles: [P('water', [0, -6, 0], { scale: [3, 8, 3] }), P('bubble_stream', [0, -6, 0])],
  };
  let n = 0;
  for (const [name, parts] of Object.entries(cases)) {
    const deep = ['sea', 'poolDeep', 'bubbles'].includes(name);
    const floor = deep ? [P('block', [0, -9, 0], { scale: [80, 1, 80] }), P('block', [14, -9, 0], { scale: [8, 9.6, 30] })] : flat(80);
    const s = mkWorld([...floor, ...parts], [0, 8, 0], 0, { silent: true });
    const { w, p, inp } = s; n++; p.hp = p.maxHp = 99; const rnd = lcg(3); let swimF = 0, nan = false;
    for (let f = 0; f < 1200; f++) {
      s.run(1, () => {
        if (f % 50 === 0) { inp.move.x = rnd() * 2 - 1; inp.move.z = rnd() * 2 - 1; }
        const ph = Math.floor(f / 150) % 4; inp.crouch.held = ph === 0; inp.jump.held = ph === 1;
        if (ph === 3 && f % 20 === 0) inp.press('jump'); else if (ph === 3 && f % 20 === 5) inp.release('jump');
        if (Math.hypot(p.pos.x, p.pos.z) > 7) { inp.move.x = Math.sign(p.pos.x); inp.move.z = -Math.sign(p.pos.z); }
      });
      if (!fin(p.pos)) { nan = true; break; }
      if (p.stateClass === 'swim') swimF++;
    }
    let out = false;
    for (let f = 0; f < 600 && !out; f++) { s.run(1, () => { inp.move.x = -1; inp.move.z = 0; inp.crouch.held = false; inp.jump.held = f % 30 < 15; if (f % 30 === 0) inp.press('jump'); }); if (p.stateClass !== 'swim' && p.grounded && !p.water) out = true; }
    const issues = [];
    if (nan) issues.push('hero NaN'); if (!swimF) issues.push('never swam'); if (!out) issues.push('could not get out (' + p.state + ' y ' + p.pos.y.toFixed(1) + ')');
    if (s.errs.length) issues.push('errors: ' + s.errs[0].slice(0, 160));
    if (issues.length) bad.push(name + ': ' + issues.join('; '));
    dispose(w);
  }
  return n;
});

// ------------------------------------------------------------------ climbing
section('climb', (bad) => {
  const items = [['ladder', {}], ['climb_net', {}], ['climb_vines', {}], ['climb_wall', {}, [180]], ['climb_pole', {}], ['monkey_bars', {}], ['ceiling_grate', {}], ['climb_rope', {}],
    ['ladder', { $motion: { kind: 'line', to: [6, 0, 0], speed: 2 } }], ['climb_net', { $motion: { kind: 'bob', amp: 1, period: 3 } }]];
  let n = 0;
  for (const [id, props, sides] of items) {
    for (const ang of sides || [0, 180]) {
      const a = ang * Math.PI / 180;
      const s = mkWorld([...flat(60), P(id, [0, 0, 0], { props })], [Math.sin(a) * 3, 0.05, -Math.cos(a) * 3], 0, { silent: true });
      const { w, p, inp } = s; s.camYaw = -a; p.yaw = -a; n++;
      const e = w.entities.find((x) => x.part?.type === id); let grabbed = false;
      for (let f = 0; f < 420; f++) {
        s.run(1, () => {
          inp.move.z = 1; inp.move.x = 0;
          const hd = Math.hypot(p.pos.x - e.pos.x, p.pos.z - e.pos.z);
          if (!grabbed && p.grounded && hd < 1.0 && !inp.jump.held) inp.press('jump');
          if (!grabbed && !p.grounded) inp.jump.held = true; else if (p.grounded) inp.jump.held = false;
          if (!grabbed && hd > 2.5 && f > 60) inp.move.z = 0;
        });
        if (p.stateClass === 'climb') grabbed = true;
      }
      const issues = [];
      if (!grabbed) issues.push('never grabbed');
      if (grabbed && p.stateClass === 'climb') {
        // the three ways off that do not go through the climb states: Retry, teleport, an entity writing pos
        const ways = [['Retry', () => p.respawn()], ['teleport', () => p.teleport([8, 0.05, 8])], ['entity moves the hero', () => { p.pos.set(-8, 0.05, 8); }]];
        for (const [label, act] of ways) {
          let k = 0; while (p.stateClass !== 'climb' && k++ < 6) { p.teleport([e.pos.x + Math.sin(a) * 1.5, 0.05, e.pos.z - Math.cos(a) * 1.5], -a); s.run(150, () => { inp.move.z = 1; inp.jump.held = !p.grounded; if (p.grounded && Math.hypot(p.pos.x - e.pos.x, p.pos.z - e.pos.z) < 1) inp.press('jump'); }); }
          if (p.stateClass !== 'climb') break;
          inp.move.z = 0; inp.jump.held = false; act(); s.run(30);
          const d = Math.hypot(p.pos.x - e.pos.x, p.pos.z - e.pos.z);
          if (p.stateClass === 'climb' || d < 2) issues.push(label + ' while climbing snaps the hero back onto it');
        }
      }
      s.run(2, (f) => { inp.move.z = 0; if (f === 0) inp.press('crouch'); else inp.release('crouch'); });
      if (s.errs.length) issues.push('errors: ' + s.errs[0].slice(0, 160));
      if (issues.length) bad.push(id + (props.$motion ? '+' + props.$motion.kind : '') + ' from ' + ang + ': ' + issues.join('; '));
      dispose(w);
    }
  }
  return n;
});

// ------------------------------------------------------------------ checkpoints / death / respawn
section('checkpoint', (bad) => {
  let n = 0;
  const dieAndBack = (s, p, frames = 200) => { p.kill('fall'); s.run(frames); return p.pos.clone(); };
  // 1. checkpoint over the void: never a death loop
  for (const how of ['World', 'self']) {
    n++;
    const s = mkWorld([P('block', [0, -1, 0], { scale: [6, 1, 6] }), P('checkpoint', [0, 0, 8])], [0, 0.05, -4], 0, { silent: true });
    const { w, p, inp } = s; s.run(100, () => { inp.move.z = 1; }); inp.move.z = 0; s.run(10);
    if (!w.ctx.game.checkpoint) { bad.push('void: checkpoint did not activate'); dispose(w); continue; }
    if (how === 'self') { p.kill('fall'); p.deadT = 9; s.run(3); } else { p.kill('fall'); s.run(200); }
    s.run(120);
    if (p.dead || p.pos.y < -1 || !p.grounded) bad.push('void checkpoint (' + how + ' respawn): hero respawned over the void (y ' + p.pos.y.toFixed(1) + ', ' + p.state + ')');
    dispose(w);
  }
  // 2. checkpoint riding a moving platform; then the platform vanishes
  {
    n++;
    const mot = { kind: 'line', to: [10, 0, 0], speed: 2 };
    const s = mkWorld([P('block', [0, -1, 0], { scale: [3, 1, 3] }), P('block', [0, 3, 12], { scale: [2, 0.5, 2], props: { $motion: mot } }), P('checkpoint', [0, 3.5, 12], { props: { $motion: mot } })], [0, 0.05, 0], 0, { silent: true });
    const { w, p } = s; const cp = w.entities.find((x) => x.part?.type === 'checkpoint'); const plat = w.entities.find((x) => x.part?.type === 'block' && x.part.pos[1] > 1);
    s.run(5); p.teleport([cp.pos.x, cp.pos.y + 0.5, cp.pos.z]); s.run(10); s.run(120);
    dieAndBack(s, p, 140);
    if (!(p.grounded && (p.body?.groundCollider?.owner === plat || p.groundCollider?.owner === plat))) bad.push('moving checkpoint: respawn not on its platform (at ' + p.pos.toArray().map((v) => v.toFixed(1)).join(',') + ', platform ' + plat.pos.toArray().map((v) => v.toFixed(1)).join(',') + ')');
    plat.setActive(false); cp.setActive?.(false); dieAndBack(s, p, 140);
    if (p.dead || !p.grounded || p.pos.y < -1) bad.push('vanished checkpoint: respawned into the void');
    if (s.errs.length) bad.push('checkpoint: errors ' + s.errs[0].slice(0, 160));
    dispose(w);
  }
  // 3. every checkpoint part: activates, death by pit / hazard / enemy brings the hero back beside it
  for (const cp of ['checkpoint', 'realm_banner_checkpoint', 'gloom_jack_checkpoint', 'fold_lantern_checkpoint']) for (const how of ['pit', 'lava', 'enemy']) {
    n++;
    const extra = how === 'lava' ? [P('lava', [0, 0, 14])] : how === 'enemy' ? [P('enemy_charger', [0, 0, 16])] : [];
    const s = mkWorld([P('block', [0, -1, how === 'pit' ? 2 : 0], { scale: [6, 1, how === 'pit' ? 5 : 12] }), P(cp, [0, 0, 6]), ...extra], [0, 0.05, -4], 0, { silent: true });
    const { w, p, inp } = s; const cpE = w.entities.find((x) => x.part?.type === cp);
    s.run(90, () => { inp.move.z = 1; }); inp.move.z = 0; s.run(10);
    if (!w.ctx.game.checkpoint) { p.teleport([cpE.pos.x, cpE.pos.y + 0.05, cpE.pos.z - 0.4], 0); s.run(20); }
    const got = !!w.ctx.game.checkpoint; let died = false;
    p.teleport([0, 0.05, 8], 0); s.run(2);
    for (let f = 0; f < 900 && !died; f++) { s.run(1, () => { inp.move.z = 1; }); if (p.dead) died = true; }
    inp.move.z = 0; s.run(220);
    const near = Math.hypot(p.pos.x - cpE.pos.x, p.pos.z - cpE.pos.z) < 2.5;
    if (!got || !died || !near || p.dead) bad.push(cp + '/' + how + ': activated ' + got + ', died ' + died + ', back at ' + p.pos.toArray().map((v) => v.toFixed(1)).join(','));
    dispose(w);
  }
  return n;
});

// ------------------------------------------------------------------ logic gates
section('logic', (bad) => {
  let n = 0;
  const T = (type, props, script) => {
    n++; const s = mkWorld([...flat(40), P(type, [3, 0, 3], { props })], [0, 0.05, 0], 0, { silent: true });
    const { w } = s; const g = w.ctx.signals; s.run(5); const L = [];
    let ok = false; try { ok = script(g, (k) => s.run(k), L, w, s); } catch (e) { L.push(String(e)); }
    if (!ok || s.errs.length) bad.push(type + ': ' + L.join(' ') + (s.errs[0] ? ' errors ' + s.errs[0].slice(0, 120) : ''));
    dispose(w);
  };
  T('logic_and', {}, (g, run, L) => { g.set('A', true); run(3); L.push(g.get('D')); g.set('B', true); run(3); L.push(g.get('D')); g.set('A', false); run(3); L.push(g.get('D')); return L.join() === 'false,true,false'; });
  T('logic_or', {}, (g, run, L) => { run(3); L.push(g.get('D')); g.set('B', true); run(3); L.push(g.get('D')); return L.join() === 'false,true'; });
  T('logic_xor', {}, (g, run, L) => { g.set('A', true); run(3); L.push(g.get('D')); g.set('B', true); run(3); L.push(g.get('D')); return L.join() === 'true,false'; });
  T('logic_not', {}, (g, run, L) => { run(3); L.push(g.get('B')); g.set('A', true); run(3); L.push(g.get('B')); return L.join() === 'true,false'; });
  T('logic_latch', {}, (g, run, L) => { g.pulse('A'); run(3); L.push(g.get('C')); g.pulse('B'); run(3); L.push(g.get('C')); return L.join() === 'true,false'; });
  T('logic_toggle', {}, (g, run, L) => { g.pulse('A'); run(3); L.push(g.get('B')); g.pulse('A'); run(3); L.push(g.get('B')); return L.join() === 'true,false'; });
  T('logic_delay', { time: 1 }, (g, run, L) => { g.set('A', true); run(30); L.push(g.get('B')); run(50); L.push(g.get('B')); return L.join() === 'false,true'; });
  T('logic_pulse', { time: 0.5 }, (g, run, L) => { g.set('A', true); run(5); L.push(g.get('B')); run(60); L.push(g.get('B')); return L.join() === 'true,false'; });
  T('logic_timer', {}, (g, run, L) => { let c = 0; g.on('B', () => c++); run(400); L.push(c); return c >= 2; });
  T('logic_counter', { target: 3 }, (g, run, L) => { for (let i = 0; i < 3; i++) { g.pulse('A'); run(3); L.push(g.get('C')); } return L.join() === 'false,false,true'; });
  T('logic_random', {}, (g, run, L) => { let c = 0; g.on('B', () => c++); g.on('C', () => c++); for (let i = 0; i < 6; i++) { g.pulse('A'); run(3); } L.push(c); return c >= 2; });
  T('logic_sequencer', {}, (g, run, L) => { const seen = new Set(); for (const c of ['B', 'C', 'D', 'E']) g.on(c, (on) => on && seen.add(c)); for (let i = 0; i < 5; i++) { g.pulse('A'); run(5); } L.push([...seen].join('')); return seen.size >= 3; });
  T('logic_relay', {}, (g, run) => { g.set('A', true); run(3); return g.get('B') === true; });
  T('logic_compare', { amount: 0 }, (g, run) => { run(10); return g.get('A') === true; });
  T('logic_player_zone', {}, (g, run, L, w) => { run(3); L.push(g.get('A')); w.player.teleport([3, 0.05, 3]); run(10); L.push(g.get('A')); return L.join() === 'false,true'; });
  T('logic_pressure_plate', {}, (g, run, L, w) => { run(3); L.push(g.get('A')); w.player.teleport([3, 0.3, 3]); run(20); L.push(g.get('A')); return L.join() === 'false,true'; });
  T('logic_lever', {}, (g, run, L, w, s) => { w.player.teleport([3, 0.05, 1.8], 0); run(10); tap(s, 'action'); run(10); return g.get('A') === true; });
  T('logic_spawner', {}, (g, run, L, w) => { const n0 = w.entities.length; g.set('A', true); run(10); return w.entities.length > n0; });
  T('logic_tripwire', {}, (g, run, L, w) => { let c = 0; g.on('A', () => c++); for (let i = 0; i < 30; i++) { w.player.teleport([i * 0.25, 0.05, 3]); run(1); } L.push(c); return c > 0; });
  return n;
});

// ------------------------------------------------------------------ objectives / level completion
section('objectives', (bad) => {
  let n = 0;
  const run = (name, parts, objectives, act, frames = 600) => {
    n++; const s = mkWorld([...flat(80), ...parts], [0, 0.05, 0], 0, { silent: true, settings: { objectives } });
    const { w, p } = s; p.hp = 99; s.run(5); act(s, w, p); s.run(frames);
    if (!w.ctx.game.finished) bad.push(name + ': level not won (' + w.ctx.objectives.list.map((o, i) => w.ctx.objectives.text(i)).join(' | ') + ')');
    if (s.errs.length) bad.push(name + ': errors ' + s.errs[0].slice(0, 160));
    dispose(w);
  };
  const sweep = (s, w, p) => { for (let it = 0; it < 4; it++) for (const e of w.entities.filter((x) => /coin|star/.test(x.part?.type || '') && x.alive !== false && !x.collected)) for (const c of e.coins || [e]) { const q = c.pos || c.object3D?.position; if (!q) continue; p.teleport([q.x, Math.max(0.05, q.y - 0.6), q.z]); s.run(6); } };
  run('collect all coins', [P('coin', [3, 0, 3]), P('big_coin', [9, 0, 3]), P('coin_ring', [3, 0, 9]), P('coin_line', [-6, 0, 6])], [{ type: 'collect', tag: 'coin', count: 0 }], (s, w, p) => { sweep(s, w, p); for (const e of w.entities) { if (!/coin_(ring|line)/.test(e.part?.type || '')) continue; for (let x = -4; x <= 4; x += 0.5) for (let z = -4; z <= 4; z += 0.5) { p.teleport([e.pos.x + x, e.pos.y + 0.05, e.pos.z + z]); s.run(1); } } });
  run('blue coin trail', [P('blue_coin', [3, 0, 3])], [{ type: 'collect', tag: 'coin', count: 0 }], sweep);
  run('defeat all', [P('enemy_walker', [5, 0, 5]), P('cw_trundle', [-5, 0, 5])], [{ type: 'defeat', count: 0 }], (s, w) => { for (const e of w.entities) if (e.isEnemy) e.onHit({ kind: 'stomp' }, w.ctx); });
  run('goal gated by a coin', [P('goal_star', [0, 0, 4]), P('coin', [5, 0, 5])], [{ type: 'collect', tag: 'coin', count: 1 }, { type: 'reach_goal' }], (s, w, p) => { p.teleport([0, 0.05, 4]); s.run(30); if (w.ctx.game.finished) bad.push('goal gated by a coin: won before the coin'); p.teleport([5, 0.05, 5]); s.run(30); p.teleport([0, 0.05, 7]); s.run(10); p.teleport([0, 0.05, 4]); s.run(30); });
  run('survive 5 s', [], [{ type: 'survive', time: 5 }], () => {}, 400);
  run('shards then goal', [P('star_shard', [3, 0, 3]), P('star_shard', [6, 0, 3]), P('shard_goal', [0, 0, 8])], [{ type: 'reach_goal' }], (s, w, p) => { sweep(s, w, p); p.teleport([0, 0.05, 8]); s.run(60); });
  return n;
});

// ------------------------------------------------------------------ long run: entity count stays bounded
if (want('longrun')) {
  const t0 = Date.now(); const bad = []; let n = 0;
  for (const sc of await showcases('party')) {
    n++; const restore = seedRandom(1); const sl = silence(); let w;
    try {
      w = await makeWorld(sc.level); const inp = w.input; const e0 = w.entities.length; let peak = e0;
      for (let f = 0; f < 2400; f++) {
        const k = Math.floor(f / 45) % 8; inp.simulateKey('KeyW', k !== 3); inp.simulateKey('KeyA', k === 1 || k === 5); inp.simulateKey('KeyD', k === 2 || k === 6); inp.simulateKey('KeyS', k === 3);
        inp.simulateKey('Space', f % 37 < 10); inp.simulateKey('KeyE', f % 120 === 60);
        w.update(1 / 60); peak = Math.max(peak, w.entities.length);
      }
      const end = w.entities.length; const errs = sl.errs.slice(); sl.restore(); restore();
      if (end > e0 + 40) bad.push(sc.key + ': entities ' + e0 + ' -> ' + end + ' over 40 s (something never despawns)');
      if (errs.length) bad.push(sc.key + ': errors ' + errs[0].slice(0, 160));
    } catch (e) { sl.restore(); restore(); bad.push(sc.key + ': threw ' + e.message); }
    try { w?.dispose(); } catch (e) {}
  }
  results.push({ name: 'longrun', n, bad: bad.length }); metrics.longrun = { checked: n, bad: bad.length, secs: Math.round((Date.now() - t0) / 1000) };
  log(`${bad.length ? 'FAIL' : 'PASS'} longrun: ${n} checked, ${bad.length} bad`); for (const b of bad) { log('   - ' + b); offenders.push('longrun: ' + b); }
}

const nBad = results.reduce((a, r) => a + r.bad, 0), nAll = results.reduce((a, r) => a + r.n, 0);
finish({ name: 's2_play', status: nBad ? 'FAIL' : 'PASS', summary: `${nAll} play items checked in ${results.length} sections, ${nBad} defects` + (SAMPLE > 1 ? ` (sample 1/${SAMPLE})` : ''), metrics, offenders });
