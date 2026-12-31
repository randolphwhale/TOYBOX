import { membersIn } from '../../core/party.js';
import { levelSongs } from '../../audio/songFile.js';
// V2-05 Rules and wires (owns). The Rules tab of the inspector (rules_vocab.md 2, 5, 7, 8; editor_ux.md 3.1, 9.1).
// Plain-sentence cards: every blank is a chip with a picker (no typing except numbers and text). Every trigger and action of
// src/logic/vocab.js (ALL_TRIGGERS / ALL_ACTIONS) has a sentence here. Conditions ("and only if", all / any), "and then" actions with
// "after N s" and "show it", "otherwise" actions, Once / Every time, colour, title, test-fire, turn off, duplicate, delete, broken
// references in red with "Pick a replacement", counters, signals, the last play's rule log (click a line to open its card) and
// the 30 recipes of rules_vocab 8 (add the card, or build the parts and rules right here).
// Exports renderCard() for the Wire tool's pop-up card. All edits go through commitRules() (one undo step each).
import { MOVE_NAMES } from '../../play/player/states.js';
import { FOLLOW_FROM, FOLLOW_NEXT, JUMPS } from '../../play/player/moveset.js';
import { registerPanel } from './registry.js';
import { h } from '../dom.js';
import { icon } from '../icons.js';
import { ALL_TRIGGERS, ALL_ACTIONS, TRIGGERS, defaultOnce, ACTION_UI_SPECS, CLOTHES_HOW, itemWord } from '../../logic/vocab.js';
import { skillsOf, statsOf } from '../../core/stats.js';
import { oldQuests } from '../../core/goals.js';
import { inForce } from '../SystemsDisplays.js';
import { partsHere } from '../bonusRows.js';
import { CONSUMABLES, KEY_ITEMS, itemDoes, itemInfo } from '../../systems/items/items.js';
import { MUSIC_STYLES } from '../../audio/Sfx.js';
import { getLastRuleLog } from '../../ui/hud/rulesDebug.js';
import {
  rulesBus, viewState, setShowAll, setHoverRule, ensureAttached, editorOf, clone, levelRules, levelVars, commitRules, ruleColour, RULE_COLOURS,
  pickColour, nextRuleId, ruleTitle, ruleSentence, partsOfRef, levelGroups, groupNoun, defLabel, newGroupName, ruleRefs, brokenRefs, setPath, getPath,
  signalUsers, partSignals, isPrivateSignal, signalLabel, rulesTouching, hashColour, partInfo, SELF_REFS, uniqueName,
  outfitsHere, achievementsHere,
} from '../rulesView.js';
import { clothesName } from '../../play/player/ladwear.js';
import { clothesOptions } from '../wardrobe/clothesPick.js';
const openAchievementsMenu = (...a) => import('../achievements/AchievementsMenu.js').then((m) => m.openAchievementsMenu(...a));
const openWardrobeMenu = (...a) => import('../wardrobe/WardrobeMenu.js').then((m) => m.openWardrobeMenu(...a)); // with its styles, when asked for
import { AddParts, asOneStep } from '../History.js';
import { DISPLAYS } from '../../game/systemsList.js';
import { EFFECT_KINDS } from '../../play/effects.js';

// ------------------------------------------------------------------ vocabulary -> sentences with chips
const S = (k, type, o = {}) => ({ k, type, ...o });
const FX = [['poof', 'with a poof'], ['fade', 'fading in'], ['drop', 'dropping in'], ['build', 'building up'], ['instant', 'instantly']];
const BY = [['anything', 'by anything'], ['attack', 'by an attack'], ['pound', 'by a ground pound'], ['jump', 'by a jump on top'], ['thrown', 'by a thrown thing']];
const EDGE = [['>=', 'reaches'], ['<=', 'drops to'], ['==', 'is exactly'], ['>', 'passes']];
const OPS = [['>=', 'is at least'], ['<=', 'is at most'], ['==', 'is exactly'], ['!=', 'is not']];
// W3-11: every named track (16 franchise themes, 9 moods, 4 classics) + the level's own theme + silence
const MUSIC = [['auto', 'Level theme'], ...MUSIC_STYLES.map((m) => [m.id, m.label]), ['silence', 'silence']];
const SKY = ['day', 'sunset', 'night', 'space', 'nebula', 'neon', 'storm', 'undersea'].map((s) => [s, s]);
const WEATHER = [['clear', 'clear'], ['rain', 'rainy'], ['snow', 'snowy'], ['wind', 'windy'], ['fog', 'foggy'], ['storm', 'stormy']];
const SOUNDS = ['chime', 'coin', 'key', 'star', 'switch', 'door', 'win', 'oneup', 'checkpoint', 'whoosh', 'pop', 'confetti', 'firework', 'explode', 'splash', 'bell', 'cheer', 'horn', 'drum', 'quack', 'squeak', 'arcade', 'crumble'].map((s) => [s, s]);
const DISPLAY_OPTS = DISPLAYS.map((d) => [d.id, d.label]);
const BEHAV = [['chase', 'chase the hero'], ['pace', 'pace'], ['guard', 'guard'], ['sleep', 'sleep'], ['flee', 'run away'], ['native', 'act normally']];
const GRAV = [['low', 'low'], ['moon', 'moon'], ['normal', 'normal'], ['high', 'high']];
const SPEEDS = [[0.25, 'x0.25'], [0.5, 'x0.5'], [1, 'x1'], [1.5, 'x1.5'], [2, 'x2'], [3, 'x3']];
const MOVES = MOVE_NAMES.map((m) => [m, m.replace(/([A-Z])/g, ' $1').toLowerCase()]);
const lower = (l) => l.map(([k, t]) => [k, t.toLowerCase()]);
// lists that depend on the open level: a function of it (optsOf below)
const STAT_OPTS = (level) => statsOf(level ? inForce(level) : {}).list.map((s) => ['stat:' + s.id, s.label]), SKILL_OPTS = (level) => skillsOf(level ? inForce(level) : {}).list.map((s) => ['skill:' + s.id, s.label]);
const PARTY_OPTS = (l) => { const m = membersIn(l || {}); return m.length ? m : [['', 'nobody yet: place a Party Member']]; };
const named = (all, none) => { const l = Object.entries(all || {}).filter(([, x]) => x).map(([id, x]) => [id, x.name || id]); return l.length ? l : [['', none]]; }, QUEST_OPTS = (l) => { const st = l ? inForce(l) : {}, groups = [...new Set((st.objectives || []).map((o) => o?.group).filter(Boolean))].map((g) => [g, g]); return named({ ...oldQuests(l?.ext?.rpg?.quests), ...st.quests }, '').filter(([k]) => k).concat(groups).concat(groups.length || Object.keys(st.quests || {}).length || l?.ext?.rpg?.quests ? [] : [['', '(make a quest first)']]); }, GOAL_OPTS = (l) => named(l ? inForce(l).goals : {}, '(make a goal first)');
const optsOf = (slot, level) => (slot.opts === MUSIC ? [...levelSongs(level), ...MUSIC] : [...(typeof slot.opts === 'function' ? slot.opts(level) : slot.opts), ...(slot.more ? slot.more(level) : [])]);
const EFFECTS = Object.entries(EFFECT_KINDS).map(([k, e]) => [k, e.label.toLowerCase() + (e.kind === 'percent' ? ' (%)' : '')]);
const JUMP_SIZES = Object.entries(JUMPS).map(([k, j]) => [k, j.label.toLowerCase()]);
const bagItems = (level) => { const W = partsHere(level); return [...CONSUMABLES, ...KEY_ITEMS].map((x) => ({ v: x.id, label: x.label, sub: itemDoes(x, W, W.says).text })); };
const ITEMS = [['coin', 'coins'], ['key', 'keys'], ['heart', 'hearts or health points'], ['star', 'stars'], ['life', 'lives']];
const TOD = [['dawn', 'dawn'], ['day', 'day'], ['dusk', 'dusk'], ['night', 'night'], ['6', '6:00'], ['12', '12:00'], ['18', '18:00'], ['0', 'midnight']];
const FAMS = ['Collecting', 'Fighting', 'Places', 'Switches', 'Time', 'Story', 'Game'];

export const TRIGGER_UI = {
  levelStart: { t: ['When the level starts'] },
  timer: { t: ['When', S('value', 'sec', { d: 10 }), 'have passed'], make: () => ({ value: 10 }) },
  every: { t: ['Every', S('every', 'sec', { d: 5 }), S('start', 'delay', { word: 'first after' })], make: () => ({ every: 5 }) },
  partyJoined: { t: ['When', S('group', 'enum', { opts: (l) => [['', 'anyone'], ...PARTY_OPTS(l)] }), 'joins the party'], make: () => ({ group: '' }) },
  goalDone: { t: ['When the goal', S('group', 'enum', { opts: GOAL_OPTS }), 'is reached'], make: () => ({ group: '' }) },
  questDone: { t: ['When', S('group', 'enum', { opts: (l) => [['', 'any quest'], ...QUEST_OPTS(l).filter(([k]) => k)], d: '' }), 'is finished'], make: () => ({ group: '' }) },
  questStep: { t: ['When', S('group', 'enum', { opts: (l) => [['', 'any quest'], ...QUEST_OPTS(l).filter(([k]) => k)], d: '' }), 'moves on a step'], make: () => ({ group: '' }) },
  skillLearned: { t: ['When the hero learns', S('group', 'enum', { opts: (l) => [['', 'any skill'], ...SKILL_OPTS(l).map(([k, n]) => [k.slice(6), n])], d: '' })], make: () => ({ group: '' }) },
  levelReached: { t: ['When the hero reaches level', S('group', 'n', { d: 3 })], make: () => ({ group: 3 }) },
  collectedAll: { t: ['When the hero collects all', S('count', 'count'), 'of', S('group', 'group', { kinds: ['collectible', 'goal'] })] },
  collectedN: { t: ['When the hero collects', S('n', 'n', { d: 3 }), 'of', S('group', 'group', { kinds: ['collectible', 'goal'] })], make: () => ({ n: 3 }) },
  collectedAny: { t: ['When the hero collects any of', S('group', 'group', { kinds: ['collectible', 'goal'] })] },
  defeatedAll: { t: ['When all', S('count', 'count'), 'of', S('group', 'group', { kinds: ['enemy'] }), 'are defeated'] },
  defeatedN: { t: ['When', S('n', 'n', { d: 1 }), 'of', S('group', 'group', { kinds: ['enemy'] }), 'are defeated'], make: () => ({ n: 1 }) },
  defeatedAny: { t: ['When any of', S('group', 'group', { kinds: ['enemy'] }), 'is defeated'] },
  enter: { t: ['When', S('who', 'who'), 'enters', S('zone', 'zone')] },
  leave: { t: ['When', S('who', 'who'), 'leaves', S('zone', 'zone')] },
  stoodOn: { t: ['When the hero stands on', S('group', 'group'), S('for', 'dur', { none: 'right away', word: 'for' })] },
  hit: { t: ['When', S('group', 'group'), 'is hit', S('by', 'enum', { opts: BY, d: 'anything' })] },
  broken: { t: ['When', S('all', 'allany'), S('group', 'group', { kinds: ['breakable'] }), 'is broken'] },
  channelOn: { t: ['When', S('channel', 'signal'), 'turns on'] },
  channelOff: { t: ['When', S('channel', 'signal'), 'turns off'] },
  varCompare: { t: ['When', S('var', 'counter'), S('op', 'enum', { opts: EDGE, d: '>=' }), S('value', 'num', { d: 10 })], make: () => ({ op: '>=', value: 10 }) },
  varChanged: { t: ['When', S('var', 'counter'), 'changes'] },
  itemHeld: { t: ['When the hero is holding', S('item', 'item')] },
  talkedTo: { t: ['When the hero talks to', S('group', 'group', { kinds: ['npc'] })] },
  moverArrived: { t: ['When', S('group', 'group'), 'arrives at', S('at', 'enum', { opts: [['end', 'the end'], ['start', 'the start'], ['any', 'any stop']], d: 'end', other: 'stop named…' })], make: () => ({ at: 'end' }) },
  objectiveDone: { t: ['When the goal', S('id', 'text', { ph: 'all', none: 'any goal' }), 'is completed'] },
  checkpoint: { t: ['When the hero reaches', S('group', 'group', { kinds: ['checkpoint'], none: 'any checkpoint' })] },
  gameFlag: { t: ['When the game remembers', S('flag', 'flag')] },
  heroHurt: { t: ['When the hero is hurt'] },
  heroDown: { t: ['When the hero is knocked out'] },
  gameOver: { t: ['When it is game over'] },
  delivered: { t: ['When', S('group', 'group'), 'is brought into', S('zone', 'zone')] },
  enemyEnters: { t: ['When any of', S('group', 'group', { kinds: ['enemy'] }), 'enters', S('zone', 'zone')] },
  inOrder: { t: ['When', S('group', 'group'), 'are', S('how', 'enum', { opts: [['hit', 'hit'], ['stoodOn', 'stood on'], ['collected', 'collected']], d: 'hit' }), 'in order'] },
  allAtOnce: { t: ['When all of', S('group', 'group'), 'are', S('how', 'enum', { opts: [['stoodOn', 'stood on'], ['lit', 'lit'], ['active', 'there']], d: 'stoodOn' }), 'at the same time'] },
  clothes: { t: ['When the hero', S('how', 'enum', { opts: Object.entries(CLOTHES_HOW), d: 'on' }), S('value', 'clothes', { none: 'any clothes' })], make: () => ({ how: 'on' }) },
  powerChanged: { t: ['When the hero', S('lost', 'enum', { opts: [[false, 'gets'], [true, 'loses']], d: false }), S('power', 'text', { ph: 'wings', none: 'a power' })] },
  calendar: { t: ['When the calendar matches', S('value','text',{ph:'winter friday 17-22'}), S('repeat','enum',{opts:[['entry','on entry'],['daily','once per date'],['save','once per save']],d:'entry'})], make: () => ({value:'winter', repeat:'entry'}) },
  newDay: { t: ['When day', S('n', 'text', { ph: '4', none: '(any)' }), 'begins'] },
  daysOut: { t: ['When the last day is over'] },
  timeOfDay: { t: ['When the clock reaches', S('value', 'enum', { opts: TOD, d: 'night' })], make: () => ({ value: 'night' }) },
  seen: { t: ['When', S('group', 'group'), 'first comes into view'] },
  timerEnd: { t: ['When the countdown', S('name', 'text', { ph: 'Countdown', none: 'any countdown' }), 'ends'] },
  controlMode: { t: ['When using', S('value','enum',{opts:[['keys','Keys and mouse'],['hands','Two hands on keys']],d:'keys'})], make: () => ({value:'keys'}) },
  moveUsed: { t: ['When the hero uses', S('value', 'enum', { opts: MOVES, d: 'groundPound' })], make: () => ({ value: 'groundPound' }) },
};
// fam: picker grouping; targeted: has a group target (gets "show it")
export const ACTION_UI = {
  appear: { fam: 'Appear and vanish', t: ['make', S('group', 'group'), 'appear', S('fx', 'enum', { opts: FX, d: 'poof' })], targeted: true, make: (g) => ({ group: g, fx: 'poof' }) },
  vanish: { fam: 'Appear and vanish', t: ['make', S('group', 'group'), 'vanish', S('for', 'dur', { none: 'for good', word: 'for', tail: 'then return' })], targeted: true },
  toggle: { fam: 'Appear and vanish', t: ['switch', S('group', 'group'), 'between there and gone'], targeted: true },
  open: { fam: 'Doors and locks', t: ['open', S('group', 'group', { kinds: ['door', 'leveldoor'] })], targeted: true },
  close: { fam: 'Doors and locks', t: ['close', S('group', 'group', { kinds: ['door', 'leveldoor'] })], targeted: true },
  lock: { fam: 'Doors and locks', t: ['lock', S('group', 'group', { kinds: ['door', 'leveldoor'] })], targeted: true },
  unlock: { fam: 'Doors and locks', t: ['unlock', S('group', 'group', { kinds: ['door', 'leveldoor'] })], targeted: true },
  motionStart: { fam: 'Movement', t: ['start', S('group', 'group'), 'moving'], targeted: true },
  motionStop: { fam: 'Movement', t: ['stop', S('group', 'group'), S('atStop', 'enum', { opts: [[false, 'right away'], [true, 'at its next stop']], d: false })], targeted: true },
  motionReverse: { fam: 'Movement', t: ['send', S('group', 'group'), 'the other way'], targeted: true },
  setSpeed: { fam: 'Movement', t: ['make', S('group', 'group'), 'move', S('value', 'enum', { opts: SPEEDS, d: 2 })], targeted: true, make: (g) => ({ group: g, value: 2 }) },
  teleport: { fam: 'Movement', t: ['send', S('who', 'who'), 'to', S('to', 'place')], make: (g) => ({ who: 'hero', to: g || 'start' }) },
  setChannel: { fam: 'Signals and counters', t: ['turn', S('channel', 'signal'), S('value', 'enum', { opts: [['on', 'on'], ['off', 'off']], d: 'on' })], make: () => ({ channel: 'A', value: 'on' }) },
  pulse: { fam: 'Signals and counters', t: ['flash', S('channel', 'signal'), 'for', S('value', 'sec', { d: 0.5 })], make: () => ({ channel: 'A', value: 0.5 }) },
  setVar: { fam: 'Signals and counters', t: ['set', S('var', 'counter'), 'to', S('value', 'num', { d: 0 })], make: () => ({ var: 'Counter', value: 0 }) },
  addVar: { fam: 'Signals and counters', t: ['add', S('value', 'num', { d: 1 }), 'to', S('var', 'counter')], make: () => ({ var: 'Counter', value: 1 }) },
  giveAchievement: { fam: 'Achievements', t: ['give the achievement', S('achievement', 'achievement')], make: () => ({ achievement: '' }) },
  addAchievement: { fam: 'Achievements', t: ['add', S('value', 'num', { d: 1 }), 'to the achievement', S('achievement', 'achievement', { counted: true })], make: () => ({ achievement: '', value: 1 }) },
  setGameFlag: { fam: 'Signals and counters', t: [S('value', 'enum', { opts: [[true, 'remember'], [false, 'forget']], d: true }), S('flag', 'flag'), '(for the whole game)'], make: () => ({ flag: '', value: true }) },
  give: { fam: 'Hero', t: ['give the hero', S('n', 'n', { d: 1 }), 'x', S('value', 'item')], make: () => ({ value: 'star', n: 1 }) },
  take: { fam: 'Hero', t: ['take', S('n', 'n', { d: 1 }), 'x', S('value', 'item'), 'from the hero'], make: () => ({ value: 'key', n: 1 }) },
  heal: { fam: 'Hero', t: ['heal the hero by', S('value', 'n', { d: 1 })], make: () => ({ value: 1 }) },
  hurt: { fam: 'Hero', t: ['hurt', S('group', 'whoOrGroup'), S('value', 'enum', { opts: [[1, 'by 1'], [2, 'by 2'], [3, 'by 3'], ['ko', '(knock out)']], d: 1 })], make: () => ({ value: 1 }) },
  checkpoint: { fam: 'Hero', t: ['save progress', S('at', 'place', { none: 'where the hero is', word: 'at' })] },
  revealMap: { fam: 'Hero', t: ['on the map, show', S('value', 'enum', { opts: [['all', 'everything'], ['30', '30 m around him'], ['60', '60 m around him'], ['chests', 'every chest']] })], make: () => ({ value: 'all' }) },
  startQuest: { fam: 'Hero', t: ['start the quest', S('value', 'enum', { opts: QUEST_OPTS })], make: () => ({ value: '' }) },
  givePoints: { fam: 'Hero', t: ['give the hero', S('value', 'num', { d: 1 }), S('of', 'enum', { opts: [['points:stat', 'points for stats'], ['points:skill', 'points for skills']], d: 'points:stat' })], make: () => ({ value: 1, of: 'points:stat' }) },
  raiseStat: { fam: 'Hero', t: ['raise the hero\'s', S('stat', 'enum', { opts: STAT_OPTS, d: 'stat:might' }), 'by', S('value', 'num', { d: 1 })], make: () => ({ stat: 'stat:might', value: 1 }) },
  teachSkill: { fam: 'Hero', t: ['teach the hero the skill', S('value', 'enum', { opts: SKILL_OPTS })], make: () => ({ value: SKILL_OPTS(null)[0]?.[0] }) },
  party: { fam: 'Hero', t: ['', S('value', 'enum', { opts: (l) => [['', 'choose who'], ...membersIn(l || {}), ['me', 'the hero']] }), S('how', 'enum', { opts: [['join', 'joins the party'], ['leave', 'leaves the party'], ['play', 'is the one played']], d: 'join' })], make: () => ({ value: '', how: 'join' }) },
  giveXp: { fam: 'Hero', t: ['give the hero', S('value', 'num', { d: 20 }), 'XP'], make: () => ({ value: 20 }) },
  knack: { fam: 'Hero', t: [S('on', 'enum', { opts: [[true, 'teach the hero'], [false, 'take away']], d: true }), 'the', S('value', 'enum', { opts: MOVES, d: 'groundPound' }), 'move'], make: () => ({ value: 'groundPound', on: true }) },
  wear: { fam: 'Lad\u2019s clothes', t: ['put', S('value', 'clothes'), 'on the hero'], make: () => ({ value: 'hat:cap' }) },
  takeOff: { fam: 'Lad\u2019s clothes', t: ['take', S('value', 'clothes'), 'off the hero'], make: () => ({ value: 'hat:cap' }) },
  ownClothes: { fam: 'Lad\u2019s clothes', t: ['add', S('value', 'clothes'), 'to the wardrobe', S('wear', 'enum', { opts: [[false, 'and leave it there'], [true, 'and put it on']], d: false })], make: () => ({ value: 'hat:cap' }) },
  loseClothes: { fam: 'Lad\u2019s clothes', t: ['take', S('value', 'clothes'), 'out of the wardrobe'], make: () => ({ value: 'hat:cap' }) },
  openWardrobe: { fam: 'Lad\u2019s clothes', t: ['open the wardrobe with', S('outfits', 'outfits', { none: 'everything he has' }), S('must', 'enum', { opts: [[true, 'and he picks one of them'], [false, 'and he may close it again']], d: true, when: (a) => a.outfits?.length })], make: () => ({}) },
  comboMove: { fam: 'Hero', t: [S('on', 'enum', { opts: [[true, 'let the hero'], [false, 'stop the hero']], d: true }), S('next', 'enum', { opts: lower(FOLLOW_NEXT), d: 'dive' }), 'after a', S('from', 'enum', { opts: lower(FOLLOW_FROM), d: 'airSpin' })], make: () => ({ from: 'airSpin', next: 'dive', on: true }) },
  jumpSize: { fam: 'Hero', t: ['make the', S('value', 'enum', { opts: JUMP_SIZES, d: 'jump' }), S('h', 'num', { d: 0 }), 'm high and', S('d', 'num', { d: 0 }), 'm far (0 = usual)'], make: () => ({ value: 'jump', h: 4, d: 0 }) },
  effect: { fam: 'Hero', t: ['change the hero:', S('effect', 'enum', { opts: EFFECTS, d: 'hearts' }), 'by', S('value', 'num', { d: 1 }), 'for', S('seconds', 'sec', { d: 0 }), '(0 = until it is ended)'], make: () => ({ effect: 'hearts', value: 1, seconds: 0 }) },
  effectOff: { fam: 'Hero', t: ['end the change to', S('effect', 'enum', { opts: EFFECTS, d: 'hearts' })], make: () => ({ effect: 'hearts' }) },
  resetMoves: { fam: 'Hero', t: ["give the hero back this level's own moves"], make: () => ({}) },
  gravity: { fam: 'Hero', t: ['set gravity to', S('value', 'enum', { opts: GRAV, d: 'low' })], make: () => ({ value: 'low' }) },
  say: { fam: 'Story', t: [S('who', 'speaker'), 'says', S('text', 'text', { ph: 'Hello!' })], make: () => ({ text: 'Well done!' }) },
  askControlMode: { fam:'Story', t:['choose controls'], make: () => ({}) },
  toast: { fam: 'Story', t: ['show the message', S('text', 'text', { ph: 'Nice!' })], make: () => ({ text: 'Nice!' }) },
  objective: { fam: 'Story', t: ['show the goal', S('text', 'text', { ph: 'Find the three bells' })], make: () => ({ text: 'Find the three bells' }) },
  playCutscene: { fam: 'Story', t: ['play the cutscene', S('value', 'cutscene')] },
  cameraHint: { fam: 'Story', t: ['point the camera at', S('group', 'group'), 'for', S('value', 'sec', { d: 2 })], targeted: false, make: (g) => ({ group: g, value: 2 }) },
  startBattle: { fam: 'Story', t: ['start a battle with', S('value', 'text', { ph: 'Rook' })], make: () => ({ value: '' }) },
  startRace: { fam: 'Story', t: ['start the race', S('value', 'text', { ph: 'Track name (optional)' })], make: () => ({ value: '' }) },
  music: { fam: 'World', t: ['change the music to', S('value', 'enum', { opts: MUSIC, d: 'disco' })], make: () => ({ value: 'disco' }) },
  sky: { fam: 'World', t: ['change the sky to', S('value', 'enum', { opts: [...SKY, ['level', 'the level’s own sky']], d: 'sunset' })], make: () => ({ value: 'sunset' }) },
  calendarDate: { fam:'Time', t:['set date to', S('value','text',{ph:'2026-06-01'})], make:()=>({value:'2026-06-01'}) },
  calendarSeason: { fam:'Time', t:['set season to', S('value','enum',{opts:['auto','spring','summer','autumn','winter'].map(s=>[s,s]),d:'auto'})], make:()=>({value:'auto'}) },
  calendarAdvance: { fam:'Time', t:['advance', S('value','num',{d:24}), 'hours'], make:()=>({value:24}) },
  calendarHour: { fam:'Time', t:['set the hour to', S('value','num',{d:12})], make:()=>({value:12}) },
  timeSkip: { fam: 'Time', t: ['move time on to', S('value', 'enum', { opts: TOD, d: 'night' })], make: () => ({ value: 'night' }) },
  dayNext: { fam: 'Time', t: ['skip ahead', S('value', 'n', { d: 1 }), 'day(s), to the morning'], make: () => ({ value: 1 }) },
  daySet: { fam: 'Time', t: ['make it day', S('value', 'num', { d: 1 })], make: () => ({ value: 1 }) },
  daysAdd: { fam: 'Time', t: ['change the days left by', S('value', 'num', { d: 1 })], make: () => ({ value: 1 }) },
  timeRun: { fam: 'Time', t: [S('value', 'enum', { opts: [['on', 'let time pass'], ['off', 'stop time']], d: 'on' })], make: () => ({ value: 'on' }) },
  weather: { fam: 'World', t: ['make it', S('value', 'enum', { opts: WEATHER, d: 'rain' })], make: () => ({ value: 'rain' }) },
  waterLevel: { fam: 'World', t: ['set', S('group', 'group', { kinds: ['water'] }), 'to', S('value', 'water'), 'over', S('seconds', 'sec', { d: 3 })], targeted: true, make: (g) => ({ group: g, value: 'next', seconds: 3 }) },
  drain: { fam: 'World', t: ['drain', S('group', 'group', { kinds: ['water'] }), 'over', S('seconds', 'sec', { d: 3 })], targeted: true, make: (g) => ({ group: g, seconds: 3 }) },
  dying: { fam: 'Hero', t: ['make dying cost', S('value', 'enum', { opts: [['nothing', 'nothing'], ['back', 'what the level says']], d: 'nothing' })], make: () => ({ value: 'nothing' }) },
  display: { fam: 'World', t: ['set the display', S('display', 'enum', { opts: DISPLAY_OPTS, d: 'hearts' }), 'to', S('value', 'enum', { opts: [['show', 'shown'], ['hide', 'hidden'], ['back', 'the level\u2019s setting']], d: 'show' })], make: () => ({ value: 'show', display: 'hearts' }) },
  shake: { fam: 'World', t: ['shake the screen', S('value', 'enum', { opts: [['little', 'a little'], ['lot', 'a lot']], d: 'little' })], make: () => ({ value: 'little' }) },
  sound: { fam: 'World', t: ['play the sound', S('value', 'enum', { opts: SOUNDS, d: 'chime' })], make: () => ({ value: 'chime' }) },
  spawn: { fam: 'World', t: ['spawn', S('n', 'n', { d: 1 }), 'x', S('part', 'parttype'), 'at', S('at', 'place')], make: (g) => ({ n: 1, part: 'coin', at: g || '@hero' }) },
  timerShow: { fam: 'Time', t: ['start a', S('value', 'sec', { d: 30 }), 'countdown called', S('name', 'text', { ph: 'Countdown' })], make: () => ({ value: 30, name: 'Countdown' }) },
  timerStop: { fam: 'Time', t: ['stop the countdown', S('name', 'text', { ph: 'Countdown', none: 'any' })] },
  setBehaviour: { fam: 'Enemies', t: ['make', S('group', 'group', { kinds: ['enemy'] }), S('value', 'enum', { opts: BEHAV, d: 'chase' })], targeted: true, make: (g) => ({ group: g, value: 'chase' }) },
  setProp: { fam: 'Enemies', t: ['set', S('group', 'group'), "'s setting", S('key', 'text', { ph: 'speed' }), 'to', S('value', 'text', { ph: '2' })], targeted: true, make: (g) => ({ group: g, key: '', value: '' }) },
  win: { fam: 'Level', t: ['win the level'] },
  lose: { fam: 'Level', t: ['end the attempt', S('text', 'text', { ph: 'Too slow!', none: '(no message)' })] },
  stopRule: { fam: 'Level', t: ['turn the rule', S('rule', 'rule'), 'off'] },
  runRule: { fam: 'Level', t: ['run the rule', S('rule', 'rule'), 'now'] },
};
const ACT_FAMS = ['Appear and vanish', 'Doors and locks', 'Movement', 'Hero', 'Lad\u2019s clothes', 'Signals and counters', 'Achievements', 'Story', 'World', 'Time', 'Enemies', 'Level'];
export const COND_UI = [
  { id: 'var', label: 'a counter is…', t: [S('var', 'counter'), S('op', 'enum', { opts: OPS, d: '>=' }), S('value', 'num', { d: 1 })], make: () => ({ var: 'Counter', op: '>=', value: 1 }), is: (c) => c.var != null },
  { id: 'flag', label: 'the game remembers…', t: ['the game', S('is', 'enum', { opts: [[true, 'remembers'], [false, 'does not remember']], d: true }), S('flag', 'flag')], make: () => ({ flag: '', is: true }), is: (c) => c.flag != null },
  { id: 'item', label: 'the hero has…', t: ['the hero has', S('n', 'n', { d: 1 }), 'x', S('item', 'item')], make: () => ({ item: 'key', n: 1 }), is: (c) => c.item != null },
  { id: 'zone', label: 'the hero is inside…', t: ['the hero is', S('inside', 'enum', { opts: [[true, 'inside'], [false, 'not inside']], d: true }), S('zone', 'zone')], make: () => ({ zone: '', inside: true }), is: (c) => c.zone != null },
  { id: 'channel', label: 'a signal is on / off', t: [S('channel', 'signal'), 'is', S('on', 'enum', { opts: [[true, 'on'], [false, 'off']], d: true })], make: () => ({ channel: 'A', on: true }), is: (c) => c.channel != null },
  { id: 'count', label: 'how many of a group…', t: [S('value', 'n', { d: 1 }), 'or more of', S('group', 'group'), 'are', S('which', 'enum', { opts: [['alive', 'still there'], ['gone', 'gone'], ['collected', 'collected'], ['defeated', 'defeated']], d: 'alive' })], make: () => ({ group: '', which: 'alive', value: 1 }), is: (c) => c.group != null && !c.state },
  { id: 'state', label: 'a part is open / moving…', t: [S('group', 'group'), 'is', S('state', 'enum', { opts: [['open', 'open'], ['closed', 'closed'], ['moving', 'moving'], ['stopped', 'stopped'], ['there', 'there'], ['gone', 'gone']], d: 'open' })], make: () => ({ group: '', state: 'open' }), is: (c) => c.group != null && !!c.state },
  { id: 'wearing', label: 'the hero is wearing\u2026', t: ['the hero', S('is', 'enum', { opts: [[true, 'is wearing'], [false, 'is not wearing']], d: true }), S('wearing', 'clothes')], make: () => ({ wearing: 'hat:cap', is: true }), is: (c) => c.wearing != null },
  { id: 'owns', label: 'the hero owns clothes\u2026', t: ['the hero', S('is', 'enum', { opts: [[true, 'owns'], [false, 'does not own']], d: true }), S('owns', 'clothes')], make: () => ({ owns: 'hat:cap', is: true }), is: (c) => c.owns != null },
  { id: 'power', label: 'the hero has a power', t: ['the hero has the power', S('power', 'text', { ph: 'wings' })], make: () => ({ power: 'wings' }), is: (c) => c.power != null },
  { id: 'ability', label: 'the hero has an ability', t: ['the hero', S('has', 'enum', { opts: [[true, 'has'], [false, 'does not have']], d: true }), 'the ability', S('ability', 'text', { ph: 'dash' })], make: () => ({ ability: 'double_jump', has: true }), is: (c) => c.ability != null },
  { id: 'day', label: 'it is day number…', t: ['it is day', S('day', 'text', { ph: '4' })], make: () => ({ day: '4' }), is: (c) => c.day != null },
  { id: 'daysLeft', label: 'days are running out', t: ['there are', S('daysLeft', 'n', { d: 1 }), 'days left or fewer'], make: () => ({ daysLeft: 1 }), is: (c) => c.daysLeft != null },
  { id:'calendar', label:'calendar, season or weather', t:['calendar matches', S('calendar','text',{ph:'summer weekend'})], make:()=>({calendar:'weekend'}), is:c=>c.calendar!=null },
  { id: 'time', label: 'it is day / night', t: ['it is', S('time', 'enum', { opts: [['day', 'day'], ['night', 'night']], d: 'night' })], make: () => ({ time: 'night' }), is: (c) => c.time != null },
  { id: 'chance', label: 'a random chance', t: ['a', S('chance', 'num', { d: 50, unit: '%' }), 'chance'], make: () => ({ chance: 50 }), is: (c) => c.chance != null },
  { id: 'stat', label: 'the hero\'s coins / level / score…', t: ['the hero\'s', S('stat', 'enum', { opts: [['coins', 'coins'], ['hearts', 'hearts or health points'], ['keys', 'keys'], ['stars', 'stars'], ['lives', 'lives'], ['score', 'score'], ['level', 'level']], d: 'coins', more: STAT_OPTS }), S('op', 'enum', { opts: OPS, d: '>=' }), S('value', 'num', { d: 10 })], make: () => ({ stat: 'coins', op: '>=', value: 10 }), is: (c) => c.stat != null },
  { id: 'quest', label: 'how far a quest is', t: ['the quest', S('quest', 'enum', { opts: QUEST_OPTS }), 'is', S('state', 'enum', { opts: [['done', 'done'], ['active', 'going on'], ['started', 'begun'], ['none', 'not begun']], d: 'done' })], make: () => ({ quest: '', state: 'done' }), is: (c) => c.quest != null },
  { id: 'goal', label: 'a goal is reached', t: ['the goal', S('goal', 'enum', { opts: GOAL_OPTS }), S('is', 'enum', { opts: [[true, 'is reached'], [false, 'is not reached']], d: true })], make: () => ({ goal: '', is: true }), is: (c) => c.goal != null },
  { id: 'played', label: 'who of the party is played', t: ['', S('played', 'enum', { opts: (l) => [['me', 'the hero'], ...PARTY_OPTS(l)] }), S('is', 'enum', { opts: [[true, 'is'], [false, 'is not']], d: true }), 'the one played'], make: () => ({ played: 'me', is: true }), is: (c) => c.played != null },
  { id: 'skill', label: 'the hero knows a skill', t: ['the hero', S('is', 'enum', { opts: [[true, 'knows'], [false, 'does not know']], d: true }), S('skill', 'enum', { opts: SKILL_OPTS })], make: () => ({ skill: SKILL_OPTS(null)[0]?.[0], is: true }), is: (c) => c.skill != null },
  { id: 'rule', label: 'another rule has fired', t: ['the rule', S('rule', 'rule'), S('fired', 'enum', { opts: [[true, 'has fired'], [false, 'has not fired']], d: true })], make: () => ({ rule: '', fired: true }), is: (c) => c.rule != null },
];
const condUI = (c) => COND_UI.find((u) => u.is(c || {})) || COND_UI[0];
// Wave 3 kit vocabulary (vocab.registerTrigger / actions.registerAction, CONTRACTS3 18): kits register triggers with a label whose
// UPPERCASE words name slots ('the hero wins a pet battle against GROUP', slots ['group']) and actions by id. Sentences are made
// from that on first use, so kit rules show and edit like built-in ones (called by the pickers and the card renderer).
const SLOT_WORD = { GROUP: (sl) => (sl.includes('group') ? S('group', 'group') : null), ZONE: (sl) => (sl.includes('zone') ? S('zone', 'zone') : null),
  WHO: (sl) => (sl.includes('who') ? S('who', 'who') : sl.includes('group') ? S('group', 'group', { none: 'anyone' }) : null), N: (sl) => (sl.includes('n') ? S('n', 'n', { d: 1 }) : null),
  ITEM: (sl) => (sl.includes('item') ? S('item', 'text', { ph: 'any', none: 'anything' }) : null), SUIT: (sl) => (sl.includes('value') ? S('value', 'text', { ph: 'any suit', none: 'any suit' }) : null) };
export function syncKitVocab() {
  for (const t of ALL_TRIGGERS) {
    if (TRIGGER_UI[t]) continue;
    const spec = TRIGGERS[t]; if (!spec?.label) continue;
    const sl = spec.slots || []; const out = ['When'];
    for (const part of String(spec.label).split(/\b(GROUP|ZONE|WHO|N|ITEM|SUIT)\b/)) { if (!part) continue; const mk = SLOT_WORD[part]; const slot = mk ? mk(sl) : null; if (slot) out.push(slot); else if (part.trim()) out.push(part.trim()); }
    TRIGGER_UI[t] = { t: out, kit: true };
  }
  for (const a of ALL_ACTIONS) {
    if (ACTION_UI[a]) continue;
    const words = a.replace(/([A-Z])/g, ' $1').toLowerCase().trim();
    const spec = ACTION_UI_SPECS[a];
    ACTION_UI[a] = spec && Array.isArray(spec.slots) && spec.slots.length ? kitActionUI(a, words, spec) : { fam: 'Level', t: [words, S('value', 'text', { ph: 'value', none: '(default)' })], kit: true };
  }
}
// a kit action's typed slots (registerAction ui spec, W4K): 'add VALUE points for TEAM' -> ['add', <num value>, 'points for', <enum team>]
const KIT_SLOT_TYPE = { number: 'num', num: 'num', int: 'n', n: 'n', seconds: 'sec', sec: 'sec', select: 'enum', enum: 'enum', text: 'text', counter: 'counter', group: 'group' };
function kitActionUI(id, words, spec) {
  const slots = spec.slots.filter((x) => x && typeof x.key === 'string' && x.key);
  const mkSlot = (x) => {
    const type = KIT_SLOT_TYPE[x.type] || 'text';
    if (type === 'enum') { const opts = (Array.isArray(x.options) ? x.options : []).map((o) => (Array.isArray(o) ? [o[0], String(o[1] ?? o[0])] : [o, String(o)])); return S(x.key, 'enum', { opts: opts.length ? opts : [['', '(none)']], d: x.default ?? opts[0]?.[0] }); }
    if (type === 'text') return S(x.key, 'text', { ph: x.ph || x.key, none: x.none });
    return S(x.key, type, { d: x.default });
  };
  const used = new Set(); const t = [];
  if (spec.label) {
    const re = new RegExp('\\b(' + slots.map((x) => x.key.toUpperCase().replace(/[^A-Z0-9_]/g, '')).filter(Boolean).join('|') + ')\\b');
    for (const part of String(spec.label).split(re)) {
      if (!part) continue; const x = slots.find((q) => q.key.toUpperCase() === part);
      if (x && !used.has(x.key)) { used.add(x.key); t.push(mkSlot(x)); } else if (part.trim()) t.push(part.trim());
    }
  } else t.push(words);
  for (const x of slots) if (!used.has(x.key)) { if (x.label) t.push(String(x.label)); t.push(mkSlot(x)); }
  const make = () => { const o = {}; for (const x of slots) if (x.default !== undefined) o[x.key] = x.default; return o; };
  return { fam: spec.fam || 'Level', t, make, kit: true };
}
syncKitVocab();
// sanity: every built-in verb has a sentence (dev/qa/v2_rules.test.mjs checks this too)
for (const t of ALL_TRIGGERS) if (!TRIGGER_UI[t]) console.warn('[rules panel] no sentence for trigger', t);
for (const a of ALL_ACTIONS) if (!ACTION_UI[a]) console.warn('[rules panel] no sentence for action', a);

// ------------------------------------------------------------------ CSS
const CSS = `
.tbr-panel{display:flex;flex-direction:column;gap:8px;font:600 13px/1.35 var(--font);color:var(--ink)}
.tbr-top{display:flex;align-items:center;gap:6px}
.tbr-top h3{margin:0;flex:1;font:900 15px var(--font);display:flex;align-items:center;gap:6px;min-width:0}
.tbr-top h3 small{font:800 11px var(--font);color:var(--ink3);background:var(--soft);border-radius:8px;padding:2px 6px}
.tbr-ib{border:0;height:30px;min-width:30px;padding:0 8px;border-radius:10px;background:var(--soft);color:var(--ink2);cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:4px;font:800 12px var(--font)}
.tbr-ib:hover{background:var(--soft2);color:var(--ink)}
.tbr-ib.on{background:#e8f0ff;color:var(--blue);box-shadow:0 0 0 2px var(--blue) inset}
.tbr-ib.primary{background:var(--blue);color:#fff;box-shadow:0 2px 0 var(--blue2)}
.tbr-ib.primary:hover{background:#5f99ff}
.tbr-scope{display:flex;align-items:center;gap:6px;font:800 12px var(--font);color:var(--ink2);background:#fff8e6;border-radius:10px;padding:5px 8px;box-shadow:0 0 0 1.5px #ffe1a1 inset}
.tbr-scope b{color:var(--ink);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1;min-width:0}
.tbr-scope button{border:0;background:none;color:var(--blue);font:800 12px var(--font);cursor:pointer;padding:0}
.tbr-search{width:100%;box-sizing:border-box;height:30px;border:0;border-radius:10px;background:var(--soft);padding:0 10px;font:700 12.5px var(--font);color:var(--ink);outline:none}
.tbr-search:focus{box-shadow:0 0 0 2px var(--blue) inset;background:#fff}
.tbr-fam{font:900 10.5px var(--font);letter-spacing:.08em;text-transform:uppercase;color:var(--ink3);margin:6px 2px -2px}
.tbr-card{position:relative;background:#fff;border-radius:14px;padding:8px 9px 8px 13px;box-shadow:0 0 0 1.5px var(--line) inset,0 2px 0 rgba(42,50,82,.06);transition:box-shadow .15s,transform .15s}
.tbr-card:hover,.tbr-card.hot{box-shadow:0 0 0 2px var(--c) inset,0 4px 14px rgba(20,30,60,.12)}
.tbr-card.off{opacity:.62}
.tbr-card.bad{box-shadow:0 0 0 2px #ff8a8a inset}
.tbr-card.flash{animation:tbrFlash .9s ease-out}
@keyframes tbrFlash{0%{transform:scale(1.03);box-shadow:0 0 0 4px var(--c) inset,0 0 0 6px rgba(77,141,255,.25)}100%{transform:none}}
.tbr-bar{position:absolute;left:0;top:0;bottom:0;width:6px;border-radius:14px 0 0 14px;background:var(--c);cursor:pointer;border:0;padding:0}
.tbr-bar:hover{width:9px}
.tbr-head{display:flex;align-items:center;gap:4px;margin-bottom:4px}
.tbr-title{flex:1;min-width:0;border:0;background:none;font:900 13.5px/1.25 var(--font);color:var(--ink);padding:3px 4px;border-radius:7px;outline:none;resize:none;overflow:hidden;display:block;height:22px;white-space:pre-wrap;overflow-wrap:anywhere}
.tbr-title:hover{background:var(--soft)}
.tbr-title:focus{background:#fff;box-shadow:0 0 0 2px var(--blue) inset}
.tbr-pill{border:0;height:22px;padding:0 7px;border-radius:999px;background:var(--soft);color:var(--ink2);font:800 10.5px var(--font);cursor:pointer;white-space:nowrap}
.tbr-pill:hover{background:var(--soft2);color:var(--ink)}
.tbr-pill.once{background:#fff4d6;color:#a26a00}
.tbr-mini{border:0;width:24px;height:22px;border-radius:7px;background:none;color:var(--ink3);cursor:pointer;display:grid;place-items:center;padding:0}
.tbr-mini:hover{background:var(--soft);color:var(--ink)}
.tbr-mini.test{color:#1d9d55}
.tbr-mini.test:hover{background:#e3f8ea}
.tbr-line{display:flex;align-items:flex-start;gap:5px;padding:3px 0;position:relative}
.tbr-line>.tbr-k{flex:none;width:44px;font:900 10px/22px var(--font);letter-spacing:.06em;text-transform:uppercase;color:var(--ink3);text-align:right}
.tbr-line.when>.tbr-k,.tbr-line.then>.tbr-k{color:var(--c)}
.tbr-line.else>.tbr-k{color:#c2671a}
.tbr-sent{flex:1;min-width:0;display:flex;flex-wrap:wrap;align-items:center;gap:3px 4px;font:700 12.5px/22px var(--font)}
.tbr-sent>span{white-space:normal}
.tbr-chip{border:0;max-width:100%;height:22px;padding:0 7px;border-radius:8px;background:#eef3ff;color:#2453b8;font:800 12px var(--font);cursor:pointer;display:inline-flex;align-items:center;gap:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;box-shadow:0 1.5px 0 #d3def8}
.tbr-chip:hover{background:#dfe9ff;color:#173f99}
.tbr-chip.verb{background:var(--c);color:#fff;box-shadow:0 1.5px 0 rgba(0,0,0,.18);text-shadow:0 1px 0 rgba(0,0,0,.2)}
.tbr-chip.verb:hover{filter:brightness(1.07)}
.tbr-chip.faint{background:none;color:var(--ink3);box-shadow:0 0 0 1.5px var(--line) inset;font-weight:700}
.tbr-chip.faint:hover{color:var(--ink);background:var(--soft)}
.tbr-chip.bad{background:#ffe7e7;color:#c12f3a;box-shadow:0 1.5px 0 #ffc9c9}
.tbr-chip.empty{background:#fff4d6;color:#a26a00;box-shadow:0 1.5px 0 #ffe0a3}
.tbr-chip i{font-style:normal;font:900 10px/1 var(--font);padding:2px 5px;border-radius:6px;background:var(--gc,#2453b8);color:#fff}
.tbr-chip .dot{width:8px;height:8px;border-radius:50%;background:var(--gc);flex:none}
.tbr-chip.on{background:#e3f8ea;color:#16803f;box-shadow:0 1.5px 0 #bfe9cd}
.tbr-count{font:900 11px/1 var(--font);color:#fff;background:var(--c);border-radius:7px;padding:4px 6px}
.tbr-x{border:0;width:20px;height:22px;border-radius:6px;background:none;color:var(--ink3);cursor:pointer;opacity:0;flex:none;display:grid;place-items:center;padding:0}
.tbr-line:hover .tbr-x{opacity:1}
.tbr-x:hover{background:#ffe7e7;color:#d33}
.tbr-conds .tbr-foot{padding-left:0}.tbr-conds .tbr-x{opacity:1}
.tbr-foot{display:flex;flex-wrap:wrap;gap:4px;margin-top:4px;padding-left:49px}
.tbr-add{border:0;height:22px;padding:0 7px;border-radius:7px;background:none;color:var(--blue);font:800 11.5px var(--font);cursor:pointer}
.tbr-add:hover{background:#eef3ff}
.tbr-warn{display:flex;gap:6px;align-items:flex-start;margin:2px 0 4px;padding:5px 7px;border-radius:9px;background:#fff1f1;color:#b4232f;font:700 11.5px/1.35 var(--font)}
.tbr-warn.note{background:#eef7ff;color:#2453b8}
.tbr-warn.tip{background:#f3fff4;color:#227a3e}
.tbr-warn button{border:0;background:none;color:inherit;text-decoration:underline;font:800 11.5px var(--font);cursor:pointer;padding:0;white-space:nowrap}
.tbr-empty{padding:14px 10px;border-radius:14px;background:var(--soft);color:var(--ink2);font:700 12.5px/1.5 var(--font);text-align:center}
.tbr-empty b{color:var(--ink)}
.tbr-empty kbd,.tbr-sec kbd{font:800 11px var(--font);background:#fff;border-radius:5px;padding:1px 5px;box-shadow:0 1.5px 0 #d5dcef}
.tbr-sec{border-radius:12px;background:var(--soft);padding:2px 8px 6px}
.tbr-sec>summary{cursor:pointer;list-style:none;font:900 12px/30px var(--font);color:var(--ink2);display:flex;align-items:center;gap:6px}
.tbr-sec>summary::-webkit-details-marker{display:none}
.tbr-sec>summary small{font:800 11px var(--font);color:var(--ink3)}
.tbr-row{display:flex;align-items:center;gap:5px;padding:3px 0;font:700 12px var(--font)}
.tbr-row>b{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tbr-row input[type=number]{width:52px;height:24px;border:0;border-radius:7px;background:#fff;padding:0 6px;font:800 12px var(--font);color:var(--ink)}
.tbr-row label{display:inline-flex;align-items:center;gap:3px;font:800 11px var(--font);color:var(--ink2);cursor:pointer}
.tbr-row .sw{width:14px;height:14px;border-radius:4px;flex:none}
.tbr-log{font:600 11.5px/1.45 ui-monospace,Menlo,Consolas,monospace;max-height:220px;overflow:auto}
.tbr-log div{display:flex;gap:6px;padding:2px 4px;border-radius:6px;cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tbr-log div:hover{background:#fff}
.tbr-log u{text-decoration:none;color:var(--ink3);flex:none}
.tbr-log .k-blocked{color:#a26a00}.tbr-log .k-loop,.tbr-log .k-error{color:#c12f3a}.tbr-log .k-fired{color:#16803f}.tbr-log .k-warn{color:#c2671a}
.tbr-pop{position:fixed;z-index:60;width:264px;max-height:min(420px,70vh);display:flex;flex-direction:column;background:#fff;border-radius:16px;box-shadow:0 6px 0 rgba(42,50,82,.08),0 18px 50px rgba(20,30,60,.28);padding:8px;animation:tbrPop .12s ease-out;font:700 12.5px var(--font);color:var(--ink)}
@keyframes tbrPop{from{opacity:0;transform:translateY(-4px) scale(.98)}to{opacity:1;transform:none}}
.tbr-pop input{height:30px;border:0;border-radius:9px;background:var(--soft);padding:0 9px;font:700 12.5px var(--font);color:var(--ink);outline:none;margin-bottom:6px;box-sizing:border-box;width:100%}
.tbr-pop input:focus{box-shadow:0 0 0 2px var(--blue) inset;background:#fff}
.tbr-opts{overflow:auto;display:flex;flex-direction:column;gap:1px}
.tbr-opts h5{margin:6px 6px 2px;font:900 10px var(--font);letter-spacing:.08em;text-transform:uppercase;color:var(--ink3)}
.tbr-opt{border:0;background:none;text-align:left;padding:6px 8px;border-radius:9px;cursor:pointer;font:700 12.5px var(--font);color:var(--ink);display:flex;align-items:center;gap:7px}
.tbr-opt:hover,.tbr-opt.kb{background:#eef3ff}
.tbr-opt.cur{background:#e8f0ff;color:var(--blue)}
.tbr-opt .dot{width:10px;height:10px;border-radius:50%;flex:none;background:var(--gc,#c9d2ea)}
.tbr-opt span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tbr-opt small{color:var(--ink3);font:800 11px var(--font);white-space:nowrap}
.tbr-opt.act{color:var(--blue)}
.tbr-numrow{display:flex;gap:5px;align-items:center}
.tbr-numrow input{margin:0;flex:1}
.tbr-numrow button{height:30px;min-width:34px;border:0;border-radius:9px;background:var(--soft);font:800 12px var(--font);color:var(--ink2);cursor:pointer}
.tbr-numrow button:hover{background:var(--soft2);color:var(--ink)}
.tbr-numrow button.ok{background:var(--blue);color:#fff}
.tbr-presets{display:flex;flex-wrap:wrap;gap:4px;margin-top:6px}
.tbr-presets button{border:0;height:24px;padding:0 8px;border-radius:8px;background:var(--soft);font:800 11.5px var(--font);color:var(--ink2);cursor:pointer}
.tbr-presets button:hover{background:#e8f0ff;color:var(--blue)}
.tbr-colours{display:grid;grid-template-columns:repeat(5,1fr);gap:6px;padding:4px}
.tbr-colours button{height:26px;border:0;border-radius:8px;cursor:pointer;box-shadow:0 2px 0 rgba(0,0,0,.15)}
.tbr-colours button.cur{box-shadow:0 0 0 3px #fff,0 0 0 5px var(--ink)}
.tbr-recipes{display:flex;flex-direction:column;gap:6px}
.tbr-rec{background:#fff;border-radius:12px;padding:8px 10px;box-shadow:0 0 0 1.5px var(--line) inset}
.tbr-rec b{font:900 13px var(--font);display:flex;gap:6px;align-items:baseline}
.tbr-rec b small{font:800 10.5px var(--font);color:var(--ink3)}
.tbr-rec p{margin:3px 0 6px;font:600 12px/1.4 var(--font);color:var(--ink2)}
.tbr-rec .acts{display:flex;gap:5px}
.tbr-rec .acts .tbr-ib{height:26px;font-size:11.5px}
.tbr-wirepop{position:fixed;z-index:58;width:318px;filter:drop-shadow(0 14px 30px rgba(20,30,60,.3));animation:tbrPop .16s cubic-bezier(.3,1.5,.5,1)}
.tbr-wirepop .tbr-card{box-shadow:0 0 0 2.5px var(--c) inset}
.tbr-alts{display:flex;flex-wrap:wrap;gap:4px;margin:6px 0 0;padding:7px 8px;background:#fff;border-radius:12px;box-shadow:0 0 0 1.5px var(--line) inset}
.tbr-alts>span{font:900 10px/22px var(--font);letter-spacing:.06em;text-transform:uppercase;color:var(--ink3);margin-right:2px}
.tbr-alt{border:0;height:22px;padding:0 8px;border-radius:999px;background:var(--soft);color:var(--ink2);font:800 11.5px var(--font);cursor:pointer}
.tbr-alt:hover{background:#e8f0ff;color:var(--blue)}
.tbr-alt.cur{background:var(--c);color:#fff}
.tbr-wirefoot{display:flex;gap:6px;justify-content:flex-end;margin-top:6px}
`;
function injectCss() { if (typeof document === 'undefined' || document.getElementById('tbr-panel-css')) return; const s = document.createElement('style'); s.id = 'tbr-panel-css'; s.textContent = CSS; document.head.appendChild(s); }

// ------------------------------------------------------------------ context
const str = (v) => (typeof v === 'string' ? v.trim() : v == null ? '' : String(v));
function ctxOf(ed) {
  const store = ed.store, reg = ed.registry, parts = store.parts, rules = levelRules(store);
  return { ed, store, reg, parts, rules, groups: levelGroups(parts, reg), vars: levelVars(store) };
}
function sameRules(ctx) { return clone(ctx.rules); }
function replaceRule(ctx, rule, label) {
  const list = sameRules(ctx); const i = list.findIndex((r) => r.id === rule.id);
  if (i < 0) list.push(rule); else list[i] = rule;
  return commitRules(ctx.ed, { rules: list }, label);
}
function toastOf(ed, t, kind = 'info', ms = 1600) { try { ed.ui?.toast?.(t, kind, ms); } catch (e) {} }
const fmtNum = (v) => { const n = +v; return Number.isFinite(n) ? String(Math.round(n * 100) / 100) : String(v ?? ''); };
const optLabel = (opts, v, d) => { const o = opts.find((x) => x[0] === v || String(x[0]) === String(v)); return o ? o[1] : v == null || v === '' ? (opts.find((x) => x[0] === d || String(x[0]) === String(d))?.[1] ?? '?') : String(v); };

// ------------------------------------------------------------------ popover picker
let curPop = null;
export function closePop() { if (curPop) { curPop.close(); curPop = null; } }
function popAt(anchor, build, o = {}) {
  closePop(); injectCss();
  const el = h('div', { class: 'tbr-pop', onpointerdown: (e) => e.stopPropagation() });
  if (o.width) el.style.width = o.width + 'px';
  (editorOf()?.ui?.root || document.body).appendChild(el);
  const close = () => { el.remove(); document.removeEventListener('pointerdown', away, true); document.removeEventListener('keydown', key, true); if (curPop?.el === el) curPop = null; o.onClose?.(); };
  const away = (e) => { if (!el.contains(e.target) && e.target !== anchor && !anchor?.contains?.(e.target)) close(); };
  const key = (e) => {
    if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); close(); return; }
    const opts = [...el.querySelectorAll('.tbr-opt')]; if (!opts.length) return;
    let i = opts.findIndex((x) => x.classList.contains('kb'));
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); e.stopPropagation(); opts[i]?.classList.remove('kb'); i = e.key === 'ArrowDown' ? (i + 1) % opts.length : (i - 1 + opts.length) % opts.length; opts[i].classList.add('kb'); opts[i].scrollIntoView({ block: 'nearest' }); }
    else if (e.key === 'Enter' && i >= 0 && document.activeElement?.tagName !== 'INPUT') { e.preventDefault(); opts[i].click(); }
    else if (e.key === 'Enter' && document.activeElement?.tagName === 'INPUT' && el.dataset.list && (i >= 0 || opts.length)) { e.preventDefault(); (opts[Math.max(0, i)]).click(); }
  };
  const P = { el, close };
  build(el, P);
  const r = anchor.getBoundingClientRect(); const w = el.offsetWidth, hh = el.offsetHeight;
  let x = Math.min(innerWidth - w - 8, Math.max(8, r.left - 4)), y = r.bottom + 6;
  if (y + hh > innerHeight - 8) y = Math.max(8, r.top - hh - 6);
  if (o.side === 'left') { x = Math.max(8, r.left - w - 8); y = Math.min(innerHeight - hh - 8, Math.max(8, r.top - 10)); }
  el.style.left = Math.round(x) + 'px'; el.style.top = Math.round(y) + 'px';
  setTimeout(() => { document.addEventListener('pointerdown', away, true); document.addEventListener('keydown', key, true); }, 0);
  curPop = P; setTimeout(() => el.querySelector('input')?.focus(), 0);
  return P;
}
// list picker: sections [{title, items:[{v, label, sub, color, act}]}]; search filters
function listPop(anchor, sections, cur, onPick, o = {}) {
  return popAt(anchor, (el, P) => {
    el.dataset.list = '1';
    const total = sections.reduce((n, s) => n + s.items.length, 0);
    const inp = o.search !== false && (total > 8 || o.typed) ? h('input', { placeholder: o.typed ? (o.ph || 'Type a name…') : 'Search…' }) : null;
    const box = h('div', { class: 'tbr-opts' });
    const render = () => {
      const q = (inp?.value || '').trim().toLowerCase(); box.replaceChildren();
      for (const s of sections) {
        const items = s.items.filter((it) => !q || String(it.label).toLowerCase().includes(q) || String(it.sub || '').toLowerCase().includes(q) || it.always);
        if (!items.length) continue;
        if (s.title) box.append(h('h5', {}, s.title));
        for (const it of items) box.append(h('button', { class: 'tbr-opt' + (it.act ? ' act' : '') + (cur !== undefined && String(it.v) === String(cur) && !it.act ? ' cur' : ''), style: { '--gc': it.color }, title: it.tip || '', onclick: () => { P.close(); onPick(it.v, it); } },
          it.icon ? h('span', { style: { flex: 'none' }, html: icon(it.icon, 15) }) : it.color ? h('i', { class: 'dot' }) : null, h('span', {}, it.label), it.sub ? h('small', {}, it.sub) : null));
      }
      if (o.typed && q && !sections.some((s) => s.items.some((it) => String(it.label).toLowerCase() === q))) box.append(h('button', { class: 'tbr-opt act', onclick: () => { P.close(); onPick(inp.value.trim(), { typed: true }); } }, h('span', { html: icon('plus', 14) }), h('span', {}, `New: “${inp.value.trim()}”`)));
      if (!box.children.length) box.append(h('div', { style: { padding: '8px', color: 'var(--ink3)' } }, o.empty || 'Nothing matches'));
    };
    if (inp) { inp.addEventListener('input', render); inp.addEventListener('keydown', (e) => { if (e.key === 'Enter' && o.typed && inp.value.trim() && !box.querySelector('.tbr-opt.kb')) { const m = [...box.querySelectorAll('.tbr-opt')]; if (m.length === 1 || !m.length) { e.preventDefault(); e.stopPropagation(); (m[0] || null)?.click(); if (!m.length) { P.close(); onPick(inp.value.trim(), { typed: true }); } } } }); el.append(inp); }
    el.append(box); render();
  }, o);
}
function numPop(anchor, value, onPick, o = {}) {
  return popAt(anchor, (el, P) => {
    const inp = h('input', { type: 'number', value: value ?? '', step: o.step ?? 1, min: o.min ?? '' });
    const ok = () => { const v = parseFloat(inp.value); if (!Number.isFinite(v)) return; P.close(); onPick(o.int ? Math.round(v) : Math.round(v * 100) / 100); };
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); ok(); } });
    const bump = (d) => { const v = (parseFloat(inp.value) || 0) + d; inp.value = String(Math.max(o.min ?? -1e9, Math.round(v * 100) / 100)); };
    el.append(h('div', { class: 'tbr-numrow' }, h('button', { onclick: () => bump(-(o.step ?? 1)) }, '−'), inp, h('button', { onclick: () => bump(o.step ?? 1) }, '+'), h('button', { class: 'ok', onclick: ok }, 'OK')));
    if (o.presets?.length) el.append(h('div', { class: 'tbr-presets' }, o.presets.map(([v, l]) => h('button', { onclick: () => { P.close(); onPick(v); } }, l ?? String(v)))));
    if (o.extra) el.append(o.extra(P));
  }, { width: 236 });
}
function textPop(anchor, value, onPick, o = {}) {
  return popAt(anchor, (el, P) => {
    const multi = (o.long || String(value || '').length > 40);
    const inp = multi ? h('textarea', { rows: 3, style: { width: '100%', boxSizing: 'border-box', border: '0', borderRadius: '9px', background: 'var(--soft)', padding: '7px 9px', font: '700 12.5px var(--font)', resize: 'vertical', outline: 'none' } }) : h('input', { value: value ?? '', placeholder: o.ph || '' });
    if (multi) inp.value = value ?? '';
    const ok = () => { P.close(); onPick(inp.value); };
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (!multi || !e.shiftKey)) { e.preventDefault(); e.stopPropagation(); ok(); } });
    el.append(inp, h('div', { class: 'tbr-numrow', style: { marginTop: '6px', justifyContent: 'flex-end' } }, o.clear ? h('button', { onclick: () => { P.close(); onPick(''); } }, o.clear) : null, h('button', { class: 'ok', onclick: ok }, 'OK')));
    setTimeout(() => { inp.focus(); inp.select?.(); }, 0);
  }, { width: 280 });
}

// ------------------------------------------------------------------ option sources
function groupItems(ctx, kinds) {
  const out = [], seen = new Set();
  const kindOf = (g) => partInfo(ctx.reg, g.parts[0]).kind;
  const pref = [], rest = [];
  for (const g of ctx.groups.values()) {
    seen.add(g.name);
    const it = { v: g.name, label: g.name, sub: groupNoun(g.parts, ctx.reg), color: groupColour(ctx, g.name) };
    (kinds && g.parts.some((p) => kinds.includes(partInfo(ctx.reg, p).kind)) ? pref : rest).push(it);
  }
  if (pref.length) out.push({ title: 'Suggested', items: pref });
  if (rest.length) out.push({ title: pref.length ? 'Other groups' : 'Groups', items: rest });
  // every part of a kind ("every coin")
  const types = new Map(); for (const p of ctx.parts) types.set(p.type, (types.get(p.type) || 0) + 1);
  const ti = [...types.entries()].filter(([t]) => t !== 'start').sort((a, b) => b[1] - a[1]).slice(0, 30).map(([t, n]) => ({ v: '#' + t, label: 'every ' + defLabel(ctx.reg, t).toLowerCase(), sub: String(n) }));
  if (ti.length) out.push({ title: 'Every part of a kind', items: ti });
  void kindOf;
  return out;
}
export function groupColour(ctx, name) {
  const i = ctx.rules.findIndex((r) => ruleRefs(r).some((x) => x.ref === name));
  return i >= 0 ? ruleColour(ctx.rules[i], i) : hashColour(name);
}
function signalItems(ctx, showPrivate) {
  const used = new Map();
  const note = (ch, k) => { if (ch == null || ch === '') return; const u = used.get(ch) || { send: 0, listen: 0, rules: 0 }; u[k]++; used.set(ch, u); };
  for (const p of ctx.parts) { const s = partSignals(p, ctx.reg.getDef(p.type)); for (const x of s.send) note(x.ch, 'send'); for (const x of s.listen) note(x.ch, 'listen'); }
  for (const r of ctx.rules) for (const x of ruleRefs(r)) if (x.kind === 'signal') note(x.ref, 'rules');
  const letters = 'ABCDEFGH'.split('').map((c) => ({ v: c, label: 'Signal ' + c, sub: used.has(c) ? sigSub(used.get(c)) : '' }));
  const named = [...used.keys()].filter((c) => !/^[A-H]$/.test(c) && (showPrivate || !isPrivateSignal(c))).sort().map((c) => ({ v: c, label: signalLabel(c), sub: sigSub(used.get(c)) }));
  return { sections: [named.length ? { title: 'Named signals', items: named } : null, { title: 'Letters', items: letters }].filter(Boolean), used };
}
const sigSub = (u) => [u.send ? u.send + ' send' : '', u.listen ? u.listen + ' listen' : '', u.rules ? u.rules + ' rule' + (u.rules > 1 ? 's' : '') : ''].filter(Boolean).join(' · ');
function counterNames(ctx) {
  const s = new Set(Object.keys(ctx.vars));
  for (const r of ctx.rules) { if (r.when?.var) s.add(r.when.var); for (const c of r.if || []) if (c?.var) s.add(c.var); for (const a of [...(r.then || []), ...(r.else || [])]) if (a?.var) s.add(a.var); }
  s.delete(''); return [...s].sort();
}
function flagNames(ctx) {
  const s = new Set();
  for (const r of ctx.rules) { if (r.when?.flag) s.add(r.when.flag); for (const c of r.if || []) if (c?.flag) s.add(c.flag); for (const a of [...(r.then || []), ...(r.else || [])]) if (a?.do === 'setGameFlag' && (a.flag ?? a.value)) s.add(String(a.flag ?? a.value)); }
  try { for (const f of editorOf()?.editingGame?.story?.flags || []) s.add(f); } catch (e) {}
  s.delete(''); s.delete('true'); s.delete('false'); return [...s].sort();
}

// ------------------------------------------------------------------ chips
function chipFor(ctx, slot, obj, set, o = {}) {
  const v = obj[slot.k];
  const mk = (text, cls = '', extra = {}) => h('button', { class: 'tbr-chip ' + cls, title: extra.title || '', style: extra.style, onclick: (e) => { e.stopPropagation(); open(e.currentTarget); } }, ...(Array.isArray(text) ? text : [text]));
  const groupChip = (ref, none) => {
    if (ref == null || ref === '') return mk(none || 'pick…', 'empty');
    const s = String(ref);
    if (SELF_REFS.has(s)) return mk('that one', '', { title: 'The part that set the rule off' });
    if (s === 'hero' || s === '@hero') return mk('the hero');
    if (s === 'enemy') return mk('an enemy');
    const list = partsOfRef(ctx.parts, ctx.reg, s);
    const label = s.startsWith('#') ? 'every ' + defLabel(ctx.reg, s.slice(1)).toLowerCase() : s;
    if (!list.length && !s.startsWith('#') && s !== 'start' && s !== '@checkpoint') return mk([h('span', {}, label), h('i', { style: { '--gc': '#d33' } }, '0')], 'bad', { title: `“${s}” has no parts: click to pick a replacement` });
    return mk([h('span', { class: 'dot', style: { '--gc': groupColour(ctx, s) } }), h('span', {}, label), list.length ? h('i', { style: { '--gc': groupColour(ctx, s) } }, String(list.length)) : null], '', { title: list.length ? groupNoun(list, ctx.reg) : '' });
  };
  let chip;
  switch (slot.type) {
    case 'count': { const g = obj.group; const n = g ? partsOfRef(ctx.parts, ctx.reg, g).length : 0; return h('span', { class: 'tbr-count', title: 'Counted live from the group' }, String(n)); }
    case 'group': case 'zone': case 'whoOrGroup': chip = groupChip(v, slot.none || (slot.type === 'whoOrGroup' ? 'the hero' : '')); break;
    case 'who': chip = v && v !== 'hero' ? groupChip(v) : mk('the hero'); break;
    case 'speaker': chip = v ? groupChip(v) : mk('a caption', 'faint', { title: 'Shown as a caption; or pick an NPC to speak' }); break;
    case 'place': chip = v == null || v === '' ? mk(slot.none || 'pick…', slot.none ? 'faint' : 'empty') : Array.isArray(v) ? mk('this spot') : v === 'start' ? mk('the start') : v === '@hero' ? mk('the hero') : v === '@checkpoint' ? mk('the last checkpoint') : groupChip(v); break;
    case 'signal': chip = mk(v == null || v === '' ? 'pick…' : signalLabel(String(v)), v == null || v === '' ? 'empty' : ''); break;
    case 'counter': chip = mk(v || 'pick…', v ? '' : 'empty'); break;
    case 'flag': chip = mk(v ? `“${v}”` : 'pick…', v ? '' : 'empty'); break;
    case 'item': { const o2 = ITEMS.find((x) => x[0] === itemWord(v)); chip = mk(o2 ? o2[1] : itemInfo(v)?.label || v || 'pick…', v ? '' : 'empty'); break; }
    case 'n': case 'num': chip = mk(v == null || v === '' ? fmtNum(slot.d ?? 1) + (slot.unit || '') : fmtNum(v) + (slot.unit || '')); break;
    case 'sec': chip = mk(`${fmtNum(v ?? slot.d ?? 1)} s`); break;
    case 'dur': chip = +v > 0 ? mk(`${slot.word || 'for'} ${fmtNum(v)} s${slot.tail ? ' ' + slot.tail : ''}`) : mk(slot.none || 'set time', 'faint'); break;
    case 'delay': chip = +v > 0 ? mk(`${slot.word || 'after'} ${fmtNum(v)} s`) : mk('+ start delay', 'faint'); break;
    case 'allany': chip = mk(v ? 'all of' : 'any of'); break;
    case 'enum': chip = mk(optLabel(optsOf(slot, ctx.store.getLevel()), v, slot.d)); break;
    case 'text': chip = v == null || v === '' ? mk(slot.none || (slot.ph ? `“${slot.ph}”` : 'type…'), slot.none ? 'faint' : 'empty') : mk(`“${String(v).length > 34 ? String(v).slice(0, 33) + '…' : v}”`, '', { title: String(v) }); break;
    case 'clothes': chip = mk(v ? clothesName(v, outfitsHere()) : slot.none || 'pick\u2026', v ? '' : slot.none ? 'faint' : 'empty'); break;
    case 'outfits': chip = mk(v?.length ? v.map((id) => outfitsHere()[id]?.name || id).join(', ') : slot.none, v?.length ? '' : 'faint'); break;
    case 'achievement': { const a = achievementsHere().find((x) => x.id === v); chip = mk(a ? a.name : v ? 'gone: pick another' : 'pick\u2026', a ? '' : v ? 'bad' : 'empty'); break; }
    case 'parttype': chip = mk(v ? defLabel(ctx.reg, v) : 'pick a part', v ? '' : 'empty'); break;
    case 'rule': { const r = ctx.rules.find((x) => x.id === v || x.name === v); chip = mk(r ? ruleTitle(r) : v || 'pick…', r ? '' : 'empty'); break; }
    case 'cutscene': chip = mk(v || 'pick…', v ? '' : 'empty'); break;
    case 'water': chip = mk(v === 'drain' ? 'empty (drain)' : v === 'fill' ? 'full' : v === 'next' ? 'its next level mark' : /^[+-]/.test(String(v)) ? `${v} m` : v == null || v === '' ? 'next mark' : String(v)); break;
    default: chip = mk(String(v ?? '?'));
  }
  return chip;

  function open(anchor) {
    const T = slot.type;
    if (T === 'group' || T === 'zone' || T === 'who' || T === 'whoOrGroup' || T === 'speaker' || T === 'place') {
      const secs = [];
      const top = [];
      if (T === 'who' || T === 'whoOrGroup') top.push({ v: 'hero', label: 'the hero', icon: 'hand' }, ...(T === 'who' ? [{ v: 'enemy', label: 'an enemy', icon: 'enemies' }, { v: 'anything', label: 'anything that moves', icon: 'all' }] : []));
      if (T === 'speaker') top.push({ v: '', label: 'a caption (no speaker)', icon: 'info' });
      if (T === 'place') top.push({ v: 'start', label: 'the start', icon: 'flag' }, { v: '@hero', label: 'the hero', icon: 'hand' }, { v: '@checkpoint', label: 'the last checkpoint', icon: 'flag' });
      if (slot.none && T === 'group') top.push({ v: '', label: slot.none, icon: 'all' });
      if (o.selfOk || (obj === o.rule?.then?.[0] && false)) top.push({ v: '@self', label: 'that one (the part that set it off)', icon: 'target' });
      top.push({ v: '__pick', label: 'Pick in the view…', icon: 'target', act: true, tip: 'Click a part or drag a box around several' });
      const sel = ctx.ed.selectedParts?.() || [];
      if (sel.length) top.push({ v: '__sel', label: `Use the selection (${groupNoun(sel, ctx.reg)})`, icon: 'select', act: true });
      secs.push({ items: top });
      secs.push(...groupItems(ctx, slot.kinds || (T === 'zone' ? ['zone', 'water'] : null)));
      listPop(anchor, secs, v, (val) => {
        if (val === '__pick') { rulesBus.emit('pick', { label: 'Click a part, or drag a box around several', onPick: (ids) => set(slot.k, groupForIds(ctx.ed, ids)) }); return; }
        if (val === '__sel') { set(slot.k, groupForIds(ctx.ed, sel.map((p) => p.id))); return; }
        set(slot.k, val === '' ? undefined : val);
      }, { empty: 'No groups yet: use “Pick in the view…”' });
      return;
    }
    if (T === 'signal') { const { sections } = signalItems(ctx, true); listPop(anchor, sections, v, (val) => set(slot.k, val), { typed: true, ph: 'Signal name (or pick a letter)' }); return; }
    if (T === 'counter') { listPop(anchor, [{ items: counterNames(ctx).map((n) => ({ v: n, label: n, sub: ctx.vars[n] != null ? 'starts at ' + (typeof ctx.vars[n] === 'object' ? ctx.vars[n].value ?? 0 : ctx.vars[n]) : '' })) }], v, (val) => set(slot.k, val), { typed: true, ph: 'Counter name, e.g. Keys', empty: 'Type a name to make a counter' }); return; }
    if (T === 'flag') { listPop(anchor, [{ items: flagNames(ctx).map((n) => ({ v: n, label: n })) }], v, (val) => set(slot.k, val), { typed: true, ph: 'e.g. bridge fixed', empty: 'Type what the game should remember' }); return; }
    if (T === 'item') {
      const types = new Map(); for (const p of ctx.parts) { const k = partInfo(ctx.reg, p).kind; if (k === 'collectible' && !['coin', 'key', 'heart'].includes(p.type)) types.set(p.type, (types.get(p.type) || 0) + 1); }
      listPop(anchor, [{ title: 'Hero stats', items: ITEMS.map(([a, l]) => ({ v: a, label: l })) }, { title: 'Things for the bag', items: bagItems(ctx.store.getLevel()) }, { title: 'Collectibles in this level', items: [...types.keys()].map((t) => ({ v: defLabel(ctx.reg, t).toLowerCase(), label: defLabel(ctx.reg, t), sub: String(types.get(t)) })) }], v, (val) => set(slot.k, val), { typed: true, ph: 'Item name, e.g. acorn' });
      return;
    }
    if (T === 'n' || T === 'num') { const grp = obj.group ? partsOfRef(ctx.parts, ctx.reg, obj.group).length : 0; numPop(anchor, v ?? slot.d, (x) => set(slot.k, T === 'n' ? Math.max(1, Math.round(x)) : x), { int: T === 'n', min: T === 'n' ? 1 : undefined, presets: T === 'n' && grp ? [[Math.ceil(grp / 2), 'half'], [grp, `all ${grp}`]] : T === 'num' ? [[-1, '−1'], [0, '0'], [1, '1'], [5, '5'], [10, '10']] : [[1], [2], [3], [5]] }); return; }
    if (T === 'sec' || T === 'dur' || T === 'delay') { numPop(anchor, +v || slot.d || 0, (x) => set(slot.k, T === 'sec' ? Math.max(0, x) : x > 0 ? x : undefined), { step: 0.5, min: 0, presets: (T === 'sec' ? [] : [[0, T === 'dur' ? slot.none || 'none' : 'none']]).concat([[0.5, '0.5 s'], [1, '1 s'], [2, '2 s'], [4, '4 s'], [8, '8 s'], [30, '30 s']]) }); return; }
    if (T === 'allany') { set(slot.k, v ? undefined : true); return; }
    if (T === 'enum') {
      const items = optsOf(slot, ctx.store.getLevel()).map(([a, l]) => ({ v: a, label: l }));
      if (slot.other) items.push({ v: '__other', label: slot.other, act: true });
      listPop(anchor, [{ items }], v ?? slot.d, (val) => { if (val === '__other') { textPop(anchor, '', (t) => t && set(slot.k, t), { ph: 'Stop name' }); return; } const o2 = optsOf(slot, ctx.store.getLevel()).find((x) => String(x[0]) === String(val)); set(slot.k, o2 ? o2[0] : val); }, { search: false });
      return;
    }
    if (T === 'text') { textPop(anchor, v ?? '', (t) => set(slot.k, t === '' ? undefined : t), { ph: slot.ph, long: slot.k === 'text', clear: slot.none ? 'Clear' : null }); return; }
    if (T === 'clothes') {
      const outs = Object.entries(outfitsHere()).map(([id, o]) => ({ v: 'outfit:' + id, label: o.name }));
      const items = clothesOptions().map(([slotName, l]) => ({ title: slotName, items: l.map(([key, label]) => ({ v: key, label })) }));
      listPop(anchor, [...(slot.none ? [{ items: [{ v: '', label: slot.none }] }] : []), ...(outs.length ? [{ title: 'Outfits', items: outs }] : []), ...items], v ?? '', (val) => set(slot.k, val || undefined)); return;
    }
    if (T === 'achievement') {
      const list = achievementsHere(), fits = list.filter((a) => !slot.counted || a.goal), rest = list.filter((a) => !fits.includes(a)), item = (a) => ({ v: a.id, label: a.name, sub: a.goal ? 'after ' + a.goal : '' });
      const make = { v: '__make', label: list.length ? 'Make or change achievements\u2026' : 'Make an achievement first\u2026', act: true };
      listPop(anchor, [{ items: fits.map(item) }, rest.length && { title: 'Without a number to reach: the first one gives it', items: rest.map(item) }, { items: [make] }].filter((x) => x && x.items.length), v, (val) => { if (val === '__make') openAchievementsMenu(ctx.ed, { made: (id) => set(slot.k, id), counted: slot.counted }); else set(slot.k, val); }, { search: list.length > 8 });
      return;
    }
    if (T === 'outfits') { // any number of them: a click adds or takes away
      const outs = Object.entries(outfitsHere()), now = new Set(v || []); if (!outs.length) { listPop(anchor, [{ items: [{ v: '__make', label: 'Make an outfit first\u2026', act: true }] }], null, () => openWardrobeMenu(ctx.ed, { scope: 'level', tab: 'outfits' }), { search: false }); return; }
      listPop(anchor, [{ items: [{ v: '', label: slot.none }, ...outs.map(([id, o]) => ({ v: id, label: (now.has(id) ? '\u2713 ' : '') + o.name, sub: now.has(id) ? 'offered' : '' }))] }], null, (val) => { if (!val) return set(slot.k, undefined); if (now.has(val)) now.delete(val); else now.add(val); set(slot.k, now.size ? outs.map((x) => x[0]).filter((x) => now.has(x)) : undefined); }, { search: false }); return;
    }
    if (T === 'parttype') {
      const placed = new Map(); for (const p of ctx.parts) placed.set(p.type, (placed.get(p.type) || 0) + 1);
      const all = (ctx.reg.allDefs?.() || []).filter((d) => !d.hidden && d.id !== 'start' && ['items', 'powerups', 'enemies', 'contraptions', 'obstacles', 'land'].includes(d.category) && (!d.franchise || d.franchise === 'meadow' || placed.has(d.id)));
      listPop(anchor, [{ title: 'In this level', items: [...placed.keys()].filter((t) => t !== 'start').slice(0, 30).map((t) => ({ v: t, label: defLabel(ctx.reg, t) })) }, { title: 'All parts', items: all.slice(0, 400).map((d) => ({ v: d.id, label: d.label || d.id, sub: d.category })) }], v, (val) => set(slot.k, val));
      return;
    }
    if (T === 'rule') { listPop(anchor, [{ items: ctx.rules.filter((r) => r !== o.rule && !r.pairOf).map((r, i) => ({ v: r.name || r.id, label: ruleTitle(r), color: ruleColour(r, i) })) }], v, (val) => set(slot.k, val), { empty: 'No other rules yet' }); return; }
    if (T === 'cutscene') { const names = Object.keys(ctx.store.getLevel().ext?.cutscenes || {}); listPop(anchor, [{ items: names.map((n) => ({ v: n, label: n })) }], v, (val) => set(slot.k, val), { typed: true, ph: 'Cutscene name', empty: 'This level has no cutscenes yet: type a name' }); return; }
    if (T === 'water') {
      const g = obj.group; const w = g ? partsOfRef(ctx.parts, ctx.reg, g)[0] : null;
      const marks = String(w?.props?.marks || '').split(',').map((s) => s.split('=')[0].trim()).filter(Boolean);
      listPop(anchor, [{ items: [{ v: 'next', label: 'its next level mark' }, ...marks.map((m) => ({ v: m, label: `the mark “${m}”` })), { v: '+2', label: 'up 2 m' }, { v: '+5', label: 'up 5 m' }, { v: '-2', label: 'down 2 m' }, { v: 'drain', label: 'empty (drain it)' }, { v: 'fill', label: 'full' }] }], v, (val) => set(slot.k, val), { search: false });
    }
  }
}
// group for a set of part ids: reuse a group that is exactly them, else name a new one (applied with the next commit)
const pendingParts = new Map();
function groupForIds(ed, ids) {
  const parts = ids.map((id) => ed.store.get(id)).filter(Boolean); if (!parts.length) return undefined;
  const ctx = ctxOf(ed); const set = new Set(parts.map((p) => p.id));
  for (const g of ctx.groups.values()) if (g.parts.length === parts.length && g.parts.every((p) => set.has(p.id))) return g.name;
  if (parts.length === 1 && ed.registry.getDef(parts[0].type)?.nameIsGroup && str(parts[0].props?.name)) return str(parts[0].props.name);
  const name = newGroupName(parts, ed.registry, ed.store.parts);
  for (const p of parts) { const cur = pendingParts.get(p.id) || clone(p.props || {}); const g = cur.$group; cur.$group = g == null || g === '' ? name : Array.isArray(g) ? [...g, name] : [g, name]; pendingParts.set(p.id, cur); }
  return name;
}
function takePending() { const out = [...pendingParts.entries()].map(([id, props]) => ({ id, props })); pendingParts.clear(); return out; }

// sentence -> [text, chip, ...]
function sentence(ctx, tpl, obj, set, o = {}) {
  return tpl.filter((t) => !t.when || t.when(obj)).map((t) => (typeof t === 'string' ? h('span', {}, t) : chipFor(ctx, t, obj, set, o)));
}
function verbChip(ctx, label, onClick, title) { return h('button', { class: 'tbr-chip verb', title: title || 'Change', onclick: (e) => { e.stopPropagation(); onClick(e.currentTarget); } }, label); }

// ------------------------------------------------------------------ pickers for triggers / actions / conditions
function triggerPicker(anchor, cur, onPick) {
  syncKitVocab();
  const by = new Map(FAMS.map((f) => [f, []]));
  for (const t of ALL_TRIGGERS) { const f = TRIGGERS[t]?.fam || 'Game'; if (!by.has(f)) by.set(f, []); by.get(f).push({ v: t, label: triggerLabel(t) }); }
  listPop(anchor, [...by.entries()].filter(([, l]) => l.length).map(([f, items]) => ({ title: f, items })), cur, onPick);
}
export function triggerLabel(t) { const u = TRIGGER_UI[t]; if (!u) return t; return u.t.map((x) => (typeof x === 'string' ? x : x.type === 'count' ? '' : x.type === 'group' || x.type === 'zone' ? '…' : x.type === 'sec' ? 'N s' : x.type === 'n' ? 'N' : '…')).join(' ').replace(/\s+/g, ' ').replace(/^When /, '').trim(); }
export function actionLabel(a) { const u = ACTION_UI[a]; if (!u) return a; return u.t.map((x) => (typeof x === 'string' ? x : x.type === 'enum' && x.k !== 'value' ? '' : '…')).join(' ').replace(/\s+/g, ' ').replace(/(…\s*)+/g, '… ').trim(); }
function actionPicker(anchor, cur, onPick) {
  syncKitVocab();
  const by = new Map(ACT_FAMS.map((f) => [f, []]));
  for (const a of ALL_ACTIONS) { const f = ACTION_UI[a]?.fam || 'Level'; if (!by.has(f)) by.set(f, []); by.get(f).push({ v: a, label: actionLabel(a) }); }
  listPop(anchor, [...by.entries()].filter(([, l]) => l.length).map(([f, items]) => ({ title: f, items })), cur, onPick);
}
function condPicker(anchor, onPick) { listPop(anchor, [{ items: COND_UI.map((u) => ({ v: u.id, label: u.label })) }], undefined, (id) => onPick(COND_UI.find((u) => u.id === id).make()), { search: false }); }
// The conditions of something that is not a rule (a loot table, one thing in it), with the same choices as in a rule.
// owner: { if?, any? }     change(fn(owner), label): makes the change     word: what the first line begins with     add: the button
export function condRows(ed, owner, change, { word = 'only if', add = 'only if\u2026' } = {}) {
  injectCss(); const ctx = ctxOf(ed), list = Array.isArray(owner.if) ? owner.if : [], rule = { when: { on: 'levelStart' }, then: [], else: [], if: list };
  const commit = (label, fn) => { const parts = takePending(); asOneStep(ed.history, label, () => { if (parts.length) commitRules(ed, { parts }, label); change((o) => { o.if = Array.isArray(o.if) ? o.if : []; fn(o); if (o.if.length < 2) delete o.any; if (!o.if.length) delete o.if; }, label); }); };
  return h('div', { class: 'tbr-conds' }, list.map((c, i) => h('div', { class: 'tbr-line cond' }, h('span', { class: 'tbr-k' }, i === 0 ? word : owner.any ? 'or' : 'and'),
    h('div', { class: 'tbr-sent' }, ...(c.not ? [h('span', {}, 'not:')] : []), ...sentence(ctx, condUI(c).t, c, (k, v) => commit('Edit condition', (o) => { if (v === undefined) delete o.if[i][k]; else o.if[i][k] = v; }), { rule })),
    h('button', { class: 'tbr-x', title: 'Remove', 'aria-label': 'Remove condition', html: icon('close', 12), onclick: () => commit('Remove condition', (o) => { o.if.splice(i, 1); }) }))),
  h('div', { class: 'tbr-foot' }, h('button', { class: 'tbr-add', 'data-cond': 'add', onclick: (e) => condPicker(e.currentTarget, (c) => commit('Add condition', (o) => o.if.push(c))) }, list.length ? '+ and\u2026' : '+ ' + add),
    list.length > 1 ? h('button', { class: 'tbr-add', title: 'Conditions joined by and / or', onclick: () => commit('All / any', (o) => { if (o.any) delete o.any; else o.any = true; }) }, owner.any ? 'any of these \u25be' : 'all of these \u25be') : null));
}
export { condPicker };
// a fresh action of a verb, keeping the old target when it makes sense
function newAction(verb, old, ctx, rule) {
  const g = old?.group ?? old?.target ?? guessTarget(ctx, rule);
  const u = ACTION_UI[verb]; const a = { do: verb, ...(u?.make ? u.make(g) : u?.targeted || (u?.t || []).some((x) => x?.k === 'group') ? { group: g } : {}) };
  if (old?.delay) a.delay = old.delay;
  for (const k of Object.keys(a)) if (a[k] === undefined) delete a[k];
  return a;
}
function guessTarget(ctx, rule) {
  for (const a of rule?.then || []) if (a?.group) return a.group;
  const sel = ctx.ed.selectedParts?.() || []; if (sel.length) { for (const g of ctx.groups.values()) if (g.parts.some((p) => sel.includes(p))) return g.name; }
  return undefined;
}
function newWhen(on, old) {
  const u = TRIGGER_UI[on]; const w = { on, ...(u?.make ? u.make() : {}) };
  const keys = new Set((u?.t || []).filter((x) => typeof x !== 'string').map((x) => x.k));
  for (const k of ['group', 'zone', 'channel', 'var', 'who']) if (keys.has(k) && old?.[k] != null) w[k] = old[k];
  if (keys.has('zone') && !w.zone && old?.group) w.zone = old.group;
  if (keys.has('group') && !w.group && old?.zone) w.group = old.zone;
  return w;
}

// ------------------------------------------------------------------ the card
// renderCard(ed, rule, {compact, onCommit(cmd), pairs}) -> element. Every change commits one undo step.
export function renderCard(ed, rule0, o = {}) {
  injectCss();
  const ctx = ctxOf(ed); const idx = Math.max(0, ctx.rules.findIndex((r) => r.id === rule0.id));
  const rule = clone(rule0); rule.when ||= { on: 'levelStart' }; rule.then = Array.isArray(rule.then) ? rule.then : []; rule.else = Array.isArray(rule.else) ? rule.else : []; rule.if = Array.isArray(rule.if) ? rule.if : [];
  const pairs = ctx.rules.filter((r) => r.pairOf === rule.id);
  const col = ruleColour(rule, idx);
  const commit = (label, mutate, extraParts) => {
    const r = clone(rule); mutate(r);
    const list = clone(ctx.rules); const i = list.findIndex((x) => x.id === r.id); if (i < 0) list.push(r); else list[i] = r;
    // keep paired off-edge rules in step with the trigger's signal
    for (const p of list) if (p.pairOf === r.id && (r.when.on === 'channelOn') && p.when?.on === 'channelOff') p.when.channel = r.when.channel;
    const parts = takePending().concat(extraParts || []);
    const cmd = commitRules(ed, { rules: list, parts }, label); o.onCommit?.(cmd, r); return cmd;
  };
  const commitPair = (pid, label, mutate) => {
    const list = clone(ctx.rules); const p = list.find((x) => x.id === pid); if (!p) return; if (mutate(p, list) === 'delete') list.splice(list.indexOf(p), 1);
    const cmd = commitRules(ed, { rules: list, parts: takePending() }, label); o.onCommit?.(cmd, rule);
  };
  const broken = brokenRefs(rule, ctx.parts, ctx.reg);
  const off = rule.enabled === false;
  const el = h('div', { class: 'tbr-card' + (off ? ' off' : '') + (broken.length ? ' bad' : ''), style: { '--c': col }, 'data-rule': rule.id,
    onpointerenter: () => setHoverRule(rule.id), onpointerleave: () => { if (viewState.hoverRule === rule.id) setHoverRule(null); } });
  // colour bar
  el.append(h('button', { class: 'tbr-bar', title: 'Colour (its wires use it)', onclick: (e) => popAt(e.currentTarget, (pe, P) => pe.append(h('div', { class: 'tbr-colours' }, RULE_COLOURS.map((c) => h('button', { class: c === col ? 'cur' : '', style: { background: c }, onclick: () => { P.close(); commit('Rule colour', (r) => { r.color = c; for (const q of ctx.rules) if (q.pairOf === r.id) q.color = c; }); } })))), { width: 200 }) }));
  // head: title, once / every, test, menu
  // a one-line textarea so long titles wrap instead of being cut off
  const title = h('textarea', { class: 'tbr-title', rows: 1, title: ruleSentence(rule), spellcheck: 'false' }); title.value = ruleTitle(rule);
  const fit = () => { title.style.height = 'auto'; title.style.height = Math.max(22, title.scrollHeight) + 'px'; };
  title.addEventListener('input', fit); requestAnimationFrame(fit); setTimeout(fit, 60);
  title.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); title.blur(); } if (e.key === 'Escape') { title.value = ruleTitle(rule); fit(); title.blur(); } });
  title.addEventListener('change', () => { const v = title.value.trim(); commit('Rename rule', (r) => { r.name = v && v !== rule.name && v !== ruleTitle({ ...rule, name: '' }) ? v.slice(0, 60) : v ? r.name : ''; if (!v) r.name = ''; }); });
  const once = rule.once ?? defaultOnce(rule.when.on);
  const oncePill = h('button', { class: 'tbr-pill' + (once ? ' once' : ''), title: once ? 'Happens once per attempt. Click: every time' : 'Happens every time. Click: only once', onclick: () => commit(once ? 'Every time' : 'Only once', (r) => { r.once = !once; }) }, once ? 'Once' : 'Every time');
  const test = h('button', { class: 'tbr-mini test', title: 'Test: run the THEN part now', html: icon('play', 14), onclick: () => testFire(ed, rule) });
  const menu = h('button', { class: 'tbr-mini', title: 'More', html: '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="2.2"/><circle cx="12" cy="12" r="2.2"/><circle cx="19" cy="12" r="2.2"/></svg>', onclick: (e) => cardMenu(e.currentTarget, ctx, rule, o) });
  el.append(h('div', { class: 'tbr-head' }, title, oncePill, test, menu));
  // problems / notes
  if (broken.length) {
    const b = broken[0];
    el.append(h('div', { class: 'tbr-warn' }, h('span', { html: icon('warn', 14) }), h('span', { style: { flex: 1 } }, `“${b.ref}” has no parts, so this rule is skipped in play.`),
      h('button', { onclick: (e) => { const sec = groupItems(ctx, null); listPop(e.currentTarget, [{ items: [{ v: '__pick', label: 'Pick in the view…', icon: 'target', act: true }] }, ...sec], undefined, (val) => { const apply = (name) => commit('Replace group', (r) => { for (const x of ruleRefs(r)) if (x.ref === b.ref) setPath(r, x.path, name); }); if (val === '__pick') rulesBus.emit('pick', { label: `Pick parts to replace “${b.ref}”`, onPick: (ids) => apply(groupForIds(ed, ids)) }); else apply(val); }); } }, 'Pick a replacement'),
      h('button', { onclick: () => deleteRule(ctx, rule) }, 'Delete')));
  } else {
    const w = rule.when;
    if ((w.on === 'collectedN' || w.on === 'defeatedN') && w.group && +w.n > partsOfRef(ctx.parts, ctx.reg, w.group).length) {
      const n = partsOfRef(ctx.parts, ctx.reg, w.group).length;
      el.append(h('div', { class: 'tbr-warn' }, h('span', { style: { flex: 1 } }, `Only ${n} in this group.`), h('button', { onclick: () => commit('Collect all', (r) => { r.when.on = w.on === 'collectedN' ? 'collectedAll' : 'defeatedAll'; delete r.when.n; }) }, 'Make it “all”')));
    }
    const loop = loopWarning(ctx, rule); if (loop) el.append(h('div', { class: 'tbr-warn' }, h('span', { html: icon('warn', 14) }), h('span', {}, loop)));
  }
  for (const n of o.notes || []) el.append(n);
  // WHEN
  const setW = (k, v) => commit('Edit rule', (r) => { if (v === undefined) delete r.when[k]; else r.when[k] = v; if (k === 'who' && v === 'hero') delete r.when.who; });
  if (!TRIGGER_UI[rule.when.on]) syncKitVocab();
  const tu = TRIGGER_UI[rule.when.on] || { t: [`When ${rule.when.on}`] };
  const whenSent = h('div', { class: 'tbr-sent' });
  const tpl = tu.t; const first = tpl[0];
  const pickT = (a) => triggerPicker(a, rule.when.on, (on) => commit('Change trigger', (r) => { r.when = newWhen(on, r.when); if (rule0.once == null || r.once === defaultOnce(rule.when.on)) r.once = defaultOnce(on); }));
  // "When <slot> enters <zone>": the verb chip sits on the verb ("enters"), not on a bare "When" (the line is already labelled WHEN)
  const vi = first === 'When' ? tpl.findIndex((x, i) => i > 0 && typeof x === 'string' && x !== 'of') : -1;
  if (first === 'When' && vi > 0) {
    whenSent.append(...sentence(ctx, tpl.slice(1, vi), rule.when, setW, { rule }), verbChip(ctx, tpl[vi], pickT, 'Change what sets this rule off'), ...sentence(ctx, tpl.slice(vi + 1), rule.when, setW, { rule }));
  } else {
    whenSent.append(verbChip(ctx, first === 'When' ? (rule.when.on.startsWith('var') ? 'counter' : 'this') : typeof first === 'string' ? first.replace(/^When /, '') : 'When', pickT, 'Change what sets this rule off'));
    whenSent.append(...sentence(ctx, tpl.slice(1), rule.when, setW, { rule }));
  }
  el.append(h('div', { class: 'tbr-line when' }, h('span', { class: 'tbr-k' }, 'When'), whenSent));
  // conditions
  rule.if.forEach((c, i) => {
    const u = condUI(c);
    const setC = (k, v) => commit('Edit condition', (r) => { if (v === undefined) delete r.if[i][k]; else r.if[i][k] = v; });
    const neg = h('button', { class: 'tbr-chip faint', title: 'Flip: must NOT be true', onclick: () => commit('Flip condition', (r) => { if (r.if[i].not) delete r.if[i].not; else r.if[i].not = true; }) }, c.not ? 'not' : 'is true');
    el.append(h('div', { class: 'tbr-line cond' }, h('span', { class: 'tbr-k' }, i === 0 ? 'only if' : rule.any ? 'or' : 'and'),
      h('div', { class: 'tbr-sent' }, ...(c.not ? [h('span', {}, 'not:')] : []), ...sentence(ctx, u.t, c, setC, { rule }), c.not ? null : null),
      h('button', { class: 'tbr-x', title: 'Remove', html: icon('close', 12), onclick: () => commit('Remove condition', (r) => { r.if.splice(i, 1); if (r.if.length < 2) delete r.any; }) })));
    void neg;
  });
  // THEN actions (+ pairs) and ELSE
  const actLine = (a, i, key, kword) => {
    const setA = (k, v) => commit('Edit action', (r) => { const x = r[key][i]; if (v === undefined) delete x[k]; else x[k] = v; if (k === 'who' && (v === 'hero' || v === '')) delete x.who; });
    if (!ACTION_UI[a.do]) syncKitVocab(); const u = ACTION_UI[a.do] || { t: [a.do] };
    const sent = h('div', { class: 'tbr-sent' });
    const t0 = u.t[0];
    sent.append(verbChip(ctx, typeof t0 === 'string' ? t0 : actionLabel(a.do).split(' ')[0], (anc) => actionPicker(anc, a.do, (verb) => commit('Change action', (r) => { r[key][i] = newAction(verb, r[key][i], ctx, r); })), 'Change what happens'));
    sent.append(...sentence(ctx, typeof t0 === 'string' ? u.t.slice(1) : u.t, a, setA, { rule, selfOk: true }));
    sent.append(chipFor(ctx, S('delay', 'delay', { word: 'after' }), a, setA));
    if (u.targeted || a.show) sent.append(h('button', { class: 'tbr-chip ' + (a.show ? 'on' : 'faint'), title: 'Show it: a short look-at so the hero sees it happen', onclick: () => setA('show', a.show ? undefined : true) }, h('span', { html: icon('camera', 13) }), a.show ? 'show it ✓' : 'show it'));
    return h('div', { class: 'tbr-line ' + key }, h('span', { class: 'tbr-k' }, kword), sent,
      h('button', { class: 'tbr-x', title: 'Remove', html: icon('close', 12), onclick: () => commit('Remove action', (r) => r[key].splice(i, 1)), 'data-then': key === 'then' ? '1' : null }));
  };
  const thenBox = h('div', { 'data-rule-then': rule.id });
  if (!rule.then.length) thenBox.append(h('div', { class: 'tbr-line then' }, h('span', { class: 'tbr-k' }, 'Then'), h('div', { class: 'tbr-sent' }, h('button', { class: 'tbr-chip empty', onclick: (e) => actionPicker(e.currentTarget, null, (verb) => commit('Add action', (r) => r.then.push(newAction(verb, null, ctx, r)))) }, 'choose what happens…'))));
  rule.then.forEach((a, i) => thenBox.append(actLine(a, i, 'then', i === 0 ? 'Then' : 'and then')));
  for (const p of pairs) {
    const pa = p.then?.[0]; if (!pa) continue;
    if (!ACTION_UI[pa.do]) syncKitVocab(); const u = ACTION_UI[pa.do] || { t: [pa.do] };
    const setP = (k, v) => commitPair(p.id, 'Edit action', (q) => { if (v === undefined) delete q.then[0][k]; else q.then[0][k] = v; });
    const sent = h('div', { class: 'tbr-sent' }, verbChip(ctx, typeof u.t[0] === 'string' ? u.t[0] : pa.do, (anc) => actionPicker(anc, pa.do, (verb) => commitPair(p.id, 'Change action', (q) => { q.then[0] = newAction(verb, q.then[0], ctx, rule); }))), ...sentence(ctx, typeof u.t[0] === 'string' ? u.t.slice(1) : u.t, pa, setP, { rule }));
    thenBox.append(h('div', { class: 'tbr-line then pair', title: 'When the switch turns off again' }, h('span', { class: 'tbr-k', style: { width: '44px', lineHeight: '11px', paddingTop: '1px' } }, 'when off'), sent,
      h('button', { class: 'tbr-x', title: 'Remove the “when it turns off” part', html: icon('close', 12), onclick: () => commitPair(p.id, 'Remove off part', () => 'delete') })));
  }
  el.append(thenBox);
  rule.else.forEach((a, i) => el.append(actLine(a, i, 'else', i === 0 ? 'Otherwise' : 'and then')));
  // foot: add buttons + all / any toggle
  const foot = h('div', { class: 'tbr-foot' },
    h('button', { class: 'tbr-add', onclick: (e) => actionPicker(e.currentTarget, null, (verb) => commit('Add action', (r) => r.then.push(newAction(verb, null, ctx, r)))) }, '+ and then'),
    h('button', { class: 'tbr-add', onclick: (e) => condPicker(e.currentTarget, (c) => commit('Add condition', (r) => r.if.push(c))) }, '+ only if'),
    h('button', { class: 'tbr-add', onclick: (e) => actionPicker(e.currentTarget, null, (verb) => commit('Add otherwise', (r) => r.else.push(newAction(verb, null, ctx, r)))) }, '+ otherwise'),
    rule.if.length > 1 ? h('button', { class: 'tbr-add', title: 'Conditions joined by and / or', onclick: () => commit('All / any', (r) => { if (r.any) delete r.any; else r.any = true; }) }, rule.any ? 'any of these ▾' : 'all of these ▾') : null,
    rule.when.on === 'channelOn' && !pairs.length && rule.then[0] ? h('button', { class: 'tbr-add', title: 'Do something when the signal turns off again', onclick: () => {
      const list = clone(ctx.rules); const pa = clone(rule.then[0]); const PAIR = { open: 'close', close: 'open', appear: 'vanish', vanish: 'appear', motionStart: 'motionReverse', toggle: 'toggle', setChannel: 'setChannel' };
      pa.do = PAIR[pa.do] || pa.do; if (pa.do === 'setChannel') pa.value = 'off'; delete pa.show; delete pa.delay;
      list.push({ id: rule.id + 'b', name: '', color: col, pairOf: rule.id, when: { on: 'channelOff', channel: rule.when.channel }, then: [pa], once: false });
      commitRules(ed, { rules: list }, 'Add “when off”');
    } }, '+ when it turns off') : null);
  el.append(foot);
  if (o.compact) foot.style.paddingLeft = '0';
  return el;
}
function loopWarning(ctx, rule) {
  // obvious loops: a rule whose action sets off its own trigger (signal on -> turn same signal on; counter changes -> add to it)
  const w = rule.when || {};
  for (const a of rule.then || []) {
    if ((w.on === 'channelOn' && a.do === 'setChannel' && a.channel === w.channel && a.value !== 'off') || (w.on === 'channelOff' && a.do === 'setChannel' && a.channel === w.channel && a.value === 'off')) return 'This rule sets off its own trigger; in play it is paused after the first loop.';
    if ((w.on === 'varChanged' || w.on === 'varCompare') && (a.do === 'addVar' || a.do === 'setVar') && (a.var === w.var) && rule.once === false) return `This rule changes “${w.var}”, which sets it off again. Make it “Once” or use another counter.`;
    if ((w.on === 'runRule') && a.do === 'runRule' && (a.rule === rule.id || a.rule === rule.name)) return 'This rule runs itself.';
  }
  return null;
}
function cardMenu(anchor, ctx, rule, o) {
  const off = rule.enabled === false;
  listPop(anchor, [{ items: [
    { v: 'dup', label: 'Duplicate', icon: 'duplicate' },
    { v: 'off', label: off ? 'Turn on' : 'Turn off (keep it, skip it in play)', icon: off ? 'play' : 'minus' },
    { v: 'select', label: 'Select its parts in the view', icon: 'select' },
    { v: 'up', label: 'Move up (runs earlier)', icon: 'up' },
    { v: 'del', label: 'Delete', icon: 'trash' },
  ] }], undefined, (v) => {
    const list = clone(ctx.rules); const i = list.findIndex((r) => r.id === rule.id); if (i < 0) return;
    if (v === 'dup') { const c = clone(list[i]); c.id = nextRuleId(list); c.name = c.name ? c.name + ' (copy)' : ''; c.color = pickColour(list); const ps = list.filter((r) => r.pairOf === rule.id).map((p) => ({ ...clone(p), id: c.id + 'b', pairOf: c.id, color: c.color })); list.splice(i + 1, 0, c, ...ps); commitRules(ctx.ed, { rules: list }, 'Duplicate rule'); setTimeout(() => rulesBus.emit('openRule', c.id, { flash: true }), 30); }
    else if (v === 'off') { for (const r of list) if (r.id === rule.id || r.pairOf === rule.id) { if (off) delete r.enabled; else r.enabled = false; } commitRules(ctx.ed, { rules: list }, off ? 'Turn rule on' : 'Turn rule off'); }
    else if (v === 'select') { const ids = new Set(); for (const x of ruleRefs(rule)) for (const p of partsOfRef(ctx.parts, ctx.reg, x.ref)) ids.add(p.id); if (ids.size) { ctx.ed.setTool?.('select'); ctx.ed.setSelection([...ids]); ctx.ed.focusSelection?.(); } else toastOf(ctx.ed, 'This rule names no parts'); }
    else if (v === 'up' && i > 0) { const [r] = list.splice(i, 1); let j = i - 1; while (j > 0 && list[j].pairOf) j--; list.splice(j, 0, r); commitRules(ctx.ed, { rules: list }, 'Move rule'); }
    else if (v === 'del') deleteRule(ctx, rule);
  }, { search: false });
}
function deleteRule(ctx, rule) {
  const list = clone(ctx.rules).filter((r) => r.id !== rule.id && r.pairOf !== rule.id);
  commitRules(ctx.ed, { rules: list }, 'Delete rule');
  toastOf(ctx.ed, `Deleted “${ruleTitle(rule)}” (Ctrl+Z brings it back)`, '', 2200);
}
// Test-fire: in play, the real runtime; in the editor, a preview in place (targets pop / shrink / bob, wires pulse).
export function testFire(ed, rule) {
  const app = globalThis.app;
  if (app?.mode === 'play' && app.world?.ctx?.rules) { try { app.world.ctx.rules.test(rule.id); } catch (e) {} return; }
  const view = viewState.view; const said = view?.preview?.(rule) || [];
  const s = (rule.then || []).length ? ruleSentence({ ...rule, if: [], else: [] }).replace(/^When [^,]+, /, '').replace(/\.$/, '') : 'nothing happens yet';
  toastOf(ed, `Test: ${s.charAt(0).toUpperCase() + s.slice(1)}${said.length ? ' — “' + said[0] + '”' : ''}`, 'good', 2600);
  try { ed.sound?.('tool'); } catch (e) {}
}

// ------------------------------------------------------------------ the panel
let panelState = null;
function buildPanel(el, ed) {
  injectCss(); ensureAttached();
  const root = h('div', { class: 'tbr-panel' }); el.append(root);
  const st = panelState = { ed, el, root, q: '', scopeAll: false, view: 'list', raf: 0, flash: null, scrollTo: null, showPrivate: false, open: { counters: false, signals: false, log: false } };
  const rerender = () => { if (st.raf) return; st.raf = requestAnimationFrame(() => { st.raf = 0; render(st); }); };
  st.rerender = rerender;
  rulesBus.on('store', rerender); rulesBus.on('selection', () => { st.scopeAll = false; rerender(); }); rulesBus.on('rulesChanged', rerender); rulesBus.on('showAll', rerender);
  rulesBus.on('hoverRule', (id) => { for (const c of root.querySelectorAll('.tbr-card')) c.classList.toggle('hot', c.dataset.rule === id); });
  rulesBus.on('openRule', (id, o = {}) => {
    st.view = 'list'; const ctx = ctxOf(ed); const sel = ed.selectedParts?.() || [];
    if (sel.length && !rulesTouching(ctx.rules, sel, ctx.parts, ctx.reg).some((r) => r.id === id)) st.scopeAll = true;
    st.q = ''; st.scrollTo = id; if (o.flash) st.flash = id; render(st);
  });
  render(st);
}
function render(st) {
  const { ed, root } = st; if (!root.isConnected && st.el && !st.el.isConnected) return;
  const focus = document.activeElement; if (focus && root.contains(focus) && (focus.tagName === 'INPUT' || focus.tagName === 'TEXTAREA') && focus.classList.contains('tbr-title')) { focus.addEventListener('blur', () => st.rerender(), { once: true }); return; }
  const scroller = st.el.closest('.tb-pdock-right') || st.el.parentElement; const top = scroller?.scrollTop || 0;
  const ctx = ctxOf(ed);
  root.replaceChildren();
  if (st.view === 'recipes') { renderRecipes(st, ctx); if (scroller) scroller.scrollTop = 0; return; }
  const main = ctx.rules.filter((r) => !r.pairOf);
  const sel = ed.selectedParts?.() || [];
  const scoped = sel.length && !st.scopeAll;
  let list = scoped ? rulesTouching(ctx.rules, sel, ctx.parts, ctx.reg).map((r) => (r.pairOf ? ctx.rules.find((m) => m.id === r.pairOf) : r)).filter((r, i, a) => r && a.indexOf(r) === i) : main;
  const q = st.q.toLowerCase(); if (q) list = list.filter((r) => (ruleTitle(r) + ' ' + ruleSentence(r)).toLowerCase().includes(q));
  // top bar
  root.append(h('div', { class: 'tbr-top' },
    h('h3', {}, h('span', { html: icon('logic', 17) }), 'Rules', h('small', {}, String(main.length))),
    h('button', { class: 'tbr-ib' + (viewState.showAll ? ' on' : ''), title: viewState.showAll ? 'Showing every wire (click: only the selection’s)' : 'Show every wire in the view', onclick: () => setShowAll(!viewState.showAll), html: icon('link', 15) }),
    h('button', { class: 'tbr-ib', title: '30 ready-made rules', onclick: () => { st.view = 'recipes'; render(st); }, html: icon('template', 15) + 'Recipes' }),
    h('button', { class: 'tbr-ib primary', title: 'A new rule (pick what sets it off first)', onclick: (e) => newRule(st, ctx, e.currentTarget), html: icon('plus', 14) + 'Rule' })));
  if (scoped) {
    const g = [...ctx.groups.values()].find((x) => x.parts.length === sel.length && x.parts.every((p) => sel.includes(p)));
    root.append(h('div', { class: 'tbr-scope' }, h('span', {}, 'Rules for'), h('b', {}, g ? g.name : sel.length === 1 ? defLabel(ctx.reg, sel[0].type) : groupNoun(sel, ctx.reg)), h('button', { onclick: () => { st.scopeAll = true; render(st); } }, `All ${main.length}`)));
  }
  if (main.length > 4 && !scoped) {
    const s = h('input', { class: 'tbr-search', placeholder: 'Search rules…', value: st.q });
    s.addEventListener('input', () => { st.q = s.value; const pos = s.selectionStart; render(st); const n = root.querySelector('.tbr-search'); n?.focus(); n?.setSelectionRange?.(pos, pos); });
    s.addEventListener('keydown', (e) => e.stopPropagation());
    root.append(s);
  }
  // cards
  if (!list.length) {
    root.append(h('div', { class: 'tbr-empty', html: scoped
      ? `No rules use this yet.<br>Press <kbd>C</kbd> and <b>drag from it to another part</b> to wire them up, or make a <b>+ Rule</b>.`
      : main.length ? 'No rule matches.' : `<b>Make things happen.</b><br>Select some coins, press <kbd>C</kbd>, then <b>drag from a coin to a platform</b>: collect them all and the platform poofs in.<br><br>Or start from a <b>Recipe</b>.` }));
  } else {
    const byFam = !scoped && !q && list.length > 6;
    let lastFam = null;
    for (const r of list) {
      if (byFam) { const f = TRIGGERS[r.when?.on]?.fam || 'Game'; if (f !== lastFam) { lastFam = f; root.append(h('div', { class: 'tbr-fam' }, f)); } }
      const card = renderCard(ed, r, {});
      if (st.flash === r.id) { card.classList.add('flash'); }
      root.append(card);
    }
    if (byFam) { /* family order follows rule order; keeps evaluation order visible */ }
  }
  // sections
  root.append(countersSection(st, ctx), signalsSection(st, ctx), logSection(st, ctx));
  if (scroller) scroller.scrollTop = top;
  if (st.scrollTo) { const c = root.querySelector(`.tbr-card[data-rule="${CSS_ESC(st.scrollTo)}"]`); if (c) c.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); st.scrollTo = null; }
  st.flash = null;
}
const CSS_ESC = (s) => String(s).replace(/["\\]/g, '\\$&');
function newRule(st, ctx, anchor) {
  triggerPicker(anchor, null, (on) => {
    const list = clone(ctx.rules); const id = nextRuleId(list);
    const sel = ctx.ed.selectedParts?.() || [];
    const when = newWhen(on, {});
    const keys = new Set((TRIGGER_UI[on]?.t || []).filter((x) => typeof x !== 'string').map((x) => x.k));
    let parts = [];
    if (sel.length && (keys.has('group') || keys.has('zone'))) { const name = groupForIds(ctx.ed, sel.map((p) => p.id)); parts = takePending(); if (keys.has('group')) when.group = name; else when.zone = name; }
    const r = { id, name: '', color: pickColour(list), when, then: [], once: defaultOnce(on) };
    list.push(r); st.scopeAll = true;
    commitRules(ctx.ed, { rules: list, parts }, 'New rule');
    st.scrollTo = id; st.flash = id;
    setTimeout(() => { const btn = st.root.querySelector(`.tbr-card[data-rule="${CSS_ESC(id)}"] .tbr-chip.empty`); if (btn) btn.click(); }, 80);
  });
}
function countersSection(st, ctx) {
  const names = counterNames(ctx);
  const d = h('details', { class: 'tbr-sec', open: st.open.counters || null, ontoggle: (e) => { st.open.counters = e.currentTarget.open; } });
  d.append(h('summary', {}, h('span', { html: icon('dice', 14) }), 'Counters', h('small', {}, String(names.length))));
  const setVar = (n, patch) => { const vars = clone(ctx.vars); const cur = vars[n]; const o = cur && typeof cur === 'object' ? cur : { value: +cur || 0 }; Object.assign(o, patch); for (const k of Object.keys(o)) if (o[k] === undefined || o[k] === false) delete o[k]; vars[n] = Object.keys(o).length === 1 && 'value' in o ? o.value : o; commitRules(ctx.ed, { vars }, 'Counter'); };
  if (!names.length) d.append(h('div', { class: 'tbr-row', style: { color: 'var(--ink3)' } }, 'Counters are named numbers (keys, switches hit…). Type a name in any counter blank to make one.'));
  for (const n of names) {
    const cur = ctx.vars[n]; const o = cur && typeof cur === 'object' ? cur : { value: +cur || 0 };
    const inp = h('input', { type: 'number', value: o.value ?? 0, title: 'Starts at' });
    inp.addEventListener('keydown', (e) => e.stopPropagation()); inp.addEventListener('change', () => setVar(n, { value: parseFloat(inp.value) || 0 }));
    d.append(h('div', { class: 'tbr-row' }, h('b', { title: n }, n), inp,
      h('label', { title: 'Show it on the HUD in play' }, h('input', { type: 'checkbox', checked: !!o.hud || null, onchange: (e) => setVar(n, { hud: e.target.checked || undefined }) }), 'HUD'),
      h('label', { title: 'Saved with the game (kept between levels)' }, h('input', { type: 'checkbox', checked: !!o.saved || null, onchange: (e) => setVar(n, { saved: e.target.checked || undefined }) }), 'Saved')));
  }
  d.append(h('button', { class: 'tbr-add', onclick: (e) => textPop(e.currentTarget, '', (t) => { t = t.trim(); if (!t) return; const vars = clone(ctx.vars); if (!(t in vars)) vars[t] = 0; st.open.counters = true; commitRules(ctx.ed, { vars }, 'New counter'); }, { ph: 'Counter name, e.g. Keys' }) }, '+ counter'));
  return d;
}
function signalsSection(st, ctx) {
  const { used } = signalItems(ctx, true);
  const chans = [...used.keys()].filter((c) => st.showPrivate || !isPrivateSignal(c)).sort((a, b) => (/^[A-H]$/.test(a) ? 0 : 1) - (/^[A-H]$/.test(b) ? 0 : 1) || a.localeCompare(b));
  const priv = [...used.keys()].filter(isPrivateSignal).length;
  const d = h('details', { class: 'tbr-sec', open: st.open.signals || null, ontoggle: (e) => { st.open.signals = e.currentTarget.open; } });
  d.append(h('summary', {}, h('span', { html: icon('link', 14) }), 'Signals', h('small', {}, String(chans.length))));
  if (!chans.length) d.append(h('div', { class: 'tbr-row', style: { color: 'var(--ink3)' } }, 'No signals in use. Switches, plates and gadgets send them; rules can listen and send.'));
  for (const c of chans) {
    const u = used.get(c); const users = signalUsers(ctx.parts, ctx.reg, c);
    d.append(h('div', { class: 'tbr-row', style: { cursor: 'pointer' }, title: 'Select the parts on this signal', onclick: () => { const ids = [...users.send, ...users.listen].map((p) => p.id); if (ids.length) { ctx.ed.setTool?.('select'); ctx.ed.setSelection(ids); } } },
      h('span', { class: 'sw', style: { background: /^[A-H]$/.test(c) ? hashColour('sig' + c) : '#c9d2ea' } }), h('b', {}, signalLabel(c)), h('small', { style: { color: 'var(--ink3)' } }, sigSub(u))));
  }
  if (priv) d.append(h('button', { class: 'tbr-add', onclick: () => { st.showPrivate = !st.showPrivate; st.open.signals = true; render(st); } }, st.showPrivate ? 'Hide wired switches’ own signals' : `Show all (${priv} made by wiring)`));
  return d;
}
function logSection(st, ctx) {
  const L = getLastRuleLog();
  const d = h('details', { class: 'tbr-sec', open: st.open.log || null, ontoggle: (e) => { st.open.log = e.currentTarget.open; } });
  d.append(h('summary', {}, h('span', { html: icon('clock', 14) }), 'Last play', h('small', {}, L?.log?.length ? `${L.log.filter((r) => r.kind === 'fired').length} fired` : 'F9 in play')));
  if (!L?.log?.length) { d.append(h('div', { class: 'tbr-row', style: { color: 'var(--ink3)' } }, 'Play the level: every rule that fires (or is blocked, and why) is listed here. Press F9 in play to watch it live.')); return d; }
  const box = h('div', { class: 'tbr-log' });
  const clock = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
  for (const r of L.log.slice(-60).reverse()) {
    const rid = r.rule && ctx.rules.some((x) => x.id === r.rule) ? r.rule : null;
    box.append(h('div', { class: 'k-' + r.kind, title: rid ? 'Open this rule' : r.text, onclick: () => rid && rulesBus.emit('openRule', rid, { flash: true }) }, h('u', {}, clock(r.t || 0)), String(r.text || '').replace(/(^|[\s"'(])~(?=\S)/g, '$1')));
  }
  d.append(box);
  return d;
}
function renderRecipes(st, ctx) {
  const { root, ed } = st;
  root.append(h('div', { class: 'tbr-top' }, h('button', { class: 'tbr-ib', onclick: () => { st.view = 'list'; render(st); }, html: icon('caret', 14) + 'Back' }), h('h3', {}, 'Recipes', h('small', {}, String(RECIPES.length)))));
  root.append(h('div', { class: 'tbr-empty', style: { textAlign: 'left', padding: '9px 11px' }, html: '<b>Add card</b> writes the rule; click its blanks to point it at your parts. <b>Build here</b> places the parts too, ready to play.' }));
  const box = h('div', { class: 'tbr-recipes' }); let sec = null;
  for (const rc of RECIPES) {
    if (rc.section !== sec) { sec = rc.section; box.append(h('div', { class: 'tbr-fam' }, sec)); }
    box.append(h('div', { class: 'tbr-rec' }, h('b', {}, `${rc.n}. ${rc.name}`, rc.p2 ? h('small', {}, 'uses an extra') : null), h('p', {}, rc.text),
      h('div', { class: 'acts' },
        h('button', { class: 'tbr-ib', onclick: () => addRecipeCards(st, ctx, rc) }, h('span', { html: icon('plus', 13) }), 'Add card'),
        h('button', { class: 'tbr-ib primary', onclick: () => buildRecipeHere(st, ed, rc) }, h('span', { html: icon('stamp', 13) }), 'Build here'))));
  }
  root.append(box);
}
function addRecipeCards(st, ctx, rc) {
  const list = clone(ctx.rules); const made = buildRecipe(rc, { rules: list, parts: ctx.parts, registry: ctx.reg, rulesOnly: true });
  for (const r of made.rules) list.push(r);
  const vars = made.vars ? { ...clone(ctx.vars), ...made.vars } : null;
  commitRules(ctx.ed, { rules: list, ...(vars ? { vars } : {}) }, 'Recipe: ' + rc.name);
  st.view = 'list'; st.scopeAll = true; st.scrollTo = made.rules[0]?.id; st.flash = made.rules[0]?.id;
  toastOf(ctx.ed, `Added “${rc.name}”: click the red blanks to point it at your parts`, 'good', 2600);
}
function buildRecipeHere(st, ed, rc) {
  const ctx = ctxOf(ed);
  const c = ed.cam?.target || { x: 0, y: 0, z: 0 };
  const base = [Math.round(c.x), Math.max(0, Math.round(ed.layerY ?? 0)), Math.round(c.z)];
  const made = buildRecipe(rc, { rules: clone(ctx.rules), parts: ctx.parts, registry: ctx.reg, at: base });
  if (!made.parts.length) { addRecipeCards(st, ctx, rc); return; }
  // one undo step: the parts and the rules / counters together
  const add = new AddParts(made.parts.map((p) => ({ ...p, id: null })), 'Recipe: ' + rc.name);
  const extBefore = { rules: clone(ctx.rules), vars: clone(ctx.vars) };
  const extAfter = { rules: [...clone(ctx.rules), ...made.rules], vars: { ...clone(ctx.vars), ...(made.vars || {}) } };
  let added = [];
  ed.history.push({ label: 'Recipe: ' + rc.name, do: (s) => { added = add.do(s) || []; s.setExt(clone(extAfter)); return added; }, undo: (s) => { s.setExt(clone(extBefore)); add.undo(s); } });
  ed.setTool?.('select'); ed.setSelection?.(added.map((p) => p.id)); ed.focusSelection?.();
  st.view = 'list'; st.scopeAll = true; st.scrollTo = made.rules[0]?.id; st.flash = made.rules[0]?.id; render(st);
  toastOf(ed, `Built “${rc.name}”. Press Play to try it`, 'good', 2400);
  rulesBus.emit('rulesChanged', {});
}

// ------------------------------------------------------------------ the 30 recipes (rules_vocab 8)
// Each: { n, section, name, text, p2?, build(B) }. B places parts relative to the build point and names groups uniquely
// (building twice gives "Bridge coins 2"), so a recipe never links to another copy by accident.
const LINE_UP = (h = 6, extra = {}) => ({ kind: 'line', pts: [[0, 0, 0], [0, h, 0]], mode: 'once', speed: 2.5, startOn: 'rule', ...extra });
export const RECIPES = [
  { n: 1, section: 'Platforming and secrets', name: 'Coin bridge', text: 'When the hero collects all 6 of Bridge coins, make Bridge appear.', build(B) {
    const c = B.g('Bridge coins'), b = B.g('Bridge');
    for (let i = 0; i < 6; i++) B.part('coin', [-5 + i * 2, 1, -3], { $group: c });
    B.part('block', [0, 0, 4], { $group: b, $hidden: true }, [6, 0.5, 2]);
    B.rule({ when: { on: 'collectedAll', group: c }, then: [{ do: 'appear', group: b, fx: 'poof' }] });
  } },
  { n: 2, section: 'Platforming and secrets', name: 'Red-coin star', text: 'When the hero collects all 8 of Red coins, make Star appear (show it).', build(B) {
    const c = B.g('Red coins'), s = B.g('Star');
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; B.part('blue_coin', [Math.sin(a) * 7, 1, Math.cos(a) * 7], { $group: c }); }
    B.part('goal_star', [0, 1, 0], { $group: s, $hidden: true });
    B.rule({ when: { on: 'collectedAll', group: c }, then: [{ do: 'appear', group: s, fx: 'poof', show: true }] });
  } },
  { n: 3, section: 'Platforming and secrets', name: 'Clear the camp', text: 'When all 4 of Camp guards are defeated, open Cage.', build(B) {
    const e = B.g('Camp guards'), d = B.g('Cage');
    for (let i = 0; i < 4; i++) B.part('enemy_walker', [-4.5 + i * 3, 0, -3], { $group: e });
    B.part('door', [0, 0, 4], { $group: d, channel: B.sig() });
    B.rule({ when: { on: 'defeatedAll', group: e }, then: [{ do: 'open', group: d, show: true }] });
  } },
  { n: 4, section: 'Platforming and secrets', name: 'Ambush', text: 'When the hero enters Clearing, make Bandits appear and close Gate. When all of Bandits are defeated, open Gate.', build(B) {
    const z = B.zone('Clearing', [0, 0, 0], [3, 1, 3]), e = B.g('Bandits'), d = B.g('Gate');
    for (let i = 0; i < 3; i++) B.part('enemy_walker', [-3 + i * 3, 0, 3], { $group: e, $hidden: true });
    B.part('door', [0, 0, -7], { $group: d, channel: B.sig(), inverted: true });
    B.rule({ when: { on: 'enter', zone: z }, then: [{ do: 'appear', group: e, fx: 'poof' }, { do: 'close', group: d }], once: true });
    B.rule({ when: { on: 'defeatedAll', group: e }, then: [{ do: 'open', group: d, show: true }] });
  } },
  { n: 5, section: 'Platforming and secrets', name: 'Crumbling path', text: 'When the hero stands on Tiles, make that tile vanish after 0.6 s for 4 s then return.', build(B) {
    const t = B.g('Tiles');
    for (let i = 0; i < 6; i++) B.part('block', [0, 2, -6 + i * 2.2], { $group: t }, [2, 0.5, 2]);
    B.rule({ when: { on: 'stoodOn', group: t }, then: [{ do: 'vanish', group: '@self', delay: 0.6, for: 4, fx: 'poof' }] });
  } },
  { n: 6, section: 'Platforming and secrets', name: 'Ground-pound secret', text: 'When Cracked slab is hit by a ground pound, make Slab vanish and make Hidden stairs appear.', build(B) {
    const s = B.g('Cracked slab'), st2 = B.g('Hidden stairs');
    B.part('block', [0, 0, 0], { $group: s }, [3, 0.5, 3]);
    B.part('stairs', [0, 0, 4], { $group: st2, $hidden: true });
    B.rule({ when: { on: 'hit', group: s, by: 'pound' }, then: [{ do: 'vanish', group: s }, { do: 'appear', group: st2, fx: 'build' }] });
  } },
  { n: 7, section: 'Platforming and secrets', name: 'Step-on elevator', text: 'When the hero stands on Lift, start Lift moving. When Lift arrives at the end, send Lift the other way after 2 s.', build(B) {
    const l = B.g('Lift');
    B.part('block', [0, 0, 0], { $group: l, $motion: LINE_UP(7) }, [3, 0.5, 3]);
    B.rule({ when: { on: 'stoodOn', group: l }, then: [{ do: 'motionStart', group: l }] });
    B.rule({ when: { on: 'moverArrived', group: l, at: 'end' }, then: [{ do: 'motionReverse', group: l, delay: 2 }] });
  } },
  { n: 8, section: 'Platforming and secrets', name: 'Timed dash', text: 'When Blue button turns on, make Blue blocks appear, then make Blue blocks vanish after 8 s.', build(B) {
    const sw = B.g('Blue button'), bl = B.g('Blue blocks'), ch = B.sig('~' + sw);
    B.part('switch', [0, 0, 0], { $group: sw, channel: ch, mode: 'once' });
    for (let i = 0; i < 5; i++) B.part('block', [3 + i * 2.5, 1 + i * 0.6, 0], { $group: bl, $hidden: true }, [2, 0.5, 2]);
    B.rule({ when: { on: 'channelOn', channel: ch }, then: [{ do: 'appear', group: bl, fx: 'poof' }, { do: 'vanish', group: bl, delay: 8 }] });
  } },
  { n: 9, section: 'Platforming and secrets', name: 'Key and lock', text: 'When the hero stands on Lock plate, and the hero has 1 key, take 1 key and open Vault door. Otherwise say “It needs a key.”', build(B) {
    const pl = B.g('Lock plate'), d = B.g('Vault door');
    B.part('logic_pressure_plate', [0, 0, 0], { $group: pl, out: B.sig('~' + pl) });
    B.part('door', [0, 0, 4], { $group: d, channel: B.sig() });
    B.part('key', [-5, 1, 0], {});
    B.rule({ when: { on: 'stoodOn', group: pl }, if: [{ item: 'key', n: 1 }], then: [{ do: 'take', value: 'key', n: 1 }, { do: 'open', group: d }], else: [{ do: 'say', text: 'It needs a key.' }], once: true });
  } },
  { n: 10, section: 'Platforming and secrets', name: 'Five-switch gate', text: 'When any of Switches is hit, add 1 to Switches (once each). When Switches reaches 5, open Great gate.', build(B) {
    const s = B.g('Switches'), d = B.g('Great gate'), v = B.v('Switches', { value: 0, hud: { label: 'Switches', max: 5 } });
    for (let i = 0; i < 5; i++) B.part('mystery_box', [-6 + i * 3, 2.5, 0], { $group: s });
    B.part('door', [0, 0, 6], { $group: d, channel: B.sig() });
    B.rule({ when: { on: 'hit', group: s }, then: [{ do: 'addVar', var: v, value: 1 }], eachOnce: true });
    B.rule({ when: { on: 'varCompare', var: v, op: '>=', value: 5 }, then: [{ do: 'open', group: d, show: true }] });
  } },
  { n: 11, section: 'Motion and timing', name: 'Chain reaction', text: 'When Platform A arrives at the end, start Platform B moving.', build(B) {
    const a = B.g('Platform A'), b = B.g('Platform B');
    B.part('block', [0, 0, 0], { $group: a, $motion: { kind: 'line', pts: [[0, 0, 0], [0, 0, 8]], mode: 'once', speed: 2 } }, [3, 0.5, 3]);
    B.part('block', [4, 0, 8], { $group: b, $motion: { kind: 'line', pts: [[0, 0, 0], [8, 0, 0]], mode: 'once', speed: 2, startOn: 'rule' } }, [3, 0.5, 3]);
    B.rule({ when: { on: 'moverArrived', group: a, at: 'end' }, then: [{ do: 'motionStart', group: b }] });
  } },
  { n: 12, section: 'Motion and timing', name: 'Drawbridge lever', text: 'When Lever turns on, start Drawbridge moving. When it turns off, send Drawbridge the other way.', build(B) {
    const lv = B.g('Lever'), br = B.g('Drawbridge'), ch = B.sig('~' + lv);
    B.part('logic_lever', [0, 0, 0], { $group: lv, out: ch, mode: 'toggle' });
    B.part('block', [0, 0, 4], { $group: br, $motion: { kind: 'pivot', axis: 'x', angle: -90, time: 1.4, mode: 'once', startOn: 'rule' } }, [3, 0.4, 6]);
    const id = B.rule({ when: { on: 'channelOn', channel: ch }, then: [{ do: 'motionStart', group: br }] });
    B.rule({ pairOf: id, when: { on: 'channelOff', channel: ch }, then: [{ do: 'motionReverse', group: br }] });
  } },
  { n: 13, section: 'Motion and timing', name: 'Train on demand', text: 'When the hero enters Station, start Train moving. When Train arrives at the end, stop Train.', build(B) {
    const z = B.zone('Station', [0, 0, 0], [2, 1, 2]), t = B.g('Train');
    B.part('block', [0, 0, 4], { $group: t, $motion: { kind: 'line', pts: [[0, 0, 0], [0, 0, 20]], mode: 'pingpong', speed: 4, startOn: 'rule' } }, [3, 0.6, 5]);
    B.rule({ when: { on: 'enter', zone: z }, then: [{ do: 'motionStart', group: t }] });
    B.rule({ when: { on: 'moverArrived', group: t, at: 'end' }, then: [{ do: 'motionStop', group: t }] });
  } },
  { n: 14, section: 'Motion and timing', name: 'Saw corridor off-switch', text: 'When Red button turns on, stop Saws and make Lasers vanish for 6 s then return.', build(B) {
    const sw = B.g('Red button'), sa = B.g('Saws'), la = B.g('Lasers'), ch = B.sig('~' + sw);
    B.part('switch', [0, 0, 0], { $group: sw, channel: ch, mode: 'once' });
    for (let i = 0; i < 3; i++) B.part('block', [-3 + i * 3, 0.6, 5], { $group: sa, $motion: { kind: 'line', pts: [[0, 0, 0], [0, 0, 4]], speed: 4 } }, [1, 1, 1]);
    B.part('laser_gate', [0, 0, 11], { $group: la, mode: 'always', channel: B.sig() });
    B.rule({ when: { on: 'channelOn', channel: ch }, then: [{ do: 'motionStop', group: sa }, { do: 'vanish', group: la, for: 6 }] });
  } },
  { n: 15, section: 'Motion and timing', name: 'Speed-up finale', p2: true, text: 'When the hero collects 3 of Tower stars, make Lava move x2 and change the music to Spooky.', build(B) {
    const s = B.g('Tower stars'), lv = B.g('Lava');
    for (let i = 0; i < 3; i++) B.part('star_shard', [-4 + i * 4, 1.5 + i * 2, 0], { $group: s });
    B.part('lava', [0, -1, 0], { $group: lv, $motion: { kind: 'line', pts: [[0, 0, 0], [0, 8, 0]], mode: 'once', speed: 0.25 } }, [10, 1, 10]);
    B.rule({ when: { on: 'collectedN', group: s, n: 3 }, then: [{ do: 'setSpeed', group: lv, value: 2 }, { do: 'music', value: 'spooky' }] });
  } },
  { n: 16, section: 'Motion and timing', name: 'Beat blocks', text: 'Every 2 seconds, switch Blocks A between there and gone, and Blocks B too (B starts hidden).', build(B) {
    const a = B.g('Blocks A'), b = B.g('Blocks B');
    for (let i = 0; i < 4; i++) B.part('block', [i * 2.5, 1 + i * 0.5, 0], { $group: i % 2 ? b : a, ...(i % 2 ? { $hidden: true } : {}) }, [2, 0.5, 2]);
    B.rule({ when: { on: 'every', every: 2 }, then: [{ do: 'toggle', group: a, fx: 'instant' }, { do: 'toggle', group: b, fx: 'instant' }] });
  } },
  { n: 17, section: 'Water', name: 'Flood the chamber', text: 'When Valve is hit, set Chamber water to High over 5 s (show it).', build(B) {
    const v = B.g('Valve'), w = B.g('Chamber water');
    B.part('mystery_box', [0, 2.5, 0], { $group: v });
    B.part('water', [0, -2, 6], { $group: w, name: w, marks: 'low=0, high=3' }, [8, 2, 8]);
    B.rule({ when: { on: 'hit', group: v }, then: [{ do: 'waterLevel', group: w, value: 'high', seconds: 5, show: true }], once: true });
  } },
  { n: 18, section: 'Water', name: 'Drain to reveal', text: 'When all of Plug guards are defeated, drain Moat; then make Sunken chest appear after 3 s.', build(B) {
    const e = B.g('Plug guards'), w = B.g('Moat'), c = B.g('Sunken chest');
    for (let i = 0; i < 3; i++) B.part('enemy_walker', [-4 + i * 4, 0, -4], { $group: e });
    B.part('water', [0, -2, 4], { $group: w, name: w }, [8, 2, 6]);
    B.part('item_box', [0, -1.5, 4], { $group: c, $hidden: true });
    B.rule({ when: { on: 'defeatedAll', group: e }, then: [{ do: 'drain', group: w, seconds: 3, show: true }, { do: 'appear', group: c, delay: 3, fx: 'poof' }] });
  } },
  { n: 19, section: 'Water', name: 'Tide clock', text: 'Every 20 seconds, set Sea to High over 6 s; then set Sea to Low over 6 s after 10 s.', build(B) {
    const w = B.g('Sea');
    B.part('water', [0, -2, 0], { $group: w, name: w, marks: 'low=0, high=2.5' }, [16, 2, 16]);
    B.rule({ when: { on: 'every', every: 20 }, then: [{ do: 'waterLevel', group: w, value: 'high', seconds: 6 }, { do: 'waterLevel', group: w, value: 'low', seconds: 6, delay: 10 }] });
  } },
  { n: 20, section: 'Water', name: 'Blob ferry', text: 'When the hero enters Blob 1, start it moving. When it arrives at the end, send it the other way after 3 s.', build(B) {
    const b = B.g('Blob 1');
    B.part('water_blob', [0, 2, 0], { $group: b, $motion: { kind: 'line', pts: [[0, 0, 0], [12, 3, 0]], mode: 'once', speed: 2, startOn: 'rule' } });
    B.rule({ when: { on: 'enter', zone: b }, then: [{ do: 'motionStart', group: b }] });
    B.rule({ when: { on: 'moverArrived', group: b, at: 'end' }, then: [{ do: 'motionReverse', group: b, delay: 3 }] });
  } },
  { n: 21, section: 'Enemies, bosses, arenas', name: 'Three-wave arena', text: 'Enter Arena: close Doors, Wave 1 appears. Wave 1 defeated: Wave 2. Wave 2 defeated: Boss (show it). Boss defeated: open Doors, give a star.', build(B) {
    const z = B.zone('Arena', [0, 0, 0], [5, 1, 5]), d = B.g('Doors'), w1 = B.g('Wave 1'), w2 = B.g('Wave 2'), bo = B.g('Boss');
    B.part('door', [0, 0, -11], { $group: d, channel: B.sig(), inverted: true });
    for (let i = 0; i < 3; i++) { B.part('enemy_walker', [-4 + i * 4, 0, 3], { $group: w1, $hidden: true }); B.part('enemy_charger', [-4 + i * 4, 0, -3], { $group: w2, $hidden: true }); }
    B.part('enemy_knight', [0, 0, 0], { $group: bo, $hidden: true });
    B.rule({ when: { on: 'enter', zone: z }, then: [{ do: 'close', group: d }, { do: 'appear', group: w1, fx: 'poof' }], once: true });
    B.rule({ when: { on: 'defeatedAll', group: w1 }, then: [{ do: 'appear', group: w2, fx: 'drop' }] });
    B.rule({ when: { on: 'defeatedAll', group: w2 }, then: [{ do: 'appear', group: bo, fx: 'poof', show: true }] });
    B.rule({ when: { on: 'defeatedAll', group: bo }, then: [{ do: 'open', group: d }, { do: 'give', value: 'star', n: 1 }] });
  } },
  { n: 22, section: 'Enemies, bosses, arenas', name: 'Alarm', p2: true, text: 'When the hero enters Spotlight, turn Signal Alarm on, make Guards chase, change the music to Spooky.', build(B) {
    const z = B.zone('Spotlight', [0, 0, 0], [2, 1, 2]), g = B.g('Guards');
    for (let i = 0; i < 2; i++) B.part('enemy_walker', [-4 + i * 8, 0, 6], { $group: g, chase: false });
    B.part('logic_bulb', [0, 0, 4], { channel: 'Alarm' });
    B.rule({ when: { on: 'enter', zone: z }, then: [{ do: 'setChannel', channel: 'Alarm', value: 'on' }, { do: 'setBehaviour', group: g, value: 'chase' }, { do: 'music', value: 'spooky' }], once: true });
  } },
  { n: 23, section: 'Enemies, bosses, arenas', name: 'Boss phases', text: 'When Boss is hit, add 1 to Boss hits. When Boss hits reaches 3, make Shield pylons appear and start Arena floor moving.', build(B) {
    const bo = B.g('Boss'), py = B.g('Shield pylons'), fl = B.g('Arena floor'), v = B.v('Boss hits', { value: 0 });
    B.part('enemy_golem', [0, 0, 0], { $group: bo });
    for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; B.part('pillar', [Math.sin(a) * 6, 0, Math.cos(a) * 6], { $group: py, $hidden: true }); }
    B.part('block', [0, -0.5, 10], { $group: fl, $motion: { kind: 'spin', period: 8, startOn: 'rule' } }, [6, 0.5, 6]);
    B.rule({ when: { on: 'hit', group: bo }, then: [{ do: 'addVar', var: v, value: 1 }] });
    B.rule({ when: { on: 'varCompare', var: v, op: '>=', value: 3 }, then: [{ do: 'appear', group: py, fx: 'build', show: true }, { do: 'motionStart', group: fl }] });
  } },
  { n: 24, section: 'Enemies, bosses, arenas', name: 'Mercy platforms', p2: true, text: 'When the hero is knocked out, add 1 to Tries. When the hero is knocked out and Tries is at least 3, make Helper blocks appear.', build(B) {
    const hb = B.g('Helper blocks'), v = B.v('Tries', { value: 0, keep: true });
    for (let i = 0; i < 3; i++) B.part('block', [i * 3, 1 + i, 0], { $group: hb, $hidden: true }, [2, 0.5, 2]);
    B.rule({ when: { on: 'heroDown' }, then: [{ do: 'addVar', var: v, value: 1 }] });
    B.rule({ when: { on: 'heroDown' }, if: [{ var: v, op: '>=', value: 3 }], then: [{ do: 'appear', group: hb, fx: 'poof' }], once: true });
  } },
  { n: 25, section: 'Story, quests, game layer', name: 'Fetch quest', text: 'When the hero talks to Mossby, and has 6 acorns, take them, give a star and remember “helped Mossby”. Otherwise Mossby says “Six acorns, please!”', build(B) {
    const npc = B.g('Mossby'), ac = B.g('Acorns');
    B.part('npc_meadow_farmer', [0, 0, 0], { $group: npc, name: 'Mossby', lines: 'Have you seen my acorns?' });
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; B.part('quest_mushroom', [Math.sin(a) * 9, 0.5, Math.cos(a) * 9], { $group: ac }); }
    B.rule({ when: { on: 'talkedTo', group: npc }, if: [{ item: ac, n: 6 }], then: [{ do: 'take', value: ac, n: 6 }, { do: 'give', value: 'star', n: 1 }, { do: 'setGameFlag', flag: 'helped Mossby' }], else: [{ do: 'say', who: npc, text: 'Six acorns, please!' }], once: true });
  } },
  { n: 26, section: 'Story, quests, game layer', name: 'Remembered shortcut', text: 'When Lever turns on, remember “bridge fixed”. When the game remembers “bridge fixed”, make Bridge appear.', build(B) {
    const lv = B.g('Lever'), br = B.g('Bridge'), ch = B.sig('~' + lv);
    B.part('logic_lever', [0, 0, 0], { $group: lv, out: ch, mode: 'once' });
    B.part('plank_bridge', [0, 0, 5], { $group: br, $hidden: true });
    B.rule({ when: { on: 'channelOn', channel: ch }, then: [{ do: 'setGameFlag', flag: 'bridge fixed' }], once: true });
    B.rule({ when: { on: 'gameFlag', flag: 'bridge fixed' }, then: [{ do: 'appear', group: br, fx: 'build', show: true }] });
  } },
  { n: 27, section: 'Story, quests, game layer', name: 'Level intro', text: 'When the level starts, show the goal “Find the three bells!”, then a caption says it after 1 s.', build(B) {
    B.rule({ when: { on: 'levelStart' }, then: [{ do: 'objective', text: 'Find the three bells!' }, { do: 'say', text: 'Three bells are hidden somewhere. Ring them all!', delay: 1 }] });
  } },
  { n: 28, section: 'Story, quests, game layer', name: 'Secret exit', text: 'When the hero collects Moon key, make Moon door appear (show it).', build(B) {
    const k = B.g('Moon key'), d = B.g('Moon door');
    B.part('key', [0, 1, 0], { $group: k });
    B.part('link_door', [0, 0, 8], { $group: d, $hidden: true, label: 'Secret' });
    B.rule({ when: { on: 'collectedAny', group: k }, then: [{ do: 'appear', group: d, fx: 'poof', show: true }], once: true });
  } },
  { n: 29, section: 'Story, quests, game layer', name: 'Rival encounter', text: 'When the hero enters Bridge zone, and the game does not remember “beat Rook”, Rook says “Not so fast!”, then a battle with Rook starts.', build(B) {
    const z = B.zone('Bridge zone', [0, 0, 0], [2, 1, 2]), npc = B.g('Rook');
    B.part('npc_meadow_kid', [0, 0, 5], { $group: npc, name: 'Rook' });
    B.rule({ when: { on: 'enter', zone: z }, if: [{ flag: 'beat Rook', is: false }], then: [{ do: 'say', who: npc, text: 'Not so fast!' }, { do: 'startBattle', group: npc, value: 'Rook', delay: 1.5 }], once: true });
  } },
  { n: 30, section: 'Story, quests, game layer', name: 'Race the clock', text: 'When the hero stands on Start pad, start a 45 s countdown and make Ring trail appear. Collect all 12: a star. Countdown ends: the rings vanish.', build(B) {
    const pad = B.g('Start pad'), rt = B.g('Ring trail');
    B.part('logic_pressure_plate', [0, 0, 0], { $group: pad, out: B.sig('~' + pad) });
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 1.6; B.part('coin_ring', [Math.sin(a) * 12, 1.5 + i * 0.3, Math.cos(a) * 12 - 2], { $group: rt, $hidden: true }); }
    B.rule({ when: { on: 'stoodOn', group: pad }, then: [{ do: 'timerShow', value: 45, name: 'Race' }, { do: 'appear', group: rt, fx: 'poof' }], once: true });
    B.rule({ when: { on: 'collectedAll', group: rt }, then: [{ do: 'timerStop', name: 'Race' }, { do: 'give', value: 'star', n: 1 }] });
    B.rule({ when: { on: 'timerEnd', name: 'Race' }, then: [{ do: 'vanish', group: rt }] });
  } },
];
// buildRecipe(recipe, {rules, parts, registry, at:[x,y,z], rulesOnly}) -> {parts, rules, vars}
export function buildRecipe(rc, o) {
  const outParts = [], outRules = [], vars = {}; const at = o.at || [0, 0, 0];
  const allRules = [...(o.rules || [])]; const reserved = [];
  const names = new Map();
  const taken = (n) => (o.parts || []).concat(reserved).some((p) => (Array.isArray(p.props?.$group) ? p.props.$group : [p.props?.$group]).includes(n) || (p.props?.name === n && o.registry?.getDef?.(p.type)?.nameIsGroup));
  const B = {
    g(base) { if (names.has(base)) return names.get(base); let n = base, i = 2; if (!o.rulesOnly) while (taken(n)) n = `${base} ${i++}`; names.set(base, n); reserved.push({ type: '_', props: { $group: n } }); return n; },
    zone(base, pos, scale) { const n = B.g(base); B.part('trigger_zone', pos, { name: n, color: 'teal' }, scale); return n; },
    sig(name) { return name || '~' + rc.name + ' ' + (outParts.length + 1); },
    v(name, spec) { vars[name] = spec; return name; },
    part(type, pos, props = {}, scale = [1, 1, 1]) { if (o.rulesOnly || !o.registry?.getDef?.(type)) return; outParts.push({ type, pos: [at[0] + pos[0], at[1] + pos[1], at[2] + pos[2]], rot: 0, yaw: 0, scale, props }); },
    rule(r) { const id = r.pairOf ? r.pairOf + 'b' : nextRuleId(allRules); const color = r.pairOf ? allRules.find((x) => x.id === r.pairOf)?.color : pickColour(allRules); const full = { id, name: '', color, once: r.once ?? (r.pairOf ? false : defaultOnce(r.when.on)), ...r }; allRules.push(full); outRules.push(full); return id; },
  };
  rc.build(B);
  return { parts: outParts, rules: outRules, vars: Object.keys(vars).length ? vars : null };
}

registerPanel({
  id: 'rules', title: 'Rules', icon: 'logic', dock: 'right', order: 40,
  build: (el, ed) => buildPanel(el, ed),
  onShow: () => { panelState?.rerender?.(); viewState.view?.dirty(); },
  onHide: () => { closePop(); setHoverRule(null); },
});

void uniqueName; void getPath;
