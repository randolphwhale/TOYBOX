// Wave 6 content (W6 stream 'party'): Party Pack. Shown under franchise 'meadow'.
//   party_host   Party Cup pavilion: walk up + Action (or props.autoStart) to play a cup of N rounds drawn from 8 micro-games
//                (Coin Scramble, Hot Bomb, Pin Panic, Tumble Tiles, Target Rush, Treat Feast, Ring Dash, Ball Hoard) against
//                two AI rivals. The arena is the disc of props.radius in front of the pavilion (it faces the arena).
//   party_rival  AI rival (the Match Day team player in a party hat). Optional: the host spawns missing rivals.
//   party_tile   (hidden) crumbling floor tile used by Tumble Tiles.
//   Showcase: export partyShowcase (fenced meadow arena, pavilion, two rivals, bleachers).
import * as THREE from 'three';
import { Entity } from '../../play/Entity.js';
import { box, cyl } from '../../collision/shapes.js';
import { PartyCup, PartyRival, PartyTile, rivalMesh, GAME_IDS, GAMES } from '../../systems/party.js';

const G = {};
const sharedGeo = (k, mk) => { let g = G[k]; if (!g) { g = mk(); g.userData.shared = true; G[k] = g; } return g; };

class PartyHost extends Entity {
  constructor(part, ctx) {
    super(part, ctx); this.isPartyHost = true; this.cup = null; this.t = 0;
    const o = this.object3D; this.refs = { spin: o.getObjectByName('topper'), balloons: o.getObjectByName('balloons'), trophy: o.getObjectByName('trophy') };
  }
  update(dt, ctx = this.ctx) {
    this.t += dt;
    if (!this.cup) { try { this.cup = new PartyCup(this, ctx); } catch (e) { console.error('[party_host]', e); this.cup = false; } }
    const r = this.refs;
    if (r.spin) r.spin.rotation.y += dt * 1.2;
    if (r.balloons) { r.balloons.rotation.z = Math.sin(this.t * 1.3) * 0.05; r.balloons.position.y = Math.sin(this.t * 1.8) * 0.06; }
    if (r.trophy) r.trophy.rotation.y += dt * 0.8;
  }
  dispose() { try { this.cup?.dispose?.(); } catch (e) {} this.cup = null; }
}

function hostMesh(kit) {
  const g = kit.group();
  const base = kit.roundedBox(4.4, 0.3, 3.6, 0.1, 0xf7e9d0); g.add(base);
  const rug = kit.cyl(1.6, 1.6, 0.04, 0xff7ab8, 24); rug.position.set(0, 0.3, -0.2); g.add(rug);
  // poles + striped canopy
  for (const [x, z] of [[-1.9, -1.5], [1.9, -1.5], [-1.9, 1.5], [1.9, 1.5]]) { const p = kit.cyl(0.09, 0.09, 3.2, 0xffffff, 10); p.position.set(x, 0.3, z); g.add(p); const b = kit.cyl(0.12, 0.12, 0.18, 0xff7ab8, 10); b.position.set(x, 0.3, z); g.add(b); }
  const cols = [0xff7ab8, 0xffffff, 0x4d8dff, 0xffffff, 0xffd23f, 0xffffff, 0x52d06a, 0xffffff];
  const canopy = kit.group(); canopy.position.y = 3.45; g.add(canopy);
  cols.forEach((c, i) => { const geo = sharedGeo('ppCan' + i, () => { const q = new THREE.ConeGeometry(3.05, 1.3, 8, 1, false, (i / 8) * Math.PI * 2, Math.PI * 2 / 8); q.translate(0, 0.65, 0); return q; }); const m = new THREE.Mesh(geo, kit.mat(c)); m.castShadow = true; m.rotation.y = Math.PI / 8; canopy.add(m); });
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2 + Math.PI / 16; const f = kit.cone(0.22, 0.32, cols[(i * 2) % 8 === 0 ? 0 : (i % 4) * 2], 3); f.rotation.x = Math.PI; f.position.set(Math.sin(a) * 2.75, -0.02, Math.cos(a) * 2.75); canopy.add(f); }
  const topper = kit.group(); topper.name = 'topper'; topper.position.y = 1.3; canopy.add(topper);
  const star = kit.star(0.36, 0.14, 0xffd23f); star.position.y = 0.05; topper.add(star);
  // prize counter (front, toward the arena = +z)
  const counter = kit.roundedBox(3.0, 1.1, 0.8, 0.12, 0x4d8dff); counter.position.set(0, 0.3, 1.1); g.add(counter);
  const top = kit.roundedBox(3.2, 0.12, 1.0, 0.05, 0xffffff); top.position.set(0, 1.4, 1.1); g.add(top);
  const dots = [0xff7ab8, 0xffd23f, 0x52d06a, 0xff9a3c, 0x9b6bff];
  for (let i = 0; i < 5; i++) { const d = kit.sphere(0.12, dots[i]); d.position.set(-1.1 + i * 0.55, 0.65, 1.52); d.scale.z = 0.4; g.add(d); }
  const trophy = kit.group(); trophy.name = 'trophy'; trophy.position.set(0, 1.52, 1.1); g.add(trophy);
  const tb = kit.roundedBox(0.4, 0.16, 0.4, 0.04, 0x6b3a1e); trophy.add(tb);
  const stem = kit.cyl(0.05, 0.08, 0.25, 0xffd23f, 10); stem.position.y = 0.16; trophy.add(stem);
  const cup = kit.cyl(0.26, 0.12, 0.38, 0xffd23f, 16, { emissive: 0x553300 }); cup.position.y = 0.4; trophy.add(cup);
  for (const s of [-1, 1]) { const h = kit.mesh(new THREE.TorusGeometry(0.11, 0.03, 6, 12, Math.PI), 0xffd23f); h.rotation.z = s * Math.PI / 2; h.position.set(s * 0.27, 0.62, 0); trophy.add(h); }
  // host: a cheerful round MC with a mic behind the counter
  const mc = kit.group(); mc.position.set(0, 0.3, 0.1); g.add(mc);
  const bod = kit.capsule(0.38, 0.5, 0xff7ab8); mc.add(bod);
  const head = kit.sphere(0.34, 0xffd2a6); head.position.y = 1.2; mc.add(head);
  const eyes = kit.eyes(0.08, 0.13); eyes.position.set(0, 1.58, 0.29); mc.add(eyes);
  const hat = kit.cyl(0.26, 0.26, 0.36, 0x1f2a55, 14); hat.position.y = 1.78; mc.add(hat); const brim = kit.cyl(0.4, 0.4, 0.04, 0x1f2a55, 16); brim.position.y = 1.76; mc.add(brim); const hb = kit.cyl(0.27, 0.27, 0.08, 0xffd23f, 14); hb.position.y = 1.82; mc.add(hb);
  const mic = kit.cyl(0.03, 0.03, 0.3, 0x333a4a, 8); mic.position.set(0.32, 1.0, 0.3); mic.rotation.x = 0.4; mc.add(mic); const mh = kit.sphere(0.07, 0x8a8f99); mh.position.set(0.32, 1.25, 0.42); mc.add(mh);
  // balloon bunches
  const bl = kit.group(); bl.name = 'balloons'; g.add(bl);
  const bc = [0xff4d4d, 0x4d8dff, 0xffd23f, 0x52d06a, 0x9b6bff, 0xff7ab8];
  for (const [x, z, k] of [[-2.05, 1.65, 0], [2.05, 1.65, 3]]) for (let i = 0; i < 3; i++) {
    const b = kit.blob(0.32, bc[(k + i) % 6], undefined, 1, 1.2, 1); b.position.set(x + (i - 1) * 0.35, 3.9 + (i % 2) * 0.35, z + 0.1); bl.add(b);
    const s = kit.cyl(0.01, 0.01, 0.9, 0xffffff, 4); s.position.set(x + (i - 1) * 0.12, 3.1, z + 0.05); s.rotation.z = (i - 1) * -0.35; bl.add(s);
  }
  return g;
}

const host = {
  id: 'party_host', category: 'sports', label: 'Party Cup Host', tier: 1,
  tags: ['party', 'minigame', 'micro-game', 'cup', 'tournament', 'host', 'rivals', 'game show', 'coins', 'bomb', 'pins', 'targets', 'rings', 'treats', 'balls'],
  description: 'Party Cup pavilion: walk up and press Action to play rounds of micro-games against two AI rivals. The arena is the circle in front of it (faces the arena). Rival stars decide the podium.',
  size: [4.4, 4.8, 3.6], scaleMode: 'none',
  props: {
    rounds: { type: 'number', label: 'Rounds', default: 5, min: 1, max: 8, step: 1 },
    roundTime: { type: 'number', label: 'Seconds per round', default: 45, min: 15, max: 120, step: 5 },
    difficulty: { type: 'number', label: 'Rival skill', default: 3, min: 1, max: 5, step: 1 },
    radius: { type: 'number', label: 'Arena radius', default: 11, min: 7, max: 20, step: 1 },
    games: { type: 'text', label: 'Games (all or ' + GAME_IDS.join(',') + ')', default: 'all' },
    autoStart: { type: 'bool', label: 'Start automatically', default: false },
    winLevel: { type: 'bool', label: 'Winning the cup wins the level', default: true },
  },
  palette: [
    { key: 'tent', label: 'Tent', design: '#ff7ab8', shades: ['#ff4d4d'] },
    { key: 'counter', label: 'Counter', design: '#4d8dff', shades: ['#9b6bff'] },
    { key: 'gold', label: 'Gold', design: '#ffd23f', shades: ['#ff9a3c'] },
    { key: 'green', label: 'Third stripe', design: '#52d06a', shades: [] },
    { key: 'base', label: 'Base', design: '#f7e9d0', shades: ['#ffffff'] },
    { key: 'hat', label: 'Hat', design: '#1f2a55', shades: ['#333a4a', '#111122'] },
  ],
  paletteKeeps: ['#ffd2a6'], // the host's face
  buildMesh: (part, kit) => hostMesh(kit),
  // base, counter, podium, the four canopy poles and the cone canopy itself (you can land on the tent roof)
  colliders: () => [box(4.4, 0.3, 3.6), box(3.0, 1.22, 0.8, [0, 0.3, 1.1]), box(0.9, 1.9, 0.9, [0, 0.3, 0.1]),
    ...[[-1.9, -1.5], [1.9, -1.5], [-1.9, 1.5], [1.9, 1.5]].map(([x, z]) => box(0.24, 3.2, 0.24, [x, 0.3, z])),
    { ...cyl(3.05, 1.3, [0, 3.45, 0]), top: (u, v) => Math.max(0.03, 1 - Math.hypot(u, v)) }],
  create: (part, ctx) => new PartyHost(part, ctx),
};

const rival = {
  id: 'party_rival', category: 'sports', label: 'Party Rival', tier: 1,
  tags: ['party', 'rival', 'ai', 'opponent', 'minigame', 'player'],
  description: 'AI rival for a Party Cup Host (the Match Day player in a party hat). Slot 1 = Pip Rally (blue), slot 2 = Marmalade Max (orange). The host spawns any missing rival.',
  size: [0.9, 2.2, 0.9], scaleMode: 'none',
  props: {
    slot: { type: 'select', label: 'Slot', options: ['1', '2'], default: '1' },
    skill: { type: 'number', label: 'Skill', default: 3, min: 1, max: 5, step: 1 },
    name: { type: 'text', label: 'Name (blank = default)', default: '' },
  },
  buildMesh: (part, kit) => rivalMesh(kit, +part.props?.slot === 2 ? 2 : 1),
  create: (part, ctx) => new PartyRival(part, ctx),
};

const TILE_COL = [0x2ec4b6, 0x24a89c], TILE_LIP = [0xe9fffb, 0x7fe8dc];
const tile = {
  id: 'party_tile', category: 'sports', label: 'Tumble Tile', hidden: true, size: [1.9, 0.5, 1.9], scaleMode: 'none', props: { tint: { type: 'number', default: 0 } },
  buildMesh: (part, kit) => {
    const geo = sharedGeo('ppTile', () => { const g = new THREE.BoxGeometry(1.84, 0.5, 1.84); g.translate(0, 0.25, 0); return g; });
    const m = new THREE.Mesh(geo, kit.mat(TILE_COL[(+part.props?.tint || 0) % 2])); m.name = 'tile'; m.castShadow = true; m.receiveShadow = true;
    const g = new THREE.Group(); g.add(m);
    const lip = new THREE.Mesh(sharedGeo('ppTileLip', () => { const q = new THREE.BoxGeometry(1.5, 0.04, 1.5); q.translate(0, 0.51, 0); return q; }), kit.mat(TILE_LIP[(+part.props?.tint || 0) % 2])); m.add(lip);
    return g;
  },
  colliders: () => [box(1.84, 0.5, 1.84)],
  create: (part, ctx) => new PartyTile(part, ctx),
};

// ------------------------------------------------------------------ showcase
function buildPartyShowcase() {
  const P = []; let n = 0;
  const add = (type, pos, o = {}) => P.push({ id: 'pp' + ++n, type, pos, rot: 0, yaw: o.yaw || 0, scale: o.scale || [1, 1, 1], props: o.props || {} });
  const Y = 1, R = 11, CZ = -2.5; // ground top, arena radius, arena centre z (host at z = -16 faces +z)
  add('ground_slab', [0, 0, -4], { scale: [4.6, 1, 4.6] });
  add('party_host', [0, Y, -16], { props: { rounds: 5, roundTime: 45, difficulty: 3, radius: R, games: 'all', autoStart: false, winLevel: true } });
  add('start', [0, Y, -10.5], { yaw: 180 });
  add('party_rival', [-2.5, Y, -12], { yaw: 160, props: { slot: '1', skill: 3 } });
  add('party_rival', [2.5, Y, -12], { yaw: -160, props: { slot: '2', skill: 3 } });
  // fence ring (gap toward the pavilion)
  const FR = R + 1.6, segs = 40;
  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * Math.PI * 2; if (Math.abs(Math.atan2(Math.sin(a - Math.PI), Math.cos(a - Math.PI))) < 0.32) continue;
    add('fence', [Math.sin(a) * FR, Y, CZ + Math.cos(a) * FR], { yaw: (a * 180) / Math.PI });
  }
  // bleachers, trees, flowers, lamps
  for (const [x, z, yaw] of [[-17.5, 0, 90], [17.5, 0, -90], [-12, 13, 140], [12, 13, -140]]) add('champ_bleachers', [x, Y, z], { yaw });
  for (const [x, z, v] of [[-16, -16, ''], [16, -16, 'pine'], [-19, 10, 'pine'], [19, 10, ''], [-8, -19, ''], [8, -19, 'pine'], [0, 15.5, '']]) add('tree', [x, Y, z], v ? { props: { variant: v } } : {});
  for (const [x, z] of [[-5, -15], [5, -15], [-14, -9], [14, -9], [-6, 13], [6, 13]]) add('flowers', [x, Y, z]);
  for (const [x, z] of [[-10, -13], [10, -13], [-13, 8], [13, 8]]) add('lamp_post', [x, Y, z]);
  for (const [x, z] of [[-4, -18], [4, -18]]) add('bush', [x, Y, z]);
  return { version: 1, name: 'Party Pack: The Party Cup', settings: { sky: 'day', killY: -20, timeLimit: 0, gravity: 1,
    // R3-A: the host's cup win calls game.win(), which reports reach_goal, so this ticks exactly when the cup is won
    objectives: [{ type: 'reach_goal', label: 'Walk up to the Party Host and win the Party Cup' }], objectiveMode: 'all' }, parts: P };


}
let _show = null;
export const partyShowcase = () => (_show ||= buildPartyShowcase());
export const PARTY_GAMES = GAMES.map((g) => ({ id: g.id, label: g.label }));

export default [host, rival, tile];
