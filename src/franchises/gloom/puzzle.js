// gloom Wave 4 puzzle-kit skins (puzzleBase: the puzzle kit plays them by its piece's rules inside a pz_room; look is gloom's).
//   Moon Mirror (rotating mirror: turns the moonbeam 90 degrees), Moon Dial (beam receiver: glows and powers its channel when the
//   moonbeam lands on it), Marble Bust (push block on squeaky castors), Moon Lens (the beam emitter: a moonlit lens in a brass stand).
// The kit is reached only through ctx.kits.puzzle (no static import of src/kits/**).
import { GL, gk, emis, moon } from './models.js';

const at = (o, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { o.position.set(x, y, z); o.rotation.set(rx, ry, rz); return o; };
const SEL = (label, options, d, tip) => ({ type: 'select', label, options, default: d, tip });
const CH = (d = 'A') => ({ type: 'select', label: 'Channel', options: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'], default: d });
const pzCreate = (part, ctx) => { const k = ctx?.kits?.puzzle; return k?.create ? k.create(part, ctx) : undefined; };
const PZ = (o) => ({ category: 'logic', scaleMode: 'none', tier: 1, franchise: 'gloom', kit: 'puzzle', puzzle: true, w4: true, accepts: [], emits: [], create: pzCreate, props: {}, ...o,
  tags: ['gloom', 'spooky', 'puzzle', 'grid', 'moonbeam', ...(o.tags || [])] });

export const PUZZLE_SKINS = [
  PZ({ id: 'gloom_pz_moon_mirror', label: 'Moon Mirror', puzzleBase: 'pz_mirror', size: [1.9, 2.2, 1.9], tags: ['mirror', 'beam', 'light'],
    description: 'A tall silver hand-mirror on a turning stand: turns the moonbeam 90 degrees like a Mirror in a Puzzle Room. Press {action} beside it to turn it',
    props: { angle: SEL('Angle', [45, 135], 45, 'Which diagonal the glass faces') },
    buildMesh: (part, kit) => { const F = gk(kit); const g = kit.group(); g.add(kit.cyl(0.55, 0.7, 0.3, F.m(GL.iron), 8)); g.add(at(kit.cyl(0.06, 0.06, 0.7, F.m(GL.gold), 6), 0, 0.3));
      const pane = kit.group(); pane.position.y = 1.3; pane.rotation.y = ((+part?.props?.angle || 45) * Math.PI) / 180; g.add(pane);
      const glass = kit.roundedBox(1.0, 1.3, 0.08, 0.3, F.m(0xdfe4ff, { metalness: 0.9, roughness: 0.05, emissive: 0x3a3a6a, emissiveIntensity: 0.5 })); glass.position.y = -0.65; pane.add(glass);
      const rim = kit.torus(0.62, 0.05, F.m(GL.gold)); rim.scale.set(0.85, 1.1, 1); rim.position.y = -0.75; pane.add(rim);
      g.userData.refs = { pane }; return g; } }),
  PZ({ id: 'gloom_pz_moon_dial', label: 'Moon Dial', puzzleBase: 'pz_receiver', size: [1.9, 1.8, 1.9], tags: ['receiver', 'beam', 'light'],
    description: 'A stone sundial for the moon: its crystal moon glows when a moonbeam lands on it and powers its channel (a beam Receiver in a Puzzle Room)',
    props: { channel: CH('A') },
    buildMesh: (part, kit) => { const F = gk(kit); const g = kit.group(); g.add(kit.cyl(0.6, 0.75, 0.9, F.m(GL.stone), 8)); g.add(at(kit.cyl(0.7, 0.7, 0.1, F.m(GL.iron), 16), 0, 0.9));
      const orb = kit.sphere(0.36, F.m(GL.lilac, { emissive: GL.lilac, emissiveIntensity: 0.12 })); orb.position.y = 1.35; g.add(orb);
      const m = moon(kit, F, 0.18); m.position.set(0, 1.4, -0.3); g.add(m); g.userData.refs = { orb }; return g; } }),
  PZ({ id: 'gloom_pz_marble_bust', label: 'Marble Bust (push)', puzzleBase: 'pz_block', size: [1.9, 2.1, 1.9], tags: ['push', 'block', 'statue', 'bust'],
    description: 'A marble ancestor bust on squeaky castors: pushes and pulls one cell at a time like a Push Block inside a Puzzle Room. Park it on the plates or in a beam',
    buildMesh: (part, kit) => { const F = gk(kit); const g = kit.group(); g.add(F.panel(1.85, 0.9, 1.85, GL.woodDark, 0.06)); g.add(at(kit.cyl(0.35, 0.45, 0.4, F.m(GL.bone), 10), 0, 0.9));
      g.add(at(kit.blob(0.42, F.m(GL.bone), undefined, 1.2, 0.7, 0.8), 0, 1.3)); g.add(at(kit.sphere(0.3, F.m(GL.bone)), 0, 1.75)); for (const sx of [-1, 1]) g.add(at(kit.sphere(0.04, F.m(GL.deep)), sx * 0.1, 1.82, 0.26)); return g; } }),
  PZ({ id: 'gloom_pz_moon_lens', label: 'Moon Lens', puzzleBase: 'pz_emitter', size: [1.9, 1.8, 1.9], tags: ['emitter', 'beam', 'light', 'moon'],
    description: 'A brass telescope lens that gathers the moon into a beam: shoots a moonbeam straight ahead (a beam Emitter in a Puzzle Room)',
    props: { color: SEL('Beam', ['white', 'red', 'blue'], 'white', 'Beam colour') },
    buildMesh: (part, kit) => { const F = gk(kit); const g = kit.group(); g.add(kit.cyl(0.5, 0.65, 0.5, F.m(GL.iron), 8)); const tube = kit.cyl(0.3, 0.4, 1.2, F.m(GL.gold), 12); at(tube, 0, 1.1, -0.6, Math.PI / 2); g.add(tube);
      const lens = kit.sphere(0.3, emis(F, GL.lilac, 1.2)); lens.scale.z = 0.3; lens.position.set(0, 1.1, 0.62); g.add(lens); return g; } }),
];
