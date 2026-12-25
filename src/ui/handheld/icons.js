// The editor's line icons as small pictures for the drawn interface: pic(name, done, color) -> an image once it is ready (done() asks for a redraw), else null.
import { icon, hasIcon } from '../../editor/icons.js';
import { C } from './style.js';
const pics = new Map();
export function pic(name, done, color = C.tealDark, svg = null) {
  const id = name + color; let p = pics.get(id); if (p) { if (!p.ok) p.wait.push(done); return p.ok ? p.img : null; } if (!svg && !hasIcon(name)) return null;
  p = { img: new Image(), ok: false, wait: [done] }; pics.set(id, p); p.img.onload = () => { p.ok = true; for (const f of p.wait) f?.(); p.wait = null; };
  p.img.src = 'data:image/svg+xml,' + encodeURIComponent((svg || icon(name, 68)).replace(/<svg (?!xmlns)/, '<svg xmlns="http://www.w3.org/2000/svg" ').replace(/currentColor/g, color).replace('stroke-width="2"', 'stroke-width="2.6"')); return null;
}
