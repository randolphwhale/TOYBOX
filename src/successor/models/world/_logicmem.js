// Shared by the latch, toggle and relay boxes: a softer unlit lamp and small timeline helpers. The box itself comes from _logic.js.
import { M, sstep, clamp } from '../worldkit.js';
import { LAMP } from './_logic.js';

export const lit = LAMP.on;
export const dim = () => M(0xb9b1e2, { kind: 'gloss', reflect: 0.05, emissive: 0x9a90d0, glow: 0.16 }); // clear soft lilac grey, never near black
// swap the shared dark unlit lamp for the soft one; call it on the finished group
export function soften(g) { const A = LAMP.off(), B = dim(); g.traverse((c) => { if (c.isMesh && c.material === A) c.material = B; }); return g; }
// light or dim every lamp mesh directly in the node called `name`
export function light(g, name, on) { const n = g.getObjectByName(name), A = lit(), B = dim(); if (n) for (const c of n.children) if (c.isMesh && (c.material === A || c.material === B)) c.material = on ? A : B; }
export const pulse = (t, a, b, e = 0.12) => sstep(a, a + e, t) * (1 - sstep(b, b + e, t)); // 0, up at a, down again after b
export const ring = (t, f = 26, d = 6) => (t < 0 ? 0 : Math.sin(t * f) * Math.exp(-t * d)); // a struck thing shivering
export const lin = (t, a, b) => clamp((t - a) / (b - a));
