import { Model, THREE, lathe } from '../worldkit.js';
// Second round, plain: one big glass pear in a silver screw cap on a round foot. Nodes `glassOff`, `glassLit`, `halo`; setLit(group, on) swaps the light at once.
import { shine, steel, RED } from './_plain.js';
import { show, halo, LIT } from './_p_logicio.js';
const PEAR = [[0.17, 0.42], [0.22, 0.56], [0.36, 0.76], [0.4, 0.94], [0.37, 1.1], [0.27, 1.22], [0.14, 1.285], [0, 1.3]];
function setLit(g, on) { g.userData.lit = !!on; show(g, 'glassOff', !on); show(g, 'glassLit', on); show(g, 'halo', on); }
export default {
  id: 'logic_bulb', label: 'Light Bulb Indicator', family: 'Logic', size: [0.8, 1.3, 0.8],
  build({ on, color } = {}) {
    const m = new Model(), c = color ?? LIT, pale = new THREE.Color(c).lerp(new THREE.Color(0xe4f2ff), 0.72).getHex(), pear = () => lathe(PEAR, { seg: 16, fillet: 0, cos: -1 });
    m.add(lathe([[0.4, 0], [0.4, 0.1], [0.24, 0.22, 0.1], [0, 0.22]], { seg: 16, fillet: 0.05, steps: 1, cos: 0.2 }), shine(color ?? RED));
    m.add(lathe([[0.2, 0.2], [0.25, 0.25], [0.2, 0.31], [0.25, 0.37], [0.2, 0.44], [0.15, 0.46]], { seg: 12, fillet: 0, cos: -0.2 }), steel(), { ao: false });
    m.add(pear(), shine(pale, { reflect: 0.3, glow: 0.2 }), { in: m.node('glassOff'), ao: false });
    m.add(pear(), shine(c, { glow: 0.75, reflect: 0.05 }), { in: m.node('glassLit'), ao: false });
    const g = m.done({ ao: 0.35 }); halo(g, [0, 0.95, 0], 2, c, 0.75); setLit(g, on); return g;
  },
  setLit,
  animate(g, t, { on, blink } = {}) { if (!on) return; if (blink) { const l = t % 1 < 0.6; if (l !== g.userData.lit) setLit(g, l); } const s = 1 + 0.03 * Math.sin(t * 5); g.getObjectByName('halo').scale.setScalar(2 * s); },
  variants: [{ label: 'Off', opts: {} }, { label: 'On', opts: { on: true } }, { label: 'On, blue channel', opts: { on: true, color: 0x3f9bff } }, { label: 'Off, blue channel', opts: { color: 0x3f9bff } }, { label: 'Blinking, green channel', opts: { on: true, blink: true, color: 0x4fdc50 } }],
  hitbox: [{ type: 'cylinder', size: [0.4, 0.2], note: 'solid foot' }, { type: 'cylinder', size: [0.24, 0.4], pos: [0, 0.2, 0], note: 'solid cap' }, { type: 'sphere', size: [0.38], pos: [0, 0.93, 0], note: 'solid glass' }],
  notes: 'One big shiny light bulb in a silver screw cap on a round foot. Off it is pale, on it glows all over. The foot and the light take the colour of the channel, and it can blink. All of it is solid.',
};
