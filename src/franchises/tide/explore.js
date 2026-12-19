// tide Wave 4B EXPLORATION (Metroidvania) pieces on the quest kit (src/parts/kit_quest.js factories; runtime via ctx.kits.quest).
//   Gate style  'tide' (Brinebeard brass-and-coral: teal frame, brass trim, bursts into bubbles)
//   Abilities   pearl_diver (Pearl Diver suit: endless air, Depth Hatches, Breath Gates), gullwing (Gullwing suit: three flaps + glide)
//               (+ the shared 'swim' Tidefins for undertows)
//   Key items   brass_compass (Fog Seals), pearl_key (Pearl Doors), captains_ticket (Harbour Gate)
//   Quest parts mv_tide_pearl_door, mv_tide_fog_seal, mv_tide_harbour_gate (needs 3 tickets: shards), mv_tide_undertow, mv_tide_reef_crack,
//               mv_tide_kelp_curtain (secret wall), mv_tide_gull_gap (Gullwing gate across a high gap), shrines / pickups (Captain's
//               Tickets are quest shards of area 'bay')
//   Own parts   tide_low_tide_gate: a gate that is open only at LOW (or high) tide (reads the water at its sill): the backtracking
//               twist of the bay is that the tide, not a key, opens the way
import * as THREE from 'three';
import { box, sensorCyl } from '../../collision/shapes.js';
import { Mech, num, str } from '../../parts/mech_util.js';
import { defineAbility, defineKeyItem, registerGateStyle, mvGate, mvPickup, mvBreakable } from '../../parts/kit_quest.js';
import { T, C, ball } from './models.js';

const FR = 'tide';
const N = (label, d, min, max, step = 1, tip) => ({ type: 'number', label, default: d, min, max, step, tip });
const CH0 = { type: 'channel', label: 'Channel (empty = none)', default: '' };
const glow = (kit, c, k = 0.8) => kit.mat(c, { emissive: c, emissiveIntensity: k });
const _v = new THREE.Vector3();

// ------------------------------------------------------------ data registrations (idempotent: the kit keys them by id)
registerGateStyle(FR, { label: 'Brinebeard brass', frame: 0x1fa6a8, trim: 0xc9a43a, glow: 0x7ff5e8, stone: 'coral', shape: 'round', breakFx: 'bubbles', sound: 'clank' });
export const DIVER_AB = defineAbility({ id: 'pearl_diver', label: 'Pearl Diver Suit', color: 0xc9a43a, icon: 'suit', kind: 'suit', suit: 'pearl_diver', franchise: FR, gateWord: 'depth hatches and breath gates',
  verb: 'Under water your air never runs out; press {action} to bubble-jet. Depth Hatches crank open and Breath Gates let you through',
  blurb: 'A brass-helmeted diving suit with a lamp. The deep is yours.' });
export const GULL_AB = defineAbility({ id: 'gullwing', label: 'Gullwing Cape', color: 0xf4f7fa, icon: 'suit', kind: 'suit', suit: 'gullwing', franchise: FR, gateWord: 'gull gaps',
  verb: 'Press {jump} in the air to flap (three times), hold it to soar; {action} in the air to dive-bomb',
  blurb: 'A cape of gull feathers. Three flaps and a long glide carry you mast to mast.' });
defineKeyItem({ id: 'brass_compass', label: 'Brass Compass', color: 0xc9a43a, icon: 'map', franchise: FR, blurb: 'Its needle cuts through any fog. Opens Fog Seals.' });
defineKeyItem({ id: 'pearl_key', label: 'Pearl Key', color: 0xf6f0ff, icon: 'key', franchise: FR, blurb: 'A key carved from one great pearl. Opens Pearl Doors.' });

const Tg = (o) => ({ ...o, franchise: FR, style: o.style || FR, tags: ['tide', 'exploration', ...(o.tags || [])] });
export const QUEST_PARTS = [
  mvGate(Tg({ id: 'mv_tide_pearl_door', label: 'Pearl Door', kind: 'door', need: 'item:pearl_key', size: [3, 4], tags: ['door', 'key', 'pearl'],
    description: 'A round brass door set with a pearl lock: opens for the Pearl Key (change Needs for any other lock)' })),
  mvGate(Tg({ id: 'mv_tide_fog_seal', label: 'Fog Seal', kind: 'seal', need: 'item:brass_compass', size: [4, 5], tags: ['seal', 'fog'],
    description: 'A wall of sea fog that turns you round and round: the Brass Compass leads you through' })),
  mvGate(Tg({ id: 'mv_tide_harbour_gate', label: 'Harbour Gate', kind: 'portcullis', need: 'shards:bay:3', size: [5, 5], tags: ['gate', 'tickets', 'collect'],
    description: 'The harbour master\'s gate: opens once you hold three Captain\'s Tickets (shards of area "bay")' })),
  mvGate(Tg({ id: 'mv_tide_gull_gap', label: 'Gull Gap Gate', kind: 'barrier', need: 'ability:gullwing', size: [4, 4], tags: ['gull', 'glide', 'suit'],
    description: 'A rope barrier strung with gull feathers across a high, wide gap: only a hero with the Gullwing Cape is let through' })),
  mvGate(Tg({ id: 'mv_tide_undertow', label: 'Riptide Undertow', kind: 'undertow', tags: ['water', 'swim', 'current'],
    description: 'A deep, churning channel that drags ordinary swimmers back: Tidefins (or the Pearl Diver Suit, in Also needs) swim it' })),
  mvGate(Tg({ id: 'mv_tide_reef_crack', label: 'Cracked Reef', kind: 'crack_floor', tags: ['reef', 'pound'],
    description: 'Brittle reef rock with a spider-web crack: an Anvil Drop (or the Gullwing dive-bomb) breaks through to the cave below' })),
  mvBreakable(Tg({ id: 'mv_tide_kelp_curtain', label: 'Kelp Curtain', by: 'any', size: [3, 3, 1], look: 'moss', face: 'kelp', tags: ['secret', 'kelp'],
    description: 'A thick curtain of kelp hiding a passage: any attack cuts it down. Hides shortcuts and secret grottoes' })),
  mvPickup(Tg({ id: 'mv_tide_diver_shrine', label: 'Pearl Diver Shrine', grant: 'ability:pearl_diver', tags: ['suit', 'dive'], description: 'Grants the Pearl Diver Suit: endless air, Depth Hatches, Breath Gates' })),
  mvPickup(Tg({ id: 'mv_tide_gull_shrine', label: 'Gullwing Shrine', grant: 'ability:gullwing', tags: ['suit', 'glide'], description: 'Grants the Gullwing Cape: three flaps, a long glide, a dive-bomb' })),
  mvPickup(Tg({ id: 'mv_tide_tidefins', label: 'Tidefins Shrine', grant: 'ability:swim', tags: ['swim'], description: 'Grants Tidefins: swim undertows and dash under water' })),
  mvPickup(Tg({ id: 'mv_tide_compass', look: 'compass', label: 'Brass Compass', grant: 'item:brass_compass', tags: ['key item'], description: 'Key item: opens Fog Seals' })),
  mvPickup(Tg({ id: 'mv_tide_pearl_key', label: 'Pearl Key', grant: 'item:pearl_key', tags: ['key item'], description: 'Key item: opens Pearl Doors' })),
  mvPickup(Tg({ id: 'mv_tide_ticket', look: 'ticket', label: 'Captain\'s Ticket', grant: 'shard:bay', tags: ['collectible', 'ticket'], description: 'A Captain\'s Ticket: three open the Harbour Gate (quest shard of area "bay")' })),
  mvPickup(Tg({ id: 'mv_tide_clam_heart', look: 'clam', label: 'Heart Clam', grant: 'heart', tags: ['heart'], description: '+1 max heart: a giant clam with a rosy pearl' })),
];

// ------------------------------------------------------------ Low-Tide Gate: open only while the water at its sill is low
const postWH = (part) => [Math.max(1, Math.min(16, num(part, 'width', 4))), Math.max(1, Math.min(16, num(part, 'height', 4)))];
class LowTideGate extends Mech {
  constructor(part, ctx) { super(part, ctx); this.bars = this.object3D.getObjectByName('bars'); this.open = 0; this.isOpen = null; this.mode = str(part, 'opensAt', 'low', ['low', 'high']); this.mark = Math.max(0, num(part, 'mark', 1)); }
  waterOver() { try { const s = this.ctx.water?.sample?.(_v.set(this.pos.x, this.pos.y + 0.2, this.pos.z), null, { above: 40, below: 2 }); return s?.inWater ? s.surfaceY - this.pos.y : 0; } catch (e) { return 0; } }
  step(dt) {
    const w = this.waterOver(); const want = this.mode === 'low' ? w < this.mark : w >= this.mark;
    if (want !== this.isOpen) { const first = this.isOpen === null; this.isOpen = want; if (!first) this.sfx(want ? 'door' : 'clang', { pitch: 0.8 }); try { const ch = str(this.part, 'channel', ''); if (ch) this.ctx.signals?.set(ch, want); } catch (e) {} }
    this.open += ((this.isOpen ? 1 : 0) - this.open) * Math.min(1, dt * 2.5); const [, H] = postWH(this.part); if (this.bars) this.bars.position.y = this.open * (H - 0.3);
    // Track the raised grille throughout its travel, including above the lintel.
    this.colliderDescs[0].offset[1] = this.open * (H - 0.3);
  }
}
const lowTideGate = {
  id: 'tide_low_tide_gate', category: 'contraptions', franchise: FR, label: 'Low-Tide Gate', tier: 1, size: [4, 4.6, 0.8], scaleMode: 'none',
  tags: ['tide', 'exploration', 'gate', 'door', 'tide clock', 'signature', 'backtracking'],
  description: 'An iron sea-gate in a stone arch whose bars lift only while the water at its sill is shallower than Mark (Opens at Low) or deeper (Opens at High). Change the tide with a Moon Dial or Tide Riser, then come back: the tide is the key. Channel on while open',
  props: { opensAt: { type: 'select', label: 'Opens at', options: ['low', 'high'], default: 'low' }, mark: N('Tide mark (m)', 1, 0, 30, 0.25, 'Water depth over the sill that flips it'), width: N('Width (m)', 4, 1, 16, 0.5), height: N('Height (m)', 4, 1, 16, 0.5), channel: CH0 },
  buildMesh: (part, kit) => {
    const [W, H] = postWH(part); const g = kit.group(); const F = T(kit); const st = kit.soilInfo('stone')?.side || C.rock;
    for (const sx of [-1, 1]) { const p = kit.tiledBox(0.7, H + 0.6, 0.9, st, {}); p.position.x = sx * (W / 2 + 0.35); g.add(p); }
    const top = kit.tiledBox(W + 1.4, 0.6, 0.9, st, {}); top.position.y = H; g.add(top);
    for (let i = 0; i < 5; i++) { const m = kit.box(0.4, 0.06, 0.94, i < 2 ? 0x2a7f9e : i < 4 ? 0x8fdcff : 0xffffff); m.position.set(W / 2 + 0.35, 0.4 + i * 0.5, 0); g.add(m); } // tide marks
    const bars = kit.group(); bars.name = 'bars'; g.add(bars);
    const n = Math.max(3, Math.round(W / 0.5)); for (let i = 0; i < n; i++) { const b = kit.cyl(0.06, 0.06, H, C.iron, 6); b.position.set(-W / 2 + (i + 0.5) * (W / n), 0, 0); bars.add(b); }
    for (const y of [0.3, H * 0.5, H - 0.3]) { const r = kit.box(W, 0.12, 0.12, C.ironDark); r.position.y = y; bars.add(r); }
    const shell = ball(kit, 0.22, F.m('brass')); shell.position.set(0, H + 0.62, 0.35); g.add(shell);
    return g;
  },
  colliders: (part) => { const [W, H] = postWH(part); return [box(W, H, 0.12, [0, 0, 0]), box(0.7, H + 0.6, 0.9, [-(W / 2 + 0.35), 0, 0]), box(0.7, H + 0.6, 0.9, [W / 2 + 0.35, 0, 0]), box(W + 1.4, 0.6, 0.9, [0, H, 0])]; },
  create: (part, ctx) => new LowTideGate(part, ctx),
};

export const EXPLORE = [...QUEST_PARTS, lowTideGate];
