// ctx.helpers: the companions who travel with Lad (piece rpg_companion_recruit): they follow him, fight by role and use a skill now and then.
//   list [{ rec, entity, role, arch, bond, cd }]     join(npc) -> '' or why not     leave(npc)     think(npc, dt): called by the companion itself
//   item({ companion: 'bond' | 'skill' })     bondRank(points)
// Who is with him is in the save (data.helpers: [{ key, arch, name, look, bond }]), so they come along to the next level of the game. The list follows
// the save, also after a rewind. What they do grows with Lad's level where he has levels, and with the bond: a point for each enemy beaten together.
import { HELPERS, ROLES } from '../parts/helperKinds.js';

const MOST = 2, BOND = [0, 3, 8, 15, 25], clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const bondRank = (n) => BOND.filter((b) => n >= b).length;
export function createHelpers(ctx) {
  const mem = (ctx._helperMem ||= {}), save = () => { const d = ctx.save?.data || mem; if (!Array.isArray(d.helpers)) d.helpers = []; return d.helpers; };
  const play = (n, o) => ctx.audio?.play?.(n, o), burst = (k, at, o) => ctx.particles?.burst?.(k, at, o), up = (v, y) => v.clone().setY(v.y + y), say = (t) => ctx.game?.toast?.(t);
  const near = (at, r) => (ctx.world?.entitiesInRadius?.(at, r, (e) => (e.isEnemy || e.def?.category === 'enemies') && !e.friendly && !e.isPal && !e.dead && !e.dying && !e.inactive && e.alive !== false) || []);
  let synced = false, felt = '', waiting = false;
  const make = (rec, entity) => { const arch = HELPERS[rec.arch] || Object.values(HELPERS)[0]; Object.assign(entity, { joined: true, isHelper: true, friendly: true, wanderR: 0 }); return { rec, entity, arch, role: arch.role, get bond() { return rec.bond || 0; }, set bond(v) { rec.bond = v; }, cd: 4, atk: 0.5, healT: 6, stuck: 0, rally: 0 }; };
  const free = (e) => { Object.assign(e, { joined: false, isHelper: false }); e.home?.copy?.(e.pos); };
  function feel() {
    const has = (r) => H.list.some((c) => c.role === r), rally = H.list.some((c) => c.rally > 0), k = [has('scout'), has('bard'), rally].join(); if (k === felt) return; felt = k;
    const gives = [...(has('bard') ? [{ id: 'damage', value: rally ? 30 : 10 }] : []), ...(has('scout') ? [{ id: 'rareDrops', value: 30 }] : [])]; if (gives.length) ctx.effects?.set('helpers', gives); else ctx.effects?.clear('helpers');
  }
  // the list is whoever the save says is with him: standing here already, or brought along
  function sync() {
    const p = ctx.player, recs = save().slice(0, MOST); for (const c of H.list) if (!recs.includes(c.rec) && c.entity.alive !== false) free(c.entity);
    H.list = H.list.filter((c) => recs.includes(c.rec) && c.entity.alive !== false && ctx.entities?.includes(c.entity)); synced = true;
    for (const e of ctx.entities || []) if (e.isRecruit && e.joined && !recs.some((r) => r.key === e.helperKey)) free(e);
    for (const [i, rec] of recs.entries()) {
      if (H.list.some((c) => c.rec === rec)) continue; const at = [p.pos.x + (i ? -1.5 : 1.5), p.pos.y + 0.3, p.pos.z - 1.5], here = (ctx.entities || []).find((x) => x.isRecruit && x.alive !== false && x.helperKey === rec.key);
      if (!here && ctx.registry?.getDef?.('rpg_companion')?.stub) { synced = false; if (!waiting) { waiting = true; ctx.registry.ensure?.('rpg_companion')?.then?.(() => { waiting = false; }); } return; }
      let e = here; if (e) { if (e.pos.distanceTo(p.pos) > 12) { e.pos.set(...at); e.body?.vel?.set(0, 0, 0); } } else try { e = ctx.spawn?.('rpg_companion', { pos: at, props: { archetype: rec.arch, name: rec.name, look: rec.look || '', key: rec.key } }); } catch (err) { console.error('[helpers]', err); }
      if (e) H.list.push(make(rec, e));
    }
    feel();
  }
  const damage = (c) => ROLES[c.role].dmg * (1 + 0.04 * ((ctx.growth?.level || 1) - 1)) * (1 + 0.08 * (bondRank(c.bond) - 1));
  const hit = (c, f, mul = 1, kind = 'blunt') => { try { f.onHit?.({ kind, damage: damage(c) * mul, from: c.entity, owner: c.entity, dir: f.pos.clone().sub(c.entity.pos).setY(0).normalize(), knock: c.role === 'bruiser' ? 6 : 3 }, ctx); } catch (e) { console.error('[helpers]', e); } };
  const line = (from, to, color) => { const a = up(from.pos, 1), b = up(to.pos, 0.6); for (let i = 1; i <= 4; i++) burst('glow', a.clone().lerp(b, i / 4), { count: 1, color, life: 0.2 }); };
  const heal = (n) => { const g = ctx.game; if (!g || ctx.player?.dead || g.hearts >= g.maxHearts) return false; g.heal(n); play('heal'); return true; };
  function skill(c) {
    const e = c.entity, p = ctx.player, at = e.pos.clone(); c.cd = ROLES[c.role].skill.cd; e.say?.(c.arch.barks[Math.floor(ctx.rng() * c.arch.barks.length)], 2); e.emote?.('note', 1.2);
    if (c.role === 'bruiser') { burst('ring', at, { size: 1.4 }); burst('dust', at, { count: 16 }); play('stomp'); for (const f of near(at, 3.5)) hit(c, f, 2.2); }
    else if (c.role === 'ranger') for (const f of near(p.pos, 12)) { line(e, f, 0xffd23f); hit(c, f, 1.4, 'shot'); }
    else if (c.role === 'mender') { if (heal(Math.max(1, Math.round(ctx.game.maxHearts * 0.4)))) burst('sparkle', up(p.pos, 1), { count: 30, color: 0x7dff9a }); }
    else if (c.role === 'tinker') { const t = near(p.pos, 12)[0], to = t ? t.pos.clone() : at; burst('fire', to, { count: 24, size: 2 }); burst('ring', to, { size: 1.6 }); play('explosion', { pos: to }); for (const f of near(to, 4)) hit(c, f, 3.5); }
    else if (c.role === 'scout') { ctx.map?.reveal?.(50); ctx.map?.reveal?.('chests'); }
    else if (c.role === 'bard') { c.rally = 12; feel(); burst('sparkle', up(p.pos, 1.5), { count: 24, color: 0xff7ab8 }); play('chime'); }
  }
  const turn = (e, to, most) => { let d = to - e.yaw; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; e.yaw += clamp(d, -most, most); }, flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const H = {
    rewindSkip: true, list: [], most: MOST, bondRank,
    join(npc) {
      if (!npc || H.list.some((c) => c.entity === npc)) return 'here'; if ((ctx.growth?.hasLevels ? ctx.growth.level : Infinity) < npc.joinLevel) { npc.say?.(`Come back at level ${npc.joinLevel}!`, 3); return 'level'; }
      if (save().length >= MOST) { npc.say?.('There are two of us already. Ask someone to wait first.', 3); return 'full'; }
      if (npc.joinCost > 0 && !ctx.game?.spendCoins?.(npc.joinCost)) { npc.say?.(`That's ${npc.joinCost} coins, friend.`, 3); return 'coins'; }
      const rec = { key: npc.helperKey, arch: npc.archId, name: npc.displayName, look: npc.part?.props?.look || '', bond: 0 }; save().push(rec); const c = make(rec, npc); H.list.push(c); feel();
      say(`${rec.name} comes along! ${ROLES[c.role].text}`); play('cheer'); burst('confetti', up(npc.pos, 1.6), { count: 24 }); ctx.events?.emit('helpers', { joined: rec.name }); return '';
    },
    leave(npc) { const c = H.list.find((x) => x.entity === npc); if (!c) return; const s = save(); s.splice(s.indexOf(c.rec), 1); H.list.splice(H.list.indexOf(c), 1); free(npc); feel(); npc.say?.('See you around!', 2.5); ctx.events?.emit('helpers', { left: c.rec.name }); },
    item(u) { for (const c of H.list) if (u.companion === 'bond') { c.bond = BOND[bondRank(c.bond)] ?? c.bond; c.entity.emote?.('heart', 2); } else if (u.companion === 'skill') c.cd = 0; return H.list.length > 0; },
    think(e, dt) {
      const c = H.list.find((x) => x.entity === e), p = ctx.player, b = e.body; if (!c || !p?.pos || !b) return; const role = ROLES[c.role], far = flat(p.pos, e.pos); c.cd -= dt; c.atk -= dt; c.healT -= dt; if (c.rally > 0 && (c.rally -= dt) <= 0) feel();
      // far away, far below or stuck for a while: a puff, and it is behind him
      if (far > 16 || e.pos.y < p.pos.y - 7 || e.pos.y < (ctx.world?.killY ?? -30) + 3) c.stuck += dt; else c.stuck = Math.max(0, c.stuck - dt);
      if (c.stuck > 1.2 && p.grounded !== false && !p.dead) { burst('poof', e.pos.clone(), { count: 8 }); e.pos.set(p.pos.x - Math.sin(p.yaw) * 1.6, p.pos.y + 0.3, p.pos.z - Math.cos(p.yaw) * 1.6); b.vel.set(0, 0, 0); burst('poof', e.pos.clone(), { count: 8 }); c.stuck = 0; }
      const foes = p.dead ? [] : near(p.pos, 11), target = foes.length ? foes.reduce((a, f) => (f.pos.distanceToSquared(e.pos) < a.pos.distanceToSquared(e.pos) ? f : a)) : null; let goal = null, speed = 0;
      if (target && role.attack === 'melee') { const d = flat(target.pos, e.pos); goal = target.pos; speed = d > role.range * 0.8 ? clamp(d * 2, 3, 7.5) : 0; if (d < role.range + 0.4 && c.atk <= 0) { c.atk = 1 / role.rate; hit(c, target); e.hopT = 0.2; } }
      else if (target) {
        if (far > 5) { goal = p.pos; speed = clamp(far * 1.4, 2.5, 7.5); } turn(e, Math.atan2(target.pos.x - e.pos.x, target.pos.z - e.pos.z), 10 * dt);
        if (flat(target.pos, e.pos) < role.range && c.atk <= 0) { c.atk = 1 / role.rate; if (role.attack === 'bomb') { burst('fire', up(target.pos, 0.5), { count: 10 }); play('pop', { pos: target.pos }); for (const f of near(target.pos, 2.5)) hit(c, f); } else { line(e, target, { mender: 0x7dff9a, bard: 0xff7ab8 }[c.role] || 0xffe066); hit(c, target, 1, 'shot'); } }
      } else if (far > 3.2) { goal = p.pos; speed = clamp(far * 1.5, 2, 8); }
      if (target && c.cd <= 0) skill(c);
      if (c.role === 'mender' && c.healT <= 0) { c.healT = Math.max(8, 16 - 2 * bondRank(c.bond)); if (heal(1)) line(e, p, 0x7dff9a); }
      if (c.role === 'scout') ctx.map?.look?.(e.pos, 16);
      if (goal && speed > 0) { const dx = goal.x - e.pos.x, dz = goal.z - e.pos.z, l = Math.hypot(dx, dz) || 1; turn(e, Math.atan2(dx, dz), 10 * dt); b.vel.x = dx / l * speed; b.vel.z = dz / l * speed; if (b.grounded && (e.wallAhead?.() || goal.y > e.pos.y + 1.2)) b.vel.y = 10.5; }
      else { const k = Math.max(0, 1 - dt * 10); b.vel.x *= k; b.vel.z *= k; if (!target && far < 6) turn(e, Math.atan2(p.pos.x - e.pos.x, p.pos.z - e.pos.z), 3 * dt); }
      if (e.hopT > 0) e.hopT -= dt;
    },
    update() { if (!synced && !waiting && ctx.player?.pos && (save().length || H.list.length)) sync(); },
    dispose() { off?.(); ctx.effects?.clear('helpers'); },
  };
  const off = ctx.events?.on?.('enemyDied', ({ entity } = {}) => { if (entity?.pos) for (const c of H.list) if (c.entity.pos.distanceTo(entity.pos) < 18) c.bond += 1; });
  ctx.rewind?.add({ name: 'helpers', after() { synced = false; felt = ''; if (!save().length) sync(); } });
  return H;
}
