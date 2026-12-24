// Every spell is picked up as a scroll (PIECE-CHECKLIST.md, section 2: w's rule, for legacy spells still to come too).
//   node dev/qa/successor/scrolls.test.mjs
// 1. In the game: each spell of the successor's toysets builds a scroll from src/successor/models/<folder>/_spells_scroll.js.
//    WAITING lists the spells that had their legacy card when the rule came. It only gets shorter: never add a spell to it.
// 2. In a browser (the prints are drawn on a canvas): each of those spells has a print of its own, the print fits on the paper, no two
//    prints look alike when small, the sealed scroll does not give its spell away, and picking one up ends on time.
import fs from 'fs'; import path from 'path'; import { createRequire } from 'module';
import { ROOT, engine, silence, installDomStub, finish } from '../lib.mjs';
import { serve } from '../../remodel/serve.mjs';

const WAITING = new Set(['spell_fireball', 'spell_shield_bubble']);
const bad = [], notes = [];
const dir = ['pieces', 'world', 'r3'].find((d) => fs.existsSync(path.join(ROOT, 'src/successor/models', d, '_spells_scroll.js')));
if (!dir) { finish({ name: 'scrolls', status: 'FAIL', summary: 'src/successor/models has no _spells_scroll.js', offenders: ['the scroll family is missing'] }); process.exit(1); }

// ---------------------------------------------------------------- 1. the game's own spells
installDomStub(); globalThis.Path2D ??= class { constructor() { return new Proxy(this, { get: () => () => {} }); } };
const { registry, kit } = await engine(); { const s = silence(); await registry.ensureAll(); s.restore(); }
const { SPELL_META } = await import(path.join(ROOT, 'src/systems/spells.js'));
const spells = registry.allDefs().filter((d) => d.id.startsWith('spell_') && registry.toypackOf(d.id) && !d.hidden);
const isScroll = (root) => { const has = (n) => !!root?.getObjectByName(n); return has('mini') || (has('spin') && has('sheet') && has('rollers')); };
for (const d of spells) {
  const props = {}; for (const k in d.props || {}) if (d.props[k]?.default !== undefined) props[k] = structuredClone(d.props[k].default);
  let root = null; try { root = d.buildMesh({ id: 'it', type: d.id, pos: [0, 0, 0], scale: [1, 1, 1], yaw: 0, rot: 0, props }, kit); } catch (e) { bad.push(`${d.id}: could not be built: ${e.message}`); continue; }
  const ok = isScroll(root);
  if (ok && WAITING.has(d.id)) bad.push(`${d.id}: is a scroll now, take it off WAITING at the top of this check`);
  else if (!ok && WAITING.has(d.id)) notes.push(`${d.id} still has its legacy card`);
  else if (!ok) bad.push(`${d.id}: is not a scroll. Build it with spellPiece() or scroll() from _spells_scroll.js`);
}
if (!spells.length) bad.push('no spells found in the toysets');

// ---------------------------------------------------------------- 2. the prints and the movement
const asked = spells.map((d) => { const id = d.id.slice(6), m = SPELL_META[id]; if (!m) bad.push(`${d.id}: has no school in SPELL_META`); return { id, school: m?.school }; });
let launch; try { const { chromium } = createRequire('/')('playwright'); launch = () => chromium.launch(); } catch { const { puppeteer } = await import('../lib.mjs'), p = await puppeteer(); launch = () => p.launch({ headless: 'shell', args: ['--no-sandbox'] }); }
const srv = await serve(), b = await launch();
try {
  const pg = await b.newPage(); await pg.goto(`http://127.0.0.1:${srv.address().port}/shot.html`); await pg.waitForFunction('window.ready');
  const r = await pg.evaluate(async ([dir, asked]) => {
    const S = await import(`/models/${dir}/_spells_scroll.js`), out = [], ids = Object.keys(S.EMBLEMS);
    for (const { id, school } of asked) { if (!S.EMBLEMS[id]) out.push(`spell_${id}: has no print of its own in EMBLEMS`); if (school && !S.SCHOOLS[school]) out.push(`spell_${id}: the school ${school} has no silk colour in SCHOOLS`); }
    // each print on a sheet with 25 units of room all round: whatever lands outside the 100 x 100 box would be cut off
    const small = {}, N = 24;
    for (const id of ids) {
      const c = document.createElement('canvas'); c.width = c.height = 300; const g = c.getContext('2d', { willReadFrequently: true }); g.scale(2, 2); g.translate(25, 25); S.EMBLEMS[id](g);
      const d = g.getImageData(0, 0, 300, 300).data; let ink = 0, cut = 0; for (let y = 0; y < 300; y++) for (let x = 0; x < 300; x++) if (d[(y * 300 + x) * 4 + 3] > 40) { ink++; if (x < 50 || y < 50 || x >= 250 || y >= 250) cut++; }
      if (ink < 200 * 200 * 0.08) out.push(`${id}: its print is empty or too thin to see`); if (cut) out.push(`${id}: its print runs off the paper`);
      const m = document.createElement('canvas'); m.width = m.height = N; const q = m.getContext('2d', { willReadFrequently: true }); q.fillStyle = '#fbe6ba'; q.fillRect(0, 0, N, N); q.imageSmoothingQuality = 'high'; q.drawImage(c, 50, 50, 200, 200, 0, 0, N, N); small[id] = q.getImageData(0, 0, N, N).data;
    }
    let least = [Infinity]; for (let i = 0; i < ids.length; i++) for (let j = 0; j < i; j++) { const a = small[ids[i]], z = small[ids[j]]; let s = 0; for (let k = 0; k < a.length; k++) if (k % 4 < 3) s += Math.abs(a[k] - z[k]); s /= N * N * 3; if (s < least[0]) least = [s, ids[i], ids[j]]; if (s < 14) out.push(`${ids[i]} and ${ids[j]}: their prints look alike when small`); }
    const all = [...new Set([...ids, ...asked.map((a) => a.id)])], school = Object.fromEntries(asked.map((a) => [a.id, a.school]));
    const wears = (o) => { const seen = new Set(); let draws = 0; o.traverse((m) => { if (m.isMesh) { draws++; if (m.material.map) seen.add(m.material.map); } }); return { draws, maps: [...seen] }; };
    for (const id of all) for (const face of ['spell', 'mystery']) {
      const o = S.scroll({ id, school: school[id] || 'ember', face }), w = wears(o); if (w.draws > 2 || w.maps.length !== 1) out.push(`${id} (${face}): ${w.draws} draws and ${w.maps.length} pictures, not 2 and 1`);
      S.idle(o, 0.4); if (S.collect(o, S.COLLECT - 0.05) || !S.collect(o, S.COLLECT)) out.push(`${id} (${face}): picking it up does not end at ${S.COLLECT} s`);
      if (o.getObjectByName('spin').scale.x > 0.01) out.push(`${id} (${face}): is still there after it was picked up`);
      if (face === 'mystery') { S.setOpen(o, 0); o.updateMatrixWorld(true); const p = o.getObjectByName('sheet').geometry.attributes, a = { x: 1, y: -1 }; for (let i = 0; i < p.uv.count; i++) if (p.uv.getX(i) < 232 / 512 && p.position.getY(i)) { a.x = Math.min(a.x, p.position.getY(i)); a.y = Math.max(a.y, p.position.getY(i)); } if (a.y - a.x > 0.05) out.push(`${id}: the sealed scroll shows its print`); }
    }
    return { out, n: ids.length, least };
  }, [dir, asked]);
  bad.push(...r.out); notes.push(`${r.n} prints; the closest two are ${r.least[1]} and ${r.least[2]} (${r.least[0].toFixed(1)}, at least 14)`);
} catch (e) { bad.push('the browser part did not run: ' + e.message.slice(0, 300)); } finally { await b.close(); srv.close(); }
for (const n of notes) console.log('note: ' + n);
for (const x of bad) console.log('FAIL ' + x);
finish({ name: 'scrolls', status: bad.length ? 'FAIL' : 'PASS', summary: bad.length ? `${bad.length} faults` : `${spells.length} spells in the toysets, ${spells.length - WAITING.size} already scrolls`, offenders: bad, notes }); process.exit(process.exitCode || 0);
