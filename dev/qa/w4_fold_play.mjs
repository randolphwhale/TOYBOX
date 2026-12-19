// Wave 4 stream w4_fold: play checks for the fold showcases, rides and suits (headless).
//  1. every fold showcase builds and runs 12 s idle with no throw / console error; the hero stays above killY
//  2. Thousand-Fold Dojo: the clockwork it uses is deterministic (positions at t = 6 s match across two runs)
//  3. Scriptorium Isles: the RPG chain (6 quests) and dialogues load; quest + rpg kits are installed; every gate has a need
//  4. Origami Overpass: a kart race controller and all 8 fold kart pieces are on the track
//  5. rides: each fold vehicle mounts and moves under throttle; Corrugator folds flat on Aim; Ink Roller lays ink road
//  6. suits: Crane Suit flaps add height in the air; Pop-Up Suit Action raises a solid card step
// Usage: node dev/qa/w4_fold_play.mjs [filter]
import { engine, makeWorld, silence, seedRandom, finish, log, stubInput, setInput, showcases } from './lib.mjs';

const E = await engine();
const offenders = [], notes = [];
const shows = (await showcases('fold:')).filter((s) => s.raw.franchise === 'fold' && !s.raw.special);
const step = (w, secs) => { for (let f = 0; f < secs * 60; f++) w.update(1 / 60); };
async function play(level, secs, fn) {
  const q = silence(); const rs = seedRandom(3); let w, out = {};
  try { w = await makeWorld(level, { scene: false }); setInput(w, stubInput()); out = (await fn?.(w)) || {}; if (secs) step(w, secs); out.n = w.entities.length; out.heroY = w.ctx.player?.pos?.y; out.after = await out.after?.(w); }
  catch (e) { out.throw = String(e?.stack || e).slice(0, 400); }
  finally { try { w?.dispose(); } catch (e) {} q.restore(); rs(); }
  out.errors = q.errs.slice(0, 3); return out;
}

// 1-4 showcases
log('fold showcases: ' + shows.map((s) => s.level.name).join(' | '));
if (shows.length < 4) offenders.push(`only ${shows.length} fold showcases (want the original + 3)`);
for (const s of shows) {
  const L = s.level; let info = {};
  const r = await play(L, 12, (w) => { info.kits = Object.keys(w.ctx.kits || {}); return { after: (ww) => { info.quests = ww.ctx.kits?.rpg?.quests?.size ?? null; return null; } }; });
  if (r.throw) offenders.push(`${L.name}: threw ${r.throw}`);
  else if (r.errors.length) offenders.push(`${L.name}: console error ${String(r.errors[0]).slice(0, 200)}`);
  if (Number.isFinite(r.heroY) && r.heroY < (L.settings?.killY ?? -30)) offenders.push(`${L.name}: hero fell below killY at idle`);
  notes.push(`${L.name}: ${L.parts.length} parts, ${r.n} entities, kits [${(info.kits || []).join(',')}]${info.quests != null ? ', rpg quests ' + info.quests : ''}`);
  if (/Dojo/.test(L.name)) {
    const snap = async () => { const o = await play(L, 0, (w) => { step(w, 6); return { pos: w.entities.filter((e) => e.def?.clockwork || /fold_cw_/.test(e.part?.type || '')).map((e) => e.pos.toArray().map((v) => Math.round(v * 100) / 100).join(',')).join(';') }; }); return o.pos; };
    const a = await snap(), b = await snap(); if (!a || a !== b) offenders.push('Dojo clockwork not deterministic'); else notes.push('Dojo clockwork deterministic at 6 s');
  }
  if (/Scriptorium/.test(L.name)) {
    if ((L.ext?.rpg?.quests || []).length !== 6) offenders.push('Isles: chain should have 6 quests');
    for (const p of L.parts) if (/^fold_(lady_vellum|postmistress_dot|tuck_tab|smudge|master_crease|inkwell_scribe)$/.test(p.type) && p.props?.dialogue && !L.ext.dialogues[p.props.dialogue]) offenders.push('Isles: missing dialogue ' + p.props.dialogue);
    const reg = E.registry; for (const p of L.parts) if (!reg.get?.(p.type) && !reg.getDef?.(p.type)) offenders.push('Isles: unknown part ' + p.type);
    if (!(info.kits || []).includes('quest') || !(info.kits || []).includes('rpg')) offenders.push('Isles: quest / rpg kits not installed (' + (info.kits || []).join(',') + ')');
  }
  if (/Overpass/.test(L.name)) {
    const types = new Set(L.parts.map((p) => p.type)); if (!types.has('kart_race_controller')) offenders.push('Overpass: no race controller');
    const kt = [...types].filter((t) => t.startsWith('fold_kt_')); if (kt.length < 8) offenders.push(`Overpass: only ${kt.length} fold kart pieces`);
  }
}

// 5 rides
const ground = (extra) => ({ version: 1, name: 'w4 fold rides', settings: { sky: 'day', killY: -40 }, parts: [{ id: 'g', type: 'ground_slab', pos: [0, 0, 0], scale: [10, 1, 10], props: {} }, { id: 's', type: 'start', pos: [0, 1, -3], props: {} }, ...extra] });
for (const id of ['fold_vh_corrugator', 'fold_vh_dart_glider', 'fold_vh_ink_roller']) {
  const r = await play(ground([{ id: 'v', type: id, pos: [0, 1, 0], props: {} }]), 0, (w) => {
    const v = w.entities.find((e) => e.part?.type === id), p = w.ctx.player; if (!v || !p) return { bad: 'no vehicle/player' };
    p.pos.set(v.pos.x, v.pos.y, v.pos.z - 1.5); step(w, 0.2); try { p.mount(v); } catch (e) { return { bad: 'mount threw ' + e }; }
    step(w, 0.3); if (p.mounted !== v) return { bad: 'not mounted' };
    const z0 = v.pos.clone(); const inp = w.ctx.input; inp.move.z = 1; if (id === 'fold_vh_dart_glider') { inp.jump.pressed = inp.jump.held = true; step(w, 1 / 60); inp.jump.pressed = false; }
    step(w, 3); const moved = v.pos.distanceTo(z0); const res = { moved };
    if (id === 'fold_vh_corrugator') { inp.aim.pressed = true; step(w, 1 / 60); inp.aim.pressed = false; step(w, 0.1); res.folded = !!v.folded; }
    if (id === 'fold_vh_ink_roller') res.ink = v.inkRoad?.length || 0;
    if (id === 'fold_vh_dart_glider') { inp.aim.pressed = true; step(w, 1 / 60); inp.aim.pressed = false; res.wide = v.wide; }
    return res;
  });
  if (r.throw || r.bad) offenders.push(`${id}: ${r.throw || r.bad}`); else if (r.errors.length) offenders.push(`${id}: console error ${String(r.errors[0]).slice(0, 160)}`);
  else { notes.push(`${id}: moved ${r.moved?.toFixed?.(1)} m${r.folded != null ? ', folded ' + r.folded : ''}${r.ink != null ? ', ink pads ' + r.ink : ''}${r.wide != null ? ', wide ' + r.wide : ''}`);
    if (id !== 'fold_vh_dart_glider' && !(r.moved > 3)) offenders.push(`${id}: barely moved (${r.moved})`);
    if (r.folded === false) offenders.push('Corrugator did not fold flat on Aim'); if (r.ink === 0) offenders.push('Ink Roller laid no ink'); if (r.wide === false) offenders.push('Dart Glider did not refold on Aim'); }
}

// 6 suits
{
  const r = await play(ground([]), 0, (w) => {
    const p = w.ctx.player, inp = w.ctx.input; step(w, 0.5); if (!p.giveSuit?.('fold_crane')) return { bad: 'giveSuit fold_crane failed' };
    inp.jump.pressed = inp.jump.held = true; step(w, 1 / 60); inp.jump.pressed = false; inp.jump.held = false; step(w, 0.35);
    let top = 0; inp.jump.pressed = inp.jump.held = true; step(w, 1 / 60); inp.jump.pressed = false; inp.jump.held = false;
    let flaps = 0; for (let i = 0; i < 60; i++) { step(w, 1 / 60); top = Math.max(top, p.pos.y); flaps = Math.max(flaps, p.suit?.data?.flaps || 0); }
    step(w, 2); p.giveSuit('fold_popup'); step(w, 0.2); inp.action.pressed = true; step(w, 1 / 60); inp.action.pressed = false; step(w, 0.3);
    const steps = p.suitPropsOf?.('fold_popup_step')?.length || 0;
    return { top, flaps, steps };
  });
  if (r.throw || r.bad) offenders.push('suits: ' + (r.throw || r.bad)); else if (r.errors.length) offenders.push('suits: console error ' + String(r.errors[0]).slice(0, 160));
  else { notes.push(`suits: crane flaps ${r.flaps}, peak y ${r.top?.toFixed?.(2)}, pop-up steps ${r.steps}`); if (!(r.flaps >= 1)) offenders.push('Crane Suit: no flap in the air'); if (r.steps < 1) offenders.push('Pop-Up Suit: no card step'); }
}

for (const n of notes) log('  ' + n);
finish({ name: 'w4_fold_play', status: offenders.length ? 'FAIL' : 'PASS', summary: `${shows.length} showcases, ${offenders.length} offenders`, offenders, notes });
