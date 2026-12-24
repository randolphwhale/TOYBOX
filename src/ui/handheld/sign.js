// One drawn thing of the play screen: its words as plain text (for tests and screen readers) and its picture.
//   const s = new Sign('hud-timer'); s.el; s.draw(w, h, sig, (g) => ..., text)      w, h in units (pane.js)
//   say(text, width, { size, color, context })   the words laid out, with {action} tokens as keys: for paper.js drawWords
//   inset(px)                                     CSS pixels as units, for a width the page layout gives
import { Pane, grid } from './pane.js';
import { layoutText } from './paper.js';
import { glyphSegs } from '../../input/glyphs.js';
export class Sign {
  constructor(cls = '', tag = 'div', hud = true) { // hud: inside .hud (pane.js grid)
    this.el = document.createElement(tag); this.el.className = cls; this.text = document.createElement('span'); this.text.className = 'hh-text'; this.pane = new Pane('hh-fix', hud); this.el.append(this.text, this.pane.el);
  }
  draw(w, h, sig, fn, text) { if (text !== undefined && this.said !== text) this.text.textContent = this.said = text; return this.pane.draw(w, h, sig, fn); }
}
export const say = (text, width = 1e4, { size = 1, color, context } = {}) => layoutText((Array.isArray(text) ? text : glyphSegs(text, { context })).map((s) => (color && !s.color ? { ...s, color } : s)), width, size);
export const plain = (segs) => segs.map((s) => (s.key ? s.key.label : s.t)).join('');
export const inset = (px) => px / grid(true).u;
