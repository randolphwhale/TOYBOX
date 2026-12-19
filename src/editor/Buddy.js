// W6-09 Build Buddy v1. openBuddy(editor) shows a floating panel: a franchise picker and a grid of recipe buttons.
// Clicking a recipe lays it out from that franchise's role table (buddy_recipes.js), turned to face the camera and
// dropped on the surface under the camera focus, as ONE undo step through editor.addParts (the same path stamps
// and templates use). Each click rolls a fresh variant seed; "Again" repeats the last recipe with a new roll.
import { FRANCHISES } from '../core/constants.js';
import { partYaw } from '../core/math.js';
import { h } from './dom.js';
import { icon } from './icons.js';
import { isLocked } from './Palette.js';
import { RECIPES, buildRecipe } from './buddy_recipes.js';

const PREF_KEY = 'toybox.buddy.v1';
const CSS = `
.tb-buddy { position: absolute; right: 14px; top: 78px; width: 340px; max-height: calc(100vh - 160px); display: flex; flex-direction: column; z-index: 40;
  background: #fff; border-radius: 18px; box-shadow: 0 10px 34px rgba(30, 40, 80, 0.24), 0 0 0 2px rgba(42, 50, 82, 0.08); font-family: var(--font, system-ui); color: var(--ink, #2a3252); overflow: hidden; }
.tb-buddy-head { display: flex; align-items: center; gap: 8px; padding: 12px 12px 8px 14px; }
.tb-buddy-head h3 { margin: 0; flex: 1; font: 900 16px var(--font, system-ui); }
.tb-buddy-ico { width: 30px; height: 30px; border-radius: 10px; display: grid; place-items: center; color: #fff; background: linear-gradient(135deg, #ff8a1f, #e9559b); }
.tb-buddy-x { border: 0; width: 30px; height: 30px; border-radius: 10px; background: var(--soft, #f1f3f9); color: var(--ink2, #5a6282); cursor: pointer; display: grid; place-items: center; }
.tb-buddy-sub { padding: 0 14px 8px; font: 700 11.5px/1.35 var(--font, system-ui); color: var(--ink3, #8a90aa); }
.tb-buddy-frs { display: grid; grid-template-columns: repeat(7, 1fr); gap: 5px; padding: 0 12px 10px; }
.tb-buddy-fr { border: 0; height: 34px; border-radius: 10px; cursor: pointer; font: 900 16px/1 var(--font, system-ui); background: #fff; color: var(--fr); box-shadow: 0 0 0 2px var(--fr) inset; transition: transform 0.08s; }
.tb-buddy-fr:hover { transform: translateY(-1px); }
.tb-buddy-fr.on { background: var(--fr); color: #fff; box-shadow: 0 2px 0 rgba(0, 0, 0, 0.18); }
.tb-buddy-frname { padding: 0 14px 6px; font: 900 12.5px var(--font, system-ui); }
.tb-buddy-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; padding: 4px 12px 10px; overflow-y: auto; }
.tb-buddy-r { border: 0; border-radius: 12px; padding: 8px 4px 7px; cursor: pointer; background: var(--rb); color: var(--rc); display: flex; flex-direction: column; align-items: center; gap: 4px;
  font: 800 11.5px/1.1 var(--font, system-ui); text-align: center; transition: transform 0.08s, box-shadow 0.12s; min-height: 62px; }
.tb-buddy-r:hover { transform: translateY(-1px); box-shadow: 0 0 0 2px var(--rc) inset; }
.tb-buddy-r:active { transform: translateY(1px); }
.tb-buddy-r span:last-child { color: var(--ink, #2a3252); }
.tb-buddy-foot { display: flex; gap: 8px; align-items: center; padding: 8px 12px 12px; border-top: 2px solid var(--soft, #f1f3f9); }
.tb-buddy-info { flex: 1; font: 700 11.5px/1.3 var(--font, system-ui); color: var(--ink2, #5a6282); min-height: 30px; }
.tb-buddy-again { border: 0; border-radius: 10px; padding: 8px 12px; cursor: pointer; font: 900 12.5px var(--font, system-ui); background: var(--ink, #2a3252); color: #fff; display: flex; gap: 5px; align-items: center; }
.tb-buddy-again:disabled { opacity: 0.35; cursor: default; }
@media (max-width: 720px) { .tb-buddy { right: 8px; left: 8px; width: auto; top: 64px; } }
`;
let cssDone = false;
const hex = (n) => '#' + (n >>> 0).toString(16).padStart(6, '0');
// pale franchise colours read badly as text on white: use the accent for those
const PALE = new Set([0xf2c94c, 0xe0b04a, 0x7fc8f0, 0xc8a26b]);
const frColor = (f) => hex(PALE.has(f.color) ? f.accent : f.color);
const r2 = (v) => Math.round(v * 1000) / 1000;
function splitYaw(deg) { deg = ((deg % 360) + 360) % 360; const rot = Math.round(deg / 90) % 4; let yaw = deg - Math.round(deg / 90) * 90; if (Math.abs(yaw) < 1e-6) yaw = 0; return { rot, yaw: r2(yaw) }; }
const totalDeg = (p) => (p.rot || 0) * 90 + (p.yaw || 0);
const loadPref = () => { try { return JSON.parse(localStorage.getItem(PREF_KEY) || '{}') || {}; } catch (e) { return {}; } };
const savePref = (o) => { try { localStorage.setItem(PREF_KEY, JSON.stringify(o)); } catch (e) {} };

// franchise most used in the level (by part count), else meadow
function levelFranchise(ed) {
  const n = {}; for (const p of ed.store.parts) { const f = ed.registry.getDef(p.type)?.franchise; if (f && f !== 'meadow') n[f] = (n[f] || 0) + 1; }
  const best = Object.entries(n).sort((a, b) => b[1] - a[1])[0];
  return best && best[1] >= 3 ? best[0] : 'meadow';
}

// Lay a recipe out at the camera focus as one history step. Returns the added parts.
export function placeRecipe(ed, recipeId, fr, seed = (Math.random() * 1e9) | 0) {
  const recipe = RECIPES.find((r) => r.id === recipeId); if (!recipe) return [];
  const { parts } = buildRecipe(ed.registry, recipeId, fr, seed, isLocked);
  if (!parts.length) { ed.ui?.toast?.('Nothing to build here', 'bad'); return []; }
  // respect per-level part limits (bosses etc.) instead of failing the whole group
  const counts = {}; const ok = [];
  for (const p of parts) {
    const max = ed.registry.getDef(p.type)?.max; counts[p.type] = (counts[p.type] || 0) + 1;
    if (max && ed.store.parts.filter((q) => q.type === p.type).length + counts[p.type] > max) continue;
    ok.push(p);
  }
  const g = ed.gridSize || 1; const t = ed.cam.goalTarget;
  const cx = Math.round(t.x / g) * g, cz = Math.round(t.z / g) * g;
  // sprites in the scene need a camera on the down-ray, or three throws inside restHeight
  if (ed.downRay && !ed.downRay.camera) ed.downRay.camera = ed.camera;
  let cy = 0; try { cy = ed.spawnPoint().y - 0.05; } catch (e) { cy = ed.layerY || 0; }
  cy = Math.round(cy * 100) / 100;
  // face the camera: local +Z -> toward the eye, snapped to quarter turns so walls stay on the grid
  const rot = ((Math.round((ed.cam.yaw || 0) / (Math.PI / 2)) % 4) + 4) % 4;
  const cell = { rot, yaw: 0 }; const yr = partYaw(cell), c = Math.cos(yr), s = Math.sin(yr);
  const placed = ok.map((p) => {
    const [lx, ly, lz] = p.pos;
    return { ...p, pos: [r2(cx + lx * c + lz * s), r2(cy + ly), r2(cz - lx * s + lz * c)], ...splitYaw(totalDeg(p) + totalDeg(cell)), props: ed.defaultProps(ed.registry.getDef(p.type), p.props) };
  });
  const frLabel = FRANCHISES.find((f) => f.id === fr)?.label || fr;
  const added = ed.addParts(placed, `Build Buddy: ${recipe.label}`);
  if (added.length) {
    ed.setTool?.('select'); ed.setSelection?.(added.map((p) => p.id));
    ed.sound?.('stamp');
    ed.ui?.toast?.(`Build Buddy placed ${recipe.label} (${frLabel}, ${added.length} parts). Ctrl+Z removes it.`, 'good', 2200);
  }
  return added;
}

let current = null;
export function closeBuddy() { if (current) { current.el.remove(); document.removeEventListener('keydown', current.onKey, true); current = null; } }

export function openBuddy(ed) {
  if (current) { closeBuddy(); return null; } // toolbar button toggles
  if (!cssDone) { cssDone = true; document.head.append(h('style', {}, CSS)); }
  const pref = loadPref();
  let fr = FRANCHISES.some((f) => f.id === pref.fr) ? pref.fr : levelFranchise(ed);
  let last = null;
  const frBtns = {};
  const frName = h('div', { class: 'tb-buddy-frname' });
  const info = h('div', { class: 'tb-buddy-info' }, 'Pick a world, then a recipe. It lands in the middle of your view, facing you.');
  const again = h('button', { class: 'tb-buddy-again', disabled: true, 'data-tip': 'Place the last recipe again with a fresh roll', onclick: () => { if (last) placeRecipe(ed, last, fr); } },
    h('span', { html: icon('dice', 16) }), 'Again');
  const setFr = (id) => {
    fr = id; savePref({ ...loadPref(), fr });
    for (const [k, b] of Object.entries(frBtns)) b.classList.toggle('on', k === id);
    const f = FRANCHISES.find((x) => x.id === id); frName.textContent = f ? f.label : id; frName.style.color = f ? frColor(f) : '';
  };
  const frs = h('div', { class: 'tb-buddy-frs' }, FRANCHISES.map((f) => (frBtns[f.id] = h('button', { class: 'tb-buddy-fr', style: { '--fr': frColor(f) }, 'data-tip': f.label, 'data-sub': f.blurb, onclick: () => setFr(f.id) }, f.glyph))));
  const grid = h('div', { class: 'tb-buddy-grid' }, RECIPES.map((r) => h('button', {
    class: 'tb-buddy-r', style: { '--rc': r.color, '--rb': r.color + '1f' },
    onmouseenter: () => { info.textContent = r.description; },
    onclick: () => { const a = placeRecipe(ed, r.id, fr); if (a.length) { last = r.id; again.disabled = false; info.textContent = `${r.label}: ${a.length} parts placed. Click again for another variant.`; } },
  }, h('span', { html: icon(r.icon, 22) }), h('span', {}, r.label))));
  const el = h('div', { class: 'tb-buddy', onpointerdown: (e) => e.stopPropagation() },
    h('div', { class: 'tb-buddy-head' }, h('div', { class: 'tb-buddy-ico', html: icon('sparkle', 18) }), h('h3', {}, 'Build Buddy'),
      h('button', { class: 'tb-buddy-x', 'data-tip': 'Close', 'data-key': 'Esc', html: icon('close', 18), onclick: () => closeBuddy() })),
    h('div', { class: 'tb-buddy-sub' }, `${RECIPES.length} ready-made set pieces, dressed for any world. One Ctrl+Z removes each.`),
    frs, frName, grid, h('div', { class: 'tb-buddy-foot' }, info, again));
  (ed.ui?.root || document.body).append(el);
  const onKey = (e) => { if (e.key === 'Escape' && current && !ed.ui?.modal?.open) { e.stopPropagation(); closeBuddy(); } };
  document.addEventListener('keydown', onKey, true);
  current = { el, onKey };
  setFr(fr);
  return el;
}
