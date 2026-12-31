// FROZEN CONTRACT (Phase 0). Do not edit outside the integrator.
export const GRID = 1;          // metres per cell
export const HEIGHT_STEP = 0.5; // vertical snap
export const CATEGORIES = [
  { id: 'land', label: 'Land' },
  { id: 'water', label: 'Water' },
  { id: 'items', label: 'Items' },
  { id: 'powerups', label: 'Powerups' },
  { id: 'enemies', label: 'Enemies' },
  { id: 'contraptions', label: 'Contraptions' },
  { id: 'obstacles', label: 'Obstacles' },
  // Karts and Rides (w, 25 December 2026) are shelves, not categories: a piece still says 'vehicles' or 'mounts' in its definition, which the
  // game and the rules of saved levels ('cat:mounts') go by, and shelfOf() in systems/rideGroups.js sorts it onto one of these two.
  { id: 'karts', label: 'Karts' },
  { id: 'rides', label: 'Rides' },
  { id: 'gear', label: 'Weapons & Tools' },
  { id: 'spells', label: 'Spells' },
  { id: 'sports', label: 'Sports & Toys' },
  // Wave 4 (W4-editor): remapped in registry.js (NPCs from 'items', logic/cutscene/wave parts from 'contraptions')
  { id: 'characters', label: 'Characters' },
  { id: 'logic', label: 'Logic & Cutscenes' },
];
export const CHANNELS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
export const SFX_NAMES = ['jump', 'jump2', 'land', 'coin', 'key', 'star', 'stomp', 'powerup', 'hurt', 'die', 'spring', 'pound', 'fire', 'shoot', 'break', 'switch', 'door', 'splash', 'cannon', 'win', 'ui', 'kick', 'explode', 'checkpoint', 'oneup', 'whoosh', 'engine',
  // PLAN2 additions (Sfx falls back to a similar existing sound until synthesised)
  'swing', 'slash', 'clang', 'bow', 'laser', 'blast', 'reload', 'empty', 'cast', 'zap', 'freeze', 'heal', 'gallop', 'neigh', 'roar',
  'thrust', 'whistle', 'cheer', 'bounce', 'pickup', 'equip', 'unlock'];
export const PARTICLE_KINDS = ['dust', 'sparkle', 'splash', 'poof', 'fire', 'debris', 'star', 'confetti', 'smoke', 'ring',
  // PLAN2 additions (Particles maps unknown kinds to a similar existing effect, else 'sparkle')
  'slashArc', 'muzzle', 'magic', 'ice', 'shock', 'bubble', 'leaf', 'ember', 'trail'];
export const EVENTS = ['coin', 'key', 'star', 'playerHurt', 'playerDied', 'enemyDied', 'checkpoint', 'win', 'powerup', 'toast', 'respawn',
  // PLAN2 additions
  'equip', 'ammo', 'spell', 'mana', 'score', 'objective', 'unlock', 'mount'];
export const SKIES = ['day', 'sunset', 'night', 'space', 'nebula', 'neon', 'storm', 'undersea']; // unknown/new skies fall back to 'day' presets
// Hit kinds passed to entity.onHit(hit). hit = {kind, damage?, element?, knock?, from, dir, pos?}. Unknown kinds: Actor applies hit.damage ?? 1.
// PLAN.md kinds: stomp pound fire star shell dive explosion crush head. PLAN2 adds: slash blunt pierce shot ball ice shock magic water.
export const HIT_KINDS = ['stomp', 'pound', 'fire', 'star', 'shell', 'dive', 'explosion', 'crush', 'head', 'slash', 'blunt', 'pierce', 'shot', 'ball', 'ice', 'shock', 'magic', 'water'];
// Franchises (PLAN2 section 1/2). color = chip / primary colour, accent = secondary, sky = suggested default sky.
export const FRANCHISES = [
  { id: 'meadow', label: 'Wobble Meadows', glyph: '\u273F', color: 0x6cd24a, accent: 0xffd23f, sky: 'day', blurb: 'Sunny hills, wobbly critters and springy contraptions.' },
  { id: 'star', label: 'Starhopper Squadron', glyph: '\u2605', color: 0x1f2a5c, accent: 0xff8a1f, sky: 'space', blurb: 'Space opera: hull plates, gravity lifts, saucer drones and blasters.' },
  { id: 'realm', label: 'Emberhold', glyph: '\u265C', color: 0x6b3fa0, accent: 0xff7a2a, sky: 'day', blurb: 'Sword & sorcery: castles, knights, slimes and fire-breathing wyrms.' },
  { id: 'tide', label: 'Brinebeard Bay', glyph: '\u2693', color: 0x1fa6a8, accent: 0xff7f6e, sky: 'day', blurb: 'Pirates & undersea: docks, cannons, crabs and a grumpy kraken.' },
  { id: 'gulch', label: 'Brasswater Gulch', glyph: '\u2699', color: 0xb5482a, accent: 0xd9a53a, sky: 'sunset', blurb: 'Wild-west steampunk: mesas, minecarts, clockwork outlaws.' },
  { id: 'gloom', label: 'Gloomwick Hollow', glyph: '\u263E', color: 0x4a2d7a, accent: 0xff8c1a, sky: 'night', blurb: 'Friendly-spooky: crooked houses, pumpkins, ghosts and broomsticks.' },
  { id: 'fern', label: 'Thunderfern Valley', glyph: '\u2766', color: 0x2f8f3a, accent: 0xd9692b, sky: 'day', blurb: 'Prehistoric jungle temples: raptors, idols, vines and lava.' },
  { id: 'volt', label: 'Voltage City', glyph: '\u26A1', color: 0xff2fa8, accent: 0x2ff3ff, sky: 'neon', blurb: 'Cyber-neon rooftops: ninjas, drones, grind cables and hoverbikes.' },
  { id: 'champ', label: "Champions' Playground", glyph: '\u25CE', color: 0xe0453a, accent: 0xffc61a, sky: 'day', blurb: 'Toy sports: balls, goals, tracks, trophies and foam pits.' },
  { id: 'crumb', label: 'Crumb Kingdom', glyph: '\u2615', color: 0xf2c94c, accent: 0xe0384f, sky: 'day', blurb: 'Tiny you in a giant kitchen: hobs, jelly, whisks and cookie castles.' },
  { id: 'frost', label: 'Frostfiddle Peaks', glyph: '\u2744', color: 0x7fc8f0, accent: 0x3ddc84, sky: 'day', blurb: 'Alpine festival: yetis, sleds, auroras and growing snowballs.' },
  { id: 'fold', label: 'Paperfold Kingdom', glyph: '\u2702', color: 0xc8a26b, accent: 0x2b6cff, sky: 'day', blurb: 'Origami craft-table world: folding bridges, paper samurai, ink.' },
  { id: 'dune', label: 'Sunscript Dunes', glyph: '\u2600', color: 0xe0b04a, accent: 0x2a9db0, sky: 'sunset', blurb: 'Desert tombs: sunbeam mirrors, sand chutes, scarabs and sphinxes.' },
  { id: 'stomp', label: 'Big Stomp Boulevard', glyph: '\u265B', color: 0x7a4bd8, accent: 0xffd23f, sky: 'day', blurb: 'Toy city rampage: grow as a giant monster, or defend with a combining robot.' },
  { id: 'carni', label: 'Cogwork Carnival', glyph: '\u2742', color: 0xc8283c, accent: 0xffd23a, sky: 'sunset', blurb: 'Clockwork circus at dusk: wind-up rides, juggling automata and a runaway big top.' },
  { id: 'cloud', label: 'Cloudcastle Cadets', glyph: '\u2601', color: 0x5aa8e8, accent: 0xd8342c, sky: 'day', blurb: 'Sky academy and airship pirates: wind lanes, rigging, gliders and galleons.' },
];
export const FRANCHISE_IDS = FRANCHISES.map((f) => f.id);
export const getFranchise = (id) => FRANCHISES.find((f) => f.id === id) || null;
// Collision masks (for raycast / overlap filters)
export const MASK = { SOLID: 1, SENSOR: 2, WATER: 4, HAZARD: 8, ACTOR: 16, ALL: 0xffff };
// Palette used by meshkit / parts (bright toy colours)
export const COLORS = {
  grass: 0x6cd24a, grassDark: 0x4fae35, dirt: 0xc98a4b, dirtDark: 0xa86d36, stone: 0xb9c2cf, stoneDark: 0x8d96a3,
  brick: 0xd8743a, ice: 0xbfeaff, wood: 0xb57a43, woodDark: 0x8a5a2e, water: 0x3fb7ff, lava: 0xff5a1f,
  metal: 0x9aa6b5, metalDark: 0x5d6673, red: 0xff4d4d, orange: 0xff9a2e, yellow: 0xffd23f, gold: 0xffc61a,
  green: 0x52d06a, teal: 0x2ec4b6, blue: 0x4d8dff, purple: 0x9b6bff, pink: 0xff7ab8, white: 0xffffff, black: 0x222233,
  skin: 0xffd6a8, sand: 0xf2d98d, snow: 0xf4f8ff, leaf: 0x3fbf4f, cloud: 0xffffff,
};
// Default player tuning (stream B may override inside PlayerController, but keep keys)
export const TUNING = {
  runSpeed: 8.5, groundAccel: 60, groundDecel: 50, skidAccel: 95, airAccel: 28, airDecel: 8, turnRate: 14,
  gravityUp: 38, gravityDown: 62, terminal: 32, jumpVel: 14, jumpCut: 6, jump2Vel: 16.5, jump3Vel: 19.5, chainWindow: 0.2,
  coyote: 0.11, buffer: 0.13, radius: 0.4, height: 1.6, stepHeight: 0.35, snap: 0.35, maxSlopeDeg: 46,
};

// ---------------------------------------------------------------------------------------------------------------- v3 (PLAN3 3.0-3.9)
// Stream 0B owns these v3 contract constants; see CONTRACTS3.md. Level format stays version 1 (backward compatible).
// Per-part extensions live in part.props under keys starting with '$' (they survive validate / clonePart / copy-paste / undo /
// minify). Unknown '$' keys are kept verbatim too, so later waves may add more without a format change.
export const PART_EXT_KEYS = ['$motion', '$group', '$hidden', '$pid', '$ai', '$tags', '$inside', '$species', '$hp', '$power', '$xp'];
export const isExtProp = (k) => typeof k === 'string' && k.charCodeAt(0) === 36; // '$'
// level.ext (minified key 'x'). Every key is optional in stored levels; normalizeExt() in LevelStore fills these defaults.
export const LEVEL_EXT_VERSION = 3;
export const LEVEL_EXT_KEYS = ['rules', 'vars', 'dialogues', 'cutscenes', 'camera', 'kart', 'battle', 'home', 'ghosts'];
export const LEVEL_EXT_ARRAYS = ['rules']; // the rest are plain objects
// Channels are free-form names in v3 ('A'..'H' stay the editor defaults, see CHANNELS above).
export const DEFAULT_CHANNELS = CHANNELS;
// 3.1 motion
export const MOTION_KINDS = ['path', 'line', 'orbit', 'spin', 'bob', 'swing', 'wave', 'pivot'];
export const MOTION_MODES = ['loop', 'pingpong', 'once', 'onSignal'];
export const MOTION_ORIENT = ['keep', 'follow', 'bank'];
export const MOTION_EASES = ['linear', 'smooth', 'in', 'out', 'inOut'];
export const PATH_CURVES = ['line', 'smooth', 'round'];
// 3.2 rules
export const RULE_TRIGGERS = ['levelStart', 'timer', 'every', 'collectedAll', 'collectedN', 'collectedAny', 'defeatedAll', 'defeatedN', 'enter', 'leave', 'stoodOn',
  'hit', 'broken', 'channelOn', 'channelOff', 'varCompare', 'itemHeld', 'talkedTo', 'moverArrived', 'objectiveDone', 'checkpoint', 'gameFlag',
  // P2 vocabulary (logic/vocab.js EXTRA_TRIGGERS, rules_vocab.md)
  'heroHurt', 'heroDown', 'delivered', 'enemyEnters', 'inOrder', 'allAtOnce', 'powerChanged', 'timeOfDay', 'seen', 'timerEnd', 'varChanged', 'moveUsed'];
export const RULE_ACTIONS = ['appear', 'vanish', 'toggle', 'motionStart', 'motionStop', 'motionReverse', 'open', 'close', 'setChannel', 'pulse', 'setVar', 'addVar',
  'spawn', 'give', 'take', 'say', 'playCutscene', 'cameraHint', 'music', 'sky', 'weather', 'waterLevel', 'teleport', 'checkpoint', 'hurt', 'win', 'lose',
  'setGameFlag', 'startBattle', 'startRace',
  // P2 vocabulary (logic/vocab.js EXTRA_ACTIONS)
  'setBehaviour', 'setSpeed', 'setProp', 'shake', 'sound', 'timerShow', 'timerStop', 'objective', 'lock', 'unlock', 'gravity', 'stopRule', 'runRule',
  'drain', 'heal', 'toast', 'knack', 'comboMove', 'jumpSize', 'resetMoves', 'effect', 'effectOff'];
export const RULE_OPS = ['==', '!=', '<', '<=', '>', '>='];
export const RULE_LIMITS = { actionsPerFrame: 64, cascadeDepth: 8 };
// 3.3 enemy behaviours ($ai)
export const AI_MODES = ['native', 'path', 'pace', 'loop', 'circle', 'sentry', 'timed', 'hop', 'guard'];
export const AI_AGGRO = ['native', 'never', 'inZone'];
export const AI_FACING = ['travel', 'fixed', 'player'];
// 3.4 water
export const WATER_MODES = ['pool', 'blob'];
export const WATER_SHAPES = ['box', 'cylinder', 'sphere', 'capsule', 'poly'];
// 3.5 terrain
export const DEFAULT_SCALE_LIMITS = [0.25, 64];
export const TRI_BUDGET = { warn: 20000, max: 60000 };
// 3.6 climbing collider flag values (desc.climb)
export const CLIMB_KINDS = ['ladder', 'net', 'pole', 'bars', 'rope'];
// 3.8 camera
export const CAMERA_MODES = ['follow', 'aim', 'flight', 'mount', 'kart', 'swim', 'climb', 'battle', 'fixed', 'rail', 'side2d', 'topdown'];
export const CAMERA_HINT_MODES = ['hintYaw', 'fixed', 'rail', 'side2d', 'topdown', 'lookAt', 'zoom'];
// 3.9 controls
export const INPUT_CONTEXTS = ['foot', 'vehicle', 'menu'];
export const CONTROL_PROFILES = ['kbm', 'keys', 'keysIJKL'];
// Storage keys (all access wrapped in try/catch: localStorage may throw in the sandbox)
export const STORAGE_KEYS = { games: 'toybox.games.v1', savePrefix: 'toybox.save.', controls: 'toybox.controls.v1', camera: 'toybox.camera.v1' };
