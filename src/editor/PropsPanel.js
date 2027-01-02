import {forms,roster,hostGroups} from '../play/borrowForms.js';
import { curateOptions, sliceList, legacyHidden } from '../successor/curation.js';
import {pipeBuilder} from './PipeBuilder.js';
import {polygonStudio} from './PolygonStudio.js';
import {drawingBrush} from './PolygonLibrary.js';
import {designThumb} from './PolygonThumbnail.js';
import {readArtwork} from '../parts/polygonDecor.js';
import {appearance} from "./appearance.js";
import {terrainFaces} from "./terrainFaces.js";
import {cameraSection} from './cameraSection.js';
import {leadsToSection} from './leadsTo.js';
import { SIZES, hasFixedSizes, sizeOf, sizePatch, sizeSpec, sizedName } from '../parts/sizes.js';
import {patternEditor} from './Pattern.js';
// Stream F / S4, rebuilt by v3 Wave 2 stream V2-03 (Palette and props). Right-hand property panel, generated from def.props.
//
// What it does (editor_ux.md 3.1 Inspector, 9, 10, 11):
// - Number props: slider over the SOFT range, typed entry up to the HARD range (spec.soft / spec.hard, or ranges() for old
//   min/max props), units ("1.5s", "500ms", "2m", "90deg", "1/4 turn", "150%"), plain maths ("3*4"), relative edits for a
//   multi-selection ("+=1", "-=0.5", "*2", "x1.5", "/2": each part changes from its own value), arrow keys (Shift x10, Alt x0.1),
//   drag the row label left / right to scrub, a reset arrow when the value is not the default, and the limit-feedback rule:
//   a value that stops at a limit shakes the field and says why (never a silent clamp). The slider stretches to show typed values.
// - Multi-edit: settings shared by every selected part, plus settings only some of them have ("3 of 5" badge; edits reach only
//   the parts that have it). Placement edits apply to all. spec.hideIf(part) / spec.showIf(part) hide a row (propVisible).
// - $-prop sections (Motion, Behaviour, Group, Existence) under the part settings. Each has a working built-in body; other
//   streams replace a body or add sections with registerPropSection() (below), and a right-dock panel registered with the same
//   id (or `section: '<id>'`) gets an "Open" button in the section header.
// - Every prop shows a tip: the def's own tip, else the generic tip table (tipFor / GENERIC_TIPS in the pure block below,
//   which dev/qa/text.lint.mjs reads).
//
// Section API:
//   import { registerPropSection } from './PropsPanel.js';
//   const off = registerPropSection({
//     id: 'motion',                 // built-in ids: 'motion' 'behaviour' 'group' 'existence' (same id = replace the built-in body)
//     title: 'Motion', icon: 'motion', order: 10,
//     appliesTo(ctx) { return true },  // optional: show only for some selections (ctx below)
//     summary(ctx) { return 'Moves back and forth' },  // optional: short text in the header (collapsed or not)
//     render(el, ctx) {},           // fill el (a plain <div>); called on every panel render while expanded
//   });
//   ctx = { parts, defs, ed, ui, multi, values(key) -> [per part], has(key) -> bool (any part has it),
//           set(key, value | fn(oldValue, part) -> value, label)   // undoable; undefined deletes the $ key
//           live(key, value | fn) / commit(label)                   // drag-style edits (one undo step)
//           patch(key, field, value, label)                         // merge one field into an object $ key on every part
//           row(label, controlEl, tip), control(spec, values, io), openPanel(id), toast(msg) }
//   EditorUI re-renders the panel after every committed change (ui.schedulePanel(true)).
import { CHANNELS, AI_MODES, AI_AGGRO, AI_FACING } from '../core/constants.js';
import { icon } from './icons.js';
import { h, propSpec } from './dom.js';
import { heroWords, heroOf } from './heroWords.js';
import { partySections } from './partySection.js';
import { dyingControls, dyingSummary } from './dyingSection.js';
import { DIES, asKind, kindName, pieceSays } from './comeBackSection.js';
import { canChange } from '../play/deathRule.js';
import { inForce, openGame } from './SystemsDisplays.js';
import { statsOf } from '../core/stats.js';
import { oldQuests } from '../core/goals.js';
import { bonusRows, takesBonus } from './bonusRows.js';
import { goesOnWall } from './surfaces.js';
import { POWERUPS, powerupName } from '../play/powerups.js';
import { madeInLegacy } from '../systems/pieceEra.js';
import { openMovesMenu, movesetCounts, ZONE_TYPES } from './moves/MovesMenu.js';
import './wardrobe/wardrobe.css';
import { clothesSection, clothesSummary } from './wardrobe/clothesPick.js';
import { insideSection } from './insideSection.js';
import { speciesSection } from './species.js';
import { eachInside } from '../parts/insideRules.js';
import { openWeaponsMenu, weaponsNow, weaponSays, DIES_SAYS } from './weapons/WeaponsMenu.js';
import { handsOf } from '../systems/hands.js';
import { getWeapon } from '../systems/api.js';
import { openWardrobeMenu, wardrobeSummary, wardrobeWhen } from './wardrobe/WardrobeMenu.js';
import { garmentOf, ownOf } from '../play/player/ladwear.js';
import { moveLabel } from '../play/player/moveset.js';
import { levelSettingsSections } from './LevelSettings.js';
import { scaleLimitsOf, clampScale } from '../terrain/index.js';
import { measuresOf } from '../parts/measures.js';
import { normalizeMotion, legacyMotion } from '../motion/Mover.js';
import { getPanel, listPanels } from './panels/registry.js';
import { getTool } from './tools/registry.js';
import { readUiPrefs, writeUiPrefs } from './Palette.js';

// @pure-begin  (V2-03: everything between @pure-begin and @pure-end is import-free; dev/qa/text.lint.mjs and dev/qa/v2_palette*.mjs
// extract this block and import it as a module, so keep it self-contained: no imports, no DOM, no closures over the code below)

// ---- units: what a number prop measures. spec.unit wins; then the label ("Delay (s)", "Radius (m)", "Angle (deg)"); then the key.
export const UNIT_BADGE = { s: 's', m: 'm', deg: '°', 'm/s': 'm/s', 'deg/s': '°/s', x: '×', '%': '%', bpm: 'bpm', hz: 'Hz' };
export const UNIT_WORD = { s: 'seconds', m: 'metres', deg: 'degrees', 'm/s': 'metres per second', 'deg/s': 'degrees per second', x: 'times', '%': 'percent', bpm: 'beats per minute', hz: 'per second' };
const UNIT_DIM = { s: 'time', m: 'length', deg: 'angle', 'm/s': 'speed', 'deg/s': 'spin', x: 'ratio', '%': 'ratio', bpm: 'tempo', hz: 'rate' };
export function unitOf(key, spec) {
  const s = spec || {};
  if (typeof s.unit === 'string') return UNIT_BADGE[s.unit] !== undefined ? s.unit : s.unit === '' ? '' : '';
  if ((s.type || 'number') !== 'number') return '';
  const L = String(s.label || '').toLowerCase();
  if (/\(\s*(m\/s|metres? per second)\b|\bm\/s\b/.test(L)) return 'm/s';
  if (/deg\/s|degrees? per second/.test(L)) return 'deg/s';
  if (/\bbpm\b/.test(L)) return 'bpm';
  if (/\(\s*(s|sec|secs|seconds)\b|\bseconds\b|\(s,|\bsecs?\)|\(s\)/.test(L)) return 's';
  if (/\(\s*(m|metres?|meters?)\b|\(m,|\bmetres?\b|\bm\)/.test(L)) return 'm';
  if (/\(\s*(deg|degrees?)\b|\bdegrees?\b|°|\bdeg\)/.test(L)) return 'deg';
  if (/\(\s*%|percent/.test(L)) return '%';
  const k = String(key || '');
  if (/(^|[a-z])(Time|Delay|Interval|Period|Duration|Cooldown|Fuse|Wait|Seconds|Rearm|Lifetime)$|^(time|delay|interval|period|duration|cooldown|fuse|wait|seconds|rearm|respawn|regrow|life|hold|onTime|offTime|upTime|beat)$/.test(k) && !/(speed|count|cycle)/i.test(L)) return 's';
  if (/(^|[a-z])(Radius|Range|Height|Width|Depth|Length|Distance|Reach|Altitude|Gap|Spacing|Leash)$|^(radius|range|height|width|depth|length|distance|reach|altitude|span|gap|spacing|leash|rise|travel|patrol|wander|arena|hover|sight|w|d)$/.test(k) && !/(balls|blocks|count|planks|cars)/i.test(L)) return 'm';
  if (/(^|[a-z])(Angle|Pitch|Yaw|Tilt|Sweep|Bend)$|^(angle|pitch|yaw|tilt|sweep|bend|arc|elevation|amplitude|windDir|dir)$/.test(k) && !/height|power|speed/i.test(L)) return 'deg';
  return '';
}

// ---- soft / hard ranges. soft = the slider's comfortable range; hard = what typing may reach. Old props carry only min/max:
// for measured quantities (metres, seconds, degrees, speeds) typing may go 4x past the old slider end (nothing silently clamps
// at an arbitrary number any more); unit-less counts keep min/max as the hard range (part code may index arrays with them).
export function ranges(spec, unit = '') {
  const s = spec || {};
  const fin = (v) => typeof v === 'number' && Number.isFinite(v);
  const okR = (r) => Array.isArray(r) && r.length === 2 && Number.isFinite(+r[0]) && Number.isFinite(+r[1]) && +r[1] >= +r[0];
  const lo = fin(s.min) ? s.min : 0, hi = fin(s.max) ? s.max : Math.max(10, fin(s.default) ? Math.abs(s.default) * 4 : 10);
  const soft = okR(s.soft) ? [+s.soft[0], +s.soft[1]] : [lo, hi];
  let hard;
  if (okR(s.hard)) hard = [+s.hard[0], +s.hard[1]];
  else if (okR(s.soft)) hard = [Math.min(lo, soft[0]), Math.max(fin(s.max) ? s.max : soft[1], soft[1])];
  else if (fin(s.min) && fin(s.max) && ['m', 's', 'deg', 'm/s', 'deg/s'].includes(unit) && !s.strict) {
    const span = hi - lo; hard = [lo < 0 ? lo - span * 1.5 : lo, hi + span * 3];
  } else if (fin(s.min) || fin(s.max)) hard = [fin(s.min) ? s.min : -1e6, fin(s.max) ? s.max : 1e6];
  else hard = [-1e6, 1e6];
  return { soft, hard, slider: fin(s.min) && fin(s.max) || okR(s.soft) };
}

// ---- typed entry: "2.5", "1.5s", "500ms", "90deg", "1/4 turn"... and relative edits for multi-selections: "+=2", "-=1", "*2",
// "x1.5", "/2", "+2". Plain expressions work too: "3*4", "(2+3)/2". Units convert into the prop's unit.
const UNIT_TOKENS = {
  ms: ['time', 0.001], s: ['time', 1], sec: ['time', 1], secs: ['time', 1], second: ['time', 1], seconds: ['time', 1], min: ['time', 60], mins: ['time', 60], minute: ['time', 60], minutes: ['time', 60],
  mm: ['length', 0.001], cm: ['length', 0.01], m: ['length', 1], metre: ['length', 1], metres: ['length', 1], meter: ['length', 1], meters: ['length', 1], km: ['length', 1000],
  deg: ['angle', 1], degs: ['angle', 1], degree: ['angle', 1], degrees: ['angle', 1], '°': ['angle', 1], rad: ['angle', 57.29577951308232], turn: ['angle', 360], turns: ['angle', 360],
  '%': ['pct', 0.01], x: ['ratio', 1], bpm: ['tempo', 1],
};
export function parseTyped(text, unit = '') {
  let t = String(text ?? '').trim().toLowerCase().replace(/,/g, '.').replace(/[×✕]/g, '*').replace(/÷/g, '/').replace(/−/g, '-');
  if (!t) return { ok: false, why: 'empty' };
  let op = null;
  const m = /^(\+=|-=|\*=|\/=|\+|\*|x(?=\s*[\d.(])|\/)\s*/.exec(t);
  if (m) { op = { '+=': '+', '-=': '-', '*=': '*', '/=': '/', '+': '+', '*': '*', x: '*', '/': '/' }[m[1]]; t = t.slice(m[0].length); }
  const want = UNIT_DIM[unit] || '';
  let i = 0; let bad = ''; let lastF = 1;
  const ws = () => { while (t[i] === ' ') i++; };
  const num = () => {
    ws(); const r = /^(\d+\.?\d*|\.\d+)(e[-+]?\d+)?/.exec(t.slice(i)); if (!r) return null; i += r[0].length; let v = parseFloat(r[0]);
    ws(); const u = /^(ms|mins?|minutes?|seconds?|secs?|sec|s|mm|cm|km|metres?|meters?|m|degrees?|degs?|deg|°|rad|turns?|%|x(?![\d.])|bpm)/.exec(t.slice(i));
    if (u) {
      i += u[0].length; const [dim, f] = UNIT_TOKENS[u[1]] || UNIT_TOKENS[u[1].replace(/s$/, '')] || ['', 1];
      if (dim === 'pct') v *= unit === '%' ? 100 * f : f;
      else if (dim === 'ratio') { /* "2x" = 2 */ }
      else if (want && dim !== want && !(want === 'speed' && dim === 'length') && !(want === 'spin' && dim === 'angle')) bad = dim;
      else { v *= f; lastF = f; }
    }
    return v;
  };
  const atom = () => { ws(); if (t[i] === '(') { i++; const v = expr(); ws(); if (t[i] !== ')') return null; i++; return v; } if (t[i] === '-') { i++; const v = atom(); return v === null ? null : -v; } if (t[i] === '+') { i++; return atom(); } return num(); };
  // "1/4 turn": a unit on the divisor belongs to the whole fraction
  const term = () => { lastF = 1; let v = atom(); let vf = lastF; for (;;) { ws(); const c = t[i]; if (c !== '*' && c !== '/' || v === null) return v; i++; lastF = 1; const w = atom(); if (w === null) return null; const wf = lastF;
    if (c === '*') { v = v * w; vf *= wf; } else if (wf !== 1 && vf === 1) { v = (v / (w / wf)) * wf; vf = wf; } else v = v / w; } };
  function expr() { let v = term(); for (;;) { ws(); const c = t[i]; if (c !== '+' && c !== '-' || v === null) return v; i++; const w = term(); if (w === null) return null; v = c === '+' ? v + w : v - w; } }
  const v = expr(); ws();
  if (bad) return { ok: false, why: 'unit', dim: bad };
  if (v === null || i < t.length || !Number.isFinite(v)) return { ok: false, why: 'number' };
  return op ? { ok: true, op, n: v } : { ok: true, value: v };
}
export function applyTyped(r, cur) {
  if (!r || !r.ok) return NaN;
  if (!r.op) return r.value;
  const c = Number.isFinite(+cur) ? +cur : 0;
  return r.op === '+' ? c + r.n : r.op === '-' ? c - r.n : r.op === '*' ? c * r.n : r.n === 0 ? c : c / r.n;
}

// ---- prop tips. Every editable prop shows a one-line tip on hover; parts written before v3 often have none, so PropsPanel falls
// back to this generic table by prop key (and then by type and unit). dev/qa/text.lint.mjs counts a prop as tipped when
// tipFor() returns text. Keep tips short, plain and specific; say what changes in play, and the useful extremes.
const sl = (s) => String(s?.label || '').replace(/\s*\(.*?\)\s*/g, ' ').trim();
const low = (s) => sl(s).toLowerCase();
const isSec = (s, k) => unitOf(k, s) === 's';
// "<Label> in <unit>: <rest>." with a fallback phrase when the label is all there is
const say = (s, k, dflt, rest) => { const u = unitOf(k, s); const L = sl(s) || dflt; const t = `${L}${u ? ' in ' + UNIT_WORD[u] : ''}${rest ? ': ' + rest : ''}.`; return t.length >= 24 ? t : t.slice(0, -1) + '. Slide for the usual range or type any value.'; };
export const GENERIC_TIPS = {
  channel: (s) => /signal mode|disables/i.test(s.label || '') ? 'The channel that controls it. Any switch, plate or rule on the same channel flips it; in signal mode ON turns it off.'
    : 'The channel name that links it to switches, plates, doors and rules: everything on the same channel acts together.',
  out: 'The channel this part turns on (or pulses) when it fires. Give doors, lifts or rules the same channel to react.',
  output: 'The channel this part turns on when it fires. Doors, lifts and rules on that channel react.',
  outA: 'First output channel.', outB: 'Second output channel.', outC: 'Third output channel.', outD: 'Fourth output channel.',
  in: 'The channel this part listens to. It acts while that channel is ON (or each time it pulses).',
  input: 'The channel this part listens to.', inA: 'First input channel.', inB: 'Second input channel.', inC: 'Third input channel (only with 3 inputs).',
  inputs: 'How many input channels the gate reads.', outputs: 'How many output channels it drives.',
  belt: 'Channel that winds this part: it runs while the channel is ON. Leave empty to run on its own.',
  winChannel: 'This channel turns ON when the player wins, so doors or rules can celebrate.',
  speed: (s, d, k) => isSec(s, k) ? 'Seconds for one full cycle: lower is faster.' : `${sl(s) || 'Speed'}: higher is faster. The slider covers the usual range; type a bigger number for extreme speeds.`,
  loot: 'What it drops when defeated or broken.', drops: 'What it leaves behind when it breaks.', drop: (s) => (s.type === 'number' ? 'How far it drops, in metres.' : 'What it drops.'),
  dropType: 'Drop this exact part instead of the usual loot. Leave on nothing to keep the normal drop.',
  hp: (s) => /riddle/i.test(s.label || '') ? 'How many riddles the hero must answer to win.' : 'Hit points: how many hits it takes to defeat. Stomps and spells deal 1 or more each.',
  tag: (s) => /objective/i.test(s.label || '') ? 'Tag that goals and rules use to count this part (for example "gem" or "boss").'
    : /spawn/i.test(s.label || '') ? 'Name of the spawn point to use; blank picks any.' : 'A short tag word. Rules, goals and other parts can look for it; blank means any.',
  respawn: (s) => (s.type === 'bool' ? 'Comes back a while after it is used up.' : 'Seconds until it comes back after it is used up. 0 = never comes back.'),
  regrow: (s) => (s.type === 'bool' ? 'Re-forms by itself a while after it breaks.' : 'Seconds until it grows back. 0 = never.'),
  patrol: 'How far it walks before turning round, in metres.',
  interval: 'Seconds between shots or drops. Lower means more often.',
  invert: 'Flip the logic: acts when the signal is OFF instead of ON.', inverted: 'Turned upside down (works the opposite way).',
  radius: (s) => `${sl(s) || 'Radius'} in metres: how far out it reaches.`,
  power: (s) => `${sl(s) || 'Power'}: higher launches or knocks things harder.`,
  range: (s) => `${sl(s) || 'Range'} in metres: how far away it notices or reaches the hero.`,
  mode: 'How it behaves. Each option changes when and how it acts.',
  height: (s) => `${sl(s) || 'Height'} in metres.`,
  name: 'A name for this part. Rules, doors and groups can refer to it by name. Blank picks one automatically.',
  lines: 'What they say. Separate lines with |, and add a choice like {Sure>A>Thanks!} to set channel A.',
  bark: 'A short greeting bubble shown when the hero walks near.',
  wander: 'How far, in metres, they stroll from where you placed them. 0 = stay put.',
  quest: 'The channel turned on when they hand out their quest.', done: 'The channel that tells them the quest is finished.',
  busy: 'What they say while the quest is running.', thanks: 'What they say after the quest is done.',
  wants: 'Tag of the item they ask for. Bring it to them to finish the quest.', escort: 'Follows the hero around once spoken to.',
  shop: 'Id of the vendor stall they run (match the stall\'s id).', flee: 'Runs away for a moment when hit instead of fighting back.',
  breakBy: 'What can break it: stomps, attacks, explosions or anything.', structural: 'Falls when nothing holds it up from below.',
  period: (s) => `${sl(s) || 'Cycle'} in seconds: time for one full cycle. Lower is faster.`,
  length: (s, d, k) => say(s, k, 'Length', 'how long it is'),
  veil: 'Which veil world it exists in: the normal world, the other side, or both.',
  team: 'Which team it belongs to (or scores for).',
  count: (s, d, k) => say(s, k, 'Count', 'how many'),
  delay: (s) => `${sl(s) || 'Delay'} in seconds before it acts.`,
  color: 'Pick a colour, or click one of the swatches.',
  offset: 'Where it travels to, in metres from where it stands (X, Y, Z). The editor draws the end point.',
  tough: 'Twice the hit points and a sturdier look.',
  time: (s) => `${sl(s) || 'Time'} in seconds.`,
  phase: (s) => (s.type === 'select' ? 'Which colour or phase it starts in. Mix phases so neighbours take turns.' : 'Shifts its timing so copies placed side by side take turns instead of moving together.'),
  start: (s, d, k) => say(s, k, 'Start', 'its state when the level starts'),
  species: 'Which creature (part id). Leave blank for a surprise.',
  resetBall: 'Puts the ball back in the middle after every goal.',
  width: (s) => `${sl(s) || 'Width'} in metres.`,
  title: 'Text shown as the title. Blank uses a sensible default.',
  fireproof: 'Fire and heat do not burn it.', per: 'How many seconds each wind-up lasts.',
  hold: (s) => `${sl(s) || 'Hold'} in seconds: how long it stays in its active state.`,
  style: 'The look: purely visual unless the option says otherwise.',
  target: (s) => `${sl(s) || 'Target'}: the number to reach. 0 means the usual value.`,
  order: 'Its position in a sequence (1 = first).', hits: (s) => `${sl(s) || 'Hits'}: how many hits it takes.`,
  pressE: 'The interact key works it too, not just touching or hitting it.', points: 'How many points it is worth.',
  side: 'Which side it belongs to or scores for.', skill: 'How good the computer players are (1 = gentle, 5 = sharp).',
  rise: (s) => `${sl(s) || 'Rise'}: how far or fast it rises.`, latch: 'Stays in its new state after one press instead of springing back.',
  stock: 'What the shop sells, as item:price pairs separated by commas, or "auto" for a sensible list.',
  keeper: 'Id of the townsfolk who runs it.', neon: 'The colour of its neon trim (visual).', folded: 'Starts in its other shape.',
  autoBack: 'Seconds before it folds back by itself. 0 = stays as it is.', text: 'The text it shows. Keep it short so it reads at a glance.',
  reach: (s) => `${sl(s) || 'Reach'} in metres.`, pitch: 'Tilt up or down, in degrees.', angle: (s) => `${sl(s) || 'Angle'} in degrees.`,
  seconds: (s) => `${sl(s) || 'Seconds'}: how long it lasts.`, strength: (s) => `${sl(s) || 'Strength'}: higher pushes or pulls harder.`,
  onTime: 'Seconds it stays on (solid) each cycle.', offTime: 'Seconds it stays off (gone) each cycle.',
  reset: (s) => (s.type === 'channel' ? 'A channel that resets it to the start.' : 'Seconds before it resets by itself.'),
  intensity: 'How strong the effect is: 0 = barely there, 1 = full.', size: (s, d, k) => say(s, k, 'Size', 'how big it is'),
  altitude: 'How high above the ground it hovers, in metres.', arena: 'Size of the play area around it, in metres.',
  pattern: 'The pattern it follows.', sight: 'How far it can see the hero, in metres.', pause: 'Seconds it waits at each end before moving on.',
  trigger: 'What starts it.', force: (s) => `${sl(s) || 'Force'}: how hard it knocks things back.`,
  startOn: (s) => (s.type === 'bool' ? 'Already on when the level starts.' : 'What starts it.'),
  spin: (s) => (s.type === 'bool' ? 'Spins slowly on its own.' : `${sl(s) || 'Spin'}: how fast it turns.`),
  step: (s, d, k) => say(s, k, 'Step', 'how much it changes each time'), max: (s, d, k) => say(s, k, 'Max', 'the most allowed at once'),
  distance: (s) => `${sl(s) || 'Distance'} in metres.`, duration: (s) => `${sl(s) || 'Duration'} in seconds.`,
  aggro: 'How close the hero must come before it wakes up, in metres.', charge: (s, d, k) => say(s, k, 'Charge', /speed/i.test(s.label || '') ? 'how fast it charges at the hero' : 'how long it winds up before charging'),
  sport: 'Which sport this field or goal is for.', voice: 'The voice their speech bubbles use.',
  winLevel: 'Winning here also wins the whole level.', pull: 'How strongly it pulls things in.', hover: 'Hover height in metres.',
  wake: 'How close the hero must come to wake it, in metres.', spacing: 'Distance between copies, in metres.',
  fuse: 'Seconds from lighting to the bang.', leash: 'How far it may chase from home before it gives up, in metres.',
  life: 'Seconds before it disappears by itself.', wait: 'Seconds it rests before acting again.',
  accepts: 'Only reacts to this ball or prop (id or tag). Blank = anything.', index: 'Its number in the sequence (1 = first).',
  label: 'Caption text. Blank uses the level name.', warmth: 'How far its warmth reaches, in metres.',
  listen: 'The channel that sets it off.', prize: 'What the winner gets.', sweep: 'How wide it sweeps, in degrees.',
  lit: 'Already burning when the level starts.', look: 'Which model it uses (visual).', pack: (s) => (s.type === 'bool' ? 'Packs flat into a platform you can stand on.' : 'How many travel together.'),
  flock: 'How many travel together.', need: (s) => `${sl(s) || 'Needed'}: how many it takes to open.`, ball: 'Which ball it uses.',
  pulse: (s) => (s.type === 'bool' ? 'Turns its channel off again after a moment.' : 'Seconds each pulse lasts.'), locked: 'Locked until the hero brings a key.',
  reverse: 'Runs the other way round.', tint: 'Colour tint (visual).', level: 'The level number it needs or starts at.',
  shape: 'The shape it makes.', chase: (s) => (s.type === 'bool' ? 'Chases the hero when it notices them.' : 'Seconds it keeps chasing.'),
  aim: (s) => (s.type === 'bool' ? 'Turns to aim at the hero.' : 'Where it aims.'), hop: 'How high it hops.', coins: 'How many coins.',
  turnRate: 'How quickly it turns, in degrees per second.', cars: 'How many cars it pulls.', push: 'How hard it pushes.',
  damage: 'It hurts the hero on touch as well.', sink: 'How fast it sinks under weight.', launch: 'Flings riders off the end.',
  gated: 'Only counts while its input channel is ON.', loop: 'Starts again from the beginning when it reaches the end.',
  source: 'What number it shows.', amount: (s, d, k) => say(s, k, 'Amount', 'how many it gives or counts'), who: 'What can press or trip it.',
  repeat: (s) => (s.type === 'bool' ? 'Re-arms itself after firing.' : 'Repeats every this many seconds while ON. 0 = once.'),
  group: 'Name of the group it plays with.', subtitle: 'A smaller line of text under the title.', once: 'Only works the first time.',
  preset: 'A ready-made set-up to start from.', waves: 'Which waves come, and in what order.', reward: 'What the hero earns.',
  laps: 'How many laps to finish.', autoStart: 'Starts by itself as soon as the hero is ready.', difficulty: 'How hard the opponents are.',
  weather: 'The weather it brings.', drift: 'How far it drifts, in metres.', global: 'Affects the whole level while it is on.',
  heals: 'Resting here restores health.', always: 'Always active, no channel needed.', note: 'The musical note it plays.',
  springy: 'The top is bouncy.', enable: 'Only runs while this channel is ON. Blank = always.', rate: 'How often, per second.',
  floor: 'Adds its own floor slab.', hole: 'The hole number on the course.', course: 'Name of the course it belongs to.',
  open: 'Which sides are open, or whether it starts open.', window: 'Seconds the chance stays open.', announce: 'Shows a message when it happens.',
  rank: 'Rank needed.', carry: 'Lets the hero bring gear, spells and pals along.', callsign: 'Radio name. Blank picks one.',
  startHeight: 'Starting height in metres.', fence: 'Distance to the fence in metres.', lift: 'How strongly it lifts upward.',
  every: 'Seconds between each time.', guard: 'How far it guards from home, in metres.', friendly: 'Only hurts foes, never the hero.',
  low: 'Height at its lowest, in metres.', high: 'Height at its highest, in metres.', burn: 'Seconds it keeps burning.',
  turn: 'Which way it turns.', activeAt: 'When it is active.', lanternReveal: 'A lantern\'s light makes it show.', small: 'A smaller version.',
  travel: 'How far it travels, in metres.', creature: 'Which creature it holds.', rearm: 'Seconds before it can fire again.',
  beat: 'Seconds per beat (0 = follows its channel).', mini: 'A small version.', meltRate: 'How fast it melts.',
  refreeze: 'Freezes again by itself in the cold.', bounce: 'How high things bounce off it.', cooldown: 'Seconds before it can act again.',
  rest: 'Seconds it stays stunned or resting.', tilt: 'Tilt in degrees.', needPower: 'How much power it needs to run.',
  depth: 'Depth in metres.', dizzy: 'Seconds it stays dizzy.', span: 'How far it slides each way, in metres.',
  variant: 'Which version of the part.', duty: 'Fraction of each cycle it is ON (0.5 = half the time).',
};
// key families (prefix / suffix) for the long tail of one-off props
const TIP_PATTERNS = [
  [/^m_/, (s) => `Mutator: ${low(s) || 'this twist'} while active.`],
  [/Channel$|^channel/i, (s) => `Channel for "${low(s) || 'this'}": parts and rules on the same channel react together. Empty = none.`],
  [/^(start|starts)[A-Z]/, (s) => `How it starts: ${low(s)}.`],
  [/(Time|Delay|Duration|Interval)$/, (s) => `${sl(s)} in seconds.`],
  [/(Radius|Range|Distance|Height|Width|Gap)$/, (s) => `${sl(s)} in metres.`],
  [/Speed$|^speed/i, (s) => `${sl(s)}: higher is faster.`],
  [/(Power|Force)$/, (s) => `${sl(s)}: higher is stronger.`],
  [/^(is|has|can|use|show|hide|auto|allow)[A-Z]/, (s) => `Turn on to ${low(s)}.`],
];
export function genericTip(key, spec, def) {
  const s = spec && typeof spec === 'object' && !Array.isArray(spec) ? spec : { default: spec };
  const g = GENERIC_TIPS[key];
  if (g) { const t = typeof g === 'function' ? g(s, def, key) : g; if (t) return t; }
  for (const [re, f] of TIP_PATTERNS) if (re.test(key)) { const t = f(s, def, key); if (t && !/:\s*\.$|^\s*\.|undefined/.test(t)) return t; }
  const L = sl(s), l = low(s), type = s.type || (typeof s.default === 'boolean' ? 'bool' : typeof s.default === 'number' ? 'number' : 'text');
  const unit = unitOf(key, s);
  if (type === 'number') return `${L || 'Value'}${unit ? ' in ' + UNIT_WORD[unit] : ''}. Drag the slider for the usual range or type an exact value.`;
  if (type === 'bool') return l ? `Turn on for: ${l}.` : 'Click to switch on or off.';
  if (type === 'select') return `${L || 'Option'}: pick one; the editor shows the change at once.`;
  if (type === 'channel') return `${L || 'Channel'}: parts and rules on the same channel act together.`;
  if (type === 'parttype') return `${L || 'Part'}: pick which part it uses.`;
  if (type === 'color') return `${L || 'Colour'}: pick a colour or click a swatch.`;
  if (type === 'vec3') return `${L || 'Offset'} in metres (X, Y, Z) from the part.`;
  return `${L || 'Text'}: type a word or short phrase. Leave blank for the default.`;
}
// the tip PropsPanel shows: the def's own text first, then the generic table
export function tipFor(key, spec, def) {
  const s = spec && typeof spec === 'object' && !Array.isArray(spec) ? spec : null;
  const own = s && [s.tip, s.hint, s.desc, s.note].find((t) => typeof t === 'string' && t.trim());
  return own || genericTip(key, spec, def);
}
// @pure-end

// ------------------------------------------------------------------------------------------------ styles (owned here)
const PROPS_CSS = `
.tb-numctl{display:flex;align-items:center;gap:6px;flex:1;min-width:0;position:relative}
.tb-numctl .tb-num{width:62px}
.tb-numctl.nounit .tb-num{width:58px}
.tb-numbox{position:relative;flex:none;display:flex;align-items:center}
.tb-numbox .tb-num{padding-right:16px}
.tb-numbox .tb-unit{position:absolute;right:6px;top:50%;transform:translateY(-50%);font:800 9.5px var(--font);color:var(--ink3);pointer-events:none}
.tb-numbox.nounit .tb-num{padding-right:4px}
.tb-num.wide{flex:1}
.tb-numctl.over .tb-range{background:linear-gradient(90deg,#8a5cf6 var(--p,50%),var(--soft2) var(--p,50%))}
.tb-numctl.over .tb-range::-webkit-slider-thumb{border-color:#8a5cf6}
.tb-num.bad,.tb-numctl.shake .tb-num{border-color:#ff7a59!important;animation:tbShake .32s}
@keyframes tbShake{0%,100%{transform:translateX(0)}20%{transform:translateX(-4px)}45%{transform:translateX(4px)}70%{transform:translateX(-2px)}}
.tb-limit{margin:-2px 0 6px 88px;font:700 11px/1.3 var(--font);color:#c4521c;display:flex;gap:5px;align-items:flex-start;animation:tbFadeIn .2s}
.tb-limit.info{color:#6b55c9}
@keyframes tbFadeIn{from{opacity:0;transform:translateY(-3px)}to{opacity:1}}
.tb-row > label.scrub{cursor:ew-resize}
.tb-row > label.scrub:hover{color:var(--blue2)}
.tb-reset{flex:none;width:20px;height:20px;border:0;border-radius:7px;background:transparent;color:var(--ink3);cursor:pointer;display:grid;place-items:center;padding:0;opacity:.75}
.tb-reset:hover{background:var(--soft2);color:var(--ink);opacity:1}
.tb-reset.ph{visibility:hidden}
.tb-some{font:800 9px var(--font);color:#4d6bd8;background:#e8eeff;border-radius:6px;padding:0 5px;margin-left:4px;vertical-align:1px;white-space:nowrap}
.tb-xsec{margin-top:12px;border-radius:14px;background:var(--soft);box-shadow:0 0 0 1.5px var(--line) inset;overflow:hidden}
.tb-xsec-h{display:flex;align-items:center;gap:7px;padding:7px 8px 7px 10px;cursor:pointer;user-select:none;min-height:36px}
.tb-xsec-h:hover{background:var(--soft2)}
.tb-xsec-ico{flex:none;width:24px;height:24px;border-radius:8px;display:grid;place-items:center;color:#fff;background:var(--xs,#4d8dff)}
.tb-xsec-t{font:900 12.5px var(--font);color:var(--ink);flex:none}
.tb-xsec-s{flex:1;min-width:0;font:700 11px var(--font);color:var(--ink3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tb-xsec.on .tb-xsec-s{color:var(--xs,#4d8dff)}
.tb-xsec-car{flex:none;color:var(--ink3);transition:transform .15s;display:grid}
.tb-xsec.open .tb-xsec-car{transform:rotate(90deg)}
.tb-xsec-b{padding:2px 10px 10px;background:#fff;border-top:1.5px solid var(--line)}
.tb-xsec-b .tb-row > label{width:76px}
.tb-xsec-open{flex:none;border:0;border-radius:8px;height:24px;padding:0 7px;background:#fff;color:var(--ink2);font:800 10.5px var(--font);cursor:pointer;display:flex;align-items:center;gap:3px;box-shadow:0 0 0 1.5px var(--line) inset}
.tb-xsec-open:hover{color:var(--ink);box-shadow:0 0 0 1.5px var(--blue) inset}
.tb-quick{display:flex;flex-wrap:wrap;gap:5px;padding-top:8px}
.tb-quick button{border:0;border-radius:10px;height:30px;padding:0 9px;background:var(--soft);color:var(--ink);font:800 11.5px var(--font);cursor:pointer;display:flex;align-items:center;gap:4px;transition:transform .08s,background .1s}
.tb-quick button:hover{background:var(--soft2);transform:translateY(-1px)}
.tb-quick button.primary{background:var(--xs,#4d8dff);color:#fff}
.tb-quick button.danger{color:#d8434a}
.tb-xnote{margin:8px 0 2px;font:600 11.5px/1.35 var(--font);color:var(--ink2)}
.tb-xsum{margin:8px 0 6px;padding:7px 9px;border-radius:10px;background:color-mix(in srgb,var(--xs,#4d8dff) 10%,#fff);font:800 12px/1.35 var(--font);color:var(--ink)}
.tb-chips{display:flex;flex-wrap:wrap;gap:5px;flex:1;min-width:0}
.tb-gchip{display:inline-flex;align-items:center;gap:4px;height:26px;padding:0 4px 0 9px;border-radius:9px;background:var(--gc,#8a5cf6);color:#fff;font:800 11.5px var(--font);max-width:100%}
.tb-gchip b{font:900 10px var(--font);background:rgba(255,255,255,.25);border-radius:6px;padding:1px 5px}
.tb-gchip span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tb-gchip button{border:0;background:transparent;color:#fff;opacity:.8;cursor:pointer;width:18px;height:18px;border-radius:6px;display:grid;place-items:center;padding:0}
.tb-gchip button:hover{opacity:1;background:rgba(0,0,0,.15)}
.tb-gchip.part{opacity:.65}
.tb-gadd{display:flex;gap:5px;margin-top:6px}
.tb-gadd .tb-text{height:30px}
.tb-gadd button{flex:none}
.tb-pid{font:700 10.5px var(--font);color:var(--ink3);margin-top:6px}
`;
let cssDone = false;
function injectCss() { if (cssDone || typeof document === 'undefined' || !document.head) return; cssDone = true; try { document.head.append(h('style', { id: 'tb-v203-props' }, PROPS_CSS)); } catch (e) {} }

// ------------------------------------------------------------------------------------------------ helpers
export const CHANNEL_COLORS = { A: '#ff5a5a', B: '#ff9a2e', C: '#e5b800', D: '#3fb950', E: '#16a99c', F: '#4d8dff', G: '#8a5cf6', H: '#e9559b' };
const SWATCH_NAMES = ['Red', 'Orange', 'Yellow', 'Green', 'Teal', 'Blue', 'Purple', 'Pink'];
const SWATCHES = [0xff4d4d, 0xff9a2e, 0xffd23f, 0x52d06a, 0x2ec4b6, 0x4d8dff, 0x9b6bff, 0xff7ab8, 0xffffff, 0x8d96a3, 0xb57a43, 0x222233];
const same = (vals) => vals.every((v) => JSON.stringify(v) === JSON.stringify(vals[0]));
const toHex = (v) => { if (typeof v === 'number') return '#' + (v >>> 0).toString(16).padStart(6, '0').slice(-6); if (typeof v === 'string' && /^#?[0-9a-f]{6}$/i.test(v)) return v[0] === '#' ? v : '#' + v; return '#ffffff'; };
const fromHex = (hex, like) => (typeof like === 'number' ? parseInt(hex.slice(1), 16) : hex);
const decimals = (step) => (step >= 1 ? 0 : step >= 0.1 ? 1 : step >= 0.01 ? 2 : 3);
const fmt = (v, step = 0.01) => (+(+v).toFixed(Math.max(decimals(step), Math.abs(+v) < 1 && +v !== 0 ? 2 : 0))).toString();
const snapStep = (x, step) => (step > 0 ? +(Math.round(x / step) * step).toFixed(6) : x);
const clampTo = (x, [a, b]) => Math.min(b, Math.max(a, x));
const nice = (x) => (Math.abs(x) >= 1e5 ? x.toExponential(1) : +(+x).toFixed(2));

function row(label, ctl, mixed, tip, extra = {}) {
  return h('div', { class: 'tb-row' + (extra.cls ? ' ' + extra.cls : ''), dataset: extra.key ? { key: extra.key } : undefined },
    h('label', { ...(tip ? { 'data-tip': label, 'data-sub': tip } : {}), class: extra.scrub ? 'scrub' : undefined, ...(String(label).split(/\s+/).some(w=>w.length>=11)?{style:{width:'94px'}}:{}) }, label, mixed ? h('span', { class: 'tb-mixed' }, 'mixed') : null, extra.some ? h('span', { class: 'tb-some', 'data-tip': 'Only some selected parts have this', 'data-sub': 'Changes reach only those parts' }, extra.some) : null),
    h('div', { class: 'tb-ctl' }, ctl, extra.reset || null));
}
// props without a label still get a readable one ("resetBall" -> "Reset ball", "hp" -> "HP")
const ABBR = { hp: 'HP', id: 'ID', ui: 'UI', fx: 'FX', xp: 'XP', npc: 'NPC', bpm: 'BPM', fov: 'Field of view' };
export const humanKey = (k) => ABBR[k] || String(k).replace(/^m_/, '').replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/_/g, ' ').toLowerCase().replace(/^./, (c) => c.toUpperCase());
const propLabel = (k, s) => s?.label || humanKey(k);
function sec(title, ...kids) { return h('div', { class: 'tb-sec' }, h('div', { class: 'tb-sec-title' }, title), ...kids); }

// limit feedback that survives the re-render a commit causes (editor_ux 11.3)
let pendingNote = null; // {key, text, kind, t}
function noteFor(key) { if (pendingNote && pendingNote.key === key && performance.now() - pendingNote.t < 3200) return h('p', { class: 'tb-limit' + (pendingNote.kind === 'info' ? ' info' : ''), html: icon(pendingNote.kind === 'info' ? 'info' : 'warn', 13) + '<span>' + pendingNote.text + '</span>' }); return null; }
function setNote(key, text, kind = 'warn') { pendingNote = { key, text, kind, t: performance.now() }; }

// ------------------------------------------------------------------------------------------------ controls
// spec: def.props[k]; vals: current values (one per selected part); io: {live(v), commit(v), commitEach?(fn(old) -> new)}
// opts: {key, label} (units, limit notes, scrub)
let ownGoals = {}; // the quests and shared goals of the open level (spec.from: 'quests' | 'goals')
let ownStats = null; // the stats of the open level, for an option that asks for one (spec.stats)
let labelFor = null; // (value) -> nicer label for select options that are part ids (set by renderProps)
export function control(spec, vals, io, opts = {}) {
  injectCss();
  const mixed = !same(vals); const v = vals[0] ?? spec.default; const type = spec.type || 'number';
  if (spec.petShelf) return h('button',{class:'tb-act primary',style:{maxWidth:'100%',whiteSpace:'normal',height:'auto',padding:'7px 10px',overflowWrap:'anywhere'},title:'Browse all 180 pets',onclick:async()=>{const {petShelf}=await import('./PetShelf.js');petShelf(v,id=>io.commit(id))}},mixed?'Choose pet…':String(v)+' ▾');
  if (type === 'number') return numberControl(spec, vals, io, opts);
  if (type === 'bool') {
    const t = h('button', { class: 'tb-toggle' + (mixed ? ' mixed' : v ? ' on' : ''), 'aria-pressed': String(!!v), 'data-tip': mixed ? 'Click to turn on for all' : v ? 'Click to turn off' : 'Click to turn on', onclick: () => io.commit(mixed ? true : !v) });
    return [t, h('span', { style: { font: '800 12px var(--font)', color: 'var(--ink3)' } }, mixed ? 'mixed' : v ? 'On' : 'Off')];
  }
  if (type === 'select') {
    let opts2 = (spec.from ? [{ value: '', label: 'Choose one\u2026' }, ...Object.entries(ownGoals[spec.from] || {}).filter(([, x]) => x).map(([value, x]) => ({ value, label: x.name || value }))] : spec.stats ? [...(ownStats || spec.options.filter((o) => o !== 'any')), ...(spec.options.includes('any') ? ['any'] : [])] : spec.options || []).map((o) => (typeof o === 'object' ? o : { value: o, label: labelFor?.(o) || String(o).replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase()) }))
      .map((o) => (o && o.value === '' && !String(o.label ?? '').trim() ? { ...o, label: 'None' } : o)); // '' options used to show as a blank ro
    opts2 = curateOptions(opts2); // legacy library off: no legacy pieces, worlds or showcases on offer (the value already set stays)
    if (!mixed && v !== undefined && v !== null && !opts2.some((o) => o.value === v)) opts2.unshift({ value: v, label: labelFor?.(v) || String(v).replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase()) });
    if(spec.searchable&&opts2.length>20){
      const list=h('select',{class:'tb-select',style:{width:'100%',minWidth:'0'},onchange:e=>{const opt=opts2[Number(e.target.value)];if(opt)io.commit(opt.value)}});
      const populate=term=>{
        list.replaceChildren();
        const q=term.toLowerCase().trim().split(/\s+/);
        list.add(h('option',{value:'',disabled:true,selected:true},'Choose projectile'));
        opts2.forEach((opt,i)=>{
          const key=(opt.label+' '+opt.value).toLowerCase();
          if(q.every(word=>key.includes(word)))list.add(h('option',{value:String(i),selected:!mixed&&opt.value===v},opt.label));
        });
        list.disabled=list.options.length===1;
        if(list.disabled)list.options[0].textContent='No matches';
      };
      populate('');
      return h('div',{style:{display:'grid',gap:'4px',minWidth:'0',width:'100%'}},
       h('input',{type:'search',class:'tb-input',style:{width:'100%',minWidth:'0',boxSizing:'border-box'},placeholder:'Filter shots', 'aria-label':'Filter projectiles',oninput:e=>populate(e.target.value)}),list);
    }
    return h('select', { class: 'tb-select', onchange: (e) => { const o = opts2[e.target.selectedIndex - (mixed ? 1 : 0)]; if (o) io.commit(o.value); } },
      mixed ? h('option', { selected: true, disabled: true }, '— mixed —') : null, opts2.map((o) => h('option', { selected: !mixed && o.value === v }, o.label)));
  }
  if (type === 'color') {
    const c = h('input', { class: 'tb-color', type: 'color', value: toHex(v) });
    c.addEventListener('input', () => io.live(fromHex(c.value, spec.default ?? v)));
    c.addEventListener('change', () => io.commit(fromHex(c.value, spec.default ?? v)));
    const sw = h('div', { class: 'tb-swatches' }, SWATCHES.slice(0, 8).map((n, i) => h('button', { style: { background: toHex(n) }, 'data-tip': SWATCH_NAMES[i], 'aria-label': SWATCH_NAMES[i], onclick: () => io.commit(fromHex(toHex(n), spec.default ?? v)) })));
    return [c, sw];
  }
  if (type === 'vec3') {
    // per-axis multi-edit: an axis typed while the selection is mixed changes only that axis of every part
    const cols = [0, 1, 2].map((i) => vals.map((x) => (Array.isArray(x) ? x[i] : (Array.isArray(spec.default) ? spec.default[i] : 0))));
    const shown = cols.map((c) => (same(c) ? c[0] : null));
    return vec3Inputs(shown, (i, r) => {
      if (io.commitEach) io.commitEach((old) => { const n = Array.isArray(old) ? [...old] : Array.isArray(spec.default) ? [...spec.default] : [0, 0, 0]; n[i] = +applyTyped(r, n[i]).toFixed(3); return n; });
      else { const n = Array.isArray(v) ? [...v] : [0, 0, 0]; n[i] = applyTyped(r, n[i]); io.commit(n); }
    }, spec.step ?? 0.5, 'm');
  }
  if (type === 'channel') {
    const list = [...CHANNELS]; if (!mixed && typeof v === 'string' && v && !list.includes(v)) list.push(v);
    return h('div', { class: 'tb-channels' }, list.map((ch) => h('button', { class: !mixed && v === ch ? 'on' : '', style: { background: CHANNEL_COLORS[ch] || '#5b6488' }, 'data-tip': 'Channel ' + ch, 'data-sub': 'Switches, doors and rules on the same channel are linked. Click again to clear.', onclick: () => io.commit(!mixed && v === ch && spec.default !== ch ? (spec.default ?? '') : ch) }, ch.length > 2 ? ch.slice(0, 2) : ch)));
  }
  if (type === 'parttype') return null; // built by caller (needs registry)
  // text
  const t = h('input', { class: 'tb-text', type: 'text', value: mixed ? '' : v ?? '', placeholder: mixed ? '— mixed —' : spec.placeholder || '', spellcheck: 'false' });
  t.addEventListener('change', () => io.commit(t.value));
  t.addEventListener('keydown', (e) => { if (e.key === 'Enter') t.blur(); if (e.key === 'Escape') { t.value = mixed ? '' : v ?? ''; t.blur(); } });
  return t;
}

function numberControl(spec, vals, io, opts) {
  const key = opts.key || spec.label || '';
  const mixed = !same(vals); const v0 = vals[0] ?? spec.default ?? 0;
  const unit = unitOf(opts.key, spec);
  const { soft, hard, slider } = ranges(spec, unit);
  const step = spec.step ?? (soft[1] - soft[0] <= 2 ? 0.05 : soft[1] - soft[0] <= 20 ? 0.1 : 0.5);
  const badge = UNIT_BADGE[unit] || '';
  const say = (x, s) => (spec.zero && +x === 0 ? spec.zero : fmt(x, s)), read = (t, u) => (spec.zero && t.trim().toLowerCase() === spec.zero.toLowerCase() ? { ok: true, value: 0 } : parseTyped(t, u)); // zero: the word for 0, such as Auto
  const num = h('input', { class: 'tb-num', type: 'text', inputmode: 'decimal', spellcheck: 'false', value: mixed ? '' : say(v0, step), placeholder: mixed ? 'mixed' : '',
    'data-tip': mixed ? 'Type a value for all, or +=1 / *2 to change each from its own value' : 'Type a value' + (badge ? ` (units like ${unit === 's' ? '500ms or 2min' : unit === 'm' ? '50cm' : unit === 'deg' ? '1/4 turn' : badge} work)` : '') + '. ↑ ↓ step, Shift ×10', 'aria-label': opts.label || key });
  const box = h('div', { class: 'tb-numbox' + (badge ? '' : ' nounit') }, num, badge ? h('span', { class: 'tb-unit' }, badge) : null);
  const wrap = h('div', { class: 'tb-numctl' });
  let rng = null;
  let lo = soft[0], hi = soft[1];
  const stretch = (x) => { if (!rng) return; if (x > hi) hi = x; if (x < lo) lo = x; rng.min = lo; rng.max = hi; wrap.classList.toggle('over', x > soft[1] + 1e-9 || x < soft[0] - 1e-9); };
  const pct = (x) => ((clampTo(x, [lo, hi]) - lo) / (hi - lo || 1)) * 100 + '%';
  const shake = () => { wrap.classList.remove('shake'); void wrap.offsetWidth; wrap.classList.add('shake'); };
  const limitText = (x, c) => (c < x ? `Stops at ${nice(c)}${badge}: ${spec.hardWhy || 'the most this part can take'}.` : `Stops at ${nice(c)}${badge}: ${spec.hardWhy || 'the least this part can take'}.`);
  // commit one typed / stepped value (number or {op,n}); clamps to the hard range with feedback
  const commitTyped = (r) => {
    if (!r.ok) { num.classList.add('bad'); shake(); setTimeout(() => num.classList.remove('bad'), 900); if (r.why === 'unit') opts.ui?.toast?.(`That is a ${r.dim}; this setting is in ${UNIT_WORD[unit] || 'plain numbers'}`, 'info', 1800); return; }
    if (r.op && mixed && io.commitEach) {
      let hit = null;
      io.commitEach((old) => { const x = applyTyped(r, old ?? spec.default ?? 0); const c = clampTo(x, hard); if (c !== x) hit = [x, c]; return +c.toFixed(4); });
      if (hit) setNote(key, limitText(hit[0], hit[1]));
      return;
    }
    const x = applyTyped(r, v0); const c = clampTo(x, hard);
    if (c !== x) { setNote(key, limitText(x, c)); shake(); }
    else if (slider && (c > soft[1] + 1e-9 || c < soft[0] - 1e-9)) setNote(key, `Past the usual ${nice(soft[0])}–${nice(soft[1])}${badge} range: fine, just check it in play.`, 'info');
    num.value = say(c, step); stretch(c); if (rng) { rng.value = c; rng.style.setProperty('--p', pct(c)); }
    io.commit(+c.toFixed(4));
  };
  num.addEventListener('change', () => { if (num.value.trim() === '' && mixed) return; commitTyped(read(num.value, unit)); });
  num.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { num.blur(); return; }
    if (e.key === 'Escape') { num.value = mixed ? '' : say(v0, step); num.blur(); return; }
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault(); const k = (e.shiftKey ? 10 : e.altKey ? 0.1 : 1) * step * (e.key === 'ArrowUp' ? 1 : -1);
      if (mixed && io.commitEach) { commitTyped({ ok: true, op: '+', n: k }); return; }
      const cur = read(num.value, unit); const base = cur.ok && !cur.op ? cur.value : +v0;
      const x = snapStep(clampTo(base + k, hard), Math.min(step, Math.abs(k))); num.value = say(x, step); stretch(x);
      if (rng) { rng.value = x; rng.style.setProperty('--p', pct(x)); }
      io.live(x); clearTimeout(num._t); num._t = setTimeout(() => io.commit(x), 450);
    }
  });
  if (slider) {
    rng = h('input', { class: 'tb-range', type: 'range', min: lo, max: hi, step, value: mixed ? (lo + hi) / 2 : v0, 'aria-label': (opts.label || key) + ' slider' });
    if (!mixed) stretch(+v0);
    rng.style.setProperty('--p', pct(mixed ? (lo + hi) / 2 : +v0));
    if (mixed) rng.style.opacity = '0.6';
    rng.addEventListener('input', () => { const x = +rng.value; num.value = say(x, step); rng.style.setProperty('--p', pct(x)); rng.style.opacity = ''; wrap.classList.toggle('over', x > soft[1] + 1e-9 || x < soft[0] - 1e-9); io.live(x); });
    rng.addEventListener('change', () => io.commit(+rng.value));
    wrap.append(rng);
  } else num.classList.add('wide'), box.style.flex = '1';
  wrap.append(box);
  // scrub: drag the row label (attached by the caller through wrap._scrub)
  wrap._scrub = (labelEl) => {
    if (!labelEl) return;
    labelEl.classList.add('scrub');
    labelEl.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return; e.preventDefault();
      const x0 = e.clientX; const base = mixed ? null : +v0; let moved = false; let last = base;
      const per = (hi - lo) / 220 || step; // full soft range in ~220 px
      const mv = (ev) => {
        const dx = ev.clientX - x0; if (!moved && Math.abs(dx) < 3) return; moved = true; document.body.style.cursor = 'ew-resize';
        const k = (ev.shiftKey ? 0.1 : 1) * per * dx;
        if (base === null) return; // mixed: scrub needs one value; type +=/-= instead
        last = snapStep(clampTo(base + k, hard), ev.shiftKey ? step / 10 : step); num.value = say(last, step); stretch(last);
        if (rng) { rng.value = last; rng.style.setProperty('--p', pct(last)); }
        io.live(last);
      };
      const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); document.body.style.cursor = ''; if (moved && last !== null && last !== base) io.commit(last); };
      addEventListener('pointermove', mv); addEventListener('pointerup', up);
    });
  };
  return wrap;
}
function vec3Inputs(vals, onSet, step = 0.5, unit = 'm') {
  return h('div', { class: 'tb-vec' }, ['x', 'y', 'z'].map((ax, i) => {
    const inp = h('input', { type: 'text', inputmode: 'decimal', spellcheck: 'false', value: vals[i] === null || vals[i] === undefined ? '' : fmt(vals[i]), placeholder: vals[i] === null ? '—' : '', 'aria-label': ax.toUpperCase(),
      'data-tip': ax.toUpperCase() + (unit ? ' in metres' : ''), 'data-sub': vals[i] === null ? 'Mixed: type +=1 to shift each part, or a value for all' : 'Type a value, +=1, 50cm… ↑ ↓ step' });
    const cur = () => (vals[i] === null || vals[i] === undefined ? 0 : vals[i]);
    inp.addEventListener('change', () => { const r = parseTyped(inp.value, unit); if (!r.ok) { if (inp.value.trim()) { inp.classList.add('bad'); setTimeout(() => inp.classList.remove('bad'), 900); } return; } onSet(i, r); });
    inp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') inp.blur();
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); const k = (e.shiftKey ? 10 : e.altKey ? 0.1 : 1) * step * (e.key === 'ArrowUp' ? 1 : -1); onSet(i, { ok: true, op: '+', n: k }); if (vals[i] !== null) inp.value = fmt(cur() + k); }
    });
    return h('label', { class: 'tb-axis ax-' + ax }, h('span', {}, ax.toUpperCase()), inp);
  }));
}
export function partTypeSelect(ed, spec, vals, io) {
  const mixed = !same(vals); const v = vals[0] ?? spec.default;
  const defs = ed.defs.filter((d) => (!spec.category || d.category === spec.category || (Array.isArray(spec.category) && spec.category.includes(d.category))) && (!d.hidden || d.id === v));
  const opts = [{ id: '', label: '(nothing)' }, ...defs];
  return h('select', { class: 'tb-select', onchange: (e) => { const o = opts[e.target.selectedIndex - (mixed ? 1 : 0)]; if (o) io.commit(o.id); } },
    mixed ? h('option', { selected: true, disabled: true }, '— mixed —') : null, opts.map((d) => h('option', { selected: !mixed && (d.id || '') === (v || '') }, d.label || d.id)));
}

// ------------------------------------------------------------------------------------------------ multi-edit
// every editable prop key across the selection: shared (in every def, same type) first, then partial (in 2+ parts or 1 kind)
// spec.hideIf(part) / spec.showIf(part) (def authors, e.g. hide old travel props once a part has $motion): a row disappears when
// it is hidden for every selected part that has it. A throwing rule never hides anything.
export function propVisible(spec, part) {
  if (spec?.legacy && legacyHidden()) return false; // offered only with Settings > Show legacy library
  try {
    if (typeof spec?.hideIf === 'function' && spec.hideIf(part)) return false;
    if (typeof spec?.showIf === 'function' && !spec.showIf(part)) return false;
  } catch (e) {}
  return true;
}
export function propUnion(defs, parts = null) {
  const map = new Map(); // key -> {spec, n, type}
  defs.forEach((d) => {
    for (const [k, s0] of Object.entries(d?.props || {})) {
      if (k.startsWith('$') || k.startsWith('_')) continue;
      const s = propSpec(s0); if (s.hidden) continue; const type = s.type || 'number';
      const e = map.get(k);
      if (!e) map.set(k, { key: k, spec: s, type, n: 1, defs: new Set([d]) });
      else if (e.type === type) { e.n++; e.defs.add(d); }
      else e.conflict = true;
    }
  });
  let all = [...map.values()].filter((e) => !e.conflict);
  if (parts?.length) all = all.filter((e) => { const sel = parts.filter((p) => [...e.defs].some((d) => d.id === p.type)); return !sel.length || sel.some((p) => propVisible(e.spec, p)); });
  return { shared: all.filter((e) => e.n === defs.length), partial: all.filter((e) => e.n < defs.length) };
}

// ------------------------------------------------------------------------------------------------ $-prop sections
const sections = new Map(); // id -> def (registered by other streams)
const secListeners = new Set();
export const PROP_SECTION_IDS = ['motion', 'behaviour', 'group', 'existence'];
export function registerPropSection(def) {
  if (!def || typeof def.id !== 'string' || typeof def.render !== 'function') { console.warn('[PropsPanel] registerPropSection needs {id, render(el, ctx)}', def); return () => {}; }
  const d = { order: 100, ...def }; sections.set(def.id, d); for (const f of secListeners) { try { f(); } catch (e) {} }
  return () => { if (sections.get(def.id) === d) { sections.delete(def.id); for (const f of secListeners) { try { f(); } catch (e) {} } } };
}
export function listPropSections() { return [...sections.values()]; }
export function onPropSectionsChange(fn) { secListeners.add(fn); return () => secListeners.delete(fn); }
let secOpen = null; // id -> bool (persisted)
function secIsOpen(id, dflt) { if (!secOpen) { try { secOpen = { ...(readUiPrefs().propSecs || {}) }; } catch (e) { secOpen = {}; } } return id in secOpen ? !!secOpen[id] : dflt; }
function secSetOpen(id, v) { secIsOpen(id, v); secOpen[id] = !!v; try { writeUiPrefs({ propSecs: secOpen }); } catch (e) {} }

const MOTION_LABEL = { path: 'Follows a path', line: 'Back and forth', orbit: 'Orbits', spin: 'Spins', bob: 'Bobs', swing: 'Swings', wave: 'Waves along', pivot: 'Hinges' };
const MODE_LABEL = { loop: 'Loops', pingpong: 'There and back', once: 'Once', onSignal: 'While a channel is on' };
const AI_LABEL = { native: 'Its own way', path: 'Follow a path', pace: 'Pace back and forth', loop: 'Walk a loop', circle: 'Walk in a circle', sentry: 'Sentry: turn and watch', timed: 'Act on a beat', hop: 'Hop back and forth', guard: 'Guard its spot' };
const AGGRO_LABEL = { native: 'Its own way', never: 'Never (obstacle-course)', inZone: 'Only inside its zone' };
const FACING_LABEL = { travel: 'Where it walks', fixed: 'Keep facing', player: 'Toward the hero' };
const GROUP_COLORS = ['#8a5cf6', '#2ec4b6', '#ff9a2e', '#e9559b', '#4d8dff', '#3fb950', '#e5b800', '#ff5a5a'];
const groupColor = (name) => { let x = 0; for (const c of String(name)) x = (x * 31 + c.charCodeAt(0)) >>> 0; return GROUP_COLORS[x % GROUP_COLORS.length]; };
const groupsOf = (p) => { const g = p?.props?.$group; return Array.isArray(g) ? g.filter((x) => typeof x === 'string' && x) : typeof g === 'string' && g ? [g] : []; };
const fmtS = (x) => (x >= 10 ? Math.round(x) : +(+x).toFixed(1));

export function describeMotion(m) {
  if (!m || typeof m !== 'object') return 'Still';
  const s = normalizeMotion(m); const t = s.timing === 'speed' ? `${fmtS(s.speed)} m/s` : `${fmtS(s.period)} s a cycle`;
  const parts = [MOTION_LABEL[s.kind] || 'Moves', s.track ? `on “${s.track}”` : '', s.kind === 'bob' || s.kind === 'wave' ? `${fmtS(s.amp)} m` : '', s.kind === 'orbit' ? `${fmtS(s.radius ?? 3)} m round` : '',
    LEG.has(s.kind) || s.kind === 'path' ? (MODE_LABEL[s.mode] || '').toLowerCase() : s.mode === 'onSignal' ? 'while its channel is on' : '', t,
    s.startOn === 'touch' ? 'starts when touched' : s.startOn === 'rule' ? 'starts by a rule' : '', s.channel ? `channel ${s.channel}` : ''];
  return parts.filter(Boolean).join(', ').replace(/^./, (c) => c.toUpperCase());
}
const LEG = new Set(['line', 'wave', 'pivot']);
const LEGACY_MOVERS = new Set(['moving_platform', 'elevator', 'signal_platform']); // move by their own props (Mover.legacyMotion)
export function describeAI(a) {
  if (!a || typeof a !== 'object' || !a.mode || a.mode === 'native') return 'Its own way';
  const ag = AI_AGGRO.includes(a.aggro) ? a.aggro : 'never';
  return [AI_LABEL[a.mode] || a.mode, ag === 'never' ? 'ignores the hero' : ag === 'inZone' ? 'chases inside its zone' : '', a.zone ? `zone “${a.zone}”` : ''].filter(Boolean).join(', ');
}
// sensible one-click motion presets (editor_ux 4: the first click already works in play)
const MOTION_PRESETS = [
  { id: 'line', label: 'Back and forth', icon: 'move', spec: { kind: 'line' } },
  { id: 'bob', label: 'Bob', icon: 'up', spec: { kind: 'bob', amp: 0.5, period: 2 } },
  { id: 'spin', label: 'Spin', icon: 'rotate', spec: { kind: 'spin', period: 4 } },
  { id: 'orbit', label: 'Orbit', icon: 'restart', spec: { kind: 'orbit', radius: 3, period: 6 } },
  { id: 'swing', label: 'Swing', icon: 'rotateL', spec: { kind: 'swing', amp: 45, period: 3 } },
  { id: 'path', label: 'Square loop', icon: 'pathBrush', spec: { kind: 'path', pts: [[0, 0, 0], [4, 0, 0], [4, 0, 4], [0, 0, 4]], closed: true, curve: 'round', speed: 2 } },
];
const AI_PRESETS = [
  { label: 'Pace a ledge', spec: { mode: 'pace', aggro: 'never', range: 3 } },
  { label: 'Circle', spec: { mode: 'circle', aggro: 'never', radius: 3, period: 6 } },
  { label: 'Sentry', spec: { mode: 'sentry', aggro: 'never', arc: 90, period: 3 } },
  { label: 'Hop', spec: { mode: 'hop', aggro: 'never', dist: 2, hops: 3 } },
  { label: 'Guard', spec: { mode: 'guard', aggro: 'native', radius: 5 } },
];

// built-in bodies (another stream's registerPropSection with the same id replaces the body; header, collapse and Open button stay)
const BUILTIN = {
  motion: {
    title: 'Motion', icon: 'motion', color: '#16a99c', order: 10,
    on: (c) => c.has('$motion'),
    summary: (c) => { const v = c.values('$motion').filter(Boolean); if (!v.length) { let leg = null; try { leg = c.parts.length === 1 && LEGACY_MOVERS.has(c.parts[0].type) ? legacyMotion(c.parts[0]) : null; } catch (e) {} return leg ? 'Built-in: ' + describeMotion(leg).toLowerCase() : 'Still'; } const d = describeMotion(v[0]); return v.length < c.parts.length ? `${v.length} of ${c.parts.length} move` : c.multi && !same(v.map((m) => m.kind)) ? 'Mixed motion' : d; },
    render(el, c) {
      const vals = c.values('$motion'); const any = vals.filter(Boolean);
      const tool = getTool('motion');
      const quick = h('div', { class: 'tb-quick' }, MOTION_PRESETS.map((p) => h('button', { class: any.length && any.every((m) => m.kind === p.spec.kind) ? 'primary' : '', 'data-tip': p.label, 'data-sub': any.length ? 'Switch to this kind of motion' : 'Make it move like this right away (Preview or Play to see it)',
        html: icon(p.icon, 14) + p.label, onclick: () => c.set('$motion', (old) => ({ ...(old && old.kind === p.spec.kind ? old : {}), ...structuredClone(p.spec), ...(old?.channel ? { channel: old.channel } : {}) }), any.length ? 'Change motion' : 'Make it move') })));
      if (!any.length) {
        let leg = null; try { leg = !c.multi && LEGACY_MOVERS.has(c.parts[0].type) ? legacyMotion(c.parts[0]) : null; } catch (e) {}
        el.append(h('p', { class: 'tb-xnote' }, leg ? 'It already moves by its own settings above. A motion here replaces them with any path, orbit, spin or bob:' : c.multi ? `None of these ${c.parts.length} parts move yet. Pick a motion for all of them:` : 'This part stays still. Give it a motion with one click:'), quick);
        if (tool) el.append(h('div', { class: 'tb-quick' }, h('button', { class: 'primary', html: icon('motion', 14) + 'Draw a path…', 'data-tip': 'Motion tool', 'data-key': tool.keyLabel || 'M', onclick: () => c.ed.setTool('motion') })));
        return;
      }
      el.append(h('div', { class: 'tb-xsum' }, c.summary));
      const m = normalizeMotion(any[0]);
      const sameKind = any.every((x) => (x.kind || 'line') === (any[0].kind || 'line'));
      const field = (k) => any.map((x) => normalizeMotion(x)[k]);
      const patch = (k, label) => ({ live: (v) => c.live('$motion', (o) => (o ? { ...o, [k]: v } : o)), commit: (v) => c.patch('$motion', k, v, label), commitEach: (fn) => c.set('$motion', (o) => (o ? { ...o, [k]: fn(normalizeMotion(o)[k]) } : o), label) });
      const R = (label, spec, k, tip) => { const vs = field(k); const ctl = c.control({ type: 'number', label, ...spec }, vs, patch(k, label), { key: k, label }); const r = c.row(label, ctl, !same(vs), tip); ctl._scrub?.(r.querySelector('label')); return r; };
      const S = (label, k, opts, tip) => { const vs = field(k); return c.row(label, c.control({ type: 'select', options: opts }, vs, patch(k, label)), !same(vs), tip); };
      el.append(S('Kind', 'kind', Object.keys(MOTION_LABEL).map((k) => ({ value: k, label: MOTION_LABEL[k] })), 'What kind of movement. Every kind runs in Preview and in play.'));
      if (sameKind) {
        const k = m.kind;
        if (k === 'path' || LEG.has(k)) el.append(S('Repeat', 'mode', Object.keys(MODE_LABEL).map((x) => ({ value: x, label: MODE_LABEL[x] })), 'Loop round, go there and back, run once, or move only while a channel is on.'));
        else el.append(S('Runs', 'mode', [{ value: 'loop', label: 'Always' }, { value: 'onSignal', label: 'While a channel is on' }, { value: 'once', label: 'One cycle' }], 'Always moving, only while its channel is on, or one cycle then stop.'));
        el.append(S('Timing', 'timing', [{ value: 'speed', label: k === 'pivot' ? 'Degrees per second' : 'Speed' }, { value: 'period', label: 'Seconds per cycle' }], 'Set how fast by speed, or by how long one full cycle takes (handy for keeping parts in step).'));
        if (m.timing === 'speed') el.append(R('Speed', { min: 0.1, max: k === 'pivot' ? 360 : 12, soft: [0.1, k === 'pivot' ? 360 : 12], hard: [0, 200], step: 0.1, unit: k === 'pivot' ? 'deg/s' : 'm/s' }, 'speed', 'How fast it travels. Type past the slider for very fast movers.'));
        else el.append(R('Cycle', { min: 0.2, max: 30, soft: [0.2, 30], hard: [0.05, 36000], step: 0.1, unit: 's' }, 'period', 'Seconds for one full cycle. Equal cycles stay in step.'));
        if (k === 'bob' || k === 'wave') el.append(R('Height', { min: 0, max: 6, soft: [0, 6], hard: [0, 200], step: 0.1, unit: 'm' }, 'amp', 'How far up and down it moves.'));
        if (k === 'swing' || (k === 'spin' && m.mode !== 'loop')) el.append(R('Swing', { min: 0, max: 180, soft: [0, 180], hard: [0, 3600], step: 1, unit: 'deg' }, 'amp', 'How far it swings each way.'));
        if (k === 'orbit' || k === 'swing') el.append(R(k === 'orbit' ? 'Radius' : 'Arm', { min: 0, max: 12, soft: [0.5, 12], hard: [0, 500], step: 0.1, unit: 'm' }, 'radius', k === 'orbit' ? 'Size of the circle it travels round.' : 'Length of the swing arm.'));
        if (k === 'pivot') el.append(R('Angle', { min: -180, max: 180, soft: [-180, 180], hard: [-3600, 3600], step: 5, unit: 'deg' }, 'angle', 'How far it hinges open.'));
        if (k === 'bob' || k === 'spin' || k === 'swing' || k === 'pivot') el.append(S('Axis', 'axis', [{ value: 'y', label: k === 'bob' ? 'Up and down' : 'Upright (Y)' }, { value: 'x', label: 'Side to side (X)' }, { value: 'z', label: 'Front to back (Z)' }], 'The direction it moves or turns about, relative to the part.'));
        if (k === 'path' || LEG.has(k)) el.append(R('Pause', { min: 0, max: 5, soft: [0, 5], hard: [0, 600], step: 0.1, unit: 's' }, 'pause', 'Seconds it waits at each end.'));
        el.append(S('Facing', 'orient', [{ value: 'keep', label: 'Keep its facing' }, { value: 'follow', label: 'Face where it goes' }, { value: 'bank', label: 'Face and lean into turns' }], 'Whether it turns to face its direction of travel.'));
      }
      el.append(R('Offset', { min: 0, max: 1, soft: [0, 1], hard: [0, 1], step: 0.05, unit: 'x' }, 'phase', 'Shifts it along its cycle: give neighbours different offsets so they take turns.'));
      const so = any.map((x) => x.startOn || ''); el.append(c.row('Starts', c.control({ type: 'select', options: [{ value: '', label: 'Right away' }, { value: 'touch', label: 'When the hero touches it' }, { value: 'rule', label: 'When a rule starts it' }] }, so, { live() {}, commit: (v) => c.patch('$motion', 'startOn', v || undefined, 'Motion start') }), !same(so), 'Wait for the hero to step on it, or for a rule card ("start motion") to set it going.'));
      const ch = any.map((x) => x.channel || ''); el.append(c.row('Channel', c.control({ type: 'text', placeholder: 'none' }, ch, { live() {}, commit: (v) => c.patch('$motion', 'channel', String(v).trim() || undefined, 'Motion channel') }), !same(ch), 'Moves only while this channel is ON. Leave empty to move all the time.'));
      const cr = any.map((x) => x.carry !== false); el.append(c.row('Carries', c.control({ type: 'bool' }, cr, { live() {}, commit: (v) => c.patch('$motion', 'carry', v ? undefined : false, 'Carry riders') }), !same(cr), 'The hero and things standing on it ride along.'));
      el.append(h('div', { class: 'tb-quick' },
        tool ? h('button', { class: 'primary', html: icon('motion', 14) + 'Edit path', 'data-tip': 'Open the Motion tool', 'data-key': tool.keyLabel || 'M', onclick: () => c.ed.setTool('motion') }) : null,
        h('button', { class: 'danger', html: icon('close', 14) + 'Stop moving', 'data-tip': 'Remove the motion', onclick: () => c.set('$motion', undefined, 'Stop moving') })));
    },
  },
  behaviour: {
    title: 'Behaviour', icon: 'enemies', color: '#ef4b4b', order: 20,
    applies: (c) => c.defs.every((d) => d?.category === 'enemies'),
    on: (c) => c.values('$ai').some((a) => a && a.mode && a.mode !== 'native') ||
      c.values('$form').some(v=>v && v!=='auto') || c.values('$borrow').some(Boolean),
    summary: (c) => {
      const v = c.values('$ai'),f=c.values('$form').map(x=>x||'auto');
      if(!same(f)||!same(v.map((a) => a?.mode || 'native')))return 'Mixed behaviours';
      if(f[0]==='off')return 'Possession off';
      return forms[f[0]]?.[0] || (c.has('$borrow')?'Borrowing tuned':describeAI(v[0]));
    },
    render(el, c) {
      const supported=c.parts.filter(p=>roster.has(p.type)||hostGroups.has(p.type)&&p.props?.side!=='friendly');
      if(!supported.length)el.append(h('p',{class:'tb-xnote'},'This piece cannot be borrowed. Try a Wobbler, a Sniper Nest or another individual enemy.'));
      else if(supported.length<c.parts.length)el.append(h('p',{class:'tb-xnote'},'Select only playable enemies to tune possession.'));
      else{
        if(c.parts.some(p=>hostGroups.has(p.type)))el.append(h('p',{class:'tb-xnote'},
          'These settings apply to each playable enemy in the group. Allies and boss parts stay protected.'));
        if(c.parts.some(p=>p.type==='gulch_boiler_twins'))el.append(h('p',{class:'tb-xnote'},
          'These settings apply to both twins. Each keeps its own special move.'));
        const fv=c.values('$form').map(x=>x||'auto');
        const opts=[{value:'auto',label:'By species'},{value:'off',label:'Never'},...Object.entries(forms).map(([value,[label]])=>({value,label}))];
        el.append(c.row('Possession',c.control({type:'select',options:opts},fv,{live(){},commit:v=>c.set('$form',()=>v,'Possession')}),!same(fv),'Enable possession in Level Settings. By species uses the creature’s own movement and attack. A classic form replaces both and keeps its signature.'));
        if(fv.some(v=>v!=='off')){
          const tuning=c.values('$borrow');
          const selection=c.parts.map(p=>p.id).join(',');
          const panel=h('details',{open:c.ui.borrowTuning===selection,ontoggle:e=>{
            if(e.target.isConnected)c.ui.borrowTuning=e.target.open?selection:null;
          }},h('summary',{style:{cursor:'pointer'}},'While borrowed'));
          const add=(key,label,max,tip)=>{
            const flag=key==='signature',fallback=flag?true:1;
            const values=tuning.map(o=>o?.[key]??fallback);
            const spec=flag?{type:'bool'}:{type:'number',label,default:1,min:.25,max,step:.05,hard:[.25,max],unit:'×'};
            const control=c.control(spec,values,{
              live:v=>c.live('$borrow',o=>({...o,[key]:v})),
              commit:v=>c.set('$borrow',o=>{
                const next={...o,[key]:v};
                if(v===fallback)delete next[key];
                return Object.keys(next).length ? next : undefined;
              },label),
              commitEach:fn=>c.set('$borrow',o=>({...o,[key]:fn(o?.[key]??fallback)}),label)
            },{key,label});
            const row=c.row(label,control,!same(values),tip);
            control._scrub?.(row.querySelector('label'));panel.append(row);
          };
          add('pace','Pace',2,'Scales walking, flight and primary dashes. Fixed sentries still hold their ground.');
          add('reach','Reach',3,'Scales contact attacks, area effects and lookout sight range.');
          add('power','Damage',4,'Scales the damage of primary and signature attacks. Shoves stay nonlethal.');
          add('recovery','Recovery',3,'Scales the wait between attacks and the time to recharge a signature. Smaller values mean faster reuse.');
          add('signature','Signature',0,'Allow the creature’s unique sequence on Aim.');
          panel.append(h('div',{class:'tb-quick'},h('button',{onclick:()=>c.set('$borrow',undefined,'Reset possession tuning')},'Reset borrowed settings')));
          el.append(panel);
        }
      }
      const vals = c.values('$ai').map((a) => a || {});
      const mode = vals.map((a) => (AI_MODES.includes(a.mode) ? a.mode : 'native'));
      const patch = (k, label, fallback) => ({ live: (v) => c.live('$ai', (o) => ({ ...(o || {}), [k]: v })), commit: (v) => c.patch('$ai', k, v, label), commitEach: (fn) => c.set('$ai', (o) => ({ ...(o || {}), [k]: fn((o || {})[k] ?? fallback) }), label) });
      const R = (label, k, spec, dflt, tip) => { const vs = vals.map((a) => a[k] ?? dflt); const ctl = c.control({ type: 'number', label, default: dflt, ...spec }, vs, patch(k, label, dflt), { key: k, label }); const r = c.row(label, ctl, !same(vs), tip); ctl._scrub?.(r.querySelector('label')); return r; };
      el.append(h('div', { class: 'tb-quick' }, AI_PRESETS.map((p) => h('button', { class: same(mode) && mode[0] === p.spec.mode ? 'primary' : '', html: p.label, 'data-tip': p.label, 'data-sub': 'Clockwork patterns repeat exactly, perfect for obstacle courses',
        onclick: () => c.set('$ai', (o) => ({ ...(o || {}), ...structuredClone(p.spec) }), 'Behaviour: ' + p.label) }))));
      el.append(c.row('Pattern', c.control({ type: 'select', options: AI_MODES.map((m) => ({ value: m, label: AI_LABEL[m] || m })) }, mode, { live() {}, commit: (v) => c.set('$ai', (o) => (v === 'native' ? (o?.zone ? { mode: 'native', zone: o.zone, aggro: o.aggro } : undefined) : { ...(o || {}), mode: v }), 'Behaviour') }), !same(mode), 'How it moves. Clockwork patterns (pace, circle, sentry, hop…) repeat exactly every time.'));
      const m = same(mode) ? mode[0] : '';
      const ag = vals.map((a) => (AI_AGGRO.includes(a.aggro) ? a.aggro : (a.mode && a.mode !== 'native' ? 'never' : 'native')));
      el.append(c.row('Chases', c.control({ type: 'select', options: AI_AGGRO.map((x) => ({ value: x, label: AGGRO_LABEL[x] })) }, ag, { live() {}, commit: (v) => c.patch('$ai', 'aggro', v, 'Chasing') }), !same(ag), 'Whether it goes after the hero: never (a pure obstacle), only inside its zone, or its own way.'));
      if (m && m !== 'native') {
        el.append(R('Speed', 'speed', { min: 0.2, max: 8, step: 0.1, unit: 'm/s' }, m === 'guard' ? 3 : 2, 'Walking speed along its pattern.'));
        if (m === 'pace') el.append(R('Distance', 'range', { min: 0.5, max: 12, step: 0.25, unit: 'm' }, 3, 'How far it walks each way before turning.'));
        if (m === 'circle' || m === 'guard') el.append(R('Radius', 'radius', { min: 0.5, max: 12, step: 0.25, unit: 'm' }, m === 'guard' ? 5 : 3, m === 'guard' ? 'How close the hero must come before it reacts.' : 'Size of the circle it walks.'));
        if (['circle', 'sentry', 'timed', 'hop'].includes(m)) el.append(R('Cycle', 'period', { min: 0.3, max: 12, step: 0.1, unit: 's' }, { circle: 6, sentry: 3, timed: 2, hop: 1 }[m], 'Seconds per cycle. Equal cycles keep a row of enemies in step.'));
        if (m === 'sentry') el.append(R('Sweep', 'arc', { min: 0, max: 360, step: 5, unit: 'deg' }, 90, 'How far it turns while watching.'));
        if (m === 'hop') el.append(R('Hops', 'hops', { min: 1, max: 8, step: 1, strict: true }, 3, 'Hops each way before turning round.'));
        if (['pace', 'path', 'loop'].includes(m)) el.append(R('Pause', 'pause', { min: 0, max: 3, step: 0.1, unit: 's' }, m === 'pace' ? 0.3 : 0, 'Seconds it waits at each end.'));
        el.append(R('Offset', 'phase', { min: 0, max: 1, step: 0.05, hard: [0, 1], unit: 'x' }, 0, 'Shifts its timing: neighbours with different offsets take turns.'));
        const fc = vals.map((a) => (AI_FACING.includes(a.facing) ? a.facing : 'travel'));
        el.append(c.row('Faces', c.control({ type: 'select', options: AI_FACING.map((x) => ({ value: x, label: FACING_LABEL[x] })) }, fc, { live() {}, commit: (v) => c.patch('$ai', 'facing', v, 'Facing') }), !same(fc), 'Which way it looks while moving.'));
      }
      // territory: names of the territory volumes in this level
      const zones = [...new Set(c.ed.store.parts.filter((p) => p.type === 'territory').map((p) => String(p.props?.name || '').trim()).filter(Boolean))];
      const zv = vals.map((a) => (typeof a.zone === 'string' ? a.zone : ''));
      el.append(c.row('Zone', c.control({ type: 'select', options: [{ value: '', label: zones.length ? 'Automatic' : 'Automatic (no zones yet)' }, ...zones.map((z) => ({ value: z, label: z }))] }, zv, { live() {}, commit: (v) => c.patch('$ai', 'zone', v || undefined, 'Territory') }), !same(zv), 'The territory it must stay inside. Automatic uses any territory it starts in. Add a Territory part (Logic) to make one.'));
      el.append(R('Leash', 'leash', { min: 0, max: 30, step: 0.5, unit: 'm' }, 0, 'Furthest it may stray from where you placed it. 0 = no limit.'));
      if (vals.some((a) => a.mode)) el.append(h('div', { class: 'tb-quick' }, h('button', { class: 'danger', html: icon('restart', 14) + 'Back to its own way', onclick: () => c.set('$ai', undefined, 'Native behaviour') })));
    },
  },
  group: {
    title: 'Group', icon: 'group', color: '#8a5cf6', order: 30,
    on: (c) => c.parts.some((p) => groupsOf(p).length),
    summary: (c) => { const names = [...new Set(c.parts.flatMap(groupsOf))]; return names.length ? names.slice(0, 3).join(', ') + (names.length > 3 ? ` +${names.length - 3}` : '') : 'Not in a group'; },
    render(el, c) {
      const ed = c.ed; const all = ed.store.parts; const counts = new Map();
      for (const p of all) for (const g of groupsOf(p)) counts.set(g, (counts.get(g) || 0) + 1);
      const mine = new Map(); for (const p of c.parts) for (const g of groupsOf(p)) mine.set(g, (mine.get(g) || 0) + 1);
      const setGroups = (fn, label) => c.set('$group', (old, p) => { const cur = groupsOf(p); const n = [...new Set(fn(cur))].filter(Boolean); return n.length === 0 ? undefined : n.length === 1 ? n[0] : n; }, label);
      const chips = h('div', { class: 'tb-chips' }, [...mine.keys()].map((g) => h('span', { class: 'tb-gchip' + (mine.get(g) < c.parts.length ? ' part' : ''), style: { '--gc': groupColor(g) }, 'data-tip': `Group “${g}”`, 'data-sub': `${counts.get(g)} part${counts.get(g) === 1 ? '' : 's'} in the level${mine.get(g) < c.parts.length ? ` • ${mine.get(g)} of the ${c.parts.length} selected` : ''}. Click to select them all.`,
        onclick: () => { ed.setTool?.('select'); ed.setSelection(all.filter((p) => groupsOf(p).includes(g)).map((p) => p.id)); ed.focusSelection?.(); } },
      h('span', {}, g), h('b', {}, String(counts.get(g))), h('button', { 'aria-label': 'Leave group ' + g, 'data-tip': 'Take out of this group', html: icon('close', 12), onclick: (e) => { e.stopPropagation(); setGroups((cur) => cur.filter((x) => x !== g), 'Leave group'); } }))));
      if (!mine.size) chips.append(h('span', { class: 'tb-xnote', style: { margin: '2px 0' } }, c.multi ? 'Name these parts as a group so rules can count them ("when all are collected…").' : 'Not in a group. Groups let rules and motion treat parts as one.'));
      el.append(h('div', { style: { paddingTop: '8px' } }, chips));
      const listId = 'tb-groups-dl'; const known = [...counts.keys()].filter((g) => !mine.has(g) || mine.get(g) < c.parts.length);
      const inp = h('input', { class: 'tb-text', type: 'text', placeholder: mine.size ? 'Add to another group…' : c.multi ? 'Group name, e.g. Bridge coins' : 'Group name', list: listId, spellcheck: 'false', 'aria-label': 'Group name' });
      const add = () => { const v = inp.value.trim(); if (!v) { inp.focus(); return; } setGroups((cur) => [...cur, v], 'Group as ' + v); };
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } if (e.key === 'Escape') inp.blur(); });
      el.append(h('div', { class: 'tb-gadd' }, inp, h('button', { class: 'tb-act primary', style: { height: '30px', padding: '0 10px' }, onclick: add, html: icon('plus', 14) + 'Add' })), h('datalist', { id: listId }, known.map((g) => h('option', { value: g }))));
      if (known.length) el.append(h('div', { class: 'tb-quick' }, known.slice(0, 6).map((g) => h('button', { 'data-tip': `Add to “${g}”`, 'data-sub': `${counts.get(g)} parts already`, html: icon('plus', 12) + g, onclick: () => setGroups((cur) => [...cur, g], 'Group as ' + g) }))));
    },
  },
  // Words, used the same way everywhere: hidden = does not exist until something brings it in (this section); invisible = exists but
  // cannot be seen (Appearance); false = looks solid but can be walked through (Appearance, terrain collision).
  existence: {
    title: 'Existence', icon: 'eye', color: '#4d8dff', order: 40,
    on: (c) => c.parts.some((p) => p.props?.$hidden || p.props?.$revisit || p.props?.$lock || (Array.isArray(p.props?.$tags) && p.props.$tags.length)),
    summary: (c) => { const hid = c.values('$hidden').filter(Boolean).length; const lk = c.values('$lock').filter(Boolean).length; const out = []; if (hid) out.push(hid === c.parts.length ? 'Starts hidden' : `${hid} start hidden`); if (lk) out.push(lk === c.parts.length ? 'Locked' : `${lk} locked`); const tg = [...new Set(c.parts.flatMap((p) => (Array.isArray(p.props?.$tags) ? p.props.$tags : [])))]; if (tg.length) out.push('#' + tg.slice(0, 2).join(' #')); return out.join(' • ') || 'There from the start'; },
    render(el, c) {
      const hid = c.values('$hidden').map((v) => !!v);
      el.append(c.row('Starts hidden', c.control({ type: 'bool' }, hid, { live() {}, commit: (v) => c.set('$hidden', v ? true : undefined, v ? 'Start hidden' : 'There from the start') }), !same(hid), 'Hidden means it does not exist yet when play starts: it cannot be seen, touched or triggered. A rule ("make it appear") or a channel brings it in with a poof. To keep it solid but unseen, use Invisible in play under Appearance.', { cls: 'tb-row-toggle' }));
      const visit=c.values('$revisit').map(x=>x||'inherit');
      el.append(c.row('On return',c.control({type:'select',options:[{value:'inherit',label:'Area defaults'},{value:'remember',label:'Remember state'},{value:'fresh',label:'Start fresh'}]},visit,{live(){},commit:v=>c.set('$revisit',v==='inherit'?undefined:v,'On return')}),!same(visit),'When travel memory is enabled, remember whether it exists, was collected or was defeated, and the position of loose physics props. Campaign collectibles keep their own IDs.'));
      const lk = c.values('$lock').map((v) => !!v);
      el.append(c.row('Locked', c.control({ type: 'bool' }, lk, { live() {}, commit: (v) => c.set('$lock', v ? true : undefined, v ? 'Lock' : 'Unlock') }), !same(lk), 'Clicks in the 3D view pass through it, so you can build around it without moving it by accident. Ctrl+Shift+L unlocks everything.', { cls: 'tb-row-toggle' }));
      const tags = [...new Set(c.parts.flatMap((p) => (Array.isArray(p.props?.$tags) ? p.props.$tags : [])))];
      const setTags = (fn, label) => c.set('$tags', (old) => { const n = [...new Set(fn(Array.isArray(old) ? old : []))].filter(Boolean); return n.length ? n : undefined; }, label);
      const inp = h('input', { class: 'tb-text', type: 'text', placeholder: 'Add a tag (rules can use tag:name)', spellcheck: 'false', 'aria-label': 'Tag' });
      const add = () => { const v = inp.value.trim().replace(/^#/, '').replace(/\s+/g, '-'); if (v) setTags((t) => [...t, v], 'Tag ' + v); };
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } });
      el.append(h('div', { class: 'tb-chips', style: { marginTop: '6px' } }, tags.map((t) => h('span', { class: 'tb-gchip', style: { '--gc': '#5b6488' } }, h('span', {}, '#' + t), h('button', { 'aria-label': 'Remove tag ' + t, html: icon('close', 12), onclick: () => setTags((x) => x.filter((y) => y !== t), 'Remove tag') })))),
        h('div', { class: 'tb-gadd' }, inp, h('button', { class: 'tb-act', style: { height: '30px', padding: '0 10px' }, onclick: add, html: icon('plus', 14) + 'Tag' })));
      const pids = c.values('$pid').filter(Boolean);
      if (pids.length === 1 && !c.multi) el.append(h('p', { class: 'tb-pid', 'data-tip': 'Save id', 'data-sub': 'Inside a game, collected or opened parts with an id stay that way in the save file.' }, 'Remembered in saves as ' + pids[0]));
    },
  },
};

function sectionCtx(ui, ed, parts, defs) {
  const vals = (key) => parts.map((p) => p.props?.[key]);
  const c = {
    parts, defs, ed, ui, multi: parts.length > 1,
    values: vals, has: (key) => parts.some((p) => p.props?.[key] !== undefined),
    // undoable set of a $ key on every selected part (fn gets the part's old value and the part)
    set(key, value, label = 'Edit') {
      ed.beginEdit(); ed.liveEdit((p) => ({ props: { [key]: typeof value === 'function' ? value(structuredClone(p.props?.[key]), p) : structuredClone(value) } })); ed.commitEdit(label);
      ui.panelBusy = false; ui.schedulePanel(true);
    },
    live(key, value) { ui.panelBusy = true; ed.liveEdit((p) => ({ props: { [key]: typeof value === 'function' ? value(structuredClone(p.props?.[key]), p) : structuredClone(value) } })); },
    commit(label = 'Edit') { ed.commitEdit(label); ui.panelBusy = false; ui.schedulePanel(true); },
    patch(key, field, v, label) { c.set(key, (o) => { if (!o || typeof o !== 'object') return o; const n = { ...o }; if (v === undefined) delete n[field]; else n[field] = v; return n; }, label); },
    row: (label, ctl, mixed, tip, extra) => row(label, ctl, mixed, tip, extra),
    // number drags go through live() (opens one edit) and end in commit / set (closes it): one undo step per gesture
    control: (spec, values, io, opts) => control(spec, values, { live: io.live || (() => {}), commit: io.commit, commitEach: io.commitEach }, { ui, ...opts }),
    openPanel: (id) => ui.openPanel?.(id), toast: (m, k = 'info', ms = 1600) => ui.toast?.(m, k, ms),
  };
  return c;
}
function hostPanelFor(id) {
  const direct = getPanel(id) || (id === 'behaviour' ? getPanel('behavior') : null);
  if (direct) return direct;
  return listPanels().find((p) => p.section === id) || null;
}
function renderSections(ui, ed, parts, defs, first = false) { // first: the ones that say what the piece is, above its settings
  const c = sectionCtx(ui, ed, parts, defs);
  const ids = [...new Set([...PROP_SECTION_IDS, ...sections.keys()])];
  const items = ids.map((id) => {
    const b = BUILTIN[id] || {}; const reg = sections.get(id) || {};
    const appliesFn = reg.appliesTo || b.applies;
    if (!!reg.first !== first || defs.some((d) => d?.noSections?.includes(id))) return null; // options that would do nothing for this piece
    try { if (appliesFn && !appliesFn(c)) return null; } catch (e) { return null; }
    return { id, b, reg, order: reg.order ?? b.order ?? 100 };
  }).filter(Boolean).sort((a, b) => a.order - b.order);
  return items.map(({ id, b, reg }) => {
    let on = false; try { on = !!(reg.isOn ? reg.isOn(c) : b.on?.(c)); } catch (e) {}
    let summary = ''; try { summary = (reg.summary ? reg.summary(c) : b.summary?.(c)) || ''; } catch (e) { summary = ''; }
    c.summary = summary;
    const open = secIsOpen(id, on || !!reg.startsOpen);
    const color = reg.color || b.color || '#4d8dff';
    const panel = hostPanelFor(id), title = typeof reg.title === 'function' ? reg.title(c) : reg.title || b.title || id;
    const body = h('div', { class: 'tb-xsec-b' });
    const box = h('div', { class: 'tb-xsec' + (open ? ' open' : '') + (on ? ' on' : ''), style: { '--xs': color }, dataset: { sec: id } });
    const head = h('div', { class: 'tb-xsec-h', role: 'button', 'aria-expanded': String(open), 'data-tip': title, 'data-sub': open ? 'Click to fold away' : 'Click to open',
      onclick: () => { secSetOpen(id, !box.classList.contains('open')); ui.schedulePanel(true); } },
    h('span', { class: 'tb-xsec-ico', html: icon(reg.icon || b.icon || 'sliders', 15) }), h('span', { class: 'tb-xsec-t' }, title), h('span', { class: 'tb-xsec-s' }, summary),
    panel ? h('button', { class: 'tb-xsec-open', 'data-tip': 'Open the ' + (panel.title || id) + ' panel', html: icon('panelRight', 12) + 'Open', onclick: (e) => { e.stopPropagation(); ui.openPanel?.(panel.id); } }) : null,
    h('span', { class: 'tb-xsec-car', html: icon('chevRight', 14) }));
    box.append(head);
    if (open) {
      try { (reg.render || b.render)?.(body, c); } catch (e) { console.warn('[PropsPanel] section ' + id + ' failed', e); body.append(h('p', { class: 'tb-xnote' }, 'This section could not be shown.')); }
      box.append(body);
    }
    return box;
  });
}

// Creatures (enemies, characters, rides, pets) come in S, Normal, L and XL instead of a size slider. Their names change to match.
// A scale from an older level stays exactly as it is until the maker picks one of the four.
function sizeRows(parts, defs, pick, some = '') {
  const now = parts.map((p, i) => sizeOf(defs[i], p)); const one = same(now) ? now[0] : undefined;
  const tipOf = (s) => (parts.length === 1 ? `${sizedName(defs[0], { props: { $size: s.id === 'm' ? undefined : s.id } })} (×${sizeSpec(defs[0], s.id).scale})` : s.id === 'm' ? 'Normal size' : `“${s.word}” before each name`);
  const r = row('Size', h('div', { class: 'tb-rotbtns' }, SIZES.map((s) => h('button', { class: 'tb-iconbtn' + (one === s.id ? ' on' : ''), style: { width: 'auto', minWidth: '32px', padding: '0 7px', font: '800 12px var(--font)' }, 'aria-pressed': String(one === s.id), 'data-size': s.id, 'data-tip': tipOf(s), onclick: () => pick(s.id) }, s.label))),
    !same(now), 'Creatures come in four fixed sizes, and the name changes with the size.', some ? { some } : {});
  const odd = parts.filter((p, i) => now[i] === null);
  if (!odd.length) return [r];
  return [r, h('p', { class: 'tb-row-note', 'data-size-custom': '' }, odd.length === 1 && parts.length === 1 ? `Custom size ×${+(+(odd[0].scale?.[0] ?? 1)).toFixed(2)}, kept from an older level. Picking a size above replaces it.` : `${odd.length} ${odd.length === 1 ? 'keeps a custom size' : 'keep custom sizes'} from an older level. Picking a size above replaces ${odd.length === 1 ? 'it' : 'them'}.`)];
}

// ------------------------------------------------------------------------------------------------ the panel
export function renderProps(ui, ed) {
  injectCss();
  const body = ui.propsScroll, actions = ui.propsActions;
  { const st = inForce(ed.store.getLevel()); ownGoals = { quests: { ...oldQuests(ed.store.getLevel().ext?.rpg?.quests), ...st.quests }, goals: st.goals }; }
  ownStats = statsOf(inForce(ed.store.getLevel())).list.map((s) => ({ value: s.id, label: s.label }));
  labelFor = (v) => (typeof v === 'string' ? ed.registry.getDef(v)?.label : null);
  const parts = ed.selectedParts();
  const kids = []; const acts = [];
  // io for a def prop. only = the parts this prop applies to (partial multi-edit), clamp keeps typed values legal per part
  const commitIO = (key, label, only, spec) => {
    const has = only ? (p) => only.has(p.type) : () => true;
    const patch = (fn) => (p) => {
      if(!has(p))return {};
      const value=fn(p);
      return {props:{...ed.def(p.type)?.props?.[key]?.presets?.[value],[key]:value}};
    };
    return {
      live: (v) => { ui.panelBusy = true; ed.liveEdit(patch(() => v)); },
      commit: (v) => { ed.beginEdit(); ed.liveEdit(patch(() => v)); ed.commitEdit('Change ' + label); ui.panelBusy = false; ui.schedulePanel(true);
        ed.events?.emit?.('prop', { key, ids: [...ed.selection] }); }, // W5a-SCHOOL S1
      commitEach: (fn) => { ed.beginEdit(); ed.liveEdit(patch((p) => fn(p.props?.[key] ?? spec?.default))); ed.commitEdit('Change ' + label); ui.panelBusy = false; ui.schedulePanel(true); },
    };
  };
  const xIO = (fn, label) => ({ live: (v) => { ui.panelBusy = true; ed.liveEdit((p) => fn(p, v)); }, commit: (v) => { ed.beginEdit(); ed.liveEdit((p) => fn(p, v)); ed.commitEdit(label); ui.panelBusy = false; ui.schedulePanel(true); } });
  const propRow = (k, s, vals, io, extra = {}, def) => {
    const label = propLabel(k, s); const tip = tipFor(k, s, def);
    const ctl = s.type === 'parttype' ? partTypeSelect(ed, s, vals, io) : control(s, vals, io, { key: k, label, ui });
    const dflt = s.default; const off = dflt !== undefined && vals.some((v) => v !== undefined && JSON.stringify(v) !== JSON.stringify(dflt));
    const reset = dflt !== undefined && s.type !== 'bool' ? h('button', { class: 'tb-reset' + (off ? '' : ' ph'), 'data-tip': 'Back to the default', 'data-sub': 'Default: ' + (typeof dflt === 'object' ? JSON.stringify(dflt) : String(dflt === '' ? 'none' : dflt)), 'aria-label': 'Reset ' + label, html: icon('restart', 12), onclick: () => io.commit(structuredClone(dflt)) }) : null;
    const r = row(label, ctl, !same(vals), tip, { ...extra, reset, key: k, scrub: !!ctl?._scrub });
    r.dataset.tb = 'prop:' + k; // W5a-SCHOOL S1 anchor
    ctl?._scrub?.(r.querySelector('label'));
    const note = noteFor(k);
    return note ? [r, note] : r;
  };

  if (parts.length) {
    const defs = parts.map((p) => ed.def(p.type));
    const types = [...new Set(parts.map((p) => p.type))];
    const d0 = defs[0];
    const drawing = parts.length === 1 && parts[0].type === 'polygon_decor' ? readArtwork(parts[0].props?.$art) : null;
    const hero = parts[0]?.type === 'start' ? heroWords(ed.store.getLevel()) : (text) => text;
    if (parts.length === 1) kids.push(h('div', { class: 'tb-ph' }, drawing ? designThumb(drawing.art, parts[0].props?.$look, 52) : d0 ? ui.thumbEl(d0.id === 'start' && heroOf(ed.store.getLevel()) === 'lass' ? lassStart(d0) : d0, 52) : h('div', { class: 'tb-thumb' }), h('div', { style: { flex: 1, minWidth: 0 } }, h('h3', {}, hero(sizedName(d0, parts[0]))), h('p', {}, drawing ? drawing.issue ? 'Open Polygon Studio to recover this design.' : drawing.art.name : hero(d0?.description || ''))),
      d0 ? h('button', { class: 'tb-x tb-ph-info', 'data-tip': 'More about this part', html: icon('qmark', 18), onclick: () => ui.openPartInfo(d0) }) : null));
    else kids.push(h('div', { class: 'tb-ph' }, h('div', { class: 'tb-thumb', style: { background: '#fff3d1', color: '#e09a00' }, html: icon('all', 30) }),
      h('div', {}, h('h3', {}, `${parts.length} parts selected`), h('p', {}, types.length === 1 ? `All ${d0?.label ?? types[0]}` : `${types.length} kinds • ${types.slice(0, 3).map((t) => ed.def(t)?.label || t).join(', ')}${types.length > 3 ? '…' : ''}`))));
    if (drawing) {
      const p = parts[0];
      kids.push(h('button', { class:'tb-btn primary', onclick:()=>polygonStudio(ed,p) }, 'Polygon Studio…'));
      if (!drawing.issue) {
        kids.push(h('button', { class:'tb-btn', 'data-tip':'Use this artwork, scale and facing. Saved designs stay linked.', onclick:()=>ed.pickType(p.type,drawingBrush(p)) }, 'Place another'));
        if (drawing.art.id) kids.push(h('button', { class:'tb-btn', 'data-tip':'Each piece uses its own copy of this artwork', onclick:()=>ed.pickType(p.type,drawingBrush(p,true)) }, 'Place unlinked'));
      }
    }
    if(parts.length===1&&parts[0].type.startsWith('glass_')&&d0?.label.startsWith('Glass Pipe'))kids.push(pipeBuilder(ed,parts[0]));
    // transform
    const piv = ed.selectionPivot(parts);
    const posVals = parts.length === 1 ? parts[0].pos : [piv.x, piv.y, piv.z];
    const tf = [];
    // settings that are the size of the piece in metres stand here and not under Settings. Of several parts: those they all have as their size
    const usual = (p, spec) => (spec.defaultFor ? spec.defaultFor(p, ed.store.getLevel()) : spec.default); // some defaults depend on the piece, such as the pull settings of a new planet and an older moon
    const specFor = (spec, p) => (spec.defaultFor ? { ...spec, default: usual(p, spec) } : spec);
    const { shared, partial } = defs.every(Boolean) ? propUnion(defs, parts) : { shared: [], partial: [] };
    const sizing = parts.map((p, i) => measuresOf(defs[i], p).keys), isSize = (e) => sizing.every((keys) => keys.includes(e.key));
    const settingRow = (e) => { const vals = parts.map((p) => p.props?.[e.key] ?? usual(p, e.spec)), spec = specFor(e.spec, parts[0]); return propRow(e.key, spec, vals, commitIO(e.key, propLabel(e.key, spec), null, spec), {}, d0); };
    const measured = shared.filter(isSize).sort((a, b) => sizing[0].indexOf(a.key) - sizing[0].indexOf(b.key)), settings = shared.filter((e) => !isSize(e));
    tf.push(row(parts.length === 1 ? 'Position' : 'Group pos', vec3Inputs(posVals.map((x) => +x), (i, r) => { const target = applyTyped(r, posVals[i]); const dlt = target - posVals[i]; ed.editSelected((p) => { const n = [...p.pos]; n[i] = +(n[i] + dlt).toFixed(3); return { pos: n }; }, 'Move'); }), false, parts.length === 1 ? 'In metres. X and Z move along the ground, Y is the height.' : 'The middle of the selection. Typing moves every part by the same amount.'));
    const rots = parts.map((p) => p.rot || 0);
    tf.push(row('Facing', h('div', { class: 'tb-rotbtns' }, [0, 1, 2, 3].map((r) => h('button', { class: 'tb-iconbtn' + (same(rots) && rots[0] === r ? ' on' : ''), 'data-tip': `Face ${r * 90}°`, 'data-key': 'R',
      html: `<span style="display:inline-block;transform:rotate(${-r * 90}deg)">${icon('up', 16)}</span>`, onclick: () => ed.editSelected(() => ({ rot: r }), 'Rotate') }))), !same(rots), 'Which way it faces, in quarter turns (R turns it).'));
    const yaws = parts.map((p) => p.yaw || 0);
    const turn = control({ type: 'number', min: -45, max: 45, soft: [-45, 45], hard: [-45, 45], hardWhy: 'past 45° the Facing buttons take over', step: ed.snap ? 15 : 1, unit: 'deg' }, yaws, { ...xIO((p, v) => ({ yaw: v }), 'Turn'), commitEach: (fn) => ed.editSelected((p) => ({ yaw: Math.max(-45, Math.min(45, fn(p.yaw || 0))) }), 'Turn') }, { key: '_yaw', label: 'Turn', ui });
    const tr = row('Turn', turn, !same(yaws), 'Fine turn in degrees on top of Facing (Q / E turn 15°)', { scrub: true }); turn._scrub?.(tr.querySelector('label')); tf.push(tr); const tn = noteFor('_yaw'); if (tn) tf.push(tn);
    // size: single part = per-axis multipliers; several parts = one factor each part's own size is multiplied by
    if (parts.length === 1) {
      const p = parts[0]; const sm = d0?.scaleMode ?? 'none'; const sc = p.scale || [1, 1, 1];
      const [smin, smax] = scaleLimitsOf(d0); // one limit source with the gizmo (def.scaleLimits, default [0.25, 64])
      const sspec = { type: 'number', min: smin, max: smax, soft: [smin, Math.min(smax, 8)], hard: [smin, smax], hardWhy: smax < 64 ? 'this part\'s size limit' : 'the size limit for every part', step: ed.snap ? 0.25 : 0.05, unit: 'x' };
      const S = (side, idxs, tip = 'A multiplier: 1 = normal size, 2 = twice as big. Type 150% or x2 too.') => { const label = d0.sizeNames?.[idxs[0]] || side, ctl = control(sspec, [sc[idxs[0]]], xIO((pp, v) => { const n = [...(pp.scale || [1, 1, 1])]; for (const i of idxs) n[i] = v; return { scale: d0.scaleFit ? d0.scaleFit(n) : n }; }, 'Resize'), { key: '_s' + idxs.join(''), label, ui }); const r = row(label, ctl, false, tip, { scrub: true }); ctl._scrub?.(r.querySelector('label')); const n = noteFor('_s' + idxs.join('')); return n ? [r, n] : r; };
      if (hasFixedSizes(d0)) tf.push(...sizeRows(parts, [d0], (id) => ed.editSelected(() => sizePatch(d0, id), 'Resize')));
      else if (sm === 'uniform') tf.push(S('Size', [0, 1, 2]));
      else if (sm === 'radial') tf.push(S('Radius', [0, 2]));
      else if (sm === 'xz') { const { off } = measuresOf(d0, p); if (!off.includes('x')) tf.push(S('Width', [0])); if (!off.includes('z')) tf.push(S('Depth', [2])); }
      else if (d0.repeats) { // wider or deeper: more of its parts. Size: the whole of it, parts included
        const what = d0.repeats.what, whole = control({ ...sspec, hard: [smin, smax] }, [sc[1]], xIO((pp, v) => { const n = pp.scale || [1, 1, 1]; return { scale: clampScale(d0, [n[0], v, n[2]], n).map((x) => +x.toFixed(3)) }; }, 'Resize'), { key: '_s1', label: 'Size', ui });
        const r = row('Size', whole, false, `Makes all of it bigger or smaller, ${what} included. 1 = normal size, 2 = twice as big.`, { scrub: true }); whole._scrub?.(r.querySelector('label')); tf.push(r); const n = noteFor('_s1'); if (n) tf.push(n);
        tf.push(S('Width', [0], `Wider: more ${what} of the same size.`), S('Depth', [2], `Deeper: more ${what} of the same size.`), h('p', { class: 'tb-row-note' }, `Size makes the ${what} larger. Width and Depth add more of them.`));
      } else if (sm === 'xyz' && d0.scaleTies) { const [i, j] = d0.scaleTies, k = 3 - i - j; tf.push(S(k === 2 ? 'Thickness' : 'Width', [i, j])); tf.push(S(k === 2 ? 'Length' : 'Height', [k])); }
      else if (sm === 'xyz') { tf.push(S('Width', [0])); tf.push(S('Height', [1])); tf.push(S('Depth', [2])); }
      tf.push(...measured.map(settingRow));
      if (sm !== 'none' || measured.length) { const ds = ed.scene3d.sizeOf?.(p) || d0?.size; if (ds) tf.push(h('p', { class: 'tb-row-note' }, `Size now ${+(+ds[0]).toFixed(2)} × ${+(+ds[2]).toFixed(2)} m, ${+(+ds[1]).toFixed(2)} m tall${d0?.repeats ? `, ${d0.repeats.count(p).join(' × ')} ${d0.repeats.what}` : hasFixedSizes(d0) || sm === 'none' ? '' : ' (1 = normal)'}`)); }
    } else {
      tf.push(...measured.map(settingRow));
      const sized = parts.filter((p) => hasFixedSizes(ed.def(p.type)));
      if (sized.length) tf.push(...sizeRows(sized, sized.map((p) => ed.def(p.type)), (id) => ed.editSelected((p) => { const dd = ed.def(p.type); return hasFixedSizes(dd) ? sizePatch(dd, id) : {}; }, 'Resize ' + sized.length), sized.length < parts.length ? `${sized.length} of ${parts.length}` : ''));
      const scalable = parts.filter((p) => (ed.def(p.type)?.scaleMode ?? 'none') !== 'none' && !hasFixedSizes(ed.def(p.type)));
      if (scalable.length) {
        const grow = h('input', { class: 'tb-num', type: 'text', inputmode: 'decimal', value: '', placeholder: '×1', 'aria-label': 'Grow all by', spellcheck: 'false' });
        const apply = (k) => {
          if (!(k > 0) || k === 1) return; let hit = false;
          ed.editSelected((p) => { const dd = ed.def(p.type); const sm = dd?.scaleMode ?? 'none'; if (sm === 'none' || hasFixedSizes(dd)) return {}; const [a, b] = scaleLimitsOf(dd); const s = [...(p.scale || [1, 1, 1])];
            const idx = sm === 'uniform' ? [0, 1, 2] : sm === 'radial' || sm === 'xz' ? [0, 2] : [0, 1, 2]; for (const i of idx) { const x = s[i] * k; const c = Math.min(b, Math.max(a, x)); if (c !== x) hit = true; s[i] = +c.toFixed(3); } return { scale: s }; }, 'Resize ' + scalable.length);
          if (hit) setNote('_grow', 'Some parts stopped at their size limit.');
        };
        grow.addEventListener('change', () => { const r = parseTyped(grow.value.replace(/^[x×*]\s*/, ''), 'x'); if (r.ok) apply(r.op === '/' ? 1 / r.n : r.op ? r.n : r.value); });
        grow.addEventListener('keydown', (e) => { if (e.key === 'Enter') grow.blur(); });
        tf.push(row('Grow all', h('div', { class: 'tb-numctl', style: { flexWrap: 'wrap', rowGap: '6px' } }, h('div', { class: 'tb-rotbtns', style: { flexWrap: 'wrap' } }, [0.5, 0.8, 1.25, 2].map((k) => h('button', { class: 'tb-iconbtn', style: { width: 'auto', padding: '0 6px', font: '800 11px var(--font)' }, 'data-tip': `Each part ×${k}`, 'data-sub': 'Every part keeps its place and grows or shrinks about its own base', onclick: () => apply(k) }, '×' + k))), grow), false,
          `Multiplies the size of the ${scalable.length} resizable part${scalable.length === 1 ? '' : 's'} by the same factor (type 1.5, 150% or x2). Each part keeps its own proportions and limits.`));
        const n = noteFor('_grow'); if (n) tf.push(n);
      }
    }
    kids.push(sec('Placement', ...tf));
    kids.push(...renderSections(ui, ed, parts, defs, true));
    // def props: shared first, then the ones only some parts have
    if (defs.every(Boolean)) {
      if (settings.length) kids.push(sec(parts.length > 1 && types.length > 1 ? 'Shared settings' : 'Settings', ...settings.map(settingRow)));
      if (partial.length && types.length > 1) {
        const rows = partial.map((e) => {
          const ids = new Set([...e.defs].map((d) => d.id)); const sel = parts.filter((p) => ids.has(p.type));
          const vals = sel.map((p) => p.props?.[e.key] ?? usual(p, e.spec)), spec = specFor(e.spec, sel[0]);
          return propRow(e.key, spec, vals, commitIO(e.key, propLabel(e.key, spec), ids, spec), { some: `${sel.length} of ${parts.length}` }, [...e.defs][0]);
        });
        kids.push(sec('Only some parts', ...rows));
      } else if (!shared.length && types.length > 1) kids.push(h('div', { class: 'tb-tipcard', html: icon('sparkle', 18) + '<div>These parts have no settings in common. Placement, motion, groups and existence below still edit all of them together.</div>' }));
    }
    // $-prop sections: Motion, Behaviour, Group, Existence (+ registered ones)
    kids.push(...renderSections(ui, ed, parts, defs));
    if(parts.every(p=>ed.def(p.type)?.max!==1))kids.push(h('button',{class:'tb-act tb-repeat','data-tip':'Arrange copies in a line, arc, ring, grid or wave',onclick:()=>patternEditor(ed,parts)},'Repeat selection…'));
    if (parts.length > 1) acts.push(h('button', { class: 'tb-act tb-act-stamp', 'data-tip': 'Save as stamp', 'data-sub': 'Reuse this group from My Toys', 'data-key': 'Ctrl Shift S', onclick: () => ui.openSaveStamp() }, h('span', { html: icon('stamp', 18) }), 'Stamp'));
    acts.push(h('button', { class: 'tb-act', 'data-tip': 'Duplicate', 'data-key': 'Ctrl D', onclick: () => ed.duplicate() }, h('span', { html: icon('duplicate', 18) }), 'Duplicate'));
    acts.push(h('button', { class: 'tb-act danger', 'data-tip': 'Delete', 'data-key': 'Del', onclick: () => ed.deleteSelection() }, h('span', { html: icon('trash', 18) }), 'Delete'));
  } else if (ed.customTool?.()?.panel) {
    ed.customTool().panel({ ui, ed, kids, acts, row, sec, control });
  } else if ((ed.tool === 'path' && ed.placeType) || ed.tool === 'scatter') {
    brushPanel(ui, ed, kids, acts);
  } else if ((ed.tool === 'place' || ed.tool === 'paint') && ed.placeType) {
    const d = ed.def(ed.placeType);
    const drawing = ed.placeType === 'polygon_decor' ? ed.placePart().props : null;
    kids.push(h('div', { class: 'tb-ph' }, drawing ? designThumb(drawing.$art, drawing.$look, 52) : ui.thumbEl(d, 52), h('div', {}, h('p', { style: { margin: 0, fontWeight: 800, color: 'var(--ink3)', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '.6px' } }, ed.tool === 'paint' ? 'Painting with' : 'Placing'), h('h3', {}, d ? sizedName(d, ed.placePart()) : ed.placeType), h('p', {}, drawing?.$art ? readArtwork(drawing.$art).art.name : d?.description || ''))));
    kids.push(sec('Next part', row('Facing', h('div', { class: 'tb-rotbtns' }, [0, 1, 2, 3].map((r) => h('button', { class: 'tb-iconbtn' + (ed.placeRot === r ? ' on' : ''), 'data-tip': `Face ${r * 90}°`, 'data-key': 'R',
      html: `<span style="display:inline-block;transform:rotate(${-r * 90}deg)">${icon('up', 16)}</span>`, onclick: () => { ed.placeRot = r; ed.refreshHover(); ui.schedulePanel(true); } })))),
      ...(goesOnWall(d) ? [row('Face out from walls', control({ type: 'bool' }, [ed.prefs.faceOut !== false], { commit: (v) => { ed.prefs.faceOut = v; ed.savePrefs(); ed.refreshHover(); ui.schedulePanel(true); } }))] : []),
      ...(hasFixedSizes(d) ? sizeRows([ed.placePart()], [d], (id) => { const s = sizePatch(d, id); ed.placeScale = s.scale; ed.placeProps = { ...ed.placeProps, ...s.props }; if (id === 'm') delete ed.placeProps.$size; ed.refreshGhostType(); ed.refreshHover(); ui.schedulePanel(true); }) : [])));
    const cur = d && ed.defaultProps(d, ed.placeProps), next = { type: ed.placeType, props: cur, scale: ed.placeScale };
    const ps = Object.entries(d?.props || {}).filter(([k]) => !k.startsWith('$') && !k.startsWith('_')).map(([k, s]) => [k, propSpec(s)]).filter(([, s]) => !s.hidden && propVisible(s, next));
    const sizes = measuresOf(d, next).keys, inOrder = sizes.map((k) => ps.find((x) => x[0] === k)).filter(Boolean);
    for (const [title, list] of [['Placement', inOrder], ['Settings', ps.filter(([k]) => !sizes.includes(k))]]) if (list.length) {
      kids.push(sec(title, ...list.map(([k, s]) => {
        const io = { live: (v) => { ed.placeProps[k] = v; ed.refreshGhostType(); ed.refreshHover(); }, commit: (v) => { Object.assign(ed.placeProps,s.presets?.[v]); ed.placeProps[k] = v; ed.refreshGhostType(); ed.refreshHover(); ui.schedulePanel(true); } };
        return propRow(k, s, [cur[k]], io, {}, d);
      })));
    }
    kids.push(h('div', { class: 'tb-tipcard', html: icon('sparkle', 18) + `<div>${ed.tool === 'paint' ? 'Drag across the ground to fill an area.' : 'Click to place. Drag to paint a row.'} Point at the top of a part to stack on it. Right-click or <kbd>Esc</kbd> when done.</div>` }));
    acts.push(h('button', { class: 'tb-act', 'data-tip': 'Rotate', 'data-key': 'R', onclick: () => ed.rotateSel(1) }, h('span', { html: icon('rotate', 18) }), 'Rotate'));
    acts.push(h('button', { class: 'tb-act primary', 'data-tip': 'Back to Select', 'data-key': 'Esc', onclick: () => ed.setTool('select') }, h('span', { html: icon('check', 18) }), 'Done'));
  } else {
    const lvl = ed.store.getLevel();
    kids.push(h('div', { class: 'tb-ph' }, h('div', { class: 'tb-thumb', style: { background: 'linear-gradient(160deg,#ffd84d,#ff9a2e)', color: '#fff' }, html: icon('flag', 28) }), h('div', {}, h('h3', {}, 'Level settings'), h('p', {}, 'Nothing selected. Click a part to edit it.'))));
    ui.controlNum = (spec, v, commit) => control({ type: 'number', ...spec }, [v], { live: () => {}, commit }, { ui });
    ui.controlBool = (v, commit) => control({ type: 'bool' }, [v], { live: () => {}, commit });
    kids.push(...levelSettingsSections(ui, ed, startPowerupPicker, () => powerupOptions(ed)));
    const has = (t) => lvl.parts.some((p) => { let y = p.type === t; eachInside(p.props, (i) => { y ||= i.piece === t; }); return y; });
    const tips = [];
    if (ed.def('start') && !has('start')) tips.push('Place <b>Lad</b> (Characters) where the level begins.');
    if (ed.def('goal_star') && !has('goal_star')) tips.push('Add a <b>Goal Star</b> (Items) or a boss that drops one, so the level can be won.');
    if (!tips.length) tips.push('Tip: point at a part and press <kbd>I</kbd> to pick up its type, then keep building with it.');
    kids.push(h('div', { class: 'tb-tipcard', html: icon('sparkle', 18) + '<div>' + tips.join('<br>') + '</div>' }));
    acts.push(h('button', { class: 'tb-act', 'data-tip': 'Frame the whole level', 'data-key': 'F', onclick: () => ed.frameLevel() }, h('span', { html: icon('focus', 18) }), 'Show all'));
    acts.push(h('button', { class: 'tb-act go', 'data-tip': 'Play', 'data-key': 'P', onclick: () => ed.play() }, h('span', { html: icon('play', 18) }), 'Play'));
  }
  body.replaceChildren(...kids.flat(3).filter(Boolean));
  actions.replaceChildren(...acts);
}

const powerupOptions = (ed, cur) => Object.values(POWERUPS || {}).filter((p) => p.id === cur || (!p.retired && sliceList('powerup', [p]).length)).map((p) => ({ id: p.id, label: powerupName(p, !madeInLegacy(ed.store.getLevel())) || p.id }));
function startPowerupPicker(ed, cur) {
  const opts = [{ id: '', label: 'Nothing' }, ...powerupOptions(ed, cur)];
  return h('select', { class: 'tb-select', 'data-tip': 'Starting powerup', 'data-sub': 'The hero begins (and respawns) with it', onchange: (e) => { const o = opts[e.target.selectedIndex]; ed.setSettings({ startPowerup: o.id || '' }, 'Starting powerup'); } },
    opts.map((o) => h('option', { selected: o.id === cur }, o.label)));
}

// W3-20: Path / Scatter brush settings (right panel while the tool is on). v3: limits per editor_ux 11.1 (soft slider, typed hard)
function brushPanel(ui, ed, kids, acts) {
  const tag = (t) => h('p', { style: { margin: 0, fontWeight: 800, color: 'var(--ink3)', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '.6px' } }, t);
  const num = (spec, v, commit, key) => control({ type: 'number', ...spec }, [v], { live: () => {}, commit }, { key, label: key, ui });
  const bool = (v, commit) => control({ type: 'bool' }, [v], { live: () => {}, commit });
  if (ed.tool === 'path') {
    const d = ed.def(ed.placeType); const n = ed.pathPts.length;
    const paint = ed.placeType === 'polygon_decor' ? ed.placePart().props : null;
    const thumb = paint ? designThumb(paint.$art, paint.$look, 52) : ui.thumbEl(d, 52);
    const name = paint ? readArtwork(paint.$art).art.name : d?.label ?? ed.placeType;
    kids.push(h('div', { class: 'tb-ph' }, thumb, h('div', {}, tag('Line brush'), h('h3', {}, name), h('p', {}, n ? `${n} point${n === 1 ? '' : 's'} • ${ed.pathSamplesFor(ed.pathPts).length} parts so far` : 'Click in the world to drop points.'))));
    kids.push(sec('Line',
      row('Spacing', [num({ min: 0.5, max: 12, soft: [0.5, 12], hard: [0.1, 64], step: 0.25, unit: 'm' }, ed.pathStep(), (v) => ed.setPathSpacing(v), 'spacing'),
        h('button', { class: 'tb-iconbtn' + (ed.pathSpacing ? '' : ' on'), 'data-tip': 'Automatic spacing', 'data-sub': 'Based on the part size', onclick: () => { ed.pathSpacing = 0; ed.refreshHover(); ui.schedulePanel(true); } }, 'Auto')], false, 'Distance between copies along the line. Type a value past the slider for wide spacing.'),
      row('Follow ground', bool(ed.pathFollow, (v) => { ed.pathFollow = v; ed.refreshHover(); ui.schedulePanel(true); }), false, 'Each copy sits on whatever is under it, instead of on a straight line.'),
      row('Turn parts', h('div', { class: 'tb-rotbtns' }, [0, 1, 2, 3].map((r) => h('button', { class: 'tb-iconbtn' + (ed.placeRot === r ? ' on' : ''), 'data-tip': `Turn ${r * 90}° from the line direction`, 'data-key': 'R',
        html: `<span style="display:inline-block;transform:rotate(${-r * 90}deg)">${icon('up', 16)}</span>`, onclick: () => { ed.placeRot = r; ed.refreshGhostType(); ed.refreshHover(); ui.schedulePanel(true); } }))), false, 'Turns every copy relative to the direction of the line.')));
    kids.push(h('div', { class: 'tb-tipcard', html: icon('pathBrush', 18) + '<div>Click to add points along a curve. <kbd>Enter</kbd>, double-click or right-click places the parts. <kbd>Backspace</kbd> removes the last point, <kbd>-</kbd> <kbd>=</kbd> change the spacing. Great for coin trails, fences, rails and roads.</div>' }));
    acts.push(h('button', { class: 'tb-act', disabled: !n, style: { opacity: n ? 1 : 0.5 }, 'data-tip': 'Remove the last point', 'data-key': 'Backspace', onclick: () => ed.undoPathPoint() }, h('span', { html: icon('undo', 18) }), 'Point'));
    acts.push(h('button', { class: 'tb-act primary', disabled: n < 2, style: { opacity: n < 2 ? 0.5 : 1 }, 'data-tip': 'Place the parts along the line', 'data-key': 'Enter', onclick: () => ed.finishPath() }, h('span', { html: icon('check', 18) }), 'Place'));
    return;
  }
  const types = ed.scatterTypes(); const o = ed.scatterOpt;
  kids.push(h('div', { class: 'tb-ph' }, h('div', { class: 'tb-thumb', style: { background: '#efe8ff', color: '#8a5cf6' }, html: icon('scatter', 30) }), h('div', {}, tag('Scatter brush'), h('h3', {}, types.length > 1 ? `Mix of ${types.length} parts` : ed.def(types[0])?.label ?? 'Pick a part'), h('p', {}, 'Drag across the world to sprinkle parts.'))));
  kids.push(sec('Scatter mix', h('div', { class: 'tb-scatmix' }, types.map((id) => {
    const d = ed.def(id), paint = id === 'polygon_decor' ? ed.scatterDrawing().props : null;
    const thumb = paint ? designThumb(paint.$art, paint.$look, 34) : ui.thumbEl(d, 34);
    const name = paint ? readArtwork(paint.$art).art.name : d?.label ?? id;
    return h('div', { class: 'tb-scatchip' }, thumb, h('span', {}, name),
    types.length > 1 ? h('button', { class: 'tb-x', 'data-tip': 'Remove from the mix', html: icon('close', 13), onclick: () => ed.toggleScatter(id) }) : null); })),
  h('p', { class: 'tb-row-note' }, 'Click parts in the palette to add them to the mix or take them out.')));
  kids.push(sec('Brush',
    row('Radius', num({ min: 1, max: 10, soft: [1, 10], hard: [0.5, 40], step: 0.5, unit: 'm' }, o.radius, (v) => { ed.setScatterOpt({ radius: v }); ui.schedulePanel(true); }, 'radius'), false, 'How wide each dab spreads parts.'),
    row('Per dab', num({ min: 1, max: 8, soft: [1, 8], hard: [1, 32], step: 1 }, o.count, (v) => { ed.setScatterOpt({ count: v | 0 }); ui.schedulePanel(true); }, 'count'), false, 'How many parts each dab drops.'),
    row('Random turn', bool(o.yaw, (v) => { ed.setScatterOpt({ yaw: v }); ui.schedulePanel(true); }), false, 'Each part gets a random facing, so rows of trees look natural.'),
    row('Size jitter', num({ min: 0, max: 0.5, soft: [0, 0.5], hard: [0, 0.9], step: 0.05, unit: 'x' }, o.jitter, (v) => { ed.setScatterOpt({ jitter: v }); ui.schedulePanel(true); }, 'jitter'), false, 'Random size variation for resizable parts (0.2 = up to 20% bigger or smaller).'),
    h('p', { class: 'tb-row-note' }, 'Parts land on whatever is under them.')));
  kids.push(h('div', { class: 'tb-tipcard', html: icon('scatter', 18) + '<div>Drag to scatter. One <kbd>Ctrl Z</kbd> undoes the whole stroke. <kbd>-</kbd> <kbd>=</kbd> change the radius.</div>' }));
  acts.push(h('button', { class: 'tb-act primary', 'data-tip': 'Back to Select', 'data-key': 'Esc', onclick: () => ed.setTool('select') }, h('span', { html: icon('check', 18) }), 'Done'));
}
registerPropSection(appearance);
registerPropSection(terrainFaces);
registerPropSection(cameraSection);
registerPropSection(leadsToSection);
registerPropSection(insideSection);
registerPropSection(speciesSection);
for(const s of partySections)registerPropSection(s);

// Lad himself: his clothes and his moves
let lassDef=null;const lassStart=(d)=>lassDef||={...d,id:'start:lass',thumbProps:{...d.thumbProps,who:'lass'}}; // the start piece, for its picture with Lass
registerPropSection({
  id:'lad',title:c=>heroWords(c.ed.store.getLevel())('Lad’s wardrobe'),icon:'costume',order:1,startsOpen:true,color:'#ff8a3d',
  appliesTo:c=>c.parts.length===1&&c.parts[0].type==='start',
  isOn:c=>c.has('wear'),summary:c=>c.has('wear')?'Dressed for this level':heroWords(c.ed.store.getLevel())('As he comes'),
  render(el,c){
    const level=c.ed.store.getLevel(),W=heroWords(level),p=c.parts[0].props||{},outfit=p.outfit&&level.settings.wardrobe?.outfits?.[p.outfit]?.name;
    const on=Object.entries(p.wear||{}).filter(([slot,v])=>!(v&&ownOf(heroOf(level))[slot]?.[0]===v[0]&&!v[1])).map(([slot,v])=>v&&garmentOf(slot,v)?.label).filter(Boolean);
    el.append(h('p',{class:'tb-xnote'},outfit?`${W('He')} begins here as ${outfit}.`:p.wear?`${W('He')} begins here in: ${on.join(', ').toLowerCase()||W('his own clothes')}.`:W('He keeps on what he wore in the level before.')),
      h('button',{class:'tb-act primary',style:{width:'100%'},'data-open':'wardrobe',onclick:()=>openWardrobeMenu(c.ed,{scope:'level',tab:'here'}),html:icon('costume',16)+W(' Open Lad’s wardrobe')}),
      h('p',{class:'tb-row-note',style:{margin:'7px 0'}},'Changing clothes: '+wardrobeSummary(level)),
      h('button',{class:'tb-act',style:{width:'100%'},'data-open':'moves',onclick:()=>openMovesMenu(c.ed,{scope:'level'}),html:icon('boots',16)+W(' Open Lad’s moves')}));
  }
});

// what a Clothes piece gives, in pictures; and whether a Changing Room can be used here
registerPropSection({
  id:'clothes',title:c=>heroWords(c.ed.store.getLevel())('What he finds'),icon:'costume',order:1,first:true,startsOpen:true,color:'#ff8a3d',
  appliesTo:c=>c.parts.every(p=>p.type==='clothes_item'),
  isOn:c=>c.has('gives'),summary:clothesSummary,render:clothesSection
});
registerPropSection({
  id:'room',title:'Changing clothes',icon:'costume',order:1,first:true,startsOpen:true,color:'#ff8a3d',
  appliesTo:c=>c.parts.every(p=>p.type==='changing_room'),isOn:()=>true,summary:c=>wardrobeSummary(c.ed.store.getLevel()),
  render(el,c){
    const when=wardrobeWhen(c.ed.store.getLevel()),W=heroWords(c.ed.store.getLevel()),off=when==='never'||when==='events';
    el.append(h('p',{class:'tb-xnote'},W(off?'It is only for looks now: this level does not let Lad change '+(when==='never'?'his clothes.':'except when a rule opens the wardrobe.'):when==='rooms'?'Lad can only change in a changing room here.':'Lad can also change outside it, with the shirt button.')),
      h('button',{class:'tb-act primary',style:{width:'100%'},onclick:()=>openWardrobeMenu(c.ed,{scope:'level',tab:'change'}),html:icon('sliders',16)+W(' When he can change')}));
  }
});

// a weapon lying about: how many hands it takes, what the Weapons window says about its kind, and what becomes of this very one when he dies ($dies)
registerPropSection({
  id:'weapon',title:'As a weapon',icon:'gear',order:1,color:'#ff8a3d',
  appliesTo:c=>c.parts.every(p=>p.type.startsWith('gear_')&&getWeapon(p.type.slice(5))),
  isOn:c=>c.has('$dies'),summary:c=>c.parts.length>1?'':handsOf(getWeapon(c.parts[0].type.slice(5)))===2?'Both hands':getWeapon(c.parts[0].type.slice(5)).slot==='back'?'On the back':'One hand',
  render(el,c){
    const l=c.ed.store.getLevel(),W=heroWords(l),id=c.parts[0].type.slice(5),says=c.parts.length===1&&weaponSays(weaponsNow(l),id),now=c.parts[0].props?.$dies||'';
    if(says)el.append(h('p',{class:'tb-xnote'},W(`Every ${getWeapon(id).label} here ${says}.`)));
    el.append(h('div',{class:'tb-row tb-row-col'},h('label',{style:{width:'auto'}},W('When he dies, this one is')),h('select',{class:'tb-select','data-dies':'',onchange:e=>{const v=e.target.value||undefined;c.ed.beginEdit();c.ed.liveEdit(()=>({props:{$dies:v}}));c.ed.commitEdit('When he dies')}},
      [['','As set for its kind'],...Object.entries(DIES_SAYS)].map(([v,t])=>h('option',{value:v,selected:now===v},t)))),
      h('button',{class:'tb-act',style:{width:'100%'},'data-open':'weapons',onclick:()=>openWeaponsMenu(c.ed,{scope:'level',weapon:id}),html:icon('gear',16)+' Open Weapons'}));
  }
});

// what dying costs in a zone ($dying, game/dying.js): goes by where he last stood, so falling out of it counts as well
registerPropSection({
  id:'zoneDying',title:'Dying here',order:2,color:'#e0533f',
  appliesTo:c=>c.parts.every(p=>ZONE_TYPES.includes(p.type)),
  isOn:c=>c.has('$dying'),summary:c=>dyingSummary(c.parts[0].props?.$dying)||'Same as level',
  render(el,c){
    const l=c.ed.store.getLevel(),st=inForce(l).dying||{};
    el.append(...dyingControls({own:c.parts[0].props?.$dying,below:st,scope:'zone',base:'level',inGame:!!openGame(),who:heroWords(l)('Lad'),put:(v,label)=>{c.ed.beginEdit();c.ed.liveEdit(()=>({props:{$dying:v}}));c.ed.commitEdit(label)}}),
      h('p',{class:'dy-note'},heroWords(l)('It goes by where Lad last stood, so falling out of this zone still counts. A checkpoint inside brings him back to that spot.')));
  }
});

// a placed weapon or garment with a bonus of its own (systems/items/bonus.js)
registerPropSection({
  id:'bonus',title:'Bonuses',icon:'star',order:3,color:'#ffb02e',
  appliesTo:c=>c.parts.every(p=>takesBonus({piece:p.type})),isOn:c=>c.has('$bonus'),summary:c=>{const v=c.values('$bonus');return v.some(x=>JSON.stringify(x)!==JSON.stringify(v[0]))?'Mixed':v[0]?(v[0].name||`${(v[0].gives?.length||0)+(v[0].random||0)}`):'None'},
  render(el,c){const p=c.parts[0];el.append(...bonusRows(c,{piece:p.type,props:p.props},(fn,label)=>{const o={piece:p.type,props:{...p.props}};fn(o);c.set('$bonus',o.props.$bonus,label)}))},
});
// one piece that does not do what its kind does when the hero dies ($dies, play/deathRule.js)
registerPropSection({
  id:'dies',title:'When the hero dies',icon:'undo',order:60,color:'#e0533f',
  appliesTo:c=>c.parts.every((p,i)=>canChange(c.defs[i])),
  isOn:c=>c.has('$dies'),summary:c=>{const v=c.values('$dies');return v.some(x=>x!==v[0])?'Mixed':DIES[v[0]]||'As its kind'},
  render(el,c){
    const l=c.ed.store.getLevel(),now={...l,settings:inForce(l)},v=c.values('$dies'),mixed=v.some(x=>x!==v[0]),same=c.defs.every(d=>kindName(d)===kindName(c.defs[0]));
    const usual=same?`${asKind(c.defs[0])} (${DIES[pieceSays(c.defs[0],now)].toLowerCase()})`:'As its kind does here';
    el.append(h('select',{class:'tb-select',style:{width:'100%'},'data-dies':'','aria-label':'When the hero dies',onchange:e=>{if(e.target.value!=='-')c.set('$dies',e.target.value||undefined,'When the hero dies')}},
      mixed?h('option',{value:'-',selected:true},'Mixed'):null,h('option',{value:'',selected:!mixed&&!v[0]},usual),Object.entries(DIES).map(([k,t])=>h('option',{value:k,selected:!mixed&&v[0]===k},t))),
      h('p',{class:'tb-xnote',style:{marginTop:'7px'}},(mixed?'':(v[0]||pieceSays(c.defs[0],now))==='stay'?'Once beaten, collected, opened or moved, it stays that way. What that set off stays too.':'It goes back to how it was at the checkpoint.')+' For every piece of a kind: Level settings, When the hero dies.'));
  }
});

// a zone's own moves, follow-ups and jump sizes ($moves, $chains, $jumps): what is set, and the way into Lad's moves
const ZONE_KEYS=['$moves','$chains','$jumps'];
registerPropSection({
  id:'zoneMoves',title:c=>heroWords(c.ed.store.getLevel())('Lad’s moves here'),order:1,color:'#7554bd',
  appliesTo:c=>c.parts.every(p=>ZONE_TYPES.includes(p.type)),
  isOn:c=>ZONE_KEYS.some(k=>c.has(k)),summary:c=>ZONE_KEYS.some(k=>c.has(k))?'Set here':'Same as level',
  render(el,c){
    const p=c.parts[0].props||{},n=movesetCounts({moves:p.$moves,chains:p.$chains,jumps:p.$jumps});
    const lines=[...Object.entries(p.$moves||{}).map(([k,v])=>`${moveLabel(k)} ${v?'on':'off'}`),n.follow?`${n.follow} follow-up${n.follow===1?'':'s'} changed`:'',n.ruler?`${n.ruler} jump${n.ruler===1?'':'s'} resized`:''].filter(Boolean);
    el.append(h('p',{class:'tb-xnote'},lines.length?lines.join(', ')+'.':heroWords(c.ed.store.getLevel())('Lad keeps the level’s moves in here. Give this zone its own and they last until he leaves. Where zones overlap, the higher priority wins.')),
      h('button',{class:'tb-act primary',style:{width:'100%'},'data-open':'moves',onclick:()=>openMovesMenu(c.ed,{scope:'zone:'+c.parts[0].id})},c.parts.length>1?'Open for the first zone':heroWords(c.ed.store.getLevel())('Open Lad’s moves')));
    if(lines.length)el.append(h('button',{class:'tb-act',style:{width:'100%',marginTop:'8px'},onclick:()=>{c.ed.beginEdit();c.ed.liveEdit(q=>({props:Object.fromEntries(ZONE_KEYS.map(k=>[k,undefined]))}));c.ed.commitEdit('Same moves as the level')}},'Same as level'));
  }
});
