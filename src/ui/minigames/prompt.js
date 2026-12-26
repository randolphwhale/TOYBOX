// fx_pingpong: the paper flag for minigame stations (table tennis tables), bottom centre.
//   const p = new MinigamePrompt(); p.show({key: '{action}', verb: 'Play'}), one word like every prompt / p.show(null); p.dispose()
import { Flag } from '../handheld/flag.js';
import { shownHandle } from '../handheld/shown.js';

const CSS = '.mgp { position:absolute; left:50%; bottom:92px; transform:translateX(-50%); display:none; pointer-events:none; z-index:35; } .mgp.on { display:block; }';
export class MinigamePrompt {
  constructor() {
    if (typeof document === 'undefined' || document.__qaStub) { this.root = null; return; }
    if (!document.getElementById('mgp-style')) { const s = document.createElement('style'); s.id = 'mgp-style'; s.textContent = CSS; document.head.appendChild(s); }
    this.root = document.createElement('div'); this.root.className = 'mgp play-only'; this.drawn = shownHandle({ stopped: false }); this.flag = new Flag(); this.root.append(this.flag.el);
    (document.getElementById('ui') || document.body).appendChild(this.root); this.sig = '';
  }
  show(o) {
    if (!this.root) return;
    const sig = o ? JSON.stringify(o) : '';
    if (sig === this.sig) return; this.sig = sig;
    if (!o) { this.root.classList.remove('on'); return; }
    const [, context, action] = /^\{(?:(\w+):)?(\w+)\}/.exec(o.key || '') || []; this.root.classList.add('on'); this.flag.set(o.verb || 'Play', action, context);
  }
  dispose() { this.root?.remove(); this.root = null; if (this.drawn) this.drawn.stopped = true; }
}
