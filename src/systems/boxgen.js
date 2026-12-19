// W6-10 Daily Box (stream 'boxgen'). Seeded level generator: chains 8-12 hand-authored chunks (src/franchises/_base/w6_boxgen.js)
// along a wandering line with a difficulty curve, adds a start pad (with a Box Machine), checkpoints, coins, 3 tokens (big coins
// off the beaten path), two mutators and a goal. Returns a normal LevelStore level, so it plays and opens in the editor.
//
// API
//   generateBox({seed, franchise?, difficulty = 2 (1 easy, 2 normal, 3 hard), length?, daily?, name?}) -> {level, info}
//     info = {seed, franchise, difficulty, chunks:[{id, diff, mirror, origin}], mutators, route:[{x,y,z,flag}], tokens, name}
//     Same arguments -> same level (deterministic). franchise omitted -> picked from the seed.
//   dailyBox(date = new Date()) -> {level, info}: franchise rotates daily (never the same two days running), difficulty by
//     weekday (Mon/Tue easy, Wed-Fri normal, Sat/Sun hard), seed 'daily-YYYY-MM-DD'.
//   randomSeed() -> 'wobbly-otter-42' style seed string.
//   loadAndPlay(level, {ui?, play = true, label?}): exits play if needed, replaces the editor level (one undo step), starts play.
//   playDailyBox(ui?) -> info. openBoxPanel({ctx?, ui?}): DOM panel (seed input, difficulty, world, Play / Open in editor /
//     Today's box). From play (Box Machine part) it locks the hero through the npc hub panel while open.
//   DIFFS = ['Easy', 'Normal', 'Hard'], JUMP = static reach limits the chunk author follows (checked by the bot test).
import { domNav, hintHTML, registerPanelOpener } from '../ui/hud/menunav.js';
import { ROLES, CHUNKS, BOX_FRANCHISES } from '../franchises/_base/w6_boxgen.js';
import { FRANCHISES, getFranchise } from '../core/constants.js';
import { LevelStore } from '../core/LevelStore.js';

export const DIFFS = ['Easy', 'Normal', 'Hard'];
export const JUMP = { flatGap: 3.2, riseGap: 2.2, maxRise: 1.6 };
const CURVE = { 1: [1, 2], 2: [1, 3], 3: [2, 4] };
// Only twists that keep every chunk's jumps verified by the bot (speedy / bouncy / mirror / tiny hero change platforming reach).
const MUT_POOL = {
  1: ['lowGrav', 'bigHeads', 'coinsplosion', 'tinyEnemies'],
  2: ['lowGrav', 'bigHeads', 'coinsplosion', 'tinyEnemies', 'giantEnemies', 'turbo'],
  3: ['bigHeads', 'coinsplosion', 'giantEnemies', 'turbo', 'lowGrav'],
};
const CLASH = [['tinyEnemies', 'giantEnemies']];
const MUT_LABEL = { lowGrav: 'Low Gravity', bigHeads: 'Big Heads', bouncy: 'Bouncy', coinsplosion: 'Coinsplosion', giantEnemies: 'Giant Foes', tinyEnemies: 'Tiny Foes', turbo: 'Turbo Foes', speedy: 'Speedy', oneHit: 'One Hit', mirror: 'Mirror World', tinyPlayer: 'Tiny Hero' };
export const mutatorLabel = (id) => MUT_LABEL[id] || id;

// ------------------------------------------------------------------ seeded random
function hashStr(s) { let h = 1779033703 ^ s.length; for (let i = 0; i < s.length; i++) { h = Math.imul(h ^ s.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); } h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return (h ^= h >>> 16) >>> 0; }
function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export function rngFor(seed) { const r = mulberry(hashStr(String(seed))); return { f: r, int: (n) => Math.floor(r() * n), pick: (a) => a[Math.floor(r() * a.length)], chance: (p) => r() < p }; }
function weighted(rng, items) { let tot = 0; for (const it of items) tot += it.w; if (tot <= 0) return null; let x = rng.f() * tot; for (const it of items) { x -= it.w; if (x <= 0) return it.v; } return items[items.length - 1].v; }

const ADJ = ['wobbly', 'sunny', 'bouncy', 'fizzy', 'sleepy', 'brave', 'tiny', 'giant', 'jolly', 'sneaky', 'shiny', 'fluffy', 'zippy', 'grumpy', 'lucky', 'spooky'];
const NOUN = ['otter', 'comet', 'teacup', 'dragon', 'pickle', 'robot', 'kraken', 'cactus', 'yeti', 'crane', 'muffin', 'beetle', 'lantern', 'pirate', 'sphinx', 'pony'];
export function randomSeed() { const r = Math.random; return `${ADJ[(r() * ADJ.length) | 0]}-${NOUN[(r() * NOUN.length) | 0]}-${(r() * 90 + 10) | 0}`; }

// ------------------------------------------------------------------ daily
const pad = (n) => String(n).padStart(2, '0');
export const dateKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const dayNumber = (d) => Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
export function dailyFranchise(d = new Date()) {
  // fixed shuffled order (seeded per year) walked one step per day: never the same world twice in a row
  const order = [...BOX_FRANCHISES]; const r = rngFor('order-' + d.getFullYear());
  for (let i = order.length - 1; i > 0; i--) { const j = r.int(i + 1); [order[i], order[j]] = [order[j], order[i]]; }
  return order[dayNumber(d) % order.length];
}
export const dailyDifficulty = (d = new Date()) => [3, 1, 1, 2, 2, 2, 3][d.getDay()];
export function dailyBox(d = new Date()) {
  const key = dateKey(d);
  const mon = d.toLocaleDateString?.('en-US', { month: 'short', day: 'numeric' }) || key;
  return generateBox({ seed: 'daily-' + key, franchise: dailyFranchise(d), difficulty: dailyDifficulty(d), daily: key, name: `Daily Box: ${mon}` });
}

// ------------------------------------------------------------------ generator
export function generateBox(opts = {}) {
  const seed = String(opts.seed ?? randomSeed()).trim().slice(0, 40) || 'box';
  const rng = rngFor(seed);
  const difficulty = Math.max(1, Math.min(3, Math.round(+opts.difficulty || 2)));
  const franchise = ROLES[opts.franchise] ? opts.franchise : rng.pick(BOX_FRANCHISES);
  const R = ROLES[franchise]; const F = getFranchise(franchise) || FRANCHISES[0];
  const N = Math.max(4, Math.min(16, Math.round(+opts.length || (8 + rng.int(3) + (difficulty - 1) * rng.int(2) + (difficulty === 3 ? 1 : 0)))));
  const parts = []; let idn = 0;
  const add = (type, pos, o = {}) => { parts.push({ id: 'g' + ++idn, type, pos: pos.map((v) => Math.round(v * 1000) / 1000), rot: o.rot || 0, yaw: o.yaw || 0, scale: o.scale || [1, 1, 1], props: o.props || {} }); };
  const floor = (cx, z0, z1, w, top, depth, ox) => {
    const f = R.floor; const d = Math.max(0.3, depth ?? 2); const len = Math.abs(z1 - z0);
    add(f.t, [cx, top - d, (z0 + z1) / 2], { scale: [w / f.s[0], d / f.ch, len / f.s[2]] }); void ox;
  };
  const route = []; const tokenSpots = []; const chunkInfo = [];
  let minY = 0, maxY = 0;
  const wp = (x, y, z, flag) => { route.push({ x: r3(x), y: r3(y), z: r3(z), flag: flag || '' }); };

  // ---- start pad: Box Machine, sign, title banner
  floor(0, -9, 0, 7, 0, 2);
  add('start', [0, 0, -6.5]);
  add('boxgen_machine', [-2.4, 0, -3.2], { yaw: 35 });
  add('signpost', [2.5, 0, -3.6], { yaw: -25, props: { text: opts.daily || !opts.name ? 'Reach the Goal Star!' : seed } }); // R3-A: an unnamed box's banner already shows its seed

  const sub = `${F.label} • ${DIFFS[difficulty - 1]}`;
  add('boxgen_banner', [0, 0, -7.5], { props: { title: opts.name || `Random Box "${seed}"`, sub, color: '#' + (F.accent ?? 0xffb21a).toString(16).padStart(6, '0') } });
  add('coin_line', [0, 0, -2.2], { props: { count: 3, spacing: 1.2 } });
  if (R.deco.length) { add(rng.pick(R.deco), [3, 0, -8]); add(rng.pick(R.deco), [-3, 0, -8]); }
  wp(0, 0, -6.5); wp(0, 0, 0);

  // ---- chunks
  const lo = CURVE[difficulty][0], hi = CURVE[difficulty][1];
  const used = new Map(); const recent = [];
  let O = { x: 0, y: 0, z: 0 };
  for (let i = 0; i < N; i++) {
    const t = N > 1 ? i / (N - 1) : 1; const target = Math.round(lo + (hi - lo) * t);
    const cands = [];
    for (const c of CHUNKS) {
      if (c.fr && c.fr !== franchise) continue;
      if (c.diff > target || c.diff < target - 1) continue;
      const ny = O.y + c.exit[1]; if (ny > 14 || ny < -8) continue;
      if (recent.includes(c.id)) continue;
      const n = used.get(c.id) || 0; if (n >= 2) continue;
      let w = (c.diff === target ? 2 : 1) * (c.fr ? 3 : 1) / (1 + n * 3);
      if (i === 0 && c.diff > 1) w *= 0.3;
      cands.push({ v: c, w });
    }
    let c = weighted(rng, cands);
    if (!c) c = weighted(rng, CHUNKS.filter((k) => (!k.fr || k.fr === franchise) && k.diff <= Math.max(2, target) && Math.abs(O.y + k.exit[1]) <= 14).map((k) => ({ v: k, w: 1 }))) || CHUNKS.find((k) => k.id === 'stroll') || CHUNKS[0];
    used.set(c.id, (used.get(c.id) || 0) + 1); recent.push(c.id); if (recent.length > 2) recent.shift();
    const m = rng.chance(0.5) ? -1 : 1;
    // checkpoint every third chunk (on the chunk's entry floor)
    // R3-A: plus one before the last (hardest) chunk unless the previous chunk already had one; adds no rng draws
    if (i > 0 && (i % 3 === 0 || (i === N - 1 && i % 3 !== 1))) add('checkpoint', [O.x + m * 1.3, O.y, O.z + 1.2]);
    placeChunk(c, O, m);
    chunkInfo.push({ id: c.id, diff: c.diff, mirror: m, origin: [r3(O.x), r3(O.y), r3(O.z)] });
    O = { x: O.x + m * c.exit[0], y: O.y + c.exit[1], z: O.z + c.exit[2] };
  }

  // ---- goal plaza
  floor(O.x, O.z, O.z + 10, 7, O.y, 2);
  add('goal_star', [O.x, O.y, O.z + 6.5]);
  add('coin_ring', [O.x, O.y + 0.2, O.z + 6.5], { props: { count: 8, radius: 2.4 } });
  if (R.deco.length) { add(rng.pick(R.deco), [O.x - 3, O.y, O.z + 9]); add(rng.pick(R.deco), [O.x + 3, O.y, O.z + 9]); }
  wp(O.x, O.y, O.z + 6.5);

  // ---- tokens: 3 big coins on the chunks' optional spots (spread out), topped up with "jump for it" coins above the route
  const tokens = [];
  if (tokenSpots.length) {
    const k = Math.min(3, tokenSpots.length);
    for (let j = 0; j < k; j++) tokens.push(tokenSpots[Math.floor(((j + 0.5) / k) * tokenSpots.length)]);
  }
  const flatWps = route.filter((p, j) => j > 2 && j < route.length - 2 && !p.flag);
  for (let j = 0; tokens.length < 3 && flatWps.length && j < 6; j++) {
    const p = flatWps[Math.floor(((tokens.length + 0.5 + j * 0.17) / 3) * flatWps.length) % flatWps.length];
    if (!tokens.some((q) => Math.hypot(q[0] - p.x, q[2] - p.z) < 3)) tokens.push([p.x, p.y + 2.2, p.z]);
  }
  for (const p of tokens) add('big_coin', p);

  // ---- mutators (two, never a clashing pair)
  const pool = [...MUT_POOL[difficulty]]; const mutators = [];
  while (mutators.length < 2 && pool.length) {
    const id = pool.splice(rng.int(pool.length), 1)[0];
    if (CLASH.some((pr) => pr.includes(id) && pr.some((o) => o !== id && mutators.includes(o)))) continue;
    mutators.push(id);
  }

  const name = opts.name || `Random Box "${seed}"`;
  const level = { version: 1, name, settings: { sky: F.sky || 'day', killY: Math.floor(minY - 14), timeLimit: 0, mutators,
    objectives: [{ type: 'reach_goal', label: 'Run the course and reach the Goal Star' }], objectiveMode: 'all',
 boxgen: { seed, franchise, difficulty, daily: opts.daily || null, chunks: chunkInfo.map((c) => c.id) } }, parts };
  return { level, info: { seed, franchise, franchiseLabel: F.label, difficulty, name, chunks: chunkInfo, mutators, route, tokens, length: N } };

  function placeChunk(c, o, m) {
    const X = (x) => o.x + m * x, Y = (y) => o.y + y, Z = (z) => o.z + z;
    for (const e of c.parts) {
      switch (e[0]) {
        case 'F': { const [, x, z0, z1, w, top = 0, depth = 2] = e; floor(X(x), Z(z0), Z(z1), w, Y(top), depth); minY = Math.min(minY, Y(top) - depth); maxY = Math.max(maxY, Y(top)); break; }
        case 'BR': { const [, x, z0, z1, top = 0] = e; const b = R.bridge; const len = Math.abs(z1 - z0); add(b.t, [X(x), Y(top) - b.ch, Z((z0 + z1) / 2)], { scale: [1, 1, len / b.s[2]] }); break; }
        case 'P': {
          const [, type, x, y, z, props, scale, yaw] = e; const pr = props ? structuredClone(props) : {};
          if (m < 0 && Array.isArray(pr.offset)) pr.offset = [-pr.offset[0], pr.offset[1], pr.offset[2]];
          add(type, [X(x), Y(y), Z(z)], { props: pr, scale: scale ? [...scale] : undefined, yaw: (yaw || 0) * m }); break;
        }
        case 'E': { const [, tier, x, z, y = 0] = e; const list = R.enemy[Math.min(R.enemy.length, tier) - 1] || R.enemy[0]; add(rng.pick(list), [X(x), Y(y), Z(z)], { yaw: 180 }); break; }
        case 'D': { const [, x, z, y = 0] = e; if (R.deco.length) add(rng.pick(R.deco), [X(x), Y(y), Z(z)], { yaw: rng.int(360) }); break; }
        case 'C': { const [, x, y, z, count, spacing = 1.5, arc = 0] = e; add('coin_line', [X(x), Y(y), Z(z)], { props: { count, spacing, arc } }); break; }
        case 'T': { const [, x, y, z] = e; tokenSpots.push([r3(X(x)), r3(Y(y)), r3(Z(z))]); break; }
        default: break;
      }
    }
    for (const p of c.route) wp(X(p[0]), Y(p[1]), Z(p[2]), p[3]);
  }
}
const r3 = (v) => Math.round(v * 1000) / 1000;

// ------------------------------------------------------------------ editor / play integration
function appRef() { try { return globalThis.window?.app || null; } catch (e) { return null; } }
export function loadAndPlay(level, o = {}) {
  const app = appRef(); const ui = o.ui || app?.editor?.ui; const ed = ui?.ed || app?.editor;
  if (!ed) { console.warn('[boxgen] no editor to load into'); return false; }
  const go = () => {
    const v = LevelStore.validate(structuredClone(level));
    ed.replaceLevel(v.level, o.label || 'Generate box');
    const bad = v.errors.filter((e) => /Unknown part/.test(e)).length;
    try { ed.ui?.toast?.(`${o.play === false ? 'Opened' : 'Loaded'} “${v.level.name}” (Ctrl+Z to undo)${bad ? ` • ${bad} unknown part${bad === 1 ? '' : 's'} skipped` : ''}`, 'good', 2400); } catch (e) {}
    if (o.play !== false) setTimeout(() => { try { ed.play(); } catch (e) { console.error(e); } }, 80);
  };
  if (app?.mode === 'play') { setTimeout(() => { try { app.exitPlay(); } catch (e) { console.error(e); } go(); }, 0); } else go();
  return true;
}
export function playDailyBox(ui) { const b = dailyBox(); loadAndPlay(b.level, { ui, label: 'Daily Box' }); return b.info; }

// ------------------------------------------------------------------ Box Machine panel (DOM)
let panelEl = null;
const CSS = `
.tb-boxgen{position:fixed;inset:0;z-index:80;display:flex;align-items:center;justify-content:center;background:rgba(20,16,40,.45);backdrop-filter:blur(3px);font-family:inherit;animation:tbbgIn .18s ease-out}
@keyframes tbbgIn{from{opacity:0;transform:scale(.97)}to{opacity:1;transform:none}}
.tb-boxgen .card{width:min(460px,92vw);background:#fffaf0;border-radius:22px;box-shadow:0 12px 0 #d9c9a8,0 18px 40px rgba(0,0,0,.35);padding:18px 20px 16px;color:#3a2f4a}
.tb-boxgen h2{margin:0 0 4px;font-size:24px;display:flex;align-items:center;gap:10px}
.tb-boxgen h2 i{font-style:normal;display:inline-grid;place-items:center;width:38px;height:38px;border-radius:12px;background:#ff7a3a;color:#fff;font-size:22px;box-shadow:0 3px 0 #c9561f}
.tb-boxgen .sub{margin:0 0 12px;opacity:.75;font-size:13px}
.tb-boxgen .sec{background:#fff;border-radius:16px;padding:12px;margin:10px 0;box-shadow:inset 0 0 0 2px #f0e4cc}
.tb-boxgen .sec b.h{display:block;font-size:13px;text-transform:uppercase;letter-spacing:.06em;opacity:.6;margin-bottom:6px}
.tb-boxgen .row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.tb-boxgen input,.tb-boxgen select{font:inherit;font-size:15px;padding:8px 10px;border-radius:10px;border:2px solid #e3d4b6;background:#fffdf8;color:inherit;min-width:0}
.tb-boxgen input{flex:1}
.tb-boxgen button{font:inherit;font-weight:700;font-size:14px;border:0;border-radius:12px;padding:9px 14px;cursor:pointer;background:#efe4cf;color:#3a2f4a;box-shadow:0 3px 0 #d3c3a3;transition:transform .08s}
.tb-boxgen button:hover{transform:translateY(-1px)} .tb-boxgen button:active{transform:translateY(2px);box-shadow:0 1px 0 #d3c3a3}
.tb-boxgen button.go{background:#34c768;color:#fff;box-shadow:0 3px 0 #239150} .tb-boxgen button.day{background:#ffb21a;color:#3a2f4a;box-shadow:0 3px 0 #c98a0c}
.tb-boxgen button.seg{padding:7px 12px} .tb-boxgen button.seg.on{background:#4d8dff;color:#fff;box-shadow:0 3px 0 #2f62c4}
.tb-boxgen .pv{font-size:13px;margin-top:8px;opacity:.85;min-height:18px}
.tb-boxgen .chip{display:inline-block;padding:2px 8px;border-radius:999px;background:#f3eadb;margin:2px 3px 0 0;font-size:12px;font-weight:700}
.tb-boxgen .x{float:right;background:none;box-shadow:none;font-size:20px;padding:2px 8px;opacity:.6}
.tb-boxgen kbd:not(.tb-key){font:inherit;font-size:11px;background:#eee3cf;border-radius:5px;padding:1px 5px}
`;
function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) { if (k === 'on') for (const [ev, f] of Object.entries(v)) e.addEventListener(ev, f); else if (k === 'text') e.textContent = v; else if (v != null && v !== false) e.setAttribute(k, v === true ? '' : v); }
  for (const c of kids.flat()) if (c != null) e.append(c.nodeType ? c : document.createTextNode(String(c)));
  return e;
}
const stars = (n) => '★'.repeat(n) + '☆'.repeat(3 - n);
const glyphOf = (id) => getFranchise(id)?.glyph || '?';
function describe(info) { return `${glyphOf(info.franchise)} ${info.franchiseLabel} • ${DIFFS[info.difficulty - 1]} ${stars(info.difficulty)} • ${info.length} chunks`; }
export function closeBoxPanel() { try { panelEl?._close?.(); } catch (e) { panelEl?.remove(); panelEl = null; } }
export function openBoxPanel(o = {}) {
  if (typeof document === 'undefined') return null;
  if (panelEl) closeBoxPanel();
  if (!document.getElementById('tb-boxgen-css')) document.head.append(el('style', { id: 'tb-boxgen-css', text: CSS }));
  const ctx = o.ctx || null;
  const st = { diff: 2, fr: '', seed: randomSeed() };
  const today = dailyBox();
  const seedIn = el('input', { type: 'text', value: st.seed, maxlength: 40, 'aria-label': 'Seed', spellcheck: 'false' });
  const frSel = el('select', { 'aria-label': 'World' }, el('option', { value: '', text: 'Any world (from the seed)' }), BOX_FRANCHISES.map((id) => el('option', { value: id, text: `${glyphOf(id)} ${getFranchise(id)?.label || id}` })));
  const pv = el('div', { class: 'pv' });
  const segs = DIFFS.map((d, i) => el('button', { class: 'seg' + (i + 1 === st.diff ? ' on' : ''), on: { click: () => { st.diff = i + 1; segs.forEach((b, j) => b.classList.toggle('on', j === i)); preview(); } } }, d));
  const gen = () => generateBox({ seed: seedIn.value || 'box', franchise: frSel.value || undefined, difficulty: st.diff });
  function preview() { try { const b = gen(); pv.replaceChildren(document.createTextNode(describe(b.info) + ' '), ...b.info.mutators.map((m) => el('span', { class: 'chip', text: mutatorLabel(m) }))); } catch (e) { pv.textContent = 'Could not build that box'; } }
  seedIn.addEventListener('input', preview); frSel.addEventListener('change', preview);
  const hubPanel = { kind: 'boxgen', owner: o.owner || null, step(dt, k) { if (k.close) close(); } };
  let hub = null;
  // V1-12: keyboard focus over the controls through the shared MenuNav (ui/hud/menunav.js domNav): arrows (and W/S/A/D outside the
  // seed box) move, E / Enter / Space pick (Enter in the seed box plays), A/D step the world list, Esc / Backspace close
  let fnav = null;
  const keys = (e) => {
    if (!panelEl) return;
    if (fnav?.onKey(e, e.type === 'keydown')) { e.preventDefault(); e.stopImmediatePropagation(); return; }
    e.stopImmediatePropagation(); // typing a seed must not drive the hero or fire editor shortcuts
  };
  // F2: the panel is a modal of src/input/uiStack.js (through domNav below): it frees the pointer and shows the cursor, makes the
  // whole backdrop clickable, waits the world, owns Esc; closing it gives the pointer back (nothing to do here)
  function close() {
    if (!panelEl) return; const p = panelEl; panelEl = null;
    try { fnav?.stop(); } catch (e) {} fnav = null;
    removeEventListener('keydown', keys, true); removeEventListener('keyup', keys, true);
    p.remove();
    try { if (hub && hub.panel === hubPanel) hub.closePanel(); } catch (e) {}
  }
  function play(go) { const b = gen(); close(); loadAndPlay(b.level, { ui: o.ui, play: go, label: 'Random box' }); }
  const todayRow = el('div', { class: 'sec' }, el('b', { class: 'h', text: `Today's Daily Box (${dateKey()})` }),
    el('div', { class: 'row' }, el('span', { style: 'flex:1;font-size:14px', text: describe(today.info) }),
      el('button', { class: 'day', on: { click: () => { close(); loadAndPlay(dailyBox().level, { ui: o.ui, label: 'Daily Box' }); } } }, 'Play today’s box')),
    el('div', { class: 'pv' }, today.info.mutators.map((m) => el('span', { class: 'chip', text: mutatorLabel(m) }))));
  const randRow = el('div', { class: 'sec' }, el('b', { class: 'h', text: 'Random level from a seed' }),
    el('div', { class: 'row' }, seedIn, el('button', { title: 'Roll a new seed', on: { click: () => { seedIn.value = randomSeed(); preview(); } } }, '🎲')),
    el('div', { class: 'row', style: 'margin-top:8px' }, ...segs, frSel), pv,
    el('div', { class: 'row', style: 'margin-top:10px;justify-content:flex-end' },
      el('button', { on: { click: () => play(false) } }, 'Open in editor'), el('button', { class: 'go', on: { click: () => play(true) } }, 'Play ▶')));
  const card = el('div', { class: 'card' },
    el('button', { class: 'x', title: 'Close (Esc)', on: { click: () => close() } }, '✕'),
    el('h2', {}, el('i', { text: '?' }), 'Box Machine'),
    el('p', { class: 'sub', text: 'Every seed builds the same level for everyone: share it with a friend! Same seed, same box.' }),
    todayRow, randRow,
    el('div', { class: 'sub tb-bghint', style: 'margin:6px 0 0;text-align:right' }));
  card.querySelector('.tb-bghint').innerHTML = hintHTML([['#↑ ↓', 'move'], ['confirm', 'pick'], ['#Enter', 'play (seed box)'], ['back', 'close']]);
  panelEl = el('div', { class: 'tb-boxgen', on: { pointerdown: (e) => { e.stopPropagation(); if (e.target === panelEl) close(); }, wheel: (e) => e.stopPropagation() } }, card);
  panelEl._close = () => close();
  (document.getElementById('ui') || document.body).append(panelEl);
  addEventListener('keydown', keys, true); addEventListener('keyup', keys, true);
  if (ctx) { try { hub = o.hub || ctx._npcHub || null; hub?.openPanel?.(hubPanel); } catch (e) {} }
  fnav = domNav(card, { id: 'boxgen', el: panelEl, pause: !!ctx, selector: 'button, input, select', onBack: () => close(), onEnterText: () => play(true), start: seedIn });
  preview(); setTimeout(() => { try { seedIn.focus(); seedIn.select(); } catch (e) {} }, 30);
  return panelEl;
}
registerPanelOpener('boxgen', openBoxPanel); // V1-12: dev/qa/menu.nav.mjs opens it in the browser
