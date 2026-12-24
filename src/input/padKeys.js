// A controller in a menu. The world stops while most menus are open, so nothing else reads the controller there: padKeys() turns its d-pad,
// left stick and buttons into the menu keys a panel already understands.
//   const pad = padKeys((code, down) => keys.feed(code, down)); every frame: pad.poll(); pad.reset() when the panel opens again
//   map: { button: key code } over the usual ones (A or X choose, B goes back); null takes a button out
// What is already held when the panel opens does not count until it is let go. Going back waits for the button to be let go, so the game
// underneath never sees it held.
import { getFamily, setFamily } from './glyphs.js';
// the hints name the controller's buttons while it is in use, and the keys again after a key or a click
let before = 'km', heard = false;
function inUse() {
  if (getFamily() !== 'pad') { before = getFamily(); setFamily('pad'); }
  if (heard || typeof window === 'undefined' || !window.addEventListener) return; heard = true;
  for (const e of ['keydown', 'pointerdown']) window.addEventListener(e, () => { if (getFamily() === 'pad') setFamily(before); }, true);
}
export const PAD_KEYS = { 0: 'Enter', 1: 'Escape', 2: 'Enter', 4: 'ArrowLeft', 5: 'ArrowRight', 12: 'ArrowUp', 13: 'ArrowDown', 14: 'ArrowLeft', 15: 'ArrowRight' };
export function padKeys(feed, map = {}) {
  const keys = { ...PAD_KEYS, ...map }; let was = null;
  return {
    reset() { was = null; },
    poll() {
      let pads = []; try { pads = [...(navigator.getGamepads?.() || [])].filter((g) => g && g.connected !== false && g.buttons); } catch (e) {}
      const now = new Set();
      for (const g of pads) {
        for (const b in keys) if (keys[b] && g.buttons[b]?.pressed) now.add(keys[b]);
        const [x = 0, y = 0] = g.axes || []; if (Math.abs(x) > 0.55) now.add(x > 0 ? 'ArrowRight' : 'ArrowLeft'); else if (Math.abs(y) > 0.55) now.add(y > 0 ? 'ArrowDown' : 'ArrowUp');
      }
      if (!was) { was = new Map([...now].map((c) => [c, false])); return; }
      const late = (c) => c === 'Escape' || c === 'Start';
      for (const c of now) if (!was.has(c)) { was.set(c, true); inUse(); if (!late(c)) feed(c, true); }
      for (const [c, live] of [...was]) if (!now.has(c)) { was.delete(c); if (live && late(c)) feed(c, true); if (live) feed(c, false); }
    },
  };
}
