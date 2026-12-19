// fern Wave 4 EXPLORATION (Metroidvania) pieces, on the quest kit (src/parts/kit_quest.js factories; runtime via ctx.kits.quest).
//   Gate style  'fern' (Temple stone: sandstone slab with clay trim and an amber glow; breaks into rubble)
//   Abilities   raptor_hide (wears the Raptor Hide suit: sprint, bark-wall runs, pounce through Thorn Hedges),
//               frond_glider (wears the Frond Glider: glide, ride Spore Drafts), thunder_voice (your roar counts as top rank:
//               Spike Ferns fold, Roar Stones answer, beasts give way)
//   Key items   sun_stone (Sun Gates), bone_key (Bone Locks)
//   Quest parts mv_fern_sun_gate, mv_fern_bone_lock, mv_fern_thorn_hedge, mv_fern_spike_bed (needs Thunder Voice), mv_fern_crack_slab,
//               mv_fern_root_tunnel, mv_fern_vine_curtain (secret wall), shrines and pickups (the three abilities, both keys, Amber Heart)
//   Own part    fern_bark_wall (a giant trunk face: climbable with the Raptor Hide worn or owned; without the quest kit, always)
import * as THREE from 'three';
import { box } from '../../collision/shapes.js';
import { Mech, num, bool } from '../../parts/mech_util.js';
import { defineAbility, defineKeyItem, registerGateStyle, mvGate, mvPickup, mvBreakable } from '../../parts/kit_quest.js';
import { FERN, frond } from './models.js';

const FR = 'fern';
const N = (label, d, min, max, step = 1, tip) => ({ type: 'number', label, default: d, min, max, step, tip });
const B = (label, d, tip) => ({ type: 'bool', label, default: d, tip });

// ------------------------------------------------------------ data registrations (idempotent: the kit keys them by id)
registerGateStyle(FR, { label: 'Temple stone', frame: 0xc8b48a, trim: 0xb8572a, glow: 0xffb02e, stone: 'stone', shape: 'slab', breakFx: 'rubble', sound: 'pound' });
export const RAPTOR = defineAbility({ id: 'raptor_hide', label: 'Raptor Hide', color: 0x9a5a2a, icon: 'suit', kind: 'suit', suit: 'fern_raptor_hide', franchise: FR, gateWord: 'thorn hedges',
  verb: 'Sprint faster, run up Bark Walls, and press {action} to pounce: the pounce tears through Thorn Hedges',
  blurb: 'A striped raptor hide with a feathered hood. You run like a raptor and the pack treats you as one of them.' });
export const GLIDER = defineAbility({ id: 'frond_glider', label: 'Frond Glider', color: 0x5fbf3a, icon: 'glide', kind: 'suit', suit: 'fern_frond_glider', franchise: FR, gateWord: 'spore drafts',
  verb: 'Hold Jump in the air to glide on a giant frond; Spore Drafts carry a glider up. Press {action} to curl into a leaf ball',
  blurb: 'A cloak of giant fern fronds. Glide over gaps and ride warm spore drafts up the canopy.' });
export const VOICE = defineAbility({ id: 'thunder_voice', label: 'Thunder Voice', color: 0xff8a1f, icon: 'star', kind: 'passive', franchise: FR, gateWord: 'spike beds',
  verb: 'Your roars (Roar Horn, Roar Shell, mounts) count as the top of the Pecking Order: Spike Beds fold flat and beasts give way',
  blurb: 'A rumble in your chest that even Grumblejaw respects.' });
defineKeyItem({ id: 'sun_stone', label: 'Sun Stone', color: 0xffc23a, icon: 'key', franchise: FR, blurb: 'A warm amber disc carved with the sun. Opens Sun Gates.' });
defineKeyItem({ id: 'bone_key', label: 'Bone Key', color: 0xf0e8d6, icon: 'key', franchise: FR, blurb: 'A key whittled from a fossil rib. Opens Bone Locks.' });

const T = (o) => ({ ...o, franchise: FR, tags: ['fern', 'jungle', 'exploration', ...(o.tags || [])] });
export const QUEST_PARTS = [
  mvGate(T({ id: 'mv_fern_sun_gate', label: 'Sun Gate', kind: 'door', need: 'item:sun_stone', size: [3, 4], tags: ['door', 'key', 'temple'],
    description: 'A temple slab door with a sun-shaped socket: opens for the Sun Stone (change Needs for any other lock)' })),
  mvGate(T({ id: 'mv_fern_bone_lock', label: 'Bone Lock', kind: 'portcullis', need: 'item:bone_key', size: [3, 3.5], tags: ['portcullis', 'key', 'bone'],
    description: 'A portcullis of lashed fossil ribs: the Bone Key lifts it' })),
  mvGate(T({ id: 'mv_fern_thorn_hedge', label: 'Thorn Hedge', kind: 'barrier', need: 'ability:raptor_hide', size: [4, 3], tags: ['barrier', 'thorns', 'raptor'],
    description: 'A wall of hooked thorns: the Raptor Hide\'s pounce tears through it' })),
  mvGate(T({ id: 'mv_fern_spike_bed', label: 'Spike Bed', kind: 'seal', need: 'ability:thunder_voice', size: [4, 2.5], tags: ['seal', 'roar', 'pecking order'],
    description: 'A bed of spear-ferns that only fold for the loudest roar in the valley (Thunder Voice)' })),
  mvGate(T({ id: 'mv_fern_crack_slab', label: 'Cracked Temple Slab', kind: 'crack_floor', tags: ['floor', 'pound'],
    description: 'A temple floor slab with a web of cracks: an Anvil Drop breaks through to the vault below' })),
  mvGate(T({ id: 'mv_fern_root_tunnel', label: 'Root Tunnel', kind: 'mini_tunnel', tags: ['tunnel', 'roots'],
    description: 'A low gap under tree roots: only a small hero (Pocket Charm) fits through' })),
  mvBreakable(T({ id: 'mv_fern_vine_curtain', label: 'Vine Curtain', by: 'any', size: [3, 3, 0.8], look: 'jungle', face: 'vines', tags: ['secret', 'vines'],
    description: 'A thick curtain of vines hiding a passage: any attack, pounce or dash cuts it down' })),
  mvPickup(T({ id: 'mv_fern_raptor_shrine', label: 'Raptor Hide Shrine', grant: 'ability:raptor_hide', tags: ['suit', 'raptor'], description: 'Grants the Raptor Hide (sprint, bark walls, pounce)' })),
  mvPickup(T({ id: 'mv_fern_glider_shrine', label: 'Frond Glider Shrine', grant: 'ability:frond_glider', tags: ['suit', 'glide'], description: 'Grants the Frond Glider (glide, spore drafts)' })),
  mvPickup(T({ id: 'mv_fern_voice_shrine', label: 'Thunder Voice Shrine', grant: 'ability:thunder_voice', tags: ['roar'], description: 'Grants the Thunder Voice: your roars rank top of the Pecking Order' })),
  mvPickup(T({ id: 'mv_fern_sun_stone', look: 'sunstone', label: 'Sun Stone', grant: 'item:sun_stone', tags: ['key item'], description: 'Key item: opens Sun Gates' })),
  mvPickup(T({ id: 'mv_fern_bone_key', label: 'Bone Key', grant: 'item:bone_key', tags: ['key item'], description: 'Key item: opens Bone Locks' })),
  mvPickup(T({ id: 'mv_fern_amber_heart', look: 'amber', label: 'Amber Heart', grant: 'heart', tags: ['heart'], description: '+1 max heart: a heart-shaped lump of amber, still warm' })),
];

// ------------------------------------------------------------ Bark Wall
// colliders: [0] solid trunk face, [1] climb sensor (net) on while the hero may climb
const wallWH = (part) => [Math.max(1, Math.min(32, num(part, 'width', 4))), Math.max(1, Math.min(48, num(part, 'height', 8)))];
class BarkWall extends Mech {
  constructor(part, ctx) { super(part, ctx); this.marks = this.object3D.getObjectByName('marks'); this.can = null; this.apply(this.allowed()); }
  allowed() {
    const p = this.player, Q = this.ctx.kits?.quest;
    if (!bool(this.part, 'needHide', true)) return true;
    if (p?.suit?.id === 'fern_raptor_hide') return true;
    if (!Q) return !this.ctx.level?.ext?.quest;
    try { return !!Q.has('raptor_hide'); } catch (e) { return false; }
  }
  apply(on) { if (on === this.can) return; this.can = on; this.setColEnabled(1, on); if (this.marks) this.marks.visible = on; }
  step(dt) {
    if ((this._c = (this._c || 0) - dt) > 0) return; this._c = 0.25; const was = this.can; this.apply(this.allowed());
    if (this.can && was === false) { this.sfx('secret', { pitch: 1.3, volume: 0.4 }); this.burst('leaf', this.world(0, 1.5, 0.3), { count: 8 }); }
  }
}
function barkMesh(part, kit) {
  const [W, H] = wallWH(part); const g = kit.group();
  const slab = kit.roundedBox(W, H, 0.8, 0.12, 0x7a5030); slab.position.z = -0.4; g.add(slab);
  // bark ridges (vertical, staggered) and moss pads
  const ridgeM = kit.mat(0x5a3a22); const n = Math.max(3, Math.round(W / 0.5));
  for (let i = 0; i < n; i++) { const x = -W / 2 + (i + 0.5) * (W / n); const h = H * (0.55 + 0.4 * ((i * 0.618) % 1)); const r = kit.box(0.12, h, 0.08, ridgeM); r.position.set(x, (H - h) * ((i * 0.37) % 1), 0.02); g.add(kit.trim(r)); }
  for (let k = 0; k < Math.max(2, Math.round(W * H / 6)); k++) { const m = kit.blob(0.35, FERN.moss, undefined, 1.2, 0.5, 0.25); m.position.set(-W / 2 + 0.4 + ((k * 0.618) % 1) * (W - 0.8), 0.4 + ((k * 0.377) % 1) * (H - 0.8), 0.0); m.castShadow = false; g.add(m); }
  const cap = frond(kit, Math.min(2.4, W * 0.5), FERN.jungle, 6); cap.position.set(0, H, -0.4); g.add(cap);
  // claw marks (only when climbable)
  const marks = kit.group(); marks.name = 'marks'; const mk = kit.mat(0xffb02e, { emissive: kit.col(0xffb02e), emissiveIntensity: 0.6 });
  const cols = Math.max(2, Math.round(W / 1.2)), rows = Math.max(2, Math.round(H / 1.2));
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { if ((r + c) % 2) continue; const x = -W / 2 + (c + 0.5) * (W / cols), y = (r + 0.5) * (H / rows); for (let s = -1; s <= 1; s++) { const d = kit.box(0.05, 0.34, 0.05, mk); d.position.set(x + s * 0.09, y, 0.05); d.rotation.z = 0.25; marks.add(d); } }
  g.add(kit.trim(marks, 2)); return g;
}
export const barkWall = {
  id: 'fern_bark_wall', category: 'contraptions', franchise: FR, label: 'Bark Wall', tier: 1, size: [4, 8, 0.8], scaleMode: 'none',
  tags: ['fern', 'jungle', 'exploration', 'climb', 'vertical', 'tree', 'gate', 'signature'],
  description: 'SIGNATURE: the face of a giant tree trunk. Wearing the Raptor Hide (or owning it as a quest ability) you run and climb up it (amber claw marks light up); otherwise the bark is too sheer. In a level without the quest kit it is always climbable',
  props: { width: N('Width (m)', 4, 1, 32, 0.5), height: N('Height (m)', 8, 1, 48, 0.5), needHide: B('Needs the Raptor Hide', true, 'Off: anyone can climb it') },
  buildMesh: barkMesh,
  colliders: (part) => { const [W, H] = wallWH(part); return [box(W, H, 0.8, [0, 0, -0.4], { plant: true, tags: ['plant', 'bark'] }), { shape: 'box', offset: [0, 0, 0.2], half: [W / 2, 0.4], h: H, climb: 'net', standoff: 0.22, flags: { solid: false, sensor: true, climb: 'net' } }]; },
  create: (part, ctx) => new BarkWall(part, ctx),
};

export const EXPLORE_DEFS = [...QUEST_PARTS, barkWall];
