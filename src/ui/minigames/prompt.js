// fx_pingpong: a small "press to play" chip for minigame stations (table tennis tables), bottom centre.
//   const p = new MinigamePrompt(); p.show({title, sub, key: '{action}', verb: 'Play'}) / p.show(null); p.dispose()
import { glyphText } from '../../input/glyphs.js';

const CSS = `
.mgp { position:absolute; left:50%; bottom:92px; transform:translateX(-50%) translateY(8px); display:flex; align-items:center; gap:12px; padding:9px 16px 9px 12px; border-radius:18px; background:linear-gradient(180deg,rgba(38,44,82,.94),rgba(22,26,52,.94)); color:#fff; font-family:var(--font, system-ui, sans-serif); box-shadow:0 0 0 3px rgba(255,255,255,.14), 0 8px 24px rgba(0,0,0,.35); opacity:0; transition:opacity .2s, transform .2s cubic-bezier(.3,1.6,.5,1); pointer-events:none; z-index:35; white-space:nowrap; }
.mgp.on { opacity:1; transform:translateX(-50%) translateY(0); }
.mgp .ic { width:34px; height:34px; border-radius:50%; background:radial-gradient(circle at 35% 35%, #fff6e8, #ffd9a6 60%, #f0a050); box-shadow:inset -3px -3px 0 rgba(0,0,0,.12); }
.mgp .tx { display:flex; flex-direction:column; line-height:1.1; }
.mgp b { font:900 17px var(--font, system-ui); letter-spacing:.4px; }
.mgp small { font:800 11px var(--font, system-ui); opacity:.85; letter-spacing:.3px; }
.mgp .k { font:900 15px var(--font, system-ui); margin-left:6px; display:flex; align-items:center; gap:6px; }
`;
export class MinigamePrompt {
  constructor() {
    if (typeof document === 'undefined' || document.__qaStub) { this.root = null; return; }
    if (!document.getElementById('mgp-style')) { const s = document.createElement('style'); s.id = 'mgp-style'; s.textContent = CSS; document.head.appendChild(s); }
    this.root = document.createElement('div'); this.root.className = 'mgp';
    (document.getElementById('ui') || document.body).appendChild(this.root); this.sig = '';
  }
  show(o) {
    if (!this.root) return;
    const sig = o ? JSON.stringify(o) : '';
    if (sig === this.sig) return; this.sig = sig;
    if (!o) { this.root.classList.remove('on'); return; }
    let k = ''; try { k = glyphText(`${o.key || '{action}'} ${o.verb || 'Play'}`); } catch (e) { k = o.verb || 'Play'; }
    const esc = (s) => String(s || '').replace(/[&<>]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[ch]);
    this.root.innerHTML = `<i class="ic"></i><span class="tx"><b>${esc(o.title)}</b><small>${esc(o.sub)}</small></span><span class="k">${k}</span>`;
    this.root.classList.add('on');
  }
  dispose() { this.root?.remove(); this.root = null; }
}
