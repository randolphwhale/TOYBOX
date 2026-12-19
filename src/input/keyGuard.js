// Wave 1 Controls stream (V1-02). Shared state between menus (input/MenuNav.js) and the play input (play/Input.js):
//   swallowKeys(codes)      the key(s) that closed a menu are dead for gameplay until released (no jump when Space leaves a shop)
//   isSwallowed(code) ; releaseKey(code) (Input calls it on keyup) ; onSwallow(fn) -> unsubscribe (Input drops latched presses)
//   setMenuOpen(id, on) ; menuOpen() -> bool    while a MenuNav menu is open (modal), the play input reports neutral values
// FX-input: a menu opening releases every held key (input/keyState.js releaseAll: a key held into a menu must be pressed again to
// count, so a keyup lost inside the menu can never leave the hero walking) and a release-all clears the swallow list too (a key
// whose keyup was lost to a blur used to stay dead for gameplay for good).
import { releaseAll, subscribe } from './keyState.js';
const swallowed = new Set();
const subs = new Set();
const menus = new Set();
export function swallowKeys(codes) {
  const list = (Array.isArray(codes) ? codes : [codes]).filter(Boolean);
  for (const c of list) swallowed.add(c);
  for (const f of subs) { try { f(list); } catch (e) {} }
}
export const isSwallowed = (code) => swallowed.has(code);
export const releaseKey = (code) => swallowed.delete(code);
export function onSwallow(fn) { subs.add(fn); return () => subs.delete(fn); }
export function setMenuOpen(id, on) {
  if (on && !menus.has(id)) { menus.add(id); releaseAll('menu ' + id); } else if (!on) menus.delete(id);
  try { if (typeof document !== 'undefined' && document.body?.dataset) { if (menus.size) document.body.dataset.menuOpen = [...menus].join(' '); else delete document.body.dataset.menuOpen; } } catch (e) {}
}
export const menuOpen = () => menus.size > 0;
export function _resetGuards() { swallowed.clear(); menus.clear(); }
subscribe((ev) => { if (ev.type === 'releaseAll') swallowed.clear(); });
