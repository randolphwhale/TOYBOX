// Starhopper Squadron: the station crew (6 townsfolk for the RPG layer; their branching talks live in the Dead Reckoning showcase
// as level.ext.dialogues trees, their quick lines below use the {Choice>channel>reply} syntax so they also work on their own),
// and two Boss Builder bosses (src/parts/kit_combat.js boss_core: pattern + attack modules + phases) in Starhopper colours.
import { defineNPC } from '../../systems/npc.js';
import combatDefs from '../../parts/kit_combat.js';

const SK = [0xffd9b3, 0xe8b48a, 0xc68a5e, 0x8d5a3a];
const NPC = (id, label, look, o) => defineNPC({ id: 'npc_star_' + id, franchise: 'star', label, look: { fr: 'star', ...look }, tags: ['star', 'space', 'crew', ...(o.tags || [])], ...o });
export const CREW = [
  NPC('wrenna', 'Mechanic Wrenna', { shape: 'stout', body: 'accent', legs: 'navy', sleeves: 'navy', accent: 'glow', hat: 'bandana', hatC: 'navy', extras: ['apron', 'belt'], apron: 0x1f2a5c, beltC: 'metal', hair: 0xff8a1f, prop: 'wrench', skin: SK[1] },
    { idle: 'tap', voice: { pitch: 0.95, rate: 1.1 }, bark: 'Who pulled the hangar fuses?!', tags: ['mechanic', 'quest'],
      lines: 'Hangar\'s dark. Somebody walked off with my fuse cells.|Find them and slot them back? {On it>A>You\'re a star. Sockets glow orange when they want a cell.}{Later}' }),
  NPC('pip', 'Cadet Pip', { shape: 'bean', h: 1.15, body: 'hull', legs: 'navy', sleeves: 'accent', accent: 'accent', hat: 'helmet', hatC: 'hull', hatC2: 'glow', extras: ['collar'], hair: 0x3a2a24, skin: SK[2] },
    { idle: 'hop', height: 1.15, voice: { pitch: 1.5, rate: 1.25 }, bark: 'Flight exam tomorrow!', tags: ['cadet', 'kid', 'quest'],
      lines: 'I have my pod docking exam and I keep bonking the pad.|Will you show me how? {Watch this>B>Whoa! Gentle thrust, then coast. Got it!}{No time}' }),
  NPC('odo', 'Quartermaster Odo', { shape: 'robot', body: 'navy', legs: 'navy', accent: 'accent', headC: 'hull', hands: 'metal', extras: ['antenna', 'glow_core'], prop: 'clipboard' },
    { idle: 'sway', voice: { pitch: 0.75, rate: 0.95 }, bark: 'Inventory discrepancy detected.', tags: ['robot', 'shop', 'quest'],
      lines: 'THREE CARGO PODS: UNACCOUNTED FOR. LAST SEEN: DRIFTING.|The tug can tow them home. {I\'ll tow them>C>CONFIRMED. Tug Pollux Jr. is on pad two.}{Not my job}' }),
  NPC('lumen', 'Dr. Lumen', { shape: 'tall', body: 0xf4f8ff, legs: 'navy', sleeves: 0xf4f8ff, accent: 'glow', extras: ['glasses', 'collar'], hair: 0xc8c8d8, prop: 'lantern', skin: SK[0] },
    { idle: 'sway', voice: { pitch: 1.0, rate: 0.9 }, bark: 'Fascinating... it glows!', tags: ['scientist', 'botanist', 'quest'],
      lines: 'The drifting water blobs have fish in them. FISH. In SPACE.|Could you catch me a Comet Guppy? {Of course>D>Splendid! Swim into a blob and look for the sparkly one.}{Fish are slippery}' }),
  NPC('vey', 'Captain Vey', { shape: 'bean', body: 'navy', legs: 'navy', sleeves: 'navy', accent: 'accent', hat: 'cap', hatC: 'navy', extras: ['belt', 'shoulder', 'collar'], beltC: 'accent', hair: 0x2a2a3a, skin: SK[3] },
    { idle: 'bob', voice: { pitch: 0.85 }, bark: 'Eyes on the derelict, cadet.', tags: ['captain', 'quest'],
      lines: 'The old freighter out there still has its black box.|It\'s breached: mind your oxygen. {Ready>E>Bring it back and we\'ll know where it was headed.}{Not yet}' }),
  NPC('scrap', 'Scrap the Salvage Bot', { shape: 'robot', h: 1.0, body: 0x8d9ab0, legs: 0x5a6478, accent: 'accent', headC: 0x8d9ab0, extras: ['antenna'], prop: 'none' },
    { idle: 'float', height: 1.0, voice: { pitch: 1.7, rate: 1.4 }, bark: 'Beep! Shiny?', wander: 5, tags: ['robot', 'salvage', 'trader'],
      lines: 'BEEP. Trade shiny for shinier?|{Show me>>Scrap whirrs happily and shows you a bent spoon. It is very proud of it.}{Bye, Scrap}' }),
];

// ------------------------------------------------------------------ Boss Builder bosses
const core = (Array.isArray(combatDefs) ? combatDefs : []).find((d) => d?.id === 'boss_core');
function bossFrom(id, label, description, preset, o = {}) {
  if (!core) return null;
  const merge = (part) => ({ ...part, props: { ...preset, ...(part?.props || {}) } });
  return {
    ...core, id: 'star_' + id, label, description, franchise: 'star', tier: 3, boss: true, size: o.size || core.size,
    tags: ['star', 'space', 'boss', ...(o.mini ? ['miniboss'] : []), ...(o.tags || [])],
    props: Object.fromEntries(Object.entries(core.props).map(([k, v]) => [k, preset[k] !== undefined ? { ...v, default: preset[k] } : v])),
    buildMesh: (part, kit) => core.buildMesh(merge(part), kit),
    create: (part, ctx) => core.create(merge(part), ctx),
  };
}
export const BOSSES = [
  bossFrom('warden_halo', 'Warden Halo (mini-boss)', 'Mini-boss of the ring stations: a sentinel that sweeps a hard-light beam and spins shield orbs to the station beat. Jump the sweep, learn the rhythm, punish the opening after each loop',
    { name: 'Warden Halo', pattern: 'conductor', modules: 'sweep_beam, shield_orbit, floor_wave', phases: 1, hp: 14, size: 2.4, color: '#39e6ff', arena: 14 }, { mini: true, tags: ['ring', 'sentinel', 'rhythm'] }),
  bossFrom('hollow_moon', 'The Hollow Moon (boss)', 'Boss: a living moon. It rains meteors from above, slams shockwave rings and calls swarms of moonlets; its weak point is on top, so climb the pillars its slams raise and stomp it. Three phases',
    { name: 'The Hollow Moon', pattern: 'climb_giant', modules: 'ceiling_drop, slam_ring, summon_adds, lob_barrage', phases: 3, hp: 30, size: 3.6, color: '#9a96a8', arena: 18 }, { size: [4, 4.2, 4], tags: ['moon', 'giant', 'planetoid'] }),
].filter(Boolean);
