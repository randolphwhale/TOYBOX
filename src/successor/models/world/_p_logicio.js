import { THREE, TAU, V3, skinGrid, extrude, picture, sstep } from '../worldkit.js';
// Shared by the logic pieces a player sees in a level: plates, lever, bulb, bell, display, sensor, spawner.
import { shine } from './_plain.js';
export const LIT = 0xffd84a, lit = (c = LIT) => shine(c, { glow: 0.62, reflect: 0.03 }); // everything that says "on" is this one warm light

// Turned like a lathe, but the plan is a plump square: profile of [half width, y], corner = corner radius of the widest ring.
export function squareTurn(prof, { corner = 0.4, cap = true, steps = 3 } = {}) {
  const big = Math.max(...prof.map((p) => p[0])), n = 4 * (steps + 1);
  const at = (h) => { const r = Math.max(0.02, corner - (big - h)), s = h - r, o = []; for (let q = 0; q < 4; q++) for (let k = 0; k <= steps; k++) { const a = (q + k / steps) * TAU / 4, m = (q + 0.5) * TAU / 4; o.push([Math.sign(Math.sin(m)) * s + Math.sin(a) * r, Math.sign(Math.cos(m)) * s + Math.cos(a) * r]); } return o; };
  const R = prof.map(([h, y]) => at(h).map(([x, z]) => V3(x, y, z)));
  return skinGrid(n, prof.length - 1, (u, v) => R[Math.round(v * (prof.length - 1))][Math.round(u * n) % n].clone(), { capB: cap });
}
// A painted sign lying on its back: outline drawn front on, its top points away from the player.
export const decal = (outline, h = 0.06, o = {}) => extrude(outline, h, { bevel: 0.02, bseg: 1, steps: 1, round: 0.03, ...o }).rotateX(-Math.PI / 2);
export const show = (g, name, on) => { const n = g.getObjectByName(name); if (n) n.visible = !!on; };
// 0 up .. 1 down, over and over: a quick press, a rest, a soft release
export const press = (t, P = 3, down = 0.9, up = 2.1) => { const c = ((t % P) + P) % P; return c < down ? 0 : c < up ? 1 - Math.exp(-(c - down) * 16) * Math.cos((c - down) * 22) : Math.exp(-(c - up) * 9) * Math.cos((c - up) * 16) * (1 - sstep(0.5, 0.9, c - up)); };
// soft light round a lamp
export function halo(node, p, size, c, a = 0.6) {
  const map = picture('logicio_halo', 64, 64, (g, w) => { const q = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); for (const [t, k] of [[0, 0.6], [0.4, 0.28], [0.75, 0.06], [1, 0]]) q.addColorStop(t, `rgba(255,255,255,${k})`); g.fillStyle = q; g.fillRect(0, 0, w, w); });
  const h = new THREE.Sprite(new THREE.SpriteMaterial({ map, color: c, transparent: true, depthWrite: false, opacity: a })); h.name = 'halo'; h.position.set(...p); h.scale.setScalar(size); node.add(h); return h;
}
