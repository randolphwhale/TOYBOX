// Wave 4B stream w4_realm: headless checks for the realm (Emberhold) franchise expansion.
//   1. parity counts (PLAN3 section 5) printed as a table; 2. every realm def builds (scale 1) with no throw / NaN;
//   3. every clockwork enemy plays 6 s in a World with no error and is DETERMINISTIC (two runs, same poses at the same times);
//   4. scripted mechanic checks (drawbridge troll locks its bridge, grimoire floes, pawn promotion, fuse blast breaks a wall,
//      messenger fires its channel, drill sergeant halts a clockwork foe, hex swapper swaps); 5. every realm showcase builds a
//      World (kits ensured) and runs 5 s with no error.
// Usage: node dev/qa/w4_realm.mjs [--verbose] [--only=cw|mech|show]
import { engine, makeWorld, silence, log, flag, finish, heavySlot } from './lib.mjs';
heavySlot('w4_realm');

const E = await engine();
const fr = (await import('../../src/franchises/realm/index.js')).default;
const res = { fails: [] };
const fail = (m) => { res.fails.push(m); log('FAIL ' + m); };
const only = (process.argv.find((a) => a.startsWith('--only=')) || '').slice(7);
const want = (k) => !only || only.split(',').includes(k);
const defs = fr.defs;
const by = (pred) => defs.filter((d) => !d.hidden && pred(d));
const shows = () => [].concat(typeof fr.showcase === 'function' ? fr.showcase() : fr.showcase || []);
const counts = {
  shapes: by((d) => d.shape).length,
  landDecor: by((d) => d.category === 'land' && !d.shape).length,
  enemies: by((d) => d.category === 'enemies' && !d.isBoss && !/miniboss|boss/.test((d.tags || []).join(' '))).length,
  clockwork: by((d) => d.clockwork).length,
  bosses: by((d) => d.category === 'enemies' && (d.isBoss || (d.tags || []).includes('boss')) && !(d.tags || []).includes('miniboss')).length,
  minibosses: by((d) => (d.tags || []).includes('miniboss')).length,
  mechanisms: by((d) => d.category === 'contraptions').length,
  items: by((d) => d.category === 'items' && !d.npc).length,
  rides: by((d) => d.category === 'mounts' || d.category === 'vehicles').length,
  kartPieces: by((d) => d.id.startsWith('realm_kt_')).length,
  npcs: by((d) => d.npc || (d.tags || []).includes('townsfolk')).length,
  explore: by((d) => (d.tags || []).includes('exploration')).length,
  suits: by((d) => (d.tags || []).includes('power suit')).length,
  furniture: by((d) => d.id.startsWith('home_f_')).length,
  showcases: shows().length,
};
log('realm parity: ' + Object.entries(counts).map(([k, v]) => k + '=' + v).join('  '));
// duplicate ids: a realm def whose id another module (e.g. _base) already registered never reaches the palette
{ const { ensureFor } = E.registry; void ensureFor; for (const d of defs) { const g = E.registry.getDef(d.id); if (g && g !== d && !g.stub) fail('duplicate id ' + d.id + ' (already registered elsewhere)'); } }
// roster rule: every clockwork def is defeatable (no structural flag) and has sizeClass / role / why
for (const d of defs.filter((x) => x.clockwork && x.franchise === 'realm' && !x.hidden)) { if (d.structural) fail('structural ' + d.id); if (!d.sizeClass || !d.role || !d.why) fail('roster fields ' + d.id); }

// 2. builds
const s = silence(); let built = 0;
try {
  for (const d of defs) {
    if (!d.buildMesh) continue;
    const part = { id: 'q', type: d.id, pos: [0, 0, 0], rot: 0, yaw: 0, scale: [1, 1, 1], props: Object.fromEntries(Object.entries(d.props || {}).map(([k, p]) => [k, p?.default])) };
    try { const o = d.buildMesh(part, E.kit); if (!o?.isObject3D) fail('build ' + d.id + ': no Object3D'); else { let bad = false; o.traverse((m) => { const a = m.geometry?.attributes?.position?.array; if (a) for (let i = 0; i < a.length; i++) if (!Number.isFinite(a[i])) { bad = true; break; } }); if (bad) fail('build ' + d.id + ': NaN vertex'); built++; } }
    catch (e) { fail('build ' + d.id + ': ' + e.message); }
  }
} finally { s.restore(); }
log('built ' + built + ' meshes');

const errs = []; const oe = console.error;
const catchErr = () => { errs.length = 0; console.error = (...a) => { errs.push(a.map(String).join(' ').slice(0, 240)); }; };
const P = (id, type, pos, o = {}) => ({ id, type, pos, rot: 0, yaw: o.yaw || 0, scale: o.scale || [1, 1, 1], props: o.props || {} });
const lvl = (parts, start = [0, 1, -20]) => ({ version: 1, name: 'rq', settings: { sky: 'day', killY: -30, noBatch: true }, parts: [P('g', 'ground_slab', [0, 0, 0], { scale: [10, 1, 10] }), P('s', 'start', start), ...parts] });
const ent = (w, type) => w.entities.find((x) => x.part?.type === type);
const run = (w, secs, fn) => { for (let f = 0; f < secs * 60; f++) { w.update(1 / 60); fn?.(f); } };

// 3. clockwork determinism
if (want('cw')) {
  async function poses(type, secs = 6) {
    const w = await makeWorld(lvl([P('e', type, [0, 1, 0])]), { noBatch: true }); const out = [];
    run(w, secs, (f) => { if (f % 30 === 29) { const e = ent(w, type); out.push(e ? [e.pos.x, e.pos.y, e.pos.z].map((v) => Math.round(v * 1000) / 1000).join(',') : 'gone'); } });
    try { w.dispose?.(); } catch (e) {}
    return out;
  }
  for (const d of defs.filter((x) => x.clockwork && x.franchise === 'realm')) {
    catchErr();
    const a = await poses(d.id), b = await poses(d.id);
    if (errs.length) fail('play ' + d.id + ': ' + errs[0]);
    if (a.join('|') !== b.join('|')) fail('determinism ' + d.id);
    if (flag('verbose')) log(d.id + ' poses ' + new Set(a).size + ' distinct: ' + a.slice(0, 4).join(' '));
    console.error = oe;
  }
  for (const id of ['realm_mirror_knight', 'realm_dozing_ogre']) { catchErr(); const w = await makeWorld(lvl([P('e', id, [0, 1, 0])], [0, 1, -6]), { noBatch: true }); run(w, 4); if (errs.length) fail('play ' + id + ': ' + errs[0]); console.error = oe; }
}
// 4. mechanic checks
if (want('mech')) {
  const W = async (parts, start) => { catchErr(); const w = await makeWorld(lvl(parts, start), { noBatch: true }); return w; };
  const done = (w, tag) => { if (errs.length) fail(tag + ': ' + errs[0]); console.error = oe; try { w.dispose?.(); } catch (e) {} };
  { // troll: stomp while the deck is down -> deck locked flat
    const w = await W([P('t', 'realm_cw_drawbridge_troll', [0, 1, 0], { props: { down: 3, up: 2 } })]); run(w, 0.5);
    const t = ent(w, 'realm_cw_drawbridge_troll'), d = ent(w, 'realm_troll_deck');
    if (!t || !d) fail('troll: no deck'); else { try { t.die?.('stomp', { kind: 'stomp' }); } catch (e) {} run(w, 8); if (!d.locked || d.a > 0.01) fail('troll: deck not locked flat (' + d.locked + ', ' + d.a + ')'); }
    done(w, 'troll');
  }
  { // grimoire: floes toggle with the pages; defeat freezes them for good
    const w = await W([P('g', 'realm_cw_grimoire', [0, 1, 0], { props: { floes: 3, frost: 2, flame: 1, blank: 1 } })]); const seen = new Set(); run(w, 5, () => { const f = ent(w, 'realm_ice_floe'); if (f) seen.add(f.on); });
    const floes = w.entities.filter((e) => e.part?.type === 'realm_ice_floe'); if (floes.length !== 3) fail('grimoire: ' + floes.length + ' floes'); if (seen.size < 2) fail('grimoire: floes never toggled');
    const g = ent(w, 'realm_cw_grimoire'); try { g.die?.('stomp', { kind: 'stomp' }); } catch (e) {} run(w, 3); if (floes.some((f) => !f.perm || !f.on)) fail('grimoire: floes not frozen after defeat');
    done(w, 'grimoire');
  }
  { // pawn: reaching the end of its file spawns the promoted foe
    const w = await W([P('p', 'realm_cw_pawn', [0, 1, 0], { props: { cells: 2, period: 0.4, rest: 1, becomes: 'realm_gobbin' } })]); run(w, 6);
    if (!ent(w, 'realm_gobbin')) fail('pawn: no promotion'); done(w, 'pawn');
  }
  { // fuse sprite: the keg blast batters a fort wall in its radius
    const w = await W([P('f', 'realm_cw_fuse_sprite', [0, 1, 0], { props: { shape: 'line', length: 4, speed: 4, blast: 2.5, rest: 0.5 } }), P('fw', 'realm_fort_wall', [0, 1, 5], { props: { hp: 2 } })]); const fw = ent(w, 'realm_fort_wall'); const hp0 = fw?.hp; run(w, 12);
    if (!fw || !(fw.hp < hp0)) fail('fuse: fort wall untouched (' + fw?.hp + ')'); done(w, 'fuse');
  }
  { // messenger: reaches his banner -> channel on (latched)
    const w = await W([P('m', 'realm_cw_messenger', [0, 1, 0], { props: { length: 4, speed: 4, wait: 0.5, channel: 'E' } })]); run(w, 5);
    if (!w.ctx?.signals?.get?.('E')) fail('messenger: channel E not on'); done(w, 'messenger');
  }
  { // sergeant: HALT stops a nearby clockwork foe
    const w = await W([P('s', 'realm_cw_drill_sergeant', [0, 1, 0], { props: { orders: 'H', slot: 2, radius: 10 } }), P('f', 'realm_cw_fuse_sprite', [3, 1, 0], { props: { shape: 'line', length: 6, speed: 3 } })]); run(w, 1);
    const f = ent(w, 'realm_cw_fuse_sprite'); const a = f.pos.clone(); run(w, 1); if (f.pos.distanceTo(a) > 0.05) fail('sergeant: fuse sprite kept moving on HALT'); done(w, 'sergeant');
  }
  { // hex swapper: standing in the ring at the cast -> the hero is moved
    const w = await W([P('h', 'realm_cw_hex_swapper', [0, 1, 6], { props: { period: 5, range: 12 } })], [0, 1, 0]); const p = w.ctx?.player || w.player; const a = p?.pos.clone(); let moved = 0;
    run(w, 6, () => { if (p && a && p.pos.distanceTo(a) > 2) moved++; if (p) { p.vel.x = 0; p.vel.z = 0; } }); if (!moved) fail('hex swapper: hero never swapped'); done(w, 'hex');
  }
  { // suits: the Knight's Shield Charge rushes forward and batters a Fort Wall; the Mage's air Blink moves 4 m with no error
    const w = await W([P('fw', 'realm_fort_wall', [0, 1, 4], { props: { hp: 3 } })], [0, 1, 0]); run(w, 0.5); const p = w.ctx?.player || w.player;
    if (!p?._suitGain) fail('suits: no suit API on the player'); else {
      p._suitGain('realm_knight'); p.yaw = 0; const fw = ent(w, 'realm_fort_wall'); const hp0 = fw?.hp; const z0 = p.pos.z; const used = p._suitAction({}, w.ctx.time ?? 0);
      run(w, 0.4); if (!used) fail('knight: action unused'); if (!(p.pos.z > z0 + 1.5)) fail('knight: charge did not move (' + (p.pos.z - z0).toFixed(2) + ')'); if (!(fw?.hp < hp0)) fail('knight: fort wall untouched');
      run(w, 1); p._suitLose?.('realm_knight'); p.suit = null; p._suitGain('realm_mage'); p.pos.set(-6, 3, -6); p.vel.set(0, 0, 0); p.grounded = false; p.yaw = 0; const zz = p.pos.z;
      const u2 = p._suitAction({}, w.ctx.time ?? 0); if (!u2 || !(p.pos.z > zz + 2)) fail('mage: blink did not move (' + (p.pos.z - zz).toFixed(2) + ')');
    }
    done(w, 'suits');
  }
}

// 5. showcases
if (want('show')) {
  const { ensureKits } = await import('../../src/kits/load.js');
  for (const L of shows()) {
    catchErr();
    try { await ensureKits(L); const miss = [...new Set(L.parts.map((q) => q.type).filter((t) => !E.registry.getDef?.(t)))]; if (miss.length) fail('showcase ' + L.name + ': unknown parts ' + miss.join(', ')); const w = await makeWorld(L, { noBatch: true }); const known = new Set(defs.map((d) => d.id)); void known; run(w, 5); log('showcase ' + L.name + ': ' + L.parts.length + ' parts, ' + w.entities.length + ' entities, ' + errs.length + ' errors'); if (errs.length) fail('showcase ' + L.name + ': ' + errs[0]); w.dispose?.(); }
    catch (e) { fail('showcase ' + L.name + ': ' + e.message); }
    console.error = oe;
  }
}
console.error = oe;
for (const f of res.fails) log('  FAIL ' + f);
finish({ name: 'w4_realm', status: res.fails.length ? 'FAIL' : 'PASS', summary: res.fails.length + ' failures; ' + Object.entries(counts).map(([k, v]) => k + '=' + v).join(' '), offenders: res.fails, metrics: counts });
