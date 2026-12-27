// The combinations sheet.mjs draws and terrainLooks.test.mjs checks.
let n = 0;
const block = (w, h, d, props = {}, pos = [0, 0, 0]) => ({ id: 'b' + n++, type: 'terrain_block', pos, yaw: 0, rot: 0, scale: [w / 8, h, d / 8], props });
const round = (type, k, props = {}) => ({ id: 'r' + n++, type, pos: [0, 0, 0], yaw: 0, rot: 0, scale: [].concat(k).length === 3 ? k : [k, k, k], props });
export const LOOKS = [['Stepped', 'v2'], ['Strata', 'v1']], ALL = ['top', 'bottom', 'front', 'back', 'right', 'left'];
export const COVERAGE = [['no grass', []], ['top only', ['top']], ['all six', ALL], ['all but the bottom', ALL.filter((f) => f !== 'bottom')], ['top and front', ['top', 'front']], ['front only', ['front']], ['bottom only', ['bottom']], ['top and bottom', ['top', 'bottom']], ['four sides, bare top', ALL.slice(2)]];
export const SHAPES = [['small', (p) => [block(1, 1, 1, p)]], ['flat', (p) => [block(8, 0.5, 8, p)]], ['tall', (p) => [block(3, 12, 3, p)]], ['large', (p) => [block(28, 6, 28, p)]],
  ['joined steps', (p) => [block(5, 2, 5, p), block(4, 4, 5, p, [4.5, 0, 0]), block(4, 1, 4, p, [0, 0, 4.5])]], ['joined window', (p) => [block(10, 2, 4, p), block(3, 3, 4, p, [-3, 2, 0]), block(3, 3, 4, p, [3, 2, 0]), block(10, 2, 4, p, [0, 5, 0])]]];
export const COLOURS = [['pink and grey', { grass: '#f07ab0', earth: '#8d8f9c' }], ['snow and slate', { grass: '#f2f6fb', earth: '#5b6b86' }], ['sand and red rock', { grass: '#e8c46a', earth: '#b4532f' }], ['violet and black', { grass: '#7a4fd0', earth: '#2c2a33' }]];
const cells = (list) => list.map(([label, parts]) => ({ label, parts }));
export const SHEETS = {
  coverage: { title: 'Every coverage', cells: cells(COVERAGE.flatMap(([c, grass]) => LOOKS.map(([l, sides]) => [`${l}, ${c}`, [block(6, 3, 5, { sides, grass })]]))) },
  sizes: { title: 'Every size and joined shapes, bare and with grass', cells: cells([COVERAGE[0], COVERAGE[1], COVERAGE[4]].flatMap(([c, grass]) => SHAPES.flatMap(([s, make]) => LOOKS.map(([l, sides]) => [`${l}, ${s}, ${c}`, make({ sides, grass })])))) },
  colours: { title: 'Other colours', cells: cells(COLOURS.flatMap(([k, palette]) => [COVERAGE[0], COVERAGE[1]].flatMap(([c, grass]) => LOOKS.map(([l, sides]) => [`${l}, ${k}, ${c}`, [block(6, 3, 5, { sides, grass, $look: { palette } })]])))) },
  round: { title: 'Round land', cells: cells([...['covered', 'stepped', 'strata'].flatMap((sides) => [['small', 0.4], ['normal', 1], ['big', 3], ['flat', [2, 0.6, 2]]].map(([s, k]) => [`Cone Hill, ${sides}, ${s}`, [round('land_cone', k, { sides })]])), ...['stepped', 'strata'].map((sides) => [`Cone Hill as a planet, ${sides}`, [round('land_cone', 3, { sides, planet: true })]]),
    ['Donut, grass', [round('land_donut', 1, { coat: 'grass' })]], ...LOOKS.flatMap(([l, sides]) => [COVERAGE[0], COVERAGE[1]].map(([c, grass]) => [`Terrain Block as a planet, ${l}, ${c}`, [{ ...block(12, 10, 12, { sides, grass, planet: true }) }]]))]) },
  pipe: { title: 'Pipe', cells: cells([['closed', {}], ['a little open', { opening: 30 }], ['arch', { opening: 100 }], ['half-pipe', { opening: 100, openTo: 'up', grassOn: 'inside' }], ['to the left, both', { opening: 70, openTo: 'left', grassOn: 'both' }], ['square', { corners: 0 }], ['flat arch, thick', { opening: 100, corners: 40, thickness: 4 }]].flatMap(([l, props]) => [
    ...['stepped', 'strata', 'covered'].map((sides) => [`${l}, ${sides}`, [round('land_pipe', 1, { ...props, sides })]]), [`${l}, wide and thin`, [round('land_pipe', [2.5, 0.8, 0.6], { ...props, thickness: 0.6 })]], [`${l}, planet`, [round('land_pipe', 1, { ...props, planet: true })]]])) },
  bent: { title: 'Bent land', cells: cells([['Arch', 'land_arch'], ['Tunnel', 'land_tunnel'], ['Half-pipe', 'land_half_pipe'], ['Loop', 'land_loop']].flatMap(([l, type]) => [...['stepped', 'strata', 'covered'].flatMap((sides) => [false, true].map((planet) => [`${l}, ${sides}, ${planet ? 'planet' : 'land'}`, [round(type, 1, { sides, planet })]])),
    ...[['small', [0.4, 0.4, 0.4]], ['big', [2.5, 2.5, 2.5]], ['narrow', [1, 1, 0.5]], ['wide', [2, 1, 1]]].map(([s, k]) => [`${l}, ${s}`, [round(type, k, { sides: 'stepped', planet: true })]])])) },
  planets: { title: 'Terrain Blocks set to be planets', cells: cells([...COVERAGE.flatMap(([c, grass]) => LOOKS.map(([l, sides]) => [`${l}, planet, ${c}`, [block(12, 10, 12, { sides, grass, planet: true })]])),
    ...[['flat', 24, 2, 24], ['small', 2, 2, 2], ['small, layered', 3, 5, 3], ['too thin', 8, 0.3, 8], ['too small', 2.4, 0.3, 2.4]].flatMap(([s, ...m]) => [COVERAGE[1], COVERAGE[5], COVERAGE[6]].map(([c, grass]) => [`${s}, set to be a planet, ${c}`, [block(...m, { grass, planet: true, sides: s === 'small, layered' ? 'v1' : 'v2' })]])),
    ...[COVERAGE[1], COVERAGE[4]].map(([c, grass]) => [`4 sections, so no planet, ${c}`, [block(8, 2, 8, { grass, planet: true, sectionCount: 4 })]]),
    ...[COVERAGE[0], COVERAGE[1], COVERAGE[4]].flatMap(([c, grass]) => LOOKS.map(([l, sides]) => [`${l}, Walk all faces, ${c}`, [block(12, 6, 12, { sides, grass, surfaceMoon: true })]]))]) },
};
// The one picture to show: every coverage, then bare ground in every size, colour and round shape
const pick = (name, re) => SHEETS[name].cells.filter((c) => re.test(c.label));
export const OVERVIEW = { title: 'Terrain: every side look, grass coverage, size, colour and round shape. Each from the front, behind, above and below', per: 4, size: 190,
  cells: [...SHEETS.coverage.cells, ...pick('sizes', /no grass/), ...pick('colours', /./).filter((c) => /pink|slate/.test(c.label)), ...pick('round', /normal|planet, (stepped|strata)|Donut/)] };
