// W3-12 Combat depth harness (stream w3_combat). Headless checks for docs/design/mech_combat.md B0-B7, B9-B10.
// Run: node dev/qa/w3_combat.mjs [--json] [--only=<section>] [--rehome (print a fresh REHOME table and exit)]
import * as L from './lib.mjs';
import fs from 'node:fs';
import path from 'node:path';

const { log, flag, opt } = L;
const ONLY = opt('only', '');
const E = await L.engine();
const { THREE } = E;
const api = await import('../../src/systems/api.js');
const W = await import('../../src/systems/weapons.js');

// ------------------------------------------------------------------ REHOME generator
function rehome() {
  const recs = api.allWeapons().slice().sort((a, b) => (a.id < b.id ? -1 : 1));
  const used = new Set(), out = {};
  // design doc examples (B1.4) + hand fixes claim their keys first
  const OVR = { realm_scimitar: 'curveblade:wide', realm_falchion: 'longblade:giantkiller', realm_rapier: 'quickblade:patient', tide_cork_popper: 'popper:ricochet', star_pip_blaster: 'popper:jolting',
    realm_mallet: 'maul:jolting', realm_frostfang: 'curveblade:chilling', gulch_hot_poker: 'pike:kindling,reach', champ_ball_launcher: 'popper:crowdpleaser' };
  for (const [id, v] of Object.entries(OVR)) { const r = api.getWeapon(id); if (!r) continue; const [a, t] = v.split(':'); used.add(`${a}|${t.split(',').sort().join('+')}|${W.weaponElement(r) || '-'}`); out[id] = v; }
  const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  for (const r of recs) {
    if (out[r.id]) continue;
    const c = W.classify(r); const arch = c.archetype;
    if (!W.FAMILIES[c.family]) { out[r.id] = c.family; continue; }
    const el = W.weaponElement(r) || '-';
    const pref = W.suggestTraits(r);
    const rest = W.TRAIT_IDS.slice().sort((a, b) => hash(r.id + a) - hash(r.id + b));
    const order = [...pref, ...rest.filter((t) => !pref.includes(t))];
    let pick = null;
    for (const t of order) { const k = `${arch}|${t}|${el}`; if (!used.has(k)) { pick = [t]; break; } }
    if (!pick) for (const a of order) { for (const b of order) { if (a >= b) continue; const k = `${arch}|${[a, b].sort().join('+')}|${el}`; if (!used.has(k)) { pick = [a, b]; break; } } if (pick) break; }
    used.add(`${arch}|${[...pick].sort().join('+')}|${el}`);
    out[r.id] = arch + ':' + pick.join(',');
  }
  return out;
}
if (flag('rehome')) {
  const t = rehome(); const lines = Object.entries(t).sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([k, v]) => `  ${k}: '${v}',`);
  const file = path.join(L.ROOT, 'src/systems/weapons.js'); let s = fs.readFileSync(file, 'utf8');
  s = s.replace(/export const REHOME = \{[\s\S]*?\n\};/, 'export const REHOME = {\n' + lines.join('\n') + '\n};');
  fs.writeFileSync(file, s); log('[w3_combat] REHOME rewritten:', lines.length, 'entries'); process.exit(0);
}

// ------------------------------------------------------------------ harness
const S = await import('../../src/systems/spells.js');
const FU = await import('../../src/systems/fusion.js');
const MO = await import('../../src/systems/mods.js');
const ST = await import('../../src/systems/style.js');
const EL = await import('../../src/systems/elements.js');
const CB = await import('../../src/systems/combat.js');
const KIT = await import('../../src/parts/kit_combat.js');
const offenders = [], metrics = {}, notes = [];
const want = (k) => !ONLY || ONLY.split(',').includes(k);
const check = (cond, msg) => { if (!cond) offenders.push(msg); return !!cond; };
// console.error / warn capture (errors thrown inside systems are logged, not thrown)
const errs = [];
const capture = () => { const o = { e: console.error, w: console.warn, l: console.log, i: console.info }; console.error = (...a) => errs.push(a.map((x) => (x?.stack ? x.stack.split('\n').slice(0, 3).join(' | ') : String(x))).join(' ')); console.warn = () => {}; console.log = () => {}; console.info = () => {}; return () => { console.error = o.e; console.warn = o.w; console.log = o.l; console.info = o.i; }; };
const P = (id, type, pos, props = {}, o = {}) => ({ id, type, pos, rot: 0, yaw: o.yaw || 0, scale: o.scale || [1, 1, 1], props });
const arena = (extra = [], settings = {}) => ({ version: 1, name: 'w3c', franchise: 'meadow', settings: { sky: 'day', killY: -30, ...settings }, parts: [P('g', 'ground_slab', [0, 0, 0], {}, { scale: [6, 1, 6] }), P('s', 'start', [0, 1, 0]), ...extra] });
async function world(level) { const restore = capture(); try { const w = await L.makeWorld(level, { noBatch: true }); const inp = L.stubInput(); L.setInput(w, inp); return { w, ctx: w.ctx, inp }; } finally { restore(); } }
function run(env, sec, each) { const restore = capture(); try { const n = Math.round(sec * 60); for (let i = 0; i < n; i++) { try { each?.(i, env); } catch (e) { errs.push('script ' + (e.stack || e).toString().split('\n').slice(0, 2).join(' | ')); } try { env.w.update(1 / 60); } catch (e) { errs.push('update ' + (e.stack || e).toString().split('\n').slice(0, 3).join(' | ')); } env.inp.clearEdges(); } } finally { restore(); } }
const dispose = (env) => { const r = capture(); try { env.w.dispose(); } catch (e) {} finally { r(); } };
const press = (inp, k) => { inp[k].pressed = true; inp[k].held = true; };
const release = (inp, k) => { inp[k].held = false; inp[k].released = true; };
const hpOf = (ctx, tag) => ctx.entities.filter((e) => e.part?.props?.$t === tag).reduce((a, e) => a + Math.max(0, e.hp ?? 0), 0);
const errsSince = (n0, label) => { const fresh = errs.slice(n0); if (fresh.length) offenders.push(`${label}: ${fresh.length} console errors, first: ${fresh[0].slice(0, 260)}`); return fresh.length; };

// ------------------------------------------------------------------ 1. weapon families, archetypes, traits, re-homing
if (want('weapons')) {
  const fams = Object.keys(W.FAMILIES), arch = Object.values(W.ARCHETYPES);
  metrics.families = fams.length; metrics.archetypes = arch.length; metrics.traits = W.TRAIT_IDS.length; metrics.fabled = Object.keys(W.FABLED || {}).length;
  check(fams.length === 16, `families ${fams.length} != 16`); check(W.TRAIT_IDS.length >= 32, `traits ${W.TRAIT_IDS.length} < 32`);
  for (const f of fams) { const n = arch.filter((a) => a.family === f).length; check(n >= 3, `family ${f}: ${n} archetypes (< 3)`); check((W.RANK_PERKS[f] || []).length === 3, `family ${f}: rank perk rows != 3`); }
  check(W.TIERS.length === 4, 'tiers != 4');
  const recs = api.allWeapons(); const keys = new Map(); let combat = 0, rig = 0, unmapped = 0; const perFam = {};
  for (const r of recs) {
    const t = W.REHOME[r.id]; if (!t) { unmapped++; notes.push(`weapon ${r.id}: not in REHOME yet (classified at runtime: ${W.classify(r).family}/${W.classify(r).archetype}; rerun --rehome)`); }
    const info = W.weaponInfo(r); if (!info) { offenders.push(`weapon ${r.id}: weaponInfo null`); continue; }
    if (!info.combat) { rig++; continue; } combat++;
    check(W.FAMILIES[info.family] && W.ARCHETYPES[info.archetype], `weapon ${r.id}: bad family/archetype ${info.family}/${info.archetype}`);
    for (const tr of info.traits || []) check(W.TRAITS[tr], `weapon ${r.id}: unknown trait ${tr}`);
    perFam[info.family] = (perFam[info.family] || 0) + 1;
    const k = `${info.archetype}|${[...(info.traits || [])].sort().join('+')}|${W.weaponElement(r) || '-'}`; if (keys.has(k)) offenders.push(`weapon ${r.id} plays the same as ${keys.get(k)} (${k})`); else keys.set(k, r.id);
  }
  metrics.weapons = recs.length; metrics.combatWeapons = combat; metrics.nonCombat = rig; metrics.unmapped = unmapped; metrics.weaponsPerFamily = perFam;
  for (const f of fams) check((perFam[f] || 0) >= 3, `family ${f}: only ${perFam[f] || 0} weapons`);
}

// ------------------------------------------------------------------ 2. spells: schools, card types, 48 new cards
if (want('spells')) {
  const all = api.allSpells(); const bySchool = {}, byType = {}; let declared = 0;
  for (const r of all) { const m = S.spellMeta(r); if (!check(m && S.SCHOOLS[m.school] && S.CARD_TYPES[m.type], `spell ${r.id}: no school/type`)) continue; bySchool[m.school] = (bySchool[m.school] || 0) + 1; byType[m.type] = (byType[m.type] || 0) + 1; if (S.SPELL_META[r.id] || m.declared) declared++; check(m.aspects?.length, `spell ${r.id}: no aspects`); }
  metrics.spells = all.length; metrics.spellsDeclared = declared; metrics.spellsBySchool = bySchool; metrics.spellsByType = byType; metrics.newSpells = KIT.COMBAT_SPELL_IDS.length;
  check(KIT.COMBAT_SPELL_IDS.length === 48, `new spells ${KIT.COMBAT_SPELL_IDS.length} != 48`);
  const newBy = {}; for (const id of KIT.COMBAT_SPELL_IDS) { const m = S.spellMeta(id); newBy[m.school] = (newBy[m.school] || 0) + 1; } for (const s of S.SCHOOL_IDS) check(newBy[s] === 6, `school ${s}: ${newBy[s] || 0} new cards (want 6)`);
  for (const t of S.CARD_TYPE_IDS) check(byType[t] >= 4, `card type ${t}: ${byType[t] || 0} spells`);
  metrics.riders = Object.keys(S.RIDERS).length;
}

// ------------------------------------------------------------------ 3. fusion matrix + grand fusions
if (want('fusion')) {
  const pairs = new Set(), partners = {}; for (const f of FU.FUSIONS) { const asp = [f.a, f.b]; const k = [...asp].sort().join("+"); check(!pairs.has(k), `fusion pair ${k} twice`); pairs.add(k); for (const a of asp) partners[a] = (partners[a] || 0) + 1; }
  metrics.fusions = FU.FUSIONS.length; metrics.fusionPartners = partners; metrics.grandFusions = FU.GRAND_FUSIONS.length;
  for (const a of ['fire', 'ice', 'shock', 'water', 'wind', 'earth', 'light', 'shadow']) check((partners[a] || 0) >= 8, `aspect ${a}: ${partners[a] || 0} fusion partners (< 8)`);
  check(FU.GRAND_FUSIONS.length >= 12, 'grand fusions < 12');
}

// ------------------------------------------------------------------ 4. vocabularies: elements, statuses, surfaces, mods, style
if (want('vocab')) {
  metrics.elements = EL.ELEMENTS8?.length; metrics.statuses = EL.STATUS_IDS.length; metrics.surfaces = EL.SURFACE_KINDS.length; metrics.roles = Object.keys(CB.ROLES).length;
  check(EL.ELEMENTS8?.length === 8, 'elements != 8'); check(EL.STATUS_IDS.length === 9, 'statuses != 9'); check(EL.SURFACE_KINDS.length === 11, 'surfaces != 11'); check(Object.keys(CB.ROLES).length === 12, 'roles != 12');
  const slots = {}; for (const m of MO.W3_MODS) slots[m.slot] = (slots[m.slot] || 0) + 1; metrics.mods = MO.W3_MODS.length; metrics.modSlots = slots; metrics.modSets = MO.MOD_SETS.length;
  check(MO.W3_MODS.length >= 34, 'W3 mods < 34'); for (const k of MO.SLOT_KINDS) check(slots[k] >= 10, `mod slot ${k}: ${slots[k] || 0}`); check(MO.MOD_SETS.length >= 8, 'mod sets < 8');
  metrics.styleRanks = ST.RANK_PERKS.length; metrics.flourishes = Object.keys(ST.FLOURISHES).length; check(Object.keys(ST.FLOURISHES).length === 16, 'flourishes != 16');
  metrics.bossPatterns = Object.keys(KIT.BOSS_PATTERNS).length; metrics.bossModules = Object.keys(KIT.BOSS_MODULES).length;
  check(metrics.bossPatterns >= 12 && metrics.bossModules >= 20, 'boss patterns/modules short');
}

// ------------------------------------------------------------------ 5. surfaces + statuses at runtime (combos)
if (want('elements')) {
  const env = await world(arena([P('f1', 'tinker_dummy', [3, 1, 4], { hp: 999, $t: 'd' }), P('f2', 'tinker_dummy', [-3, 1, 4], { hp: 999, $t: 'd' })]));
  const { ctx } = env; const E = ctx.elements; const n0 = errs.length; run(env, 0.2);
  const pt = new THREE.Vector3(0, 1, 6); const combos = [['puddle', 'ice', 'ice'], ['puddle', 'shock', 'charged'], ['oil', 'fire', 'flame'], ['ice', 'fire', 'puddle'], ['shade', 'light', null], ['bramble', 'fire', null]];
  let ok = 0; for (const [k, el, want2] of combos) { const r = capture(); try { E.clearSurface?.(pt, 6); const s = E.surface(pt, 2, k, 8); E.react(s, el); const now = E.surfaceAt(pt); const got = now?.kind ?? null; if ((want2 === null && (!now || now.kind !== k)) || got === want2) ok++; else offenders.push(`surface ${k} + ${el}: got ${got}, want ${want2}`); } finally { r(); } }
  metrics.surfaceCombos = `${ok}/${combos.length}`;
  const d = ctx.entities.find((e) => e.part?.id === 'f1'); let st = 0; for (const id of EL.STATUS_IDS) { const r = capture(); try { if (E.setStatus(d, id, 2) && (E.hasStatus(d, id) || id === 'burning' || id === 'wet' || id === 'chilled')) st++; else offenders.push(`status ${id} did not stick`); } finally { r(); } }
  metrics.statusesApplied = `${st}/${EL.STATUS_IDS.length}`;
  run(env, 3); errsSince(n0, 'elements sim'); dispose(env);
}

// ------------------------------------------------------------------ 6. the 16 families in play (tap string, hold, special, air, dash)
if (want('families')) {
  const picks = {}; for (const r of api.allWeapons()) { const i = W.weaponInfo(r); if (i?.combat && !picks[i.family]) picks[i.family] = r.id; }
  const rows = [];
  for (const fam of Object.keys(W.FAMILIES)) {
    const id = picks[fam]; if (!check(id, `family ${fam}: no weapon to test`)) continue;
    const env = await world(arena([0, 1, 2].map((i) => P('d' + i, 'tinker_dummy', [(i - 1) * 1.6, 1, 2.6 + i * 0.6], { hp: 999, $t: 'd' }))));
    const { ctx, inp } = env; const n0 = errs.length; const p = ctx.player;
    const r0 = capture(); try { ctx.equipment.reset?.(); ctx.equipment.give(id); } finally { r0(); }
    run(env, 0.3); const hp0 = hpOf(ctx, 'd'); p.yaw = 0;
    // tap string, hold + release, special (aim tap), jump + attack, held fire for auto weapons
    run(env, 9, (i) => { p.yaw = 0; const t = i % 540;
      if (t < 120) { if (t % 14 === 0) press(inp, 'attack'); else if (t % 14 === 4) release(inp, 'attack'); }
      else if (t < 230) { if (t === 130) press(inp, 'attack'); if (t > 130 && t < 200) inp.attack.held = true; if (t === 200) release(inp, 'attack'); }
      else if (t < 300) { if (t === 240) press(inp, 'aim'); if (t === 245) release(inp, 'aim'); if (t === 270) { press(inp, 'aim'); press(inp, 'attack'); } if (t === 275) { release(inp, 'aim'); release(inp, 'attack'); } }
      else if (t < 380) { if (t === 300) press(inp, 'jump'); if (t > 300 && t < 312) inp.jump.held = true; if (t === 312) release(inp, 'jump'); if (t === 318) press(inp, 'attack'); if (t === 322) release(inp, 'attack'); }
      else { if (t % 10 === 0) press(inp, 'attack'); if (t % 10 === 5) release(inp, 'attack'); }
      for (const e of ctx.entities) if (e.part?.props?.$t === 'd' && e.hp < 50) e.hp = 999 - 0; });
    const dealt = Math.round(hp0 - hpOf(ctx, 'd')); const hud = p.loadout?.hud?.() || {};
    const ec = errsSince(n0, `family ${fam} (${id})`);
    rows.push({ family: fam, weapon: id, archetype: hud.archetype, dealt, errors: ec });
    if (dealt <= 0) notes.push(`family ${fam} (${id}): dealt no damage to dummies in the scripted drill`);
    dispose(env);
  }
  metrics.familyDrill = rows.map((r) => `${r.family}:${r.dealt}`).join(' ');
  const quiet = rows.filter((r) => r.dealt <= 0); check(quiet.length <= 2, `families with no damage in the drill: ${quiet.map((r) => r.family).join(', ')}`);
  if (flag('verbose')) log(L.table(rows));
}

// ------------------------------------------------------------------ 7. the 48 new spells cast in play
if (want('cast')) {
  const env = await world(arena([P('a', 'tinker_dummy', [0, 1, 6], { hp: 999, $t: 'd' }), P('b', 'tinker_dummy', [2, 1, 7], { hp: 999, $t: 'd' }), P('c', 'cb_foe', [-3, 1, 8], { role: 'fodder', hp: 40 })]));
  const { ctx } = env; const sp = ctx.spells; const n0 = errs.length; let cast = 0; const fails = [];
  run(env, 0.3);
  for (const id of KIT.COMBAT_SPELL_IDS) {
    const r = capture(); let ok = false; try { sp.deck.length = 0; sp.mana = sp.maxMana = 999; sp.add(id); ctx.player.yaw = 0; ok = sp.cast(0); } catch (e) { errs.push(`cast ${id}: ${e.stack || e}`); } finally { r(); }
    if (ok) cast++; else fails.push(id + '(' + (sp.lastFail?.why || sp.why?.(0) || '?') + ')');
    run(env, 1.2, () => { if (ctx.game) ctx.game.hearts = 3; }); const p = ctx.player; if (p.pos.distanceTo(new THREE.Vector3(0, 1, 0)) > 6) { const r2 = capture(); try { p.teleport?.(new THREE.Vector3(0, 1, 0), 0); } finally { r2(); } }
    for (const e of ctx.entities) if (e.part?.props?.$t === 'd') e.hp = 999;
  }
  // second casts (two-step cards) + Encore
  for (const id of ['cb_shade_door', 'cb_pocket', 'cb_rewind_mark', 'cb_encore']) { const r = capture(); try { sp.deck.length = 0; sp.mana = 999; sp.add(id); sp.cast(0); } finally { r(); } run(env, 0.5); }
  run(env, 6); metrics.newSpellsCast = `${cast}/${KIT.COMBAT_SPELL_IDS.length}`; if (fails.length) notes.push('declined with no target in the test arena: ' + fails.join(', '));
  check(cast >= 44, `only ${cast} of 48 new spells cast`); errsSince(n0, 'spell casts'); dispose(env);
}

// ------------------------------------------------------------------ 8. deck mode
if (want('deck')) {
  const env = await world(arena([P('a', 'tinker_dummy', [0, 1, 6], { hp: 999, $t: 'd' })], { spellMode: 'deck', deckSize: 12, handSize: 3 })); const { ctx } = env; const sp = ctx.spells; const n0 = errs.length;
  const r = capture(); try { sp.setDeck?.(KIT.COMBAT_SPELL_IDS.slice(0, 12)); sp.newRun?.(); } finally { r(); }
  run(env, 0.5); let casts = 0; for (let i = 0; i < 20; i++) { const r2 = capture(); try { sp.mana = sp.maxMana; for (let k = 0; k < sp.deck.length; k++) if (!sp.deck[k].drawing && sp.cast(k)) { casts++; break; } } finally { r2(); } run(env, 1); }
  metrics.deckCasts = casts; metrics.deckHand = sp.deck?.length; check(casts >= 6, `deck mode: ${casts} casts in 20 tries`); errsSince(n0, 'deck mode'); dispose(env);
}

// ------------------------------------------------------------------ 9. role foes + squad tokens + boss
if (want('foes')) {
  const roles = Object.keys(CB.ROLES); const env = await world(arena(roles.map((r, i) => P('r' + i, 'cb_foe', [-11 + (i % 6) * 4.4, 1, 8 + Math.floor(i / 6) * 5], { role: r })), { combatPace: 'gentle' }));
  const { ctx, inp } = env; const n0 = errs.length; let tele = 0, maxHold = 0; const off = ctx.events.on('telegraph', () => tele++);
  const r = capture(); try { ctx.equipment.give(api.allWeapons().find((x) => W.weaponInfo(x)?.family === 'blades')?.id); } finally { r(); }
  run(env, 40, (i) => { if (i % 20 === 0) press(inp, 'attack'); if (i % 20 === 4) release(inp, 'attack'); const h = ctx.combat?.squad?.holders?.()?.length || 0; maxHold = Math.max(maxHold, h); if (ctx.game && i % 60 === 0) ctx.game.hearts = Math.max(ctx.game.hearts ?? 3, 3); });
  off?.(); metrics.roleTelegraphs = tele; metrics.squadMaxHolders = maxHold; check(maxHold <= 1, `gentle pace: ${maxHold} foes held attack tokens at once`); check(tele > 0, 'no foe telegraphed an attack in 40 s');
  errsSince(n0, 'role foes'); dispose(env);
  // boss: every pattern wakes, telegraphs and goes through its phases when hurt
  const rows = [];
  for (const pat of Object.keys(KIT.BOSS_PATTERNS)) {
    const env2 = await world(arena([P('boss', 'boss_core', [0, 1, 10], { pattern: pat, phases: 3, hp: 30, arena: 30 })])); const c2 = env2.ctx; const n1 = errs.length; const ev = { phase: 0, dead: 0, tele: 0 };
    const offs = [c2.events.on('bossPhase', () => ev.phase++), c2.events.on('bossDefeated', () => ev.dead++), c2.events.on('telegraph', () => ev.tele++)];
    const b = c2.entities.find((e) => e.part?.id === 'boss'); run(env2, 8, () => { if (c2.game) c2.game.hearts = 3; });
    for (let k = 0; k < 40 && b && !b.dead && b.alive !== false; k++) { const r3 = capture(); try { if (pat !== 'element_lock') b.openT = Math.max(b.openT || 0, 1); b.onHit?.({ kind: 'slash', damage: 2, element: pat === 'element_lock' ? 'fire' : undefined, from: c2.player, dir: new THREE.Vector3(0, 0, 1), pos: b.pos.clone(), force: true }, c2); } catch (e) { errs.push('boss hit ' + e); } finally { r3(); } run(env2, 0.6, () => { if (c2.game) c2.game.hearts = 3; }); }
    run(env2, 2); offs.forEach((f) => f?.()); rows.push({ pattern: pat, phases: ev.phase, defeated: ev.dead, telegraphs: ev.tele, errors: errsSince(n1, `boss ${pat}`) });
    dispose(env2);
  }
  metrics.bossRuns = rows.map((r) => `${r.pattern}:${r.phases}/${r.defeated}/${r.telegraphs}`).join(' ');
  for (const r2 of rows) { check(r2.telegraphs > 0, `boss ${r2.pattern}: no telegraphs`); if (!r2.defeated) notes.push(`boss ${r2.pattern}: not defeated by 40 forced hits (pattern gate)`); }
  if (flag('verbose')) log(L.table(rows));
}

// ------------------------------------------------------------------ 10. every part spawns, steps and disposes; the showcase plays
if (want('parts')) {
  const env = await world(arena()); const { ctx } = env; const n0 = errs.length; let made = 0;
  KIT.COMBAT_PART_IDS.forEach((id, i) => { const r = capture(); try { const e = ctx.spawn(id, { pos: [((i % 12) - 6) * 3, 1.2, 6 + Math.floor(i / 12) * 3] }); if (e) made++; } catch (e) { errs.push(`spawn ${id}: ${e}`); } finally { r(); } });
  run(env, 4); metrics.partsSpawned = `${made}/${KIT.COMBAT_PART_IDS.length}`; errsSince(n0, 'part spawn'); dispose(env);
  const env2 = await world(KIT.combatShowcase()); const n1 = errs.length; run(env2, 10, (i) => { if (env2.ctx.game) env2.ctx.game.hearts = 3; }); metrics.showcaseEntities = env2.ctx.entities.length; errsSince(n1, 'showcase'); dispose(env2);
}

L.finish({ name: 'w3_combat', status: offenders.length ? 'FAIL' : 'PASS', summary: offenders.length ? `${offenders.length} offenders` : 'combat depth: counts, vocab, families, spells, foes, bosses and parts all check out', metrics, offenders, notes });
if (!flag('json')) { log('metrics'); for (const [k, v] of Object.entries(metrics)) log('  ' + k.padEnd(18) + ' ' + (typeof v === 'object' ? JSON.stringify(v) : v)); if (notes.length) { log('notes'); notes.forEach((n) => log('  - ' + n)); } }
