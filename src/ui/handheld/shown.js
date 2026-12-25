// What of the play screen is on the page, and who may take it off again. No imports: the rewind, the kits and every screen use it.
//   class play-only   (on the element) shown in play only: App.mode puts data-play on <body>, ui.css hides these outside play.
//                     mirror(root, { hud: true }) adds it. It is the last line of defence: the owner still takes its display off.
// What is on the screen belongs to the page, not to the level: a rewind never puts back, empties or lets go of a display. It would lose
// the only way to take the display off again, and that would stay up through the rest of play. Everything drawn by mirror.js is
// marked there; an object that keeps its drawing in a field called `drawn` is a display as a whole. Anything else on the screen that an
// entity, a system or the hero keeps in an object of its own: `this.drawn = shownHandle({ stopped: false })`, stopped once it is gone.
const SHOWN = new WeakSet();
export const shownHandle = (o) => { SHOWN.add(o); return o; };
export const isDisplay = (o) => !!o && typeof o === 'object' && (SHOWN.has(o) || (typeof o.drawn === 'object' && SHOWN.has(o.drawn)));
const over = (o) => (o.nodeType === 1 ? !o.isConnected && !/^(CANVAS|IMG)$/i.test(o.tagName) : !o.nodeType && (SHOWN.has(o) ? o : o.drawn).stopped);
const onPage = (o) => !!o && typeof o === 'object' && (!!o.nodeType || isDisplay(o));
// what a field holds after a rewind: `was` at the checkpoint, `now` at the death
export function afterRewind(now, was) {
  if (onPage(was) && over(was)) return now; // it has left the page since
  if (onPage(now) && (was === null || was === undefined) && (now.nodeType || !over(now))) return now; // it was made since
  return was;
}
