import { CATEGORIES } from '../../src/core/constants.js';
import { shelfOf } from '../../src/systems/rideGroups.js';
// Fake part defs for the editor harness (real ones come from other streams).
const N = (label, def, min, max, step) => ({ type: 'number', label, default: def, min, max, step });
const defs = [
  { id: 'block', category: 'land', label: 'Block', description: 'A chunky 2x2 dirt block with grass on top.', size: [2, 1, 2], scaleMode: 'xyz',
    buildMesh: (p, k) => { const g = k.group(k.box(2, 0.8, 2, 'dirt')); const t = k.box(2.04, 0.25, 2.04, 'grass'); t.position.y = 0.76; g.add(t); return g; } },
  { id: 'grass_block', category: 'land', label: 'Grass Block', description: 'Big grassy platform.', size: [4, 1, 4], scaleMode: 'xyz', buildMesh: (p, k) => { const g = k.group(k.box(4, 0.75, 4, 'dirt')); const t = k.box(4.05, 0.3, 4.05, 'grass'); t.position.y = 0.72; g.add(t); return g; } },
  { id: 'ramp', category: 'land', label: 'Ramp', description: 'Walk up to reach higher ground.', size: [2, 1, 2], scaleMode: 'xyz', buildMesh: (p, k) => k.wedge(2, 1, 2, 'stone') },
  { id: 'cylinder', category: 'land', label: 'Pillar', description: 'Round pillar.', size: [2, 2, 2], scaleMode: 'radial', buildMesh: (p, k) => k.cyl(1, 1, 2, 'stone') },
  { id: 'tree', category: 'land', label: 'Tree', description: 'A round leafy tree.', size: [2, 4, 2], scaleMode: 'uniform', buildMesh: (p, k) => { const g = k.group(k.cyl(0.25, 0.3, 2, 'wood')); const s = k.sphere(1.1, 'leaf'); s.position.y = 1.6; g.add(s); return g; } },
  { id: 'water', category: 'water', label: 'Water', description: 'Swim in it! Resize to make lakes.', size: [4, 1, 4], scaleMode: 'xyz', buildMesh: (p, k) => k.box(4, 1, 4, 'water', { transparent: true, opacity: 0.6 }) },
  { id: 'start', category: 'items', label: 'Start', description: 'Where the hero begins. Only one!', size: [1, 0.2, 1], max: 1, scaleMode: 'none', buildMesh: (p, k) => { const g = k.group(k.disc(0.6, 0.15, 'teal')); const c = k.cone(0.25, 0.6, 'yellow'); c.position.y = 0.15; g.add(c); return g; } },
  { id: 'coin', category: 'items', label: 'Coin', description: 'Shiny! Collect them all.', size: [1, 1, 1], scaleMode: 'none', buildMesh: (p, k) => { const t = k.cyl(0.35, 0.35, 0.1, 'gold'); t.rotation.x = Math.PI / 2; t.position.y = 0.5; return k.group(t); } },
  { id: 'goal_star', category: 'items', label: 'Goal Star', description: 'Touch it to win the level.', size: [1, 1.5, 1], scaleMode: 'none', buildMesh: (p, k) => k.sphere(0.6, 'yellow') },
  { id: 'item_box', category: 'items', label: 'Item Box', description: 'Bonk it from below for a surprise.', size: [1, 1, 1], scaleMode: 'none', props: { contents: { type: 'parttype', label: 'Contains', default: 'coin', category: 'items' } }, buildMesh: (p, k) => k.box(1, 1, 1, 'orange') },
  { id: 'pu_wings', category: 'powerups', label: 'Wings', description: 'One extra jump in the air.', size: [1, 1, 1], scaleMode: 'none', buildMesh: (p, k) => k.sphere(0.4, 'blue') },
  { id: 'enemy_walker', category: 'enemies', label: 'Wobbler', description: 'Patrols back and forth. Stomp it!', size: [1, 1.2, 1], scaleMode: 'none', props: { speed: N('Speed', 2, 0.5, 6, 0.5), turnAtLedges: { type: 'bool', label: 'Careful', default: true } }, buildMesh: (p, k) => { const g = k.group(k.sphere(0.55, 'red')); const e = k.eyes(); e.position.set(0, 0.75, 0.45); g.add(e); return g; } },
  { id: 'moving_platform', category: 'contraptions', label: 'Moving Platform', description: 'Slides back and forth along a path.', size: [3, 0.5, 3], scaleMode: 'xz',
    props: { offset: { type: 'vec3', label: 'Travel', default: [0, 0, 6] }, speed: N('Speed', 3, 0.5, 10, 0.5), pause: N('Pause', 0.5, 0, 3, 0.1), channel: { type: 'channel', label: 'Channel', default: 'A' }, color: { type: 'color', label: 'Colour', default: 0x9b6bff }, mode: { type: 'select', label: 'Motion', default: 'pingpong', options: ['pingpong', 'loop', 'once'] }, note: { type: 'text', label: 'Note', default: '' } },
    buildMesh: (p, k) => k.box(3, 0.5, 3, p.props?.color ?? 0x9b6bff),
    editorGizmo: (p, k) => { const T = k.THREE; const o = p.props?.offset ?? [0, 0, 6]; const g = new T.Group(); const geo = new T.BufferGeometry().setFromPoints([new T.Vector3(0, 0.3, 0), new T.Vector3(o[0], o[1] + 0.3, o[2])]); g.add(new T.Line(geo, new T.LineBasicMaterial({ color: 0xffffff }))); const gh = k.box(3, 0.5, 3, 0xffffff, { transparent: true, opacity: 0.3 }); gh.position.set(...o); g.add(gh); return g; } },
  { id: 'spring', category: 'contraptions', label: 'Spring Pad', description: 'Bounces you high.', size: [2, 0.5, 2], scaleMode: 'none', props: { power: N('Bounce', 24, 8, 40, 1) }, buildMesh: (p, k) => k.group(k.disc(0.9, 0.5, 'pink')) },
  { id: 'spikes', category: 'obstacles', label: 'Spikes', description: 'Ouch. Do not touch.', size: [2, 0.6, 2], scaleMode: 'xz', buildMesh: (p, k) => { const g = k.group(k.box(2, 0.15, 2, 'metalDark')); for (let i = 0; i < 4; i++) { const c = k.cone(0.3, 0.5, 'metal'); c.position.set((i % 2) - 0.5, 0.15, Math.floor(i / 2) - 0.5); g.add(c); } return g; } },
  { id: 'kart', category: 'vehicles', label: 'Kart', description: 'Zoom around at 16 m/s.', size: [1.6, 1, 2.4], scaleMode: 'none', buildMesh: (p, k) => k.box(1.6, 0.6, 2.4, 'red') },
];
const map = new Map(defs.map((d) => [d.id, d]));
export const fakeRegistry = {
  getDef: (id) => map.get(id), allDefs: () => defs,
  byCategory: () => CATEGORIES.map((c) => ({ ...c, defs: defs.filter((d) => shelfOf(d) === c.id && !d.hidden) })),
};
