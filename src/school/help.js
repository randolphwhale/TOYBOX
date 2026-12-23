// W5a-SCHOOL Wing C (editor_ux 16.2, V3_WAVE5 3.1 / S6): always-on help that never blocks.
//  - First-use tool tip: the first time each tool is picked, one sentence and an animated gesture glyph beside its rail button (6 s,
//    click to dismiss; "Teach me" opens the matching lesson). Remembered in toybox.school.v1 tips.
//  - Suggestion chips: the first few times a kind of part is selected, up to two one-click actions under the floating bar
//    (several parts -> Make a group, always there; a coin -> Make it bob, coins -> Count these for a rule, enemy -> Make it pace / Fence it in, platform -> Make it move). A chip used twice
//    stops showing (toybox.school.v1 chips).
//  - Empty level: the "Your world is empty!" card gains "Start a lesson".
//  - Help sheet: every row whose topic has a lesson gets a "Teach me" link.
// Everything goes through the editor's own commands (motion presets, behaviour cards, Fence in), so a chip is one undo step.
import { readSchool, updateSchool } from './store.js';
import { ensureSchoolCss } from './css.js';
import { LIB } from './lib.js';
import { patch, isCoin, isEnemy, catOf } from './util.js';

const GESTURE = {
  click: '<svg width="34" height="26" viewBox="0 0 34 26"><circle cx="11" cy="13" r="6" fill="none" stroke="#ffc61a" stroke-width="2.5"><animate attributeName="r" values="3;9;3" dur="1.2s" repeatCount="indefinite"/></circle><path d="M14 9l14 8-6 1 3 6-3 1-3-6-5 4z" fill="#fff"/></svg>',
  drag: '<svg width="34" height="26" viewBox="0 0 34 26"><path d="M4 20h24" stroke="#ffc61a" stroke-width="2.5" stroke-dasharray="3 3"/><path d="M4 6l10 6-4 1 2 4-2 1-2-4-4 3z" fill="#fff"><animateTransform attributeName="transform" type="translate" values="0 0;16 4;0 0" dur="1.4s" repeatCount="indefinite"/></path></svg>',
  key: '<svg width="34" height="26" viewBox="0 0 34 26"><rect x="6" y="4" width="22" height="18" rx="5" fill="#fff"><animate attributeName="y" values="4;7;4" dur="0.9s" repeatCount="indefinite"/></rect></svg>',
};
const TOOL_TIPS = {
  select: ['click', 'Click a part to select it; drag empty ground to box-select. 1 2 3 switch Move, Turn and Size.'],
  place: ['click', 'Click to place the part you picked; drag for a row. Right-click goes back to Select.'],
  paint: ['drag', 'Drag over the ground to fill an area with the picked part.'],
  path: ['click', 'Click points: copies of the part follow the line. Enter finishes.'],
  scatter: ['drag', 'Drag to sprinkle a random mix of parts (trees, rocks, flowers).'],
  erase: ['drag', 'Click or drag over parts to remove them. Undo brings them back.'],
  motion: ['drag', 'Select a part, then drag from it to where it should go: it moves back and forth. Click points + Enter for a path.'],
  wire: ['drag', 'Drag from a cause (coins, a switch) to an effect (a door, a platform): a rule card pops up.'],
  terrain: ['drag', 'Draw an outline for land, then pull it up; modes for sculpting hills and laying ribbons.'],
  water: ['drag', 'Drag a pool, draw a lake outline, or drop a floating blob of water.'],
  volume: ['drag', 'Drag a box for an invisible region: a trigger zone, a territory, a camera room, a current.'],
};
const CHIP_LIMIT = 2, SHOW_LIMIT = 6;
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };

export function installHelp(ed, { startLesson, lessonFor, activeLesson }) {
  if (ed._schoolHelp) return ed._schoolHelp; ensureSchoolCss();
  const root = ed.deps?.uiRoot || document.getElementById('ui') || document.body;
  const H = { tip: null, chips: null, chipKey: '', shown: {} };
  ed._schoolHelp = H;
  const off = () => !!readSchool().help.off;
  // ---- first-use tool tips
  const showTip = (id) => {
    if (off() || activeLesson()) return;
    const d = readSchool(); if (d.tips[id]) return;
    const reg = LIB.registry.getTool(id); const info = TOOL_TIPS[id] || ['click', reg?.tip || LIB.editorUI.TOOL_INFO?.[id]?.tip];
    if (!info[1]) return;
    updateSchool((x) => { x.tips[id] = 1; });
    H.tip?.remove();
    const tip = el('div', 'tb-school-tip', GESTURE[info[0]] || GESTURE.click);
    tip.append(el('span', '', String(info[1]).replace(/[&<>]/g, '')));
    const lesson = lessonFor(id);
    if (lesson) { const b = el('button', '', 'Teach me'); b.onclick = (e) => { e.stopPropagation(); tip.remove(); startLesson(lesson); }; tip.append(b); }
    tip.addEventListener('pointerdown', (e) => { if (e.target.tagName !== 'BUTTON') tip.remove(); e.stopPropagation(); });
    const btn = document.querySelector(`[data-tb="tool:${id}"]`) || document.querySelector(`[data-tool="${id}"]`);
    const r = btn?.getBoundingClientRect(); root.append(tip);
    Object.assign(tip.style, r && r.width ? { left: r.right + 12 + 'px', top: Math.max(70, r.top) + 'px' } : { left: '50%', top: '90px' });
    H.tip = tip; setTimeout(() => { if (H.tip === tip) { tip.remove(); H.tip = null; } }, 6500);
  };
  ed.events?.on('tool', (d) => { if (d.id && d.id !== 'select') showTip(d.id); });
  // ---- suggestion chips
  const motionOf = (p) => !!p.props?.$motion;
  const CHIPS = [
    { id: 'group.make', label: 'Make a group', always: true, when: (ps) => ps.length > 1 && !ed.selectionGroup?.(), run: () => ed.groupSelection?.() },
    { id: 'coin.bob', label: 'Make it bob', when: (ps) => ps.length === 1 && ps.every(isCoin) && !ps.some(motionOf), run: () => ed.motion?.applyPreset('bob', [...ed.selection]) },
    { id: 'coin.rule', label: 'Count these for a rule', when: (ps) => ps.length > 1 && ps.every(isCoin), run: () => { ed.groupSelection?.({ name: 'Coins ' + (1 + ed.groupNames().filter((n) => /^Coins/.test(n)).length) }); ed.ui?.openPanel?.('rules'); } },
    { id: 'enemy.pace', label: 'Make it pace', when: (ps) => ps.every((p) => isEnemy(ed, p)) && !ps.some((p) => p.props?.$ai), run: () => patch(ed, ed.selectedParts(), (p) => ({ props: { $ai: LIB.behaviour.presetAI('pace', p) } }), 'Behaviour: Pace') },
    { id: 'enemy.fence', label: 'Fence it in', when: (ps) => ps.every((p) => isEnemy(ed, p)) && !ps.some((p) => p.props?.$ai?.zone), run: () => LIB.volume.fenceIn(ed) },
    { id: 'platform.move', label: 'Make it move', when: (ps) => ps.length === 1 && ['land', 'contraptions'].includes(catOf(ed, ps[0])) && !motionOf(ps[0]) && !/ground|slab|start/.test(ps[0].type), run: () => ed.motion?.applyPreset('line', [...ed.selection]) },
  ];
  const hideChips = () => { H.chips?.remove(); H.chips = null; H.chipKey = ''; };
  const showChips = () => {
    if (off() || activeLesson() || ed.tool !== 'select' || !ed.selection.size) return hideChips();
    const ps = ed.selectedParts(); const key = ps.map((p) => p.id).join(',');
    if (key === H.chipKey) return; H.chipKey = key; H.chips?.remove(); H.chips = null;
    const d = readSchool();
    const list = CHIPS.filter((c) => (c.always || ((d.chips[c.id] || 0) < CHIP_LIMIT && (H.shown[c.id] || 0) < SHOW_LIMIT)) && safe(() => c.when(ps))).slice(0, 3);
    if (!list.length) return;
    const box = el('div', 'tb-school-chips');
    for (const c of list) {
      H.shown[c.id] = (H.shown[c.id] || 0) + 1;
      const b = el('button', '', c.label); b.dataset.chip = c.id;
      b.onclick = (e) => { e.stopPropagation(); try { c.run(); } catch (err) { console.warn('[school] chip', err); } updateSchool((x) => { x.chips[c.id] = (x.chips[c.id] || 0) + 1; }); hideChips(); };
      b.onpointerdown = (e) => e.stopPropagation(); box.append(b);
    }
    root.append(box); H.chips = box;
  };
  ed.events?.on('selection', () => setTimeout(showChips, 0));
  ed.events?.on('tool', () => showChips());
  const place = () => {
    if (H.chips) {
      const bar = ed.ui?.ctxBar; const r = bar && !bar.classList.contains('tb-hidden') ? bar.getBoundingClientRect() : null;
      if (!r || !ed.active || !ed.selection.size) H.chips.style.display = 'none';
      else Object.assign(H.chips.style, { display: 'flex', left: r.left + r.width / 2 + 'px', top: r.bottom + 8 + 'px' });
    }
    // empty level card: add "Start a lesson" once
    const vh = ed.ui?.viewHint?.querySelector?.('.tb-vh-btns');
    const lb = vh?.querySelector('[data-school]'); if (lb) lb.classList.toggle('tb-hidden', !!activeLesson());
    if (vh && !lb) {
      const b = el('button', 'tb-act go', 'Start a lesson'); b.dataset.school = '1';
      b.onclick = (e) => { e.stopPropagation(); import('./index.js').then((m) => m.openSchoolBook(ed)); }; vh.append(b);
    }
    H.raf = requestAnimationFrame(place);
  };
  H.raf = requestAnimationFrame(place);
  // ---- Help sheet: "Teach me" links (rows are generated from the tool / command registries, so they never go stale)
  const ui = ed.ui;
  if (ui && typeof ui.openHelp === 'function' && !ui.openHelp.__school) {
    const orig = ui.openHelp;
    const decorate = (sheet) => {
      for (const row of sheet.querySelectorAll('.tb-sheet-row')) {
        if (row.querySelector('.tb-teachme')) continue;
        const label = row.firstChild?.textContent || ''; const id = lessonFor(label); if (!id) continue;
        const b = el('button', 'tb-teachme', 'Teach me'); b.onclick = (e) => { e.stopPropagation(); ui.modal.close(); startLesson(id); }; row.firstChild.append(b);
      }
    };
    ui.openHelp = function (...a) {
      const r = orig.apply(this, a);
      const sheet = document.querySelector('.tb-sheet');
      if (sheet) { decorate(sheet); try { new MutationObserver(() => decorate(sheet)).observe(sheet, { childList: true }); } catch (e) {} }
      return r;
    };
    ui.openHelp.__school = true;
  }
  return H;
}
function safe(fn) { try { return !!fn(); } catch (e) { return false; } }
