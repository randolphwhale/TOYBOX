// A menu reads actions directly. It never synthesizes keyboard events, which
// would also reach paused gameplay and any editor behind the menu.
const buttons = { confirm:0, back:1, tabPrev:4, tabNext:5,
  menuUp:12, menuDown:13, menuLeft:14, menuRight:15 };
function firstPad() {
  try {
    if (typeof document !== 'undefined' && (document.hidden || document.hasFocus?.() === false)) return;
    for (const p of globalThis.navigator?.getGamepads?.() || []) {
      if (p && p.connected !== false && p.buttons) return p;
    }
  } catch { /* Gamepad API unavailable in this document */ }
}

export function createMenuPad(read = firstPad) {
  const down = new Set(), blocked = new Set();
  let source = null, stick = '';
  function poll(reset = false) {
    const pad = read();
    down.clear();
    if (!pad) { source = null; stick = ''; blocked.clear(); return; }
    const id = pad.index + '/' + pad.id;
    if (source !== id) { source = id; reset = true; stick = ''; }
    for (const key in buttons) {
      const b = pad.buttons[buttons[key]];
      if (b?.pressed || b?.value > 0.5) down.add(key);
    }
    // A diagonal should move only one tile. Require a substantial deflection
    // to begin, but keep the selection steady around the threshold.
    const x = pad.axes?.[0] || 0, y = pad.axes?.[1] || 0;
    const next = Math.abs(y) >= Math.abs(x) ? y < 0 ? 'menuUp':'menuDown' : x < 0 ? 'menuLeft':'menuRight';
    stick = Math.max(Math.abs(x),Math.abs(y)) >= (stick === next ? 0.36 : 0.62) ? next : '';
    const dpad = down.has('menuUp') || down.has('menuDown') || down.has('menuLeft') || down.has('menuRight');
    if (stick && !dpad) down.add(stick);
    if (reset) { blocked.clear(); for (const action of down) blocked.add(action); }
    for (const action of blocked) {
      if (!down.has(action)) blocked.delete(action);
      down.delete(action);
    }
  }
  return { poll, down };
}
