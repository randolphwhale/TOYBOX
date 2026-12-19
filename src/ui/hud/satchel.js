// W7-05 Satchel HUD. Self-mounting overlay under #ui (falls back to body); driven by systems/satchel.js frameUpdate ->
// update(state, S). Shows: the satchel strip (10 material chips with original icons, bricks, crafted traps, "+n" pops),
// the "E: craft" prompt next to a bench, the crafting bench panel (tabs, recipes with cost chips, message line; mouse
// clicks go to S.bench.click), and the Wand of Making / Trap Kit build bar (piece list, costs, why the ghost is red).
// Hides itself when updates stop (world disposed). Safe in node: without a DOM every method is a no-op.
import { hintHTML, actionKbd } from './menunav.js';
let inst = null;
const hex = (c) => '#' + ((+c >>> 0) & 0xffffff).toString(16).padStart(6, '0');
const sv = (body) => `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">${body}</svg>`;
export const ICONS = {
  wood: sv('<circle cx="12" cy="12" r="9" fill="#c48a52"/><circle cx="12" cy="12" r="6" fill="none" stroke="#8a5a2e" stroke-width="1.4"/><circle cx="12" cy="12" r="2.6" fill="none" stroke="#8a5a2e" stroke-width="1.4"/><path d="M19 7l3-2" stroke="#6a8a3a" stroke-width="2" stroke-linecap="round"/>'),
  stone: sv('<path d="M4 16c-1.4-4.6 2.4-10 8-10s9 3.4 8.6 7.6C20.2 18 16.6 20 12 20s-7-1.2-8-4z" fill="#a8b0bc"/><path d="M8 10c1.4-1.6 3.6-2 5.4-1.4" stroke="#e4e8ee" stroke-width="1.6" fill="none" stroke-linecap="round"/><circle cx="15" cy="15" r="1.2" fill="#7f8896"/>'),
  metal: sv('<path d="M12 2.5l8.2 4.75v9.5L12 21.5l-8.2-4.75v-9.5z" fill="#8fa6c4"/><circle cx="12" cy="12" r="3.6" fill="#3a4258"/><path d="M6 8l6-3.4" stroke="#d8e2f0" stroke-width="1.4" stroke-linecap="round"/>'),
  cloth: sv('<path d="M4 6l14-2 2 13-14 3z" fill="#e8577a"/><path d="M6.4 8l10.6-1.5 1.5 9.8-10.6 2.2z" fill="none" stroke="#ffd0dc" stroke-width="1.1" stroke-dasharray="2 1.6"/><path d="M15 4.4l4.6 3.6-1.4 1z" fill="#b8385a"/>'),
  goo: sv('<path d="M12 3c3 4.2 6.5 8 6.5 11.2A6.5 6.5 0 0 1 5.5 14.2C5.5 11 9 7.2 12 3z" fill="#7ee05a"/><ellipse cx="9.6" cy="13.4" rx="1.4" ry="2.2" fill="#d8ffc8"/><circle cx="14.5" cy="16.5" r="1" fill="#4fae35"/>'),
  spark: sv('<path d="M12 2l2.4 7.2L22 12l-7.6 2.8L12 22l-2.4-7.2L2 12l7.6-2.8z" fill="#ffd23f"/><circle cx="12" cy="12" r="2.2" fill="#fff6c0"/><circle cx="19" cy="4.5" r="1.3" fill="#ffe27a"/>'),
  feather: sv('<path d="M19 3C10 4 5 10 5.4 18.6 13 18 19.6 12.6 19 3z" fill="#9fd8ff"/><path d="M4 21L17 6" stroke="#3a6a9a" stroke-width="1.5" stroke-linecap="round"/><path d="M9 14l-2.4-.6M11.6 11l-2.8-.8M14 8.4l-2.6-.9" stroke="#3a6a9a" stroke-width="1"/>'),
  shell: sv('<path d="M3 15.5A9 9 0 0 1 21 15.5L12 20z" fill="#ffa58a"/><path d="M12 20L6 9.4M12 20l-2.2-12.6M12 20l2.2-12.6M12 20l6-10.6" stroke="#d8705a" stroke-width="1.2"/><rect x="9.6" y="19" width="4.8" height="2.4" rx="1" fill="#d8705a"/>'),
  bone: sv('<g transform="rotate(-35 12 12)"><rect x="6" y="10.2" width="12" height="3.6" rx="1.6" fill="#efe6cf"/><circle cx="5.6" cy="10" r="2.6" fill="#efe6cf"/><circle cx="5.6" cy="14" r="2.6" fill="#efe6cf"/><circle cx="18.4" cy="10" r="2.6" fill="#efe6cf"/><circle cx="18.4" cy="14" r="2.6" fill="#efe6cf"/></g>'),
  gem: sv('<path d="M7 4h10l4 5-9 12L3 9z" fill="#39e6ff"/><path d="M3 9h18M7 4l5 17 5-17M9.5 9L12 4l2.5 5" stroke="#1a9ab8" stroke-width="1" fill="none"/><path d="M8 6.2l1.4-1" stroke="#ffffff" stroke-width="1.4" stroke-linecap="round"/>'),
  brick: sv('<rect x="2.5" y="6" width="19" height="12" rx="1.6" fill="#d9663a"/><path d="M2.5 12h19M9 6v6M16 6v6M6 12v6M13 12v6M19 12v6" stroke="#f2e2c4" stroke-width="1.2"/>'),
  trap_spring: sv('<rect x="4" y="18" width="16" height="3" rx="1.4" fill="#3a3f52"/><path d="M7 17l10-2.4L7 12.2l10-2.4L7 7.4" stroke="#d8dee8" stroke-width="1.8" fill="none" stroke-linecap="round"/><rect x="4" y="3.4" width="16" height="3.4" rx="1.6" fill="#ff4fa0"/>'),
  trap_snare: sv('<ellipse cx="12" cy="15" rx="8" ry="4" fill="none" stroke="#e8d6a8" stroke-width="2.2"/><path d="M19 13.6C21 9 18 4 13 4" stroke="#e8d6a8" stroke-width="2" fill="none"/><circle cx="19.6" cy="14.2" r="1.6" fill="#c8b080"/>'),
  trap_decoy: sv('<ellipse cx="11" cy="14" rx="7" ry="6.4" fill="#ffd23f"/><circle cx="9" cy="12" r="1.3" fill="#2a2a3a"/><circle cx="13" cy="12" r="1.3" fill="#2a2a3a"/><path d="M17.6 12l3.4-1.2v3z" fill="#ff7a3a"/><path d="M11 7.6V4M9 3.6h4" stroke="#b8c0cc" stroke-width="1.6" stroke-linecap="round"/>'),
  trap_spikes: sv('<rect x="2.5" y="17" width="19" height="3.4" rx="1.4" fill="#5a4a8a"/><path d="M4 17l2.2-7 2.2 7zM9.8 17L12 8l2.2 9zM15.6 17l2.2-7 2.2 7z" fill="#d8dee8"/>'),
  trap_bubble: sv('<circle cx="12" cy="12" r="8.6" fill="#9fe8ff" fill-opacity=".55" stroke="#4fb8e0" stroke-width="1.4"/><path d="M7.6 9.4A5 5 0 0 1 11 6.4" stroke="#ffffff" stroke-width="1.8" fill="none" stroke-linecap="round"/>'),
  trap_boom: sv('<circle cx="12" cy="14" r="7" fill="#ff5a3a"/><path d="M12 7c0-2 1.6-3.4 3.6-3.4C15.4 5.6 14 7 12 7z" fill="#4fbf4a"/><circle cx="9.4" cy="11.6" r="1.6" fill="#ffb4a0"/><path d="M12 7l-1.6-2.4" stroke="#ffe27a" stroke-width="1.6" stroke-linecap="round"/>'),
  bag: sv('<path d="M5 9.5h14l-1.2 10.2a1.6 1.6 0 0 1-1.6 1.3H7.8a1.6 1.6 0 0 1-1.6-1.3z" fill="#b8743a"/><path d="M8.4 9.5V8a3.6 3.6 0 0 1 7.2 0v1.5" stroke="#6b4122" stroke-width="1.8" fill="none"/><rect x="4" y="8.4" width="16" height="3" rx="1.4" fill="#d29a5e"/><circle cx="12" cy="15" r="1.8" fill="#ffd23f"/>'),
};
const PIECE_ICON = {
  block: sv('<rect x="5" y="5" width="14" height="14" rx="1.6" fill="#d9663a"/><path d="M5 12h14M12 5v7M9 12v7M15.5 12v7" stroke="#f2e2c4" stroke-width="1.2"/>'),
  ramp: sv('<path d="M3 19h18V7z" fill="#d9663a"/><path d="M8 19l13-7" stroke="#f2e2c4" stroke-width="1.1"/>'),
  plank: sv('<path d="M2 13h20v3H2z" fill="#c48a52"/><path d="M6 13v3M10 13v3M14 13v3M18 13v3" stroke="#8a5a2e" stroke-width="1.2"/><path d="M2 9.6h20" stroke="#e8d6a8" stroke-width="1.4"/><path d="M4 9.6v3.4M20 9.6v3.4" stroke="#8a5a2e" stroke-width="1.4"/>'),
  stairs: sv('<path d="M3 20V16h4.5v-4H12V8h4.5V4H21v16z" fill="#d9663a"/>'),
  bounce: sv('<rect x="4" y="17" width="16" height="3" rx="1.4" fill="#4a4f63"/><path d="M7 16.4l10-2L7 12.4l10-2" stroke="#b8c0cc" stroke-width="1.6" fill="none"/><rect x="4" y="7" width="16" height="3" rx="1.4" fill="#ff4fa0"/><path d="M12 5V2M9.6 3.4L12 1.6l2.4 1.8" stroke="#ffe27a" stroke-width="1.4" fill="none"/>'),
  platform: sv('<rect x="3" y="9" width="18" height="5" rx="1.4" fill="#d9663a"/><rect x="3" y="8" width="18" height="2" rx="1" fill="#7ad94f"/><path d="M12 21v-5M9.6 18.4L12 16l2.4 2.4" stroke="#8ff2ff" stroke-width="1.6" fill="none"/>'),
  wall: sv('<rect x="2.5" y="6" width="19" height="14" rx="1" fill="#d9663a"/><path d="M2.5 10.6h19M2.5 15.3h19M8 6v4.6M15 6v4.6M5 10.6v4.7M12 10.6v4.7M18.6 10.6v4.7M8 15.3V20M15 15.3V20" stroke="#f2e2c4" stroke-width="1.1"/>'),
  torch: sv('<path d="M11 10h2v11h-2z" fill="#8a5a2e"/><path d="M8.6 8h6.8l-1.4 3H10z" fill="#a8452a"/><path d="M12 1.6c2.6 2.6 3.4 4.4 2 6.4h-4c-1.4-2 -.6-3.8 2-6.4z" fill="#ffa23a"/><path d="M12 4.4c1 1.2 1.2 2.2.6 3.6h-1.2c-.6-1.4-.4-2.4.6-3.6z" fill="#fff2a0"/>'),
};
const GIVE_ICON = (g) => g.bag?.brick ? ICONS.brick : g.bag ? (ICONS[Object.keys(g.bag)[0]] || ICONS.bag) : g.ammo ? ICONS.stone : g.heal || g.maxHeart ? sv('<path d="M12 20.5S3 14.6 3 8.8A4.6 4.6 0 0 1 12 6.6a4.6 4.6 0 0 1 9 2.2c0 5.8-9 11.7-9 11.7z" fill="#ff5f8f"/>') : g.gear ? sv('<path d="M5 19L15.6 8.4" stroke="#c48a52" stroke-width="2.6" stroke-linecap="round"/><path d="M17 3l1.2 2.8L21 7l-2.8 1.2L17 11l-1.2-2.8L13 7l2.8-1.2z" fill="#8ff2ff"/>') : g.spawn ? sv('<path d="M5 9h14l-1.4 11H6.4z" fill="#ff8ab8"/><path d="M5 9c1.6-4 12.4-4 14 0" stroke="#d8508a" stroke-width="1.8" fill="none"/><circle cx="12" cy="14" r="2" fill="#fff0f6"/>') : ICONS.bag;

const CSS = `
.w7sa{position:absolute;inset:0;pointer-events:none;z-index:32;font-family:var(--font,system-ui,sans-serif);color:#fff}
.w7sa .strip{position:absolute;left:14px;top:40%;transform:translateY(-50%);background:#2a1d14d9;border:3px solid #b8743a;border-radius:16px;padding:6px 7px 7px;box-shadow:0 4px 0 #0005;display:flex;flex-direction:column;gap:4px;animation:w7sain .35s cubic-bezier(.2,1.5,.4,1)}
.w7sa .hd{display:flex;align-items:center;gap:4px;font-weight:900;font-size:11px;letter-spacing:.08em;color:#ffd9a8;text-transform:uppercase;padding:0 2px}
.w7sa .grid{display:grid;grid-template-columns:repeat(2,58px);gap:3px}
.w7sa .chip{position:relative;display:flex;align-items:center;gap:3px;background:#ffffff14;border-radius:9px;padding:1px 4px 1px 2px;font-weight:900;font-size:14px;font-variant-numeric:tabular-nums;transition:opacity .2s}
.w7sa .chip.zero{opacity:.38}
.w7sa .chip.big{grid-column:span 2;background:#d9663a40;border:2px solid #d9663a;padding:1px 6px 1px 3px}
.w7sa .chip.pop{animation:w7sapop .45s cubic-bezier(.2,1.8,.4,1)}
.w7sa .chip svg{flex:none;filter:drop-shadow(0 1px 0 #0006)}
.w7sa .chip em{position:absolute;right:-8px;top:-9px;font-style:normal;font-size:12px;font-weight:900;color:#10301a;background:#7ee05a;border-radius:999px;padding:0 5px;box-shadow:0 2px 0 #0005}
.w7sa .traps{display:flex;flex-wrap:wrap;gap:3px;max-width:122px}
.w7sa .traps .chip{font-size:12px}
.w7sa .near{position:absolute;left:50%;top:62%;transform:translateX(-50%);background:#2a1d14e6;border:3px solid #ffd23f;border-radius:999px;padding:6px 16px;font-weight:900;font-size:16px;box-shadow:0 4px 0 #0006;animation:w7sabob 1.2s ease-in-out infinite}
.w7sa kbd{display:inline-block;min-width:20px;text-align:center;background:#fff;color:#2a1d14;border-radius:6px;padding:0 5px;margin:0 3px;font-weight:900;font-size:.85em;box-shadow:0 2px 0 #0006;font-family:inherit}
.w7sa .panel{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:min(560px,94vw);background:#2a1d14f2;border:4px solid #b8743a;border-radius:22px;box-shadow:0 8px 0 #0007,0 0 0 9999px #0004;pointer-events:auto;padding:10px 14px 10px;animation:w7sain .3s cubic-bezier(.2,1.5,.4,1)}
.w7sa .ph{display:flex;align-items:center;gap:8px;font-weight:900;font-size:20px;color:#ffe2b0}
.w7sa .ph .x{margin-left:auto;cursor:pointer;background:#ffffff22;border-radius:50%;width:28px;height:28px;display:flex;align-items:center;justify-content:center;font-size:15px}
.w7sa .tabs{display:flex;gap:4px;margin:8px 0 6px;flex-wrap:wrap}
.w7sa .tab{cursor:pointer;font-weight:900;font-size:13px;padding:4px 10px;border-radius:999px;background:#ffffff18;color:#fffc;position:relative}
.w7sa .tab.on{background:var(--c);color:#1a1008;box-shadow:0 3px 0 #0006}
.w7sa .tab.ready:not(.on)::after{content:'';position:absolute;right:2px;top:1px;width:8px;height:8px;border-radius:50%;background:#7ee05a;box-shadow:0 0 6px #7ee05a}
.w7sa .tab small{opacity:.55;margin-right:4px}
.w7sa .rows{display:flex;flex-direction:column;gap:4px;max-height:min(46vh,340px);overflow:auto}
.w7sa .row{cursor:pointer;display:flex;align-items:center;gap:9px;padding:6px 9px;border-radius:12px;background:#ffffff0d;border:2px solid transparent}
.w7sa .row.sel{border-color:#ffd23f;background:#ffd23f22}
.w7sa .row.no .nm{opacity:.6}
.w7sa .row .ic{flex:none;width:34px;height:34px;border-radius:10px;background:#0004;display:flex;align-items:center;justify-content:center}
.w7sa .row .ic svg{width:26px;height:26px}
.w7sa .row .tx{flex:1;min-width:0}
.w7sa .row .nm{font-weight:900;font-size:15px}
.w7sa .row .ds{font-size:11px;color:#ffd9a8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.w7sa .row .cs{display:flex;gap:4px;flex:none}
.w7sa .row .c{display:flex;align-items:center;gap:1px;font-weight:900;font-size:13px;background:#0005;border-radius:8px;padding:0 5px 0 1px}
.w7sa .row .c.lack{color:#ff8a8a;background:#5a141488}
.w7sa .row .c svg{width:18px;height:18px}
.w7sa .row .ok{flex:none;font-weight:900;font-size:12px;border-radius:999px;padding:2px 8px;background:#52d06a;color:#10301a}
.w7sa .row .ok.why{background:#ffffff22;color:#fffa}
.w7sa .msg{min-height:20px;text-align:center;font-weight:900;font-size:14px;margin-top:6px;color:#9ff27a}
.w7sa .msg.bad{color:#ff9a8a}
.w7sa .ft{text-align:center;font-size:11px;color:#fffa;margin-top:3px}
.w7sa .bb{position:absolute;left:50%;bottom:calc(var(--hz-bc-end, 96px) + 12px);transform:translateX(-50%);display:flex;flex-direction:column;align-items:center;gap:4px}
.w7sa .bbr{display:flex;gap:4px;background:#1c2033e0;border-radius:16px;padding:5px 6px;box-shadow:0 4px 0 #0005}
.w7sa .pc{position:relative;width:46px;height:50px;border-radius:11px;background:#ffffff12;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;border:2px solid transparent}
.w7sa .pc svg{width:26px;height:26px}
.w7sa .pc b{font-size:11px;font-weight:900;display:flex;align-items:center;gap:1px}
.w7sa .pc b svg{width:13px;height:13px}
.w7sa .pc.sel{border-color:#8ff2ff;background:#8ff2ff2e;transform:translateY(-4px) scale(1.08);box-shadow:0 0 12px #8ff2ff88}
.w7sa .pc.no{opacity:.45}
.w7sa .pc.no b{color:#ff8a8a}
.w7sa .bl{font-weight:900;font-size:14px;background:#1c2033e0;border-radius:999px;padding:3px 14px;display:flex;gap:8px;align-items:center;box-shadow:0 3px 0 #0005}
.w7sa .bl .st{font-size:12px;border-radius:999px;padding:1px 8px;background:#52d06a;color:#10301a}
.w7sa .bl .st.bad{background:#ff5a6a;color:#fff}
.w7sa .bl.shake{animation:w7sashk .35s}
.w7sa .bh{font-size:11px;color:#fffb;font-weight:800;text-shadow:0 1px 0 #0008}
.w7sa .fl{position:absolute;left:50%;top:38%;transform:translate(-50%,-50%);font-weight:900;font-size:clamp(18px,2.6vw,30px);text-shadow:0 3px 0 #0008,0 0 14px #ffd23f;opacity:0;transition:opacity .25s}
.w7sa .fl.on{opacity:1}
@keyframes w7sain{0%{transform:translate(-50%,-50%) scale(.7);opacity:0}100%{opacity:1}}
.w7sa .strip{animation:none}
@keyframes w7sapop{0%{transform:scale(1)}40%{transform:scale(1.25)}100%{transform:scale(1)}}
@keyframes w7sabob{0%,100%{transform:translate(-50%,0)}50%{transform:translate(-50%,-5px)}}
@keyframes w7sashk{0%,100%{transform:translateX(0)}25%{transform:translateX(-6px)}75%{transform:translateX(6px)}}
`;
const NOOP = { update() {}, hide() {}, get mounted() { return false; } };
const PIECE_LABELS = { block: 'Block', ramp: 'Ramp', plank: 'Plank', stairs: 'Stairs', bounce: 'Bounce', platform: 'Step', wall: 'Wall', torch: 'Torch' };

function build() {
  const doc = globalThis.document; if (!doc?.createElement) return null;
  const el = (cls, tag = 'div') => { const e = doc.createElement(tag); if (cls) e.className = cls; return e; };
  if (!doc.getElementById('w7sa-style')) { const s = el('', 'style'); s.id = 'w7sa-style'; s.textContent = CSS; doc.head?.appendChild(s); }
  const root = el('w7sa');
  const strip = el('strip'), hd = el('hd'), grid = el('grid'), traps = el('traps');
  hd.innerHTML = ICONS.bag + '<span>Satchel</span>';
  strip.append(hd, grid, traps);
  const near = el('near'); near.style.display = 'none';
  const panel = el('panel'); panel.style.display = 'none';
  const bb = el('bb'); bb.style.display = 'none';
  const fl = el('fl');
  root.append(strip, near, panel, bb, fl);
  // chips
  const chipEls = new Map();
  const mkChip = (id, big) => { const c = el('chip' + (big ? ' big' : '')); c.innerHTML = (ICONS[id] || ICONS.bag) + '<span>0</span>'; const n = c.querySelector('span'); const em = el('', 'em'); em.style.display = 'none'; c.append(em); chipEls.set(id, { c, n, em, last: -1, g: 0 }); return c; };
  grid.append(mkChip('brick', true));
  for (const id of ['wood', 'stone', 'metal', 'cloth', 'goo', 'spark', 'feather', 'shell', 'bone', 'gem']) grid.append(mkChip(id));
  const setChip = (id, n, gain) => {
    const r = chipEls.get(id); if (!r) return;
    if (r.last !== n) { if (n > r.last && r.last >= 0) { r.c.classList.remove('pop'); void r.c.offsetWidth; r.c.classList.add('pop'); } r.last = n; r.n.textContent = String(n); r.c.classList.toggle('zero', n <= 0); }
    if (r.g !== gain) { r.g = gain; r.em.style.display = gain > 0 ? '' : 'none'; if (gain > 0) r.em.textContent = '+' + gain; }
  };
  let S = null;
  panel.addEventListener('click', (e) => {
    const b = S?.bench; if (!b) return;
    const t = e.target.closest?.('[data-k]'); if (!t) return;
    const k = t.dataset.k, i = +t.dataset.i;
    b.click = k === 'x' ? { close: true } : k === 'tab' ? { tab: i } : k === 'row' ? { craft: i } : null;
  });
  // V1-12: hovering a recipe focuses it when the pointer is free (a few px of real travel first)
  let hx = null, hy = null;
  panel.addEventListener('mousemove', (e) => {
    if (hx !== null && Math.abs(e.clientX - hx) + Math.abs(e.clientY - hy) <= 4) return; hx = e.clientX; hy = e.clientY;
    const b = S?.bench; const t = e.target.closest?.('[data-k="row"]'); if (b?.open && t && !b.click && +t.dataset.i !== b.sel) b.click = { hover: +t.dataset.i };
  });
  const host = () => doc.getElementById('ui') || doc.body;
  let last = {}, lastT = 0, timer = null;
  const set = (k, v, fn) => { if (last[k] !== v) { last[k] = v; fn(v); } };
  const api = {
    get mounted() { return !!root.parentNode; },
    update(st, sys) {
      S = sys || S;
      const h = host(); if (h && root.parentNode !== h) h.appendChild(root);
      lastT = Date.now();
      if (!timer) timer = setInterval(() => { if (Date.now() - lastT > 600) api.hide(); }, 400);
      root.style.display = '';
      setChip('brick', st.bricks, st.brickGain);
      for (const m of st.mats) setChip(m.id, m.n, m.gain);
      set('traps', st.traps.map((t) => t.id + t.n + ':' + t.gain).join(','), () => {
        traps.textContent = '';
        for (const t of st.traps) { const c = el('chip'); c.title = t.label; c.innerHTML = (ICONS[t.id] || ICONS.bag) + `<span>${t.n}</span>`; if (t.gain) { const em = el('', 'em'); em.textContent = '+' + t.gain; c.append(em); } traps.append(c); }
        traps.style.display = st.traps.length ? '' : 'none';
      });
      set('near', st.near, (v) => { near.style.display = v ? '' : 'none'; if (v) { near.innerHTML = actionKbd('action') + ' '; near.append(doc.createTextNode(v)); } });
      // bench panel
      const P = st.bench;
      set('pOpen', !!P, (v) => { panel.style.display = v ? '' : 'none'; });
      if (P) {
        const key = P.tab + '|' + P.sel + '|' + P.msg + '|' + P.msgOk + '|' + P.recipes.map((r) => (r.can ? 1 : 0) + r.why + r.cost.map((c) => c.have).join('.')).join(',') + '|' + P.tabs.map((t) => t.ready ? 1 : 0).join('');
        set('pKey', key, () => {
          panel.textContent = '';
          const ph = el('ph'); ph.innerHTML = ICONS.bag + '<span>Satchel Bench</span>';
          const x = el('x'); x.dataset.k = 'x'; x.textContent = '✕'; ph.append(x); panel.append(ph);
          const tabs = el('tabs');
          P.tabs.forEach((t, i) => { const b = el('tab' + (t.on ? ' on' : '') + (t.ready ? ' ready' : '')); b.dataset.k = 'tab'; b.dataset.i = i; b.style.setProperty('--c', hex(t.color)); b.innerHTML = `<small>${i + 1}</small>${t.label}`; tabs.append(b); });
          panel.append(tabs);
          const rows = el('rows');
          P.recipes.forEach((r, i) => {
            const row = el('row' + (i === P.sel ? ' sel' : '') + (r.can && !r.why ? '' : ' no')); row.dataset.k = 'row'; row.dataset.i = i;
            const ic = el('ic'); ic.innerHTML = GIVE_ICON(r.give);
            const tx = el('tx'); const nm = el('nm'); nm.textContent = r.label; const ds = el('ds'); ds.textContent = r.desc; tx.append(nm, ds);
            const cs = el('cs');
            for (const c of r.cost) { const ce = el('c' + (c.have < c.n ? ' lack' : '')); ce.innerHTML = (ICONS[c.id] || '') + `<span>${c.n}</span>`; ce.title = c.id; cs.append(ce); }
            const ok = el('ok' + (r.why || !r.can ? ' why' : '')); ok.textContent = r.why ? r.why : r.can ? 'Craft' : 'Need more';
            row.append(ic, tx, cs, ok); rows.append(row);
          });
          panel.append(rows);
          const msg = el('msg' + (P.msgOk ? '' : ' bad')); msg.textContent = P.msg || ''; panel.append(msg);
          const ft = el('ft'); ft.innerHTML = hintHTML([[['left', 'right'], 'tab'], [['up', 'down'], 'choose'], ['confirm', 'craft'], ['back', 'leave']]); panel.append(ft);
          const selEl = rows.children[P.sel]; if (selEl?.scrollIntoView) { try { selEl.scrollIntoView({ block: 'nearest' }); } catch (e) {} }
        });
      }
      // build bar
      const B = P ? null : st.build;
      set('bOn', !!B, (v) => { bb.style.display = v ? '' : 'none'; });
      if (B) {
        const key = B.mode + '|' + B.sel + '|' + B.ok + '|' + B.reason + '|' + B.bricks + '|' + B.items.map((i) => i.cost + (i.ok ? 'y' : 'n')).join(',');
        set('bKey', key, () => {
          bb.textContent = '';
          const lab = el('bl'); const cur = B.items[B.sel];
          lab.innerHTML = `<span>${B.mode === 'build' ? 'Wand of Making' : 'Trap Kit'}: ${cur ? cur.label : ''}</span>`;
          const stt = el('st' + (B.ok ? '' : ' bad')); stt.textContent = B.ok ? 'Ready' : B.reason; lab.append(stt);
          const row = el('bbr');
          B.items.forEach((it, i) => {
            const pc = el('pc' + (i === B.sel ? ' sel' : '') + (it.ok ? '' : ' no'));
            pc.innerHTML = (B.mode === 'build' ? PIECE_ICON[it.id] : ICONS['trap_' + it.id]) || ICONS.bag;
            const b = el('', 'b'); b.innerHTML = B.mode === 'build' ? ICONS.brick + it.cost : 'x' + it.cost; pc.append(b);
            pc.title = B.mode === 'build' ? (PIECE_LABELS[it.id] || it.label) : it.label;
            row.append(pc);
          });
          const hint = el('bh'); hint.innerHTML = actionKbd('aim') + ' next piece &nbsp; ' + actionKbd('attack') + ' build &nbsp; ' + actionKbd('crouch') + '+' + actionKbd('attack') + ' take apart';
          bb.append(lab, row, hint);
        });
        set('bFlash', B.flash, (v) => { const l = bb.querySelector('.bl'); if (l && v) { l.classList.remove('shake'); void l.offsetWidth; l.classList.add('shake'); } });
      }
      set('fl', st.flash || null, (v) => { fl.classList.toggle('on', !!v); if (v) fl.textContent = v; });
    },
    hide() { root.style.display = 'none'; last = {}; for (const r of chipEls.values()) { r.last = -1; r.g = 0; } if (timer) { clearInterval(timer); timer = null; } root.parentNode?.removeChild(root); },
  };
  return api;
}
export function satchelUI() { if (!inst) inst = build() || NOOP; return inst; }
