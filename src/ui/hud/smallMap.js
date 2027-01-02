// The small map: the ground around him, in a corner. A display of its own (Systems & displays: "Small map", off until a maker or a rule turns it
// on). Levels with Map Rooms have one from the Exploration pieces, so this one keeps quiet there.
//   const m = new SmallMap(); m.el; m.attach(ctx); m.update(dt); m.detach()
import { h } from '../../editor/dom.js';
import { Pane } from '../handheld/pane.js';
import { drawMap } from './mapDraw.js';
import { HudLayout } from './layout.js';

const W = 92, H = 74;
export class SmallMap {
  constructor() { this.pane = new Pane('', true); this.cv = document.createElement('canvas'); this.el = h('div', { class: 'hud-map', 'aria-hidden': 'true', style: { position: 'absolute', right: 'var(--hz-edge, 16px)', bottom: 'var(--hz-smallmap, 16px)', display: 'none' } }, this.pane.el); this.wait = 0; this.t = 0; this.n = 0; try { HudLayout.register?.('br', 'smallmap', '.hud .hud-map'); } catch (e) { /* no layout here */ } }
  attach(ctx) { this.ctx = ctx; } detach() { this.ctx = null; this.el.style.display = 'none'; }
  update(dt) {
    const c = this.ctx, M = c?.map, on = !!M?.on && !M.rooms && !!c.displays?.visible('map') && !!c.player; if ((this.el.style.display !== 'none') !== on) this.el.style.display = on ? '' : 'none'; if (!on) return; this.t += dt; if ((this.wait -= dt) > 0) return; this.wait = 0.1;
    const p = c.player, cv = this.cv, w = (W - 8) * 2, tall = (H - 8) * 2; if (cv.width !== w) { cv.width = w; cv.height = tall; } drawMap(cv.getContext('2d'), M, { x: p.pos.x, z: p.pos.z, k: 3, w, h: tall }, { small: true, t: this.t, hero: p });
    this.pane.draw(W, H, 'map' + this.n++, (g) => { g.fillStyle = '#5b3a2b'; g.beginPath(); g.roundRect(0, 0, W, H, 8); g.fill(); g.fillStyle = '#fffaf0'; g.beginPath(); g.roundRect(1.5, 1.5, W - 3, H - 4, 7); g.fill(); g.save(); g.beginPath(); g.roundRect(4, 4, W - 8, H - 9, 4); g.clip(); g.drawImage(cv, 4, 4, W - 8, H - 8); g.restore(); });
  }
}
