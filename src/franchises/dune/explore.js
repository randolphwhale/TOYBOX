// dune Wave 4 EXPLORATION (Metroidvania) pieces on the quest kit (src/parts/kit_quest.js factories; runtime ctx.kits.quest).
//   Gate style  'dune' (Sunscript sandstone: lapis trim, gold glow, slab doors that grind down, rubble when broken)
//   Abilities   sunmirror (Sunmirror Suit: reflect beams, store sunlight, fire a sun lance -> Mirror Seals, dark tombs),
//               dunecaller (Dunecaller Suit: raise sand pillars from sand floors -> high ledges above sand)
//   Key items   tomb_lens (opens Lens Seals), sun_cartouche (opens Cartouche Doors)
//   Quest parts mv_dune_cartouche_door, mv_dune_lens_seal, mv_dune_sand_crust (crack floor), mv_dune_glyph_rubble (secret wall),
//               shrines / pickups (sunmirror, dunecaller, tomb lens, cartouche, golden ankh heart)
//   Own part    dune_mirror_seal: a stone seal with a sun glyph that only a SUNBEAM opens (bounce one in, or fire a sun lance):
//               the light-puzzle gate. Its `need` is declared for the reachability doctor (questNeed).
import * as THREE from 'three';
import { box } from '../../collision/shapes.js';
import { Mech, num, bool, str } from '../../parts/mech_util.js';
import { defineAbility, defineKeyItem, registerGateStyle, mvGate, mvPickup, mvBreakable } from '../../parts/kit_quest.js';
import { D, glyph, sunDisc, tombBlock } from './models.js';
import { mech, setSig, CH0, BOOL } from './common.js';
import { markBeam } from './sun.js';

const FR = 'dune';
registerGateStyle(FR, { label: 'Sunscript sandstone', frame: 0xd9a868, trim: 0x2a4fa8, glow: 0xffd65a, stone: 'stone', shape: 'slab', breakFx: 'rubble', sound: 'thud' });
export const SUNMIRROR_AB = defineAbility({ id: 'sunmirror', label: 'Sunmirror Suit', color: 0xf2b632, icon: 'suit', kind: 'suit', suit: 'sunmirror', franchise: FR, gateWord: 'mirror seals',
  verb: 'You reflect sunbeams; stand in the sun to charge, then {action} fires a sun lance that opens Mirror Seals and lights dark rooms',
  blurb: 'A gold-and-glass suit that drinks the sun. Carry light where no mirror reaches.' });
export const DUNECALLER_AB = defineAbility({ id: 'dunecaller', label: 'Dunecaller Suit', color: 0xd9a54e, icon: 'suit', kind: 'suit', suit: 'dunecaller', franchise: FR, gateWord: 'sand ledges',
  verb: 'On sand, {action} raises a pillar under your feet: reach ledges high above sand floors',
  blurb: 'Sandstone sandals that call the dunes up beneath you.' });
defineKeyItem({ id: 'tomb_lens', label: 'Tomb Lens', color: 0x9fd8ff, icon: 'key', franchise: FR, blurb: 'A great crystal lens from the Tomb of the Lens. Opens Lens Seals.' });
defineKeyItem({ id: 'sun_cartouche', label: 'Sun Cartouche', color: 0xf2b632, icon: 'key', franchise: FR, blurb: 'A golden name tablet. Cartouche Doors know the name and open.' });

const T = (o) => ({ ...o, franchise: FR, tags: ['dune', 'exploration', ...(o.tags || [])] });
export const QUEST_PARTS = [
  mvGate(T({ id: 'mv_dune_cartouche_door', label: 'Cartouche Door', kind: 'door', need: 'item:sun_cartouche', size: [3, 4], tags: ['door', 'key', 'tomb'],
    description: 'A sandstone slab door with an empty name frame: the Sun Cartouche opens it (change Needs for any other lock)' })),
  mvGate(T({ id: 'mv_dune_lens_seal', label: 'Lens Seal', kind: 'seal', need: 'item:tomb_lens', size: [4, 5], tags: ['seal', 'lens'],
    description: 'A seal of fused glass-sand: the Tomb Lens focuses the light that melts it' })),
  mvGate(T({ id: 'mv_dune_sand_crust', label: 'Sand Crust', kind: 'crack_floor', tags: ['sand', 'pound'],
    description: 'A sun-baked sand crust over a hollow: an Anvil Drop punches through to the tomb below' })),
  mvBreakable(T({ id: 'mv_dune_glyph_rubble', label: 'Glyph Rubble', by: 'any', size: [3, 3, 1.2], look: 'sandstone', face: 'rubble', tags: ['secret', 'rubble'],
    description: 'A heap of fallen glyph blocks sealing a passage: any attack or dash knocks it down. Hides shortcuts and secret rooms' })),
  mvPickup(T({ id: 'mv_dune_sunmirror_shrine', label: 'Sunmirror Shrine', grant: 'ability:sunmirror', tags: ['suit', 'light'], description: 'Grants the Sunmirror Suit: reflect beams, fire a sun lance' })),
  mvPickup(T({ id: 'mv_dune_dunecaller_shrine', label: 'Dunecaller Shrine', grant: 'ability:dunecaller', tags: ['suit', 'sand'], description: 'Grants the Dunecaller Suit: raise sand pillars' })),
  mvPickup(T({ id: 'mv_dune_tomb_lens', look: 'lens', label: 'Tomb Lens', grant: 'item:tomb_lens', tags: ['key item', 'lens'], description: 'Key item: opens Lens Seals' })),
  mvPickup(T({ id: 'mv_dune_sun_cartouche', look: 'cartouche', label: 'Sun Cartouche', grant: 'item:sun_cartouche', tags: ['key item'], description: 'Key item: opens Cartouche Doors' })),
  mvPickup(T({ id: 'mv_dune_golden_ankh', look: 'loop_cross', label: 'Golden Life Loop', grant: 'heart', tags: ['heart'], description: '+1 max heart: a golden loop-cross charm' })),
];

// ------------------------------------------------------------ Mirror Seal (light-opened gate)
class MirrorSeal extends Mech {
  constructor(part, ctx) { super(part, ctx); this.k = 0; this.open = false; this.lit = 0; this.slab = this.object3D.getObjectByName('slab'); this.eye = this.object3D.getObjectByName('eye'); this.questNeed = 'ability:sunmirror'; if (this.eye) this.eye.material = this.eye.material.clone(); }
  beamHit(b, ctx) { markBeam(this, ctx); this.lit = 0.3; return null; }
  step(dt, ctx) {
    const need = Math.max(0.1, num(this.part, 'hold', 1));
    if (this.lit > 0) { this.lit -= dt; this.k = Math.min(need, this.k + dt); } else if (!this.open || !bool(this.part, 'stays', true)) this.k = Math.max(0, this.k - dt * 0.5);
    const was = this.open; this.open = this.k >= need || (this.open && bool(this.part, 'stays', true));
    if (this.open !== was) { this.setColEnabled(0, !this.open); setSig(ctx, str(this.part, 'channel', ''), this.open); this.sfx(this.open ? 'unlock' : 'thud', { pitch: 0.8 }); if (this.open) this.burst('sparkle', this.world(0, 2, 0.4), { count: 18, color: 0xffd65a }); }
    if (this.slab) { const y = this.open ? -3.9 : 0; this.slab.position.y += (y - this.slab.position.y) * Math.min(1, dt * 3); }
    if (this.eye?.material) this.eye.material.emissiveIntensity = 0.1 + (this.k / need) * 1.4;
  }
}
export const mirrorSeal = mech('dune_mirror_seal', 'Mirror Seal', 'EXPLORATION: a stone seal with a sun glyph that opens only to LIGHT: keep a sunbeam on the glyph for a moment (bounce one in with mirrors, or fire a Sunmirror sun lance). Stays open by default; channel on when open',
  [3.2, 4.2, 0.8], { category: 'contraptions', tags: ['dune', 'exploration', 'gate', 'light', 'beam', 'door'], props: { channel: CH0, hold: { type: 'number', label: 'Light needed (s)', default: 1, min: 0.1, max: 6, step: 0.1 }, stays: BOOL('Stays open', true) } },
  (part, kit) => { const F = D(kit); const g = kit.group(); for (const sx of [-1, 1]) { const p = tombBlock(kit, 0.6, 4.2, 0.8, {}); p.position.x = sx * 1.3; g.add(p); } const lin = tombBlock(kit, 3.2, 0.5, 0.9, { band: true }); lin.position.y = 3.9; g.add(lin);
    const slab = kit.group(); slab.name = 'slab'; g.add(slab); const s = F.panel(2, 3.9, 0.5, 'stoneDark', 0.05); slab.add(s); const d = kit.mesh(new THREE.CircleGeometry(0.5, 24), kit.mat(0xffd65a, { emissive: 0xffb020, emissiveIntensity: 0.1 })); d.name = 'eye'; d.position.set(0, 2.2, 0.26); slab.add(d); const gl = glyph(kit, 'sun', 0.9, 'gold'); gl.position.set(0, 1.45, 0.27); slab.add(gl); return g; },
  () => [box(2, 3.9, 0.5), box(0.6, 4.2, 0.8, [-1.3, 0, 0]), box(0.6, 4.2, 0.8, [1.3, 0, 0])], MirrorSeal);
// quest-kit parts read a prop the level leaves out from their OWN def (CONTRACTS3 section 19)
export const EXPLORE = [...QUEST_PARTS.filter(Boolean), mirrorSeal];
