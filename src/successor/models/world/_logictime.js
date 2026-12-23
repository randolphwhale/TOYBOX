// Shared by the three time boxes (delay, pulse, timer): the logic lamps of _logic.js with a clearer unlit colour.
import { M } from '../worldkit.js';
import { LAMP } from './_logic.js';
export const DIM = () => M(0xb3abd8, { kind: 'gloss', reflect: 0.05, emissive: 0x8d86c0, glow: 0.16 }); // soft lilac grey
// call instead of m.done(): every unlit lamp gets the soft colour
export function finish(m) { const g = m.done(), off = LAMP.off(), dim = DIM(); g.traverse((c) => { if (c.isMesh && c.material === off) c.material = dim; }); return g; }
// light or dim the lamp meshes directly inside the named nodes
export function lamps(g, on, ...names) {
  const A = LAMP.on(), B = DIM();
  for (const k of names) for (const c of g.getObjectByName(k)?.children || []) if (c.isMesh && (c.material === A || c.material === B)) c.material = on ? A : B;
}
export const loop = (t, T) => ((t % T) + T) % T;
