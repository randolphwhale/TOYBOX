// Every spell is picked up as a parchment scroll (PIECE-CHECKLIST.md, section 2: w's rule, for legacy spells still to come too).
//   node dev/qa/successor/scrolls.test.mjs
// 1. In the game: each spell of the successor's toysets is a scroll (defineSpellScroll), teaches its spell at the first touch, plays its leap and
//    is gone; one that restocks comes back whole; starting spells, stalls and a school scroll understand its id.
// 2. In a browser: each of those spells has a rune of its own, made of shapes on the paper and not of paint in its picture (w: "part of the
//    model"), every rune fits on the paper and has no stroke too thin for the handheld picture, no two look alike when small, a question mark
//    does not give the spell away, and a scroll costs 5 draws, 1 picture and 500 triangles.
import path from 'path'; import { createRequire } from 'module';
import { ROOT, engine, silence, installDomStub, makeWorld, finish } from '../lib.mjs';
import { serve } from '../../remodel/serve.mjs';
const bad = [], notes = [], need = (ok, why) => { if (!ok) bad.push(why); };

// ---------------------------------------------------------------- 1. the game's own spells
installDomStub(); globalThis.Path2D ??= class { constructor() { return new Proxy(this, { get: () => () => {} }); } };
const { registry, kit } = await engine(); { const s = silence(); await registry.ensureAll(); s.restore(); }
const { SPELL_META, SPELL_PART } = await import(path.join(ROOT, 'src/systems/spells.js')), { COLLECT } = await import(path.join(ROOT, 'src/gfx/scrollModels.js')), { getSpell } = await import(path.join(ROOT, 'src/systems/api.js'));
const spells = registry.allDefs().filter((d) => d.id.startsWith('spell_') && registry.toypackOf(d.id) && !d.hidden); need(spells.length, 'no spells found in the toysets');
const NODES = ['spin', 'body', 'halo', 'sheet', 'rune', 'glow', 'pool', 'ring'], step = (w, s) => { for (let i = 0; i < Math.ceil(s * 60); i++) w.update(1 / 60); };
for (const d of spells) {
  const root = d.buildMesh({ id: 'it', type: d.id, pos: [0, 0, 0], scale: [1, 1, 1], props: {} }, kit), scroll = NODES.every((n) => root.getObjectByName(n));
  need(scroll, `${d.id}: is not a scroll. Make it with defineSpellScroll() in systems/api.js`); if (!scroll) continue;
  need(getSpell(d.id.replace(SPELL_PART, ''))?.id === d.spellId, `${d.id}: its id does not lead to its spell`); need(registry.getDef('spell_' + d.spellId), `${d.id}: the legacy card is gone`);
  for (const [props, name] of [[{}, 'one'], [{ revealCard: 'mystery' }, 'mystery'], [{ supplyCount: 2, refillTime: 2 }, 'restocking']]) {
    const s = silence(), w = await makeWorld({ version: 1, name: 't', settings: { sky: 'day', pieces: { v: 99, from: 'successor' } }, parts: [{ id: 'g', type: 'terrain_block', pos: [0, 0, 0], scale: [8, 1, 8], props: {} }, { id: 'st', type: 'start', pos: [0, 1, -8], props: {} }, { id: 'x', type: d.id, pos: [0, 1, 0], scale: [1, 1, 1], props }] });
    step(w, 0.5); const e = w.entities.find((q) => q.part?.id === 'x'), P = e.show.P, shared = P.sheet.geometry, ink = P.rune.geometry; w.player.teleport(e.pos.clone()); step(w, 0.05); const had = w.ctx.spells.deck.some((q) => q.id === d.spellId), own = P.sheet.geometry !== shared && P.rune.geometry !== ink; w.player.teleport(e.pos.clone().setX(6));
    step(w, COLLECT - 0.2); const still = e.alive && P.spin.visible; step(w, 0.4); const gone = !P.spin.visible || !e.alive; step(w, 1); s.restore(); const at = `${d.id} (${name})`;
    need(had, `${at}: does not teach its spell at the first touch`); need(own, `${at}: curls the sheet or the rune that all scrolls share`); need(still, `${at}: is gone before its leap is over`); need(gone, `${at}: is still there after its leap`);
    if (props.supplyCount) need(e.alive && P.spin.visible && P.halo.visible && P.ring.visible && P.sheet.geometry === shared && P.rune.geometry === ink && P.spin.scale.x === 1, `${at}: does not come back whole`); else need(!e.alive, `${at}: was not taken out of the level`);
  }
}

// ---------------------------------------------------------------- 2. the runes
const asked = spells.map((d) => ({ id: d.spellId, school: SPELL_META[d.spellId]?.school })); for (const a of asked) need(a.school, `${a.id}: has no school in SPELL_META`);
let launch; try { const { chromium } = createRequire(import.meta.url)('playwright'); launch = () => chromium.launch(); } catch { const { puppeteer } = await import('../lib.mjs'), p = await puppeteer(); launch = () => p.launch({ headless: 'shell', args: ['--no-sandbox'] }); }
const srv = await serve(), b = await launch();
try {
  const pg = await b.newPage(); await pg.goto(`http://127.0.0.1:${srv.address().port}/shot.html`); await pg.waitForFunction('window.ready');
  const r = await pg.evaluate(async (asked) => {
    const S = await import('/models/pieces/_spells_paper.js'), I = await import('/models/pieces/_spells_ink.js'), out = [], small = {}, N = 24, ALIKE = new Set(['ember,fireball']); // both are a flame: Fireball is what the ember school is about
    for (const { id, school } of asked) { if (!I.hasRune(id)) out.push(`${id}: has no rune of its own in DRAWN (_spells_ink.js)`); if (!S.TONE[school]) out.push(`${id}: the school ${school} has no colour in TONE (_spells_paper.js)`); }
    for (const id of I.RUNES) {
      const n = 288, { P, I: T } = I.runeShape(id), c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d', { willReadFrequently: true }); g.scale(n / 116, n / 116); g.translate(8, 8); g.beginPath();
      for (let i = 0; i < T.length; i += 3) { g.moveTo(P[T[i] * 2], P[T[i] * 2 + 1]); g.lineTo(P[T[i + 1] * 2], P[T[i + 1] * 2 + 1]); g.lineTo(P[T[i + 2] * 2], P[T[i + 2] * 2 + 1]); g.closePath(); } g.fill('nonzero');
      const d = g.getImageData(0, 0, n, n).data, m = Float32Array.from({ length: n * n }, (_, i) => d[i * 4 + 3] / 255); let ink = 0; for (const v of m) ink += v > 0.2;
      if (ink < n * n * 0.07) out.push(`${id}: its rune is empty or too thin to see`); if (P.some((v, i) => Math.abs(v - 50) > (i % 2 ? 62 : 50.1))) out.push(`${id}: its rune runs off the paper`);
      const q = small[id] = new Float32Array(N * N), k = n / N; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) q[(y / k | 0) * N + (x / k | 0)] += m[y * n + x] / (k * k);
    }
    let least = [Infinity]; const ids = I.RUNES; for (let i = 0; i < ids.length; i++) for (let j = 0; j < i; j++) { let s = 0; for (let k = 0; k < N * N; k++) s += Math.abs(small[ids[i]][k] - small[ids[j]][k]); s /= N * N; if (s < least[0]) least = [s, ids[i], ids[j]]; if (s < 0.09 && !ALIKE.has([ids[i], ids[j]].sort().join())) out.push(`${ids[i]} and ${ids[j]}: their runes look alike when small`); }
    const look = (o) => { const seen = new Set(); let draws = 0, tris = 0; o.traverse((m) => { if (m.isMesh) { draws++; tris += m.geometry.index.count / 3; if (m.material.map) seen.add(m.material.map); } }); return [draws, [...seen], tris]; };
    { const g = S.sheetGeo(), edges = new Map(); S.lay(g, 1); const at = (i) => [0, 1, 2].map((k) => g.attributes.position.array[i * 3 + k].toFixed(4)).join(); // paper is a sheet with open edges; a slab is a closed solid
      for (let i = 0; i < g.index.count; i++) { const e = [at(g.index.array[i]), at(g.index.array[i % 3 === 2 ? i - 2 : i + 1])].sort().join('|'); edges.set(e, (edges.get(e) || 0) + 1); }
      if (![...edges.values()].includes(1)) out.push('the paper has a thickness: it must be one surface, seen from both sides'); }
    for (const id of I.RUNES) { const t = look(S.paperScroll({ id, school: 'ember', face: id === 'mystery' ? 'mystery' : 'spell' }))[2]; if (t > 500) out.push(`${id}: ${t} triangles, 500 at most`); }
    let hidden = null; for (const { id, school } of asked) {
      const [n, maps] = look(S.paperScroll({ id, school })); if (n > 5 || maps.length !== 1) out.push(`${id}: ${n} draws and ${maps.length} pictures, not 5 and 1`);
      const o = S.paperScroll({ id, school, face: 'mystery' }), c = o.getObjectByName('glow').material.uniforms.C.value.getHex(), map = o.getObjectByName('rune').geometry.index.count + ' ' + o.getObjectByName('rune').material.color.getHex(); if (hidden && (hidden[0] !== map || hidden[1] !== c)) out.push(`${id}: the question mark scroll differs from the others, which gives its spell away`); hidden = [map, c];
    }
    return { out, n: ids.length, least };
  }, asked);
  bad.push(...r.out); notes.push(`${r.n} runes; the closest two are ${r.least[1]} and ${r.least[2]} (${r.least[0].toFixed(3)}, at least 0.09)`);
} catch (e) { bad.push('the browser part did not run: ' + e.message.slice(0, 300)); } finally { await b.close(); srv.close(); }
for (const n of notes) console.log('note: ' + n);
for (const x of bad) console.log('FAIL ' + x);
finish({ name: 'scrolls', status: bad.length ? 'FAIL' : 'PASS', summary: bad.length ? `${bad.length} faults` : `${spells.length} spells in the toysets, all scrolls`, offenders: bad, notes }); process.exit(process.exitCode || 0);
