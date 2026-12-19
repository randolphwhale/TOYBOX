// k3_puzzle editor panel (floating 'puzzle' panel, registered lazily by src/packs/heads/puzzle.js). Three tabs:
//   Solver   per Puzzle Room: solvable? the fewest moves (BFS on the same rules the game plays by), the solution, warnings (par too
//            low, pieces off the grid, foreign parts in the room); buttons: Set par, Snap pieces to the grid, Show
//   Samples  the 12 sample rooms (easy to hard): insert one at the view centre, ready to edit
//   Rules    how every piece behaves (the player-facing rule book)
import { PatchParts } from '../../editor/History.js';
import { PZ_SAMPLES, pzRoom } from '../../parts/kit_puzzle.js';
import { levelRooms, cellOf, cellWorld, inGrid } from '../../kits/puzzle/model.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const CSS = `.pz-ed{display:flex;flex-direction:column;gap:8px;font-size:12.5px;min-width:420px}
.pz-ed .tabs{display:flex;gap:4px}.pz-ed .tabs button.on{background:#ffd23f;color:#201a00;border-color:#b08a00}
.pz-ed button{font:inherit;font-weight:800;border-radius:8px;border:2px solid #0002;background:#f1f3f8;padding:4px 8px;cursor:pointer}
.pz-ed button.go{background:#2f9e5a;color:#fff}.pz-ed .row{display:flex;gap:6px;align-items:center;flex-wrap:wrap}
.pz-ed .room{border-radius:10px;background:#0000000a;padding:8px;display:flex;flex-direction:column;gap:5px}
.pz-ed .room h5{margin:0;font-size:13.5px;display:flex;gap:8px;align-items:center}.pz-ed .tag{font-size:11px;font-weight:900;padding:2px 7px;border-radius:9px;color:#fff}
.pz-ed .issue{display:flex;gap:6px;padding:4px 6px;border-left:4px solid var(--c);background:#ffffff80;border-radius:6px}.pz-ed .issue b{min-width:38px;font-size:10.5px;text-transform:uppercase;color:var(--c)}
.pz-ed ol{margin:0;padding-left:20px;line-height:1.45;max-height:140px;overflow:auto}.pz-ed .list{display:flex;flex-direction:column;gap:6px;max-height:58vh;overflow:auto}
.pz-ed pre{margin:0;font:12px/1.05 ui-monospace,monospace;background:#1d2438;color:#ffe9a8;padding:6px 8px;border-radius:8px}
.pz-ed .smp{display:grid;grid-template-columns:auto 1fr auto;gap:8px;align-items:center;padding:6px;border-radius:10px;background:#0000000a}`;
const SEV = { error: ['Error', '#d33a3a'], warn: ['Warn', '#d98a00'], tip: ['Tip', '#3a7dd9'] };
const RULES = [
  ['Push', 'Walk squarely into a block at your level: after a short shove it moves one cell. Whatever is stacked on it rides along. Heavy blocks take a longer shove.'],
  ['Pull', 'Stand beside a handled Push Block, press {action} to grab, then back away. Crates, heavy and ice blocks cannot be pulled.'],
  ['Fall and fill', 'A block pushed over a lower cell drops: onto a stack, the floor or into a Pit (it fills it; deep pits take one per level).'],
  ['Slide', 'Ice blocks, and any block on Ice Tiles, keep sliding until something stops them. A Turntable turns a sliding block 90 degrees.'],
  ['Turns', 'After every move each Conveyor carries the stack on it one cell. Gates, beams and plates settle after that.'],
  ['One-way', 'Arrow tiles are crossed only along the arrow, by blocks and by the hero.'],
  ['Colours', 'Stepping on a Colour Switch (or resting a block on it) flips every Colour Gate of its colour. Gates never close on a block.'],
  ['Channels', 'A Puzzle Gate opens while its channel is on: every Pressure Plate (weight), Scale Plate (exact weight) and lit Receiver on that channel.'],
  ['Light', 'Lanterns shine along the grid; mirrors reflect, prisms split left and right, filters recolour, receivers light up. Blocks stop beams; mirror blocks reflect.'],
  ['Teleport', 'A block that comes to rest on a pad appears on its twin, if free. The hero steps on to cross.'],
  ['Moves', 'Pushes, pulls, mirror and crank turns and switch steps count. Walking is free. {swap} undoes one move, holding it resets the room.'],
];
export function renderPuzzlePanel(el, ed, opts = {}) {
  const doctor = opts.doctor || (() => ({ ok: true, rooms: [], issues: [] }));
  if (!document.getElementById('pz-ed-css')) { const s = document.createElement('style'); s.id = 'pz-ed-css'; s.textContent = CSS; document.head.appendChild(s); }
  const st = { tab: 'solver', report: null };
  el.innerHTML = ''; const root = document.createElement('div'); root.className = 'pz-ed'; el.appendChild(root);
  const level = () => ed.store.getLevel();
  const getDef = (t) => ed.registry?.getDef?.(t);
  const toast = (t, k = 'info') => { try { ed.ui?.toast?.(t, k); } catch (e) {} };
  const btn = (label, fn, cls) => { const b = document.createElement('button'); b.textContent = label; if (cls) b.className = cls; b.onclick = fn; return b; };
  const row = (...c) => { const r = document.createElement('div'); r.className = 'row'; r.append(...c); root.appendChild(r); return r; };
  const focus = () => { const f = ed.focus || { x: 0, y: 0, z: 0 }; return [Math.round(f.x), Math.round(f.y || 0), Math.round(f.z)]; };
  const patch = (list, label) => { if (!list.length) return; ed.history.push(new PatchParts(list.map((x) => ({ id: x.p.id, patch: structuredClone(x.before) })), list.map((x) => ({ id: x.p.id, patch: structuredClone(x.after) })), label)); };
  function run() { try { st.report = doctor(level(), getDef, { maxStates: 200000, maxMs: 4000 }); } catch (e) { console.error('[puzzle doctor]', e); st.report = { ok: false, rooms: [], issues: [{ sev: 'error', text: 'The solver failed: ' + e.message }] }; } }
  function setPar(r) { const p = (level().parts || []).find((x) => String(x.id) === r.id); if (!p) return; patch([{ p, before: { props: { ...(p.props || {}) } }, after: { props: { ...(p.props || {}), par: r.setPar } } }], 'Set par'); toast(`${r.name}: par ${r.setPar}`, 'good'); run(); render(); }
  function snapRoom(rid) {
    const lv = level(); const { rooms } = levelRooms(lv, getDef); const R = rooms.find((x) => x.id === rid); if (!R) return;
    const ids = new Set(R.pieceIds); const list = [];
    for (const p of lv.parts || []) {
      if (!ids.has(String(p.id))) continue; const [i, j] = cellOf(R, p.pos[0], p.pos[2]); if (!inGrid(R, i, j)) continue; const [x, z] = cellWorld(R, i, j);
      const yaw = Math.round(((+p.yaw || 0) - (R.yaw * 180) / Math.PI) / 90) * 90 + (R.yaw * 180) / Math.PI;
      if (Math.abs(p.pos[0] - x) > 1e-3 || Math.abs(p.pos[2] - z) > 1e-3 || Math.abs(p.pos[1] - R.y) > 1e-3 || Math.abs((+p.yaw || 0) - yaw) > 1e-3) list.push({ p, before: { pos: [...p.pos], yaw: p.yaw || 0 }, after: { pos: [+x.toFixed(3), R.y, +z.toFixed(3)], yaw: ((yaw % 360) + 360) % 360 } });
    }
    patch(list, 'Snap to puzzle grid'); toast(list.length ? `${list.length} piece${list.length > 1 ? 's' : ''} snapped to the grid` : 'Every piece is already on the grid', 'good'); run(); render();
  }
  function insertSample(k) {
    const s = PZ_SAMPLES[k]; const [x, y, z] = focus(); const n = (level().parts || []).filter((p) => p.type === 'pz_room').length + 1;
    const R = pzRoom({ map: s.map, legend: s.legend, at: [x, y + 0.25, z], id: 'pzs' + Date.now().toString(36) + k, name: s.name, par: 0 });
    const parts = R.parts.map(({ id, ...rest }) => rest);
    const added = ed.addParts?.(parts, 'Sample room: ' + s.name) || []; const ids = added.map((p) => p.id).filter(Boolean);
    if (ids.length) { try { ed.setSelection(ids.slice(0, 1)); ed.focusSelection?.(); } catch (e) {} toast(`Placed "${s.name}" (${ids.length} parts). Run the solver to set its par`, 'good'); }
    void n;
  }
  function render() {
    root.innerHTML = '';
    const tabs = document.createElement('div'); tabs.className = 'tabs';
    for (const [id, label] of [['solver', 'Solver'], ['samples', 'Sample rooms'], ['rules', 'Rules']]) { const b = btn(label, () => { st.tab = id; if (id === 'solver' && !st.report) run(); render(); }); if (st.tab === id) b.classList.add('on'); tabs.appendChild(b); }
    root.appendChild(tabs);
    if (st.tab === 'solver') renderSolver(); else if (st.tab === 'samples') renderSamples(); else renderRules();
  }
  function renderSolver() {
    if (!st.report) run(); const r = st.report;
    row(btn('Solve again', () => { run(); render(); }, 'go'), document.createTextNode(r.rooms.length ? `${r.rooms.length} room${r.rooms.length > 1 ? 's' : ''}` : 'No Puzzle Room in this level yet: add one from the palette (Logic) or a sample room'));
    for (const i of r.issues || []) issue(root, i);
    const list = document.createElement('div'); list.className = 'list'; root.appendChild(list);
    for (const rm of r.rooms) {
      const d = document.createElement('div'); d.className = 'room';
      const col = rm.solvable ? '#2f9e5a' : rm.capped ? '#d98a00' : '#d33a3a';
      d.innerHTML = `<h5>${esc(rm.name)} <span class="tag" style="background:${col}">${rm.solvable ? 'Solvable in ' + rm.moves : rm.capped ? 'Too big to prove' : 'Unsolvable'}</span><small>${rm.cols}x${rm.rows} · par ${rm.par || 'not set'} · ${rm.states} states · ${rm.ms} ms</small></h5>`;
      for (const i of rm.issues) issue(d, i);
      if (rm.path?.length) { const ol = document.createElement('ol'); ol.innerHTML = rm.path.map((s) => `<li>${esc(s.text)}</li>`).join(''); d.appendChild(ol); }
      const r2 = document.createElement('div'); r2.className = 'row';
      if (rm.setPar && rm.setPar !== rm.par) r2.appendChild(btn(`Set par to ${rm.setPar}`, () => setPar(rm), 'go'));
      r2.appendChild(btn('Snap pieces to grid', () => snapRoom(rm.id)));
      r2.appendChild(btn('Show', () => { try { ed.setSelection([rm.id]); ed.focusSelection?.(); } catch (e) {} }));
      d.appendChild(r2); list.appendChild(d);
    }
  }
  function issue(host, i) { const [lab, col] = SEV[i.sev] || SEV.tip; const d = document.createElement('div'); d.className = 'issue'; d.style.setProperty('--c', col); d.innerHTML = `<b>${lab}</b><span>${esc(i.text)}</span>`; if (i.ids?.length) d.appendChild(btn('Show', () => { try { ed.setSelection(i.ids.filter((id) => ed.store.get?.(id))); ed.focusSelection?.(); } catch (e) {} })); host.appendChild(d); }
  function renderSamples() {
    const p = document.createElement('small'); p.textContent = 'Twelve rooms from first push to the grand finale. Insert one at the view centre and change it: the solver tells you if it still works.'; root.appendChild(p);
    const list = document.createElement('div'); list.className = 'list'; root.appendChild(list);
    PZ_SAMPLES.forEach((s, k) => { const d = document.createElement('div'); d.className = 'smp'; const pre = document.createElement('pre'); pre.textContent = s.map.join('\n'); const t = document.createElement('div'); t.innerHTML = `<b>${k + 1}. ${esc(s.name)}</b><br><small>${esc(s.blurb.replace(/\{(\w+)\}/g, '[$1]'))}</small>`; d.append(pre, t, btn('Insert', () => insertSample(k), 'go')); list.appendChild(d); });
  }
  function renderRules() { const t = document.createElement('div'); t.className = 'list'; t.innerHTML = RULES.map(([a, b]) => `<div class="issue" style="--c:#3a7dd9"><b>${esc(a)}</b><span>${esc(b.replace(/\{(\w+)\}/g, '[$1]'))}</span></div>`).join(''); root.appendChild(t); }
  render();
  el.__view = { render: () => { if (st.tab === 'solver') run(); render(); } };
  return el.__view;
}
