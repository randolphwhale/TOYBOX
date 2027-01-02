// The map in the journal: the drawing on the left, and beside it what there is to go to: the goals he is on, the Wayposts he found, and in a level
// with Map Rooms its areas and what he has found in them. Choosing a line moves the map there; a Waypost takes him along.
// Mouse: drag, wheel. Keyboard: the lines, and the three buttons under the drawing.
import { drawMap, seenBox } from './mapDraw.js';
import { icon } from '../itemIcons.js';

export const MAP_CSS = `
.jr-card.wide { grid-template-columns: 1fr; } .jr-card.wide .jr-lad { display: none; } .jr-page.map { display: grid; grid-template-columns: 1fr 176u; gap: 10u; overflow: hidden; margin-right: 0; padding-right: 3u; }
.jr-map { order: -1; position: relative; min-width: 0; min-height: 0; overflow: hidden; --hh: sunk #f4e3bc 9; cursor: grab; touch-action: none; } .jr-map canvas { position: absolute; inset: 3u; width: calc(100% - 6u); height: calc(100% - 6u); }
.jr-zoom { position: absolute; right: 7u; bottom: 7u; display: flex; gap: 4u; } .jr-zoom button { width: 27u; height: 26u; padding-bottom: 3u; display: grid; place-items: center; font-size: 19u; font-weight: 800; color: #5b3a2b; --hh: btn cream 7; } .jr-zoom i { width: 17u; height: 17u; } .jr-zoom i svg { width: 17u; height: 17u; display: block; } .jr-zoom button.nav-focus { --hh: btn gold 7; }
.jr-side { min-height: 0; overflow-y: auto; display: flex; flex-direction: column; gap: 4u; padding: 0 12u 4u 0; margin-right: -8u; } .jr-side h4 { margin: 4u 0 0; font-size: 14u; font-weight: 800; color: #8a6a55; } .jr-side h4:first-child { margin-top: 0; }
.jr-side button { flex: none; min-height: 31u; display: grid; grid-template-columns: 20u 1fr; align-items: center; gap: 6u; padding: 3u 8u 6u; text-align: left; font-size: 15u; line-height: 1.05; color: #5b3a2b; --hh: card #fffaf0 paper 7; } .jr-side button small { font-size: 12.5u; color: #8a6a55; display: block; } .jr-side button i { width: 19u; height: 19u; } .jr-side button i svg { width: 19u; height: 19u; display: block; } .jr-side button.nav-focus { --hh: card #fffaf0 paper 7 | chosen gold 7; }
.jr-side p { margin: 0; font-size: 14u; line-height: 1.15; color: #8a6a55; } .jr-side button.danger { grid-template-columns: 1fr; text-align: center; margin-top: 4u; }
`;
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
let last = null; // where he left the drawing, for this level
export function mapPage(box, T) {
  const { ctx, root } = T, M = ctx.map, Q = M.rooms, p = ctx.player, frame = el('div', 'jr-map'), cv = el('canvas'), zoom = el('div', 'jr-zoom'), side = el('div', 'jr-side'), view = last?.of === M.key ? last : { of: M.key, x: 0, z: 0, k: 0 }; last = view; let focus = null, stop = false, t = 0, aim = null, arm = 0;
  box.classList.add('map'); T.wide(true); cv.dataset.live = ''; frame.append(cv, zoom); box.append(side, frame);
  const step = () => 1.6 / (parseFloat(root.style.getPropertyValue('--u')) || 2), size = () => { const r = frame.getBoundingClientRect(), k = step(), w = Math.max(120, Math.round(r.width * k)), h = Math.max(90, Math.round(r.height * k)); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } view.w = w; view.h = h; };
  const fit = (b = seenBox(M)) => { size(); const w = b.x1 - b.x0, d = b.z1 - b.z0; aim = { x: (b.x0 + b.x1) / 2, z: (b.z0 + b.z1) / 2, k: Math.max(0.5, Math.min(Q ? 26 : 14, (view.w - 30) / w, (view.h - 40) / d)) }; }, times = (n) => { aim = { x: view.x, z: view.z, ...aim, k: Math.max(0.4, Math.min(20, (aim?.k || view.k) * n)) }; };
  for (const [txt, label, act] of [['+', 'Closer', () => times(1.4)], ['\u2212', 'Further away', () => times(1 / 1.4)], ['', 'Back to the hero', () => { aim = { x: p.pos.x, z: p.pos.z, k: Math.max(view.k, 5) }; }]]) { const b = el('button', 'at', txt); b.setAttribute('aria-label', label); if (!txt) { const i = el('i'); i.innerHTML = icon('arrow', 26); b.append(i); } b.onclick = () => { act(); ctx.audio?.play('ui', { pitch: 1.2 }); }; b._look = () => T.about(label); b.onmouseenter = b._look; zoom.append(b); }
  const go = (pos) => { aim = { x: pos.x, z: pos.z, k: Math.max(view.k || 0, aim?.k || 0, 3) }; }, line = (pic, text, small, look, click) => { const b = el('button', 'at'), i = el('i'), s = el('span', '', text); i.innerHTML = icon(pic, 26); if (small) s.append(el('small', '', small)); b.append(i, s); b._look = look; b.onmouseenter = look; b.onclick = click || look; side.append(b); return b; };
  const far = (pos) => (p?.pos ? `${Math.round(Math.hypot(pos.x - p.pos.x, pos.z - p.pos.z))} m away` : '');
  const goals = ctx.quests?.targets?.() || []; if (goals.length) side.append(el('h4', '', 'To do')); for (const g of goals) line('flag', g.label, far(g.pos), () => { focus = g; go(g.pos); T.about(g.label, [far(g.pos)]); });
  const posts = M.posts(); if (posts.length) side.append(el('h4', '', 'Wayposts'));
  for (const w of posts) line('signpost', w.label, w.near ? 'You are here' : w.level ? w.name : far(w.pos), () => { focus = w; if (w.pos) go(w.pos); T.about(w.label, w.near ? ['You are here'] : [], w.near ? null : M.mayTravel() || 'Choose it to go there'); }, () => { const why = w.near ? 'You are here' : M.mayTravel(); if (why) { T.about(w.label, [], why); ctx.audio?.play('ui_back'); return; } T.close(); M.travel(w); }).dataset.post = w.key;
  if (Q) {
    const had = Q.tally(); side.append(el('h4', '', 'Areas'));
    for (const a of had.areas) line('map', a.name || 'Not found yet', a.text, () => { focus = a.known ? { area: a.id } : null; if (a.known) fit(Q.mapBounds(a.id)); T.about(a.name || 'Not found yet', a.known ? [a.text] : []); });
    if (had.abilities.length) side.append(el('h4', '', 'Abilities'), el('p', '', had.abilities.join(', '))); if (had.items.length) side.append(el('h4', '', 'Found'), el('p', '', had.items.join(', ')));
    const b = el('button', 'at danger', 'Start over'); b._look = () => T.about('Start over', [], 'Forgets everything found here'); b.onclick = () => { if (arm > 0) { T.close(); Q.reset(); return; } arm = 3; b.textContent = 'Press again to start over'; }; b.onmouseenter = b._look; side.append(b);
  } else if (!goals.length && !posts.length) side.append(el('p', '', M.fog ? 'The map fills in where he has been.' : 'Nothing to go to right now.'));
  T.tip(M.fog || Q ? `${Math.round(M.part() * 100)}% found` : '');
  let drag = null; frame.addEventListener('pointerdown', (e) => { if (e.target.closest('button')) return; drag = { x: e.clientX, y: e.clientY, vx: view.x, vz: view.z }; aim = null; frame.setPointerCapture?.(e.pointerId); });
  frame.addEventListener('pointermove', (e) => { if (drag) { const k = step() / view.k; view.x = drag.vx + (e.clientX - drag.x) * k; view.z = drag.vz + (e.clientY - drag.y) * k; } }); frame.addEventListener('pointerup', () => { drag = null; }); frame.addEventListener('wheel', (e) => { e.preventDefault(); times(e.deltaY < 0 ? 1.25 : 0.8); }, { passive: false });
  if (view.k) size(); else { fit(); Object.assign(view, aim); aim = null; }
  let was = performance.now(); const loop = (now) => {
    if (stop || !cv.isConnected) return; const dt = Math.min(0.1, (now - was) / 1000); was = now; t += dt; if (arm > 0 && (arm -= dt) <= 0) { const b = side.querySelector('.danger'); if (b) b.textContent = 'Start over'; } size();
    if (aim) { const f = 1 - Math.exp(-dt * 9); view.x += (aim.x - view.x) * f; view.z += (aim.z - view.z) * f; view.k += (aim.k - view.k) * f; if (Math.abs(aim.k - view.k) < 0.004 && Math.hypot(aim.x - view.x, aim.z - view.z) < 0.03) aim = null; } drawMap(cv.getContext('2d'), M, view, { t, hero: p, focus }); requestAnimationFrame(loop);
  }; requestAnimationFrame(loop);
  return () => { stop = true; box.classList.remove('map'); T.wide(false); };
}
