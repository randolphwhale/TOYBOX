import { buildTree, SHAPES, LEAVES } from './_foliage.js';
// The six meadow trees. w chose all six, without fruit, as looks of one piece.
const NAME = { tiers: 'Tiers', cloud: 'Cloud', bell: 'Bell', clumps: 'clumps', smooth: 'smooth' };
export default {
  id: 'tree', label: 'Tree', family: 'Scenery', size: [2.4, 4, 2.4], build: buildTree,
  animate(group, t) { const c = group.getObjectByName('crown'); if (c) c.rotation.set(0.012 * Math.sin(t * 1.1 + 1), 0, 0.018 * Math.sin(t * 1.6)); },
  variants: LEAVES.flatMap((leaves) => SHAPES.map((shape) => ({ label: `${NAME[shape]}, ${NAME[leaves]}`, opts: { shape, leaves } }))).concat([{ label: 'Tall (8 m)', opts: { shape: 'bell', height: 8 } }]),
  hitbox: [
    { type: 'cylinder', size: [0.3, 1.9], pos: [0, 0, 0], climb: 'pole', note: 'solid trunk: climb it like a pole' },
    { type: 'sphere', size: [1.15], pos: [0, 2.6, 0], oneWay: true, note: 'jump or climb up through the leaves, stand on top' },
  ],
  notes: 'Six looks of one tree: three shapes, each with hanging leaf clumps or smooth leaves. The trunk can be climbed like a pole, up through the leaves to the top. Height makes the trunk longer without making the tree bigger. Passing through the leaves makes them rustle and drop a few.',
};
