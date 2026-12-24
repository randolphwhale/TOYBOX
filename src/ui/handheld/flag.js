// The cut-paper flag with the interact key and one word, for prompts that stand at a fixed place on the screen instead of over a thing
// (home, Costume Workshop, satchel, sports). Put flag.el in a box of your own and call set(word); an empty word clears it.
import { glyphInfo } from '../../input/glyphs.js';
import { promptWord } from '../../input/pressPrompt.js';
import { Pane, grid } from './pane.js';
import { flag, flagSize } from './paper.js';
export class Flag {
  constructor() { const pane = this.pane = new Pane(); this.el = document.createElement('span'); this.el.className = 'hh-flag'; this.say = document.createElement('span'); this.say.className = 'hh-text'; this.el.append(this.say, pane.el); }
  set(text, action = 'action', context = 'foot') {
    const word = promptWord(text); this.say.textContent = word; this.el.style.display = word ? '' : 'none'; if (!word) return;
    let key; try { key = glyphInfo(action, { context }); } catch (e) { key = { label: 'E' }; } const s = flagSize(key, word); this.pane.draw(s.w, s.h, key.label + '|' + word, (g) => flag(g, key, word));
    const r = this.el.getBoundingClientRect?.(), G = grid(); if (!r?.width) return; // onto the picture's own pixels, wherever its box stands
    const [dx, dy] = this.off || [0, 0], fix = (v, o) => o + Math.round((v - o) / G.px) * G.px - v; this.off = [fix(r.left - dx, G.ox), fix(r.top - dy, G.oy)]; this.el.style.transform = `translate(${this.off[0]}px, ${this.off[1]}px)`;
  }
}
