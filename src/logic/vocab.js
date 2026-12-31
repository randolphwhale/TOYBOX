// Wave 1 Rules stream owns. The rule-card vocabulary (docs/design/rules_vocab.md) in one place: every trigger and action the
// runtime understands (the 22 + 31 P1 ids of core/constants.js plus the P2 additions this stream signed off), which triggers repeat
// by default, comparison words, and describeRule(rule) -> the plain sentence shown on cards and in the F9 rule log.
// Editor code (Wave 2 Rules panel, Wire tool) should read TRIGGERS / ACTIONS from here (labels, slots, default repeat, family).
import { RULE_TRIGGERS, RULE_ACTIONS } from '../core/constants.js';
import { DISPLAYS } from '../game/systemsList.js';
import { EFFECT_KINDS, effectText } from '../play/effects.js';
import { clothesName } from '../play/player/ladwear.js';
export const CLOTHES_HOW = { on: 'puts on', off: 'takes off', own: 'gets', lost: 'loses' };
const DISPLAY_NAMES = Object.fromEntries(DISPLAYS.map((d) => [d.id, d.label]));
DISPLAY_NAMES.sparks = DISPLAY_NAMES.coins; // rules from when shops took sparks
export const itemWord = (s) => (/^sparks?$/i.test(String(s ?? '').trim()) ? 'coin' : s);

// P2 additions (rules_vocab.md 3.1 / 4.2), implemented by Rules.js. timerEnd pairs with the timerShow action.
export const EXTRA_TRIGGERS = ['controlMode', 'heroHurt', 'heroDown', 'gameOver', 'delivered', 'enemyEnters', 'inOrder', 'allAtOnce', 'powerChanged', 'timeOfDay', 'seen', 'timerEnd', 'varChanged', 'moveUsed', 'clothes', 'levelReached', 'skillLearned', 'partyJoined', 'goalDone', 'questDone', 'questStep', 'defeatedAny'];
export const EXTRA_ACTIONS = ['giveAchievement', 'addAchievement', 'revealMap', 'askControlMode', 'setBehaviour', 'setSpeed', 'setProp', 'shake', 'sound', 'timerShow', 'timerStop', 'objective', 'lock', 'unlock', 'gravity', 'stopRule', 'runRule', 'drain', 'heal', 'toast', 'knack', 'comboMove', 'jumpSize', 'resetMoves', 'giveXp', 'party', 'startQuest', 'givePoints', 'raiseStat', 'teachSkill', 'effect', 'effectOff', 'wear', 'takeOff', 'ownClothes', 'loseClothes', 'openWardrobe'];
export const ALL_TRIGGERS = [...new Set([...RULE_TRIGGERS, ...EXTRA_TRIGGERS])];
export const ALL_ACTIONS = [...new Set([...RULE_ACTIONS, ...EXTRA_ACTIONS])];
// W4K: typed rule-panel slots of kit actions (actions.js registerAction(id, fn, ui) fills it; the Rules panel reads it)
export const ACTION_UI_SPECS = Object.create(null);

// Switch-style triggers repeat by default ("Every time"); reward-style ones fire once (rules_vocab.md 2 / 3 / 6.5).
export const REPEATS = new Set(['questStep', 'every', 'collectedAny', 'defeatedAny', 'enter', 'leave', 'stoodOn', 'hit', 'channelOn', 'channelOff', 'itemHeld', 'talkedTo',
  'controlMode', 'moverArrived', 'checkpoint', 'heroHurt', 'heroDown', 'gameOver', 'delivered', 'enemyEnters', 'powerChanged', 'timeOfDay', 'timerEnd', 'varChanged', 'moveUsed', 'clothes']);
export const defaultOnce = (on) => !REPEATS.has(on);

// Trigger families (card picker grouping) and the slot keys each trigger reads.
export const TRIGGERS = {
  controlMode: { fam: 'Time', label: 'the control mode is', slots: ['value'] },
  levelStart: { fam: 'Time', label: 'the level starts' },
  timer: { fam: 'Time', label: 'N seconds have passed', slots: ['value'] },
  every: { fam: 'Time', label: 'every N seconds', slots: ['every', 'start'] },
  collectedAll: { fam: 'Collecting', label: 'the hero collects all of GROUP', slots: ['group'] },
  collectedN: { fam: 'Collecting', label: 'the hero collects N of GROUP', slots: ['n', 'group'] },
  collectedAny: { fam: 'Collecting', label: 'the hero collects any of GROUP', slots: ['group'] },
  defeatedAll: { fam: 'Fighting', label: 'all of GROUP are defeated', slots: ['group'] },
  defeatedN: { fam: 'Fighting', label: 'N of GROUP are defeated', slots: ['n', 'group'] },
  defeatedAny: { fam: 'Fighting', label: 'any of GROUP is defeated', slots: ['group'] },
  enter: { fam: 'Places', label: 'WHO enters ZONE', slots: ['who', 'zone'] },
  leave: { fam: 'Places', label: 'WHO leaves ZONE', slots: ['who', 'zone'] },
  stoodOn: { fam: 'Places', label: 'the hero stands on GROUP', slots: ['group', 'for'] },
  hit: { fam: 'Fighting', label: 'GROUP is hit', slots: ['group', 'by'] },
  broken: { fam: 'Fighting', label: 'GROUP is broken', slots: ['group', 'all'] },
  channelOn: { fam: 'Switches', label: 'SIGNAL turns on', slots: ['channel'] },
  channelOff: { fam: 'Switches', label: 'SIGNAL turns off', slots: ['channel'] },
  varCompare: { fam: 'Switches', label: 'COUNTER reaches N', slots: ['var', 'op', 'value'] },
  itemHeld: { fam: 'Collecting', label: 'the hero is holding ITEM', slots: ['item', 'zone'] },
  talkedTo: { fam: 'Story', label: 'the hero talks to GROUP', slots: ['group', 'branch'] },
  moverArrived: { fam: 'Places', label: 'GROUP arrives at the end', slots: ['group', 'at'] },
  objectiveDone: { fam: 'Story', label: 'the goal is completed', slots: ['id'] },
  partyJoined: { fam: 'Story', label: 'GROUP joins the party', slots: ['group'] },
  goalDone: { fam: 'Story', label: 'the goal GROUP is reached', slots: ['group'] },
  questDone: { fam: 'Story', label: 'the quest GROUP is finished', slots: ['group'] },
  questStep: { fam: 'Story', label: 'the quest GROUP moves on a step', slots: ['group'] },
  checkpoint: { fam: 'Places', label: 'the hero reaches a checkpoint', slots: ['group'] },
  gameFlag: { fam: 'Game', label: 'the game remembers FLAG', slots: ['flag'] },
  heroHurt: { fam: 'Fighting', label: 'the hero is hurt' },
  heroDown: { fam: 'Fighting', label: 'the hero is knocked out' },
  gameOver: { fam: 'Fighting', label: 'it is game over' },
  delivered: { fam: 'Places', label: 'GROUP is brought into ZONE', slots: ['group', 'zone'] },
  enemyEnters: { fam: 'Places', label: 'any of GROUP enters ZONE', slots: ['group', 'zone'] },
  inOrder: { fam: 'Switches', label: 'GROUP are hit in order', slots: ['group', 'how'] },
  allAtOnce: { fam: 'Switches', label: 'all of GROUP are stood on at once', slots: ['group', 'how'] },
  clothes: { fam: 'Game', label: 'the hero changes clothes', slots: ['value', 'how'] },
  powerChanged: { fam: 'Game', label: 'the hero gets a power', slots: ['power', 'lost'] },
  timeOfDay: { fam: 'Time', label: 'the clock reaches HOUR', slots: ['value'] },
  seen: { fam: 'Story', label: 'GROUP first comes into view', slots: ['group', 'dist'] },
  timerEnd: { fam: 'Time', label: 'the countdown ends', slots: ['name'] },
  varChanged: { fam: 'Switches', label: 'COUNTER changes', slots: ['var'] },
  skillLearned: { fam: 'Game', label: 'the hero learns the skill GROUP', slots: ['group'] },
  levelReached: { fam: 'Game', label: 'the hero reaches level GROUP', slots: ['group'] },
  moveUsed: { fam: 'Fighting', label: 'the hero uses MOVE', slots: ['value'] },
};

// Wave 3 (CONTRACTS3 18): kits and part files add rule vocabulary through these (idempotent; the first spec wins).
// spec: { fam, label, slots, match?(when, payload) -> bool } (Rules.js: a trigger with match() must pass it, then the GROUP slot
// matches as usual); repeat: true = "every time" by default.
export function registerTrigger(id, spec = {}, { repeat = false } = {}) {
  if (!id) return null;
  if (!ALL_TRIGGERS.includes(id)) ALL_TRIGGERS.push(id);
  if (!TRIGGERS[id]) TRIGGERS[id] = { fam: 'More', label: id, ...spec };
  if (repeat) REPEATS.add(id);
  return TRIGGERS[id];
}
// W4-INT: rhythm rules. Fired by Rules.js from the Beat Clock (ctx.events 'beat'); when.n = every N beats, when.beat = 1..4 or 'bar'
registerTrigger('calendar', { fam: 'Time', label: 'a calendar window opens', slots: ['value'] }, { repeat: true });
// newDay slots: n = '4', '3-5', '10+' or absent (any new day). It also covers days that a sleep or a long absence passed over.
export function dayMatches(n, day, from = day - 1) {
  if (n == null || n === '') return true;
  const m = /^\s*(\d+)\s*(?:-\s*(\d+)|(\+))?\s*$/.exec(String(n)); if (!m) return false;
  return +m[1] <= day && (m[3] ? Infinity : +(m[2] ?? m[1])) > from;
}
registerTrigger('newDay', { fam: 'Time', label: 'a new day begins', slots: ['n'], match: (w, p) => (!p?.start || !!w.n) && dayMatches(w.n, p?.day ?? 0, p?.from) }, { repeat: true });
registerTrigger('daysOut', { fam: 'Time', label: 'the last day is over', slots: [] });
registerTrigger('onBeat', { fam: 'Time', label: 'every N beats of the music', slots: ['n'] }, { repeat: true });
export const registerTriggers = (map, repeats = []) => { const rep = new Set(repeats); for (const [id, spec] of Object.entries(map || {})) registerTrigger(id, spec, { repeat: rep.has(id) }); };

// Comparison words (cards) -> operators. varCompare uses the edge words (reaches = becomes >=).
export const OP_WORDS = {
  reaches: '>=', atLeast: '>=', 'is at least': '>=', dropsTo: '<=', 'drops to': '<=', atMost: '<=', 'is at most': '<=', is: '==', exactly: '==', 'is exactly': '==',
  passes: '>', above: '>', below: '<', not: '!=', 'is not': '!=', '==': '==', '=': '==', '!=': '!=', '<': '<', '<=': '<=', '>': '>', '>=': '>=',
};
export const opOf = (op, d = '>=') => OP_WORDS[op] || d;
export function compare(a, op, b) {
  a = +a || 0; b = +b || 0;
  switch (opOf(op, '==')) { case '>=': return a >= b; case '<=': return a <= b; case '>': return a > b; case '<': return a < b; case '!=': return a !== b; default: return a === b; }
}
const OP_TEXT = { '>=': 'is at least', '<=': 'is at most', '==': 'is', '!=': 'is not', '>': 'is above', '<': 'is below' };
const EDGE_TEXT = { '>=': 'reaches', '<=': 'drops to', '==': 'is exactly', '>': 'passes', '<': 'falls below', '!=': 'leaves' };

const q = (s) => (s == null || s === '' ? '?' : Array.isArray(s) ? s.join(' + ') : String(s));
const grp = (g) => (g == null || g === '' ? 'anything' : String(g).startsWith('#') ? 'every ' + String(g).slice(1).replace(/_/g, ' ') : String(g) === '@self' ? 'that one' : q(g));
const sec = (v, d) => `${+v || d} s`;

const bare = (v, head) => { const t = String(v ?? '?').replace(head, '').replace(/_/g, ' '); return t[0]?.toUpperCase() + t.slice(1); };
export function describeTrigger(w = {}) {
  const g = grp(w.group);
  switch (w.on) {
    case 'controlMode': return 'When using ' + (w.value === 'hands' ? 'two hands on keys' : 'keys and mouse');
    case 'levelStart': return 'When the level starts';
    case 'timer': return `When ${sec(w.value ?? w.after ?? w.every, 10)} have passed`;
    case 'every': return `Every ${sec(w.every ?? w.value, 5)}` + (w.start ? ` (starting after ${sec(w.start, 0)})` : '');
    case 'collectedAll': return `When the hero collects all of ${g}`;
    case 'collectedN': return `When the hero collects ${w.n ?? 'half'} of ${g}`;
    case 'collectedAny': return `When the hero collects any of ${g}`;
    case 'defeatedAll': return `When all of ${g} are defeated`;
    case 'defeatedN': return `When ${w.n ?? 1} of ${g} are defeated`;
    case 'defeatedAny': return `When any of ${g} is defeated`;
    case 'enter': return `When ${w.who && w.who !== 'hero' ? grp(w.who) : 'the hero'} enters ${q(w.zone)}`;
    case 'leave': return `When ${w.who && w.who !== 'hero' ? grp(w.who) : 'the hero'} leaves ${q(w.zone)}`;
    case 'stoodOn': return `When the hero stands on ${g}` + (+w.for > 0 ? ` for ${sec(w.for)}` : '');
    case 'hit': return `When ${g} is hit` + (w.by && w.by !== 'anything' ? ` by ${w.by === 'pound' ? 'a ground pound' : w.by}` : '');
    case 'broken': return `When ${w.all ? 'all of ' : ''}${g} ${w.all ? 'are' : 'is'} broken`;
    case 'channelOn': return `When signal ${q(w.channel)} turns on`;
    case 'channelOff': return `When signal ${q(w.channel)} turns off`;
    case 'varCompare': return `When ${q(w.var)} ${EDGE_TEXT[opOf(w.op)] || 'reaches'} ${w.value ?? 10}`;
    case 'varChanged': return `When ${q(w.var)} changes`;
    case 'moveUsed': return w.value ? `When the hero uses ${String(w.value).replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase()}` : 'When the hero uses a move';
    case 'itemHeld': return `When the hero is holding ${q(w.item ?? w.value)}` + (w.zone ? ` inside ${q(w.zone)}` : '');
    case 'talkedTo': return `When the hero talks to ${g}` + (w.branch ? ` and picks "${w.branch}"` : '');
    case 'moverArrived': return `When ${g} arrives at ${w.at && w.at !== 'end' ? (w.at === 'start' ? 'the start' : 'stop ' + w.at) : 'the end'}`;
    case 'partyJoined': return `When ${w.group ? bare(w.group, '') : 'someone'} joins the party`;
    case 'goalDone': return `When the goal ${w.group ? q(w.group) : 'made for several places'} is reached`;
    case 'questDone': return `When ${w.group ? `the quest ${q(w.group)}` : 'a quest'} is finished`;
    case 'questStep': return `When ${w.group ? `the quest ${q(w.group)}` : 'a quest'} moves on a step`;
    case 'skillLearned': return `When the hero learns ${w.group ? bare(w.group, 'skill:') : 'a skill'}`;
    case 'levelReached': return `When the hero reaches level ${w.group ?? '?'}`;
    case 'objectiveDone': return `When the goal ${w.id != null && w.id !== '' ? q(w.id) : ''} is completed`.replace('  ', ' ');
    case 'checkpoint': return `When the hero reaches ${w.group ? g : 'any checkpoint'}`;
    case 'gameFlag': return `When the game remembers "${q(w.flag)}"`;
    case 'heroHurt': return 'When the hero is hurt';
    case 'heroDown': return 'When the hero is knocked out';
    case 'gameOver': return 'When it is game over';
    case 'delivered': return `When ${g} is brought into ${q(w.zone)}`;
    case 'enemyEnters': return `When any of ${g} enters ${q(w.zone)}`;
    case 'inOrder': return `When ${g} are ${w.how === 'stoodOn' ? 'stood on' : w.how === 'collected' ? 'collected' : 'hit'} in order`;
    case 'allAtOnce': return `When all of ${g} are ${w.how === 'lit' ? 'lit' : w.how === 'active' ? 'there' : 'stood on'} at the same time`;
    case 'clothes': return `When the hero ${CLOTHES_HOW[w.how] || CLOTHES_HOW.on} ${w.value ? clothesName(w.value) : 'any clothes'}`;
    case 'powerChanged': return `When the hero ${w.lost ? 'loses' : 'gets'} ${w.power || w.value ? 'the power ' + q(w.power ?? w.value) : 'a power'}`;
    case 'calendar': return 'When the calendar matches ' + q(w.value);
    case 'newDay': return w.n ? `When day ${w.n} begins` : 'When a new day begins';
    case 'daysOut': return 'When the last day is over';
    case 'timeOfDay': return `When the clock reaches ${q(w.value)}`;
    case 'seen': return `When ${g} first comes into view`;
    case 'timerEnd': return `When the countdown ${w.name ? q(w.name) + ' ' : ''}ends`;
    default: return `When ${q(w.on)}`;
  }
}
const moveName = (k) => String(k ?? '').replace(/([A-Z])/g, ' $1').toLowerCase().replace(/^(double|triple)$/, '$1 jump');
const tgt = (a) => grp(a.group ?? a.target);
export function describeAction(a = {}) {
  let s;
  switch (a.do) {
    case 'calendarDate': s = 'set the date to ' + q(a.value); break;
    case 'calendarSeason': s = 'set the season to ' + q(a.value); break;
    case 'calendarAdvance': s = 'advance the clock by ' + q(a.value) + ' hours'; break;
    case 'timeSkip': s = 'move time on to ' + q(a.value ?? 'night'); break;
    case 'timeRun': s = a.value === 'off' ? 'stop time' : 'let time pass'; break;
    case 'dayNext': s = `skip ahead ${+a.value > 1 ? a.value + ' days' : 'to the next morning'}`; break;
    case 'daySet': s = 'make it day ' + q(a.value); break;
    case 'daysAdd': s = `change the days left by ${q(a.value)}`; break;
    case 'calendarHour': s = 'set the hour to ' + q(a.value); break;
    case 'appear': s = `make ${tgt(a)} appear`; break;
    case 'vanish': s = `make ${tgt(a)} vanish` + (+a.for > 0 ? ` for ${sec(a.for)} then return` : ''); break;
    case 'toggle': s = `switch ${tgt(a)} between there and gone`; break;
    case 'motionStart': s = `start ${tgt(a)} moving`; break;
    case 'motionStop': s = `stop ${tgt(a)}` + (a.atStop ? ' at its next stop' : ''); break;
    case 'motionReverse': s = `send ${tgt(a)} the other way`; break;
    case 'open': s = `open ${tgt(a)}`; break;
    case 'close': s = `close ${tgt(a)}`; break;
    case 'lock': s = `lock ${tgt(a)}`; break;
    case 'unlock': s = `unlock ${tgt(a)}`; break;
    case 'setChannel': s = `turn signal ${q(a.channel)} ${a.value === false || a.value === 'off' ? 'off' : 'on'}`; break;
    case 'pulse': s = `flash signal ${q(a.channel)} for ${sec(a.value, 0.5)}`; break;
    case 'setVar': s = `set ${q(a.var ?? a.name)} to ${a.value ?? 0}`; break;
    case 'addVar': s = (+a.value < 0 ? `take ${-a.value} from ` : `add ${a.value ?? 1} to `) + q(a.var ?? a.name); break;
    case 'giveAchievement': s = `give the achievement ${a.achievement ? '"' + q(a.achievement) + '"' : '?'}`; break;
    case 'addAchievement': s = `add ${a.value ?? 1} to the achievement ${a.achievement ? '"' + q(a.achievement) + '"' : '?'}`; break;
    case 'spawn': s = `spawn ${a.n ?? 1} x ${q(a.part ?? a.type ?? a.value)}` + (a.at || a.target || a.group ? ` at ${q(a.at ?? a.target ?? a.group)}` : ''); break;
    case 'give': s = `give the hero ${a.n ?? 1} x ${q(itemWord(a.value ?? a.item))}`; break;
    case 'take': s = `take ${a.n ?? 1} x ${q(itemWord(a.value ?? a.item))} from the hero`; break;
    case 'heal': s = `heal the hero by ${a.value ?? 1}`; break;
    case 'revealMap': s = a.value === 'chests' ? 'show every chest on the map' : +a.value > 0 ? `show ${a.value} m of the map around the hero` : !a.value || a.value === 'all' ? 'show the whole map' : `show ${q(a.value)} on the map`; break;
    case 'startQuest': s = `start the quest ${q(a.value ?? a.quest)}`; break;
    case 'givePoints': s = `give the hero ${a.value ?? 1} ${a.of === 'points:skill' ? 'skill' : 'stat'} point${+(a.value ?? 1) === 1 ? '' : 's'}`; break;
    case 'raiseStat': s = `raise ${bare(a.stat, 'stat:')} by ${a.value ?? 1}`; break;
    case 'teachSkill': s = `teach the hero ${bare(a.value, 'skill:')}`; break;
    case 'party': s = a.how === 'leave' ? `${bare(a.value, '')} leaves the party` : a.how === 'play' ? `play ${!a.value || a.value === 'me' ? 'the hero' : bare(a.value, '')}` : `${bare(a.value, '')} joins the party`; break;
    case 'giveXp': s = `give the hero ${a.n ?? a.value ?? 0} XP`; break;
    case 'knack': s = `${a.on === false ? 'take away' : 'teach the hero'} the ${q(a.value ?? a.name)} move`; break;
    case 'effect': s = `change the hero: ${effectText([{ id: a.effect, value: a.value }]) || '?'}` + (+a.seconds > 0 ? ` for ${sec(a.seconds, 0)}` : ''); break;
    case 'effectOff': s = `end the change to ${(EFFECT_KINDS[a.effect]?.label || '?').toLowerCase()}`; break;
    case 'wear': s = `put ${clothesName(a.value)} on the hero`; break;
    case 'takeOff': s = `take ${clothesName(a.value)} off the hero`; break;
    case 'ownClothes': s = `add ${clothesName(a.value)} to the wardrobe` + (a.wear ? ' and put it on' : ''); break;
    case 'loseClothes': s = `take ${clothesName(a.value)} out of the wardrobe`; break;
    case 'openWardrobe': s = 'open the wardrobe' + (a.outfits?.length ? ` with ${a.outfits.map((o) => clothesName('outfit:' + o)).join(', ')}` : '') + (a.outfits?.length && a.must !== false ? ' for one choice' : ''); break;
    case 'comboMove': s = `${a.on === false ? 'stop' : 'let'} the hero ${q(moveName(a.next))} after a ${q(moveName(a.from))}`; break;
    case 'jumpSize': s = `make the ${q(moveName(a.value))}` + (+a.h > 0 ? ` ${+a.h} m high` : '') + (+a.d > 0 ? `${+a.h > 0 ? ' and' : ''} ${+a.d} m far` : '') + (+a.h > 0 || +a.d > 0 ? '' : ' its usual size'); break;
    case 'resetMoves': s = 'give the hero back this level\'s own moves'; break;
    case 'say': s = a.dialogue ? `play the talk "${a.dialogue}"` : `${a.who || a.group ? q(a.who ?? a.group) : 'caption'} says "${q(a.text)}"`; break;
    case 'askControlMode': s = 'choose controls'; break;
    case 'toast': s = `show the message "${q(a.text)}"`; break;
    case 'playCutscene': s = `play the cutscene ${q(a.value ?? a.name)}`; break;
    case 'cameraHint': s = `point the camera at ${tgt(a)} for ${sec(a.value, 2)}`; break;
    case 'music': s = a.value === 'silence' ? 'stop the music' : `change the music to ${q(a.value)}`; break;
    case 'sky': s = `change the sky to ${q(a.value)}`; break;
    case 'weather': s = `make it ${q(a.value)}`; break;
    case 'waterLevel': s = a.value === 'drain' ? `drain ${tgt(a)}` : `set ${tgt(a)} to ${q(a.value)}` + (a.seconds ? ` over ${sec(a.seconds)}` : ''); break;
    case 'drain': s = `drain ${tgt(a)}`; break;
    case 'teleport': s = `send ${a.who && a.who !== 'hero' ? grp(a.who) : 'the hero'} to ${q(a.to ?? a.target ?? a.group)}`; break;
    case 'checkpoint': s = 'save progress here'; break;
    case 'hurt': s = a.value === 'ko' || a.ko ? `knock out ${a.group || a.target ? tgt(a) : 'the hero'}` : `hurt ${a.group || a.target ? tgt(a) : 'the hero'} by ${a.value ?? 1}`; break;
    case 'win': s = 'win the level'; break;
    case 'lose': s = 'end the attempt' + (a.text ? ` ("${a.text}")` : ''); break;
    case 'setGameFlag': s = (a.value === false ? 'forget' : 'remember') + ` "${q(a.flag ?? a.value)}"`; break;
    case 'startBattle': s = `start a battle with ${q(a.value ?? a.group)}`; break;
    case 'startRace': s = `start the race ${q(a.value)}`; break;
    case 'setBehaviour': s = `make ${tgt(a)} ${q(a.value)}`; break;
    case 'setSpeed': s = `make ${tgt(a)} move x${a.value ?? 1}`; break;
    case 'setProp': s = `set ${tgt(a)}'s ${q(a.key)} to ${q(a.value)}`; break;
    case 'shake': s = `shake the screen ${a.value === 'lot' ? 'a lot' : 'a little'}`; break;
    case 'sound': s = `play the sound ${q(a.value)}`; break;
    case 'timerShow': s = `start a ${sec(a.value, 30)} countdown` + (a.name ? ` "${a.name}"` : ''); break;
    case 'timerStop': s = `stop the countdown${a.name ? ' "' + a.name + '"' : ''}`; break;
    case 'objective': s = a.text ? `show the goal "${a.text}"` : `tick the goal ${q(a.id)}`; break;
    case 'dying': s = a.value === 'back' ? 'make dying cost what the level says again' : 'make dying cost nothing'; break;
    case 'display': s = `set the display ${DISPLAY_NAMES[a.display] || q(a.display)} to ${a.value === 'back' ? 'the level\'s setting' : a.value === 'hide' ? 'hidden' : 'shown'}`; break;
    case 'gravity': s = `set gravity to ${q(a.value)}`; break;
    case 'stopRule': s = `turn the rule ${q(a.rule)} off`; break;
    case 'runRule': s = `run the rule ${q(a.rule)} now`; break;
    default: s = q(a.do);
  }
  if (+a.delay > 0) s += ` after ${sec(a.delay)}`;
  return s;
}
export function describeCondition(c = {}) {
  let s;
  if (c.var != null) s = `${c.var} ${OP_TEXT[opOf(c.op)] || 'is at least'} ${c.value ?? 0}`;
  else if (c.flag != null) s = `the game ${c.is === false || c.on === false ? 'does not remember' : 'remembers'} "${c.flag}"`;
  else if (c.item != null) s = `the hero has ${c.n ?? 1} x ${itemWord(c.item)}`;
  else if (c.zone != null) s = `the hero is ${c.inside === false ? 'not ' : ''}inside ${c.zone}`;
  else if (c.channel != null) s = `signal ${c.channel} is ${c.on === false ? 'off' : 'on'}`;
  else if (c.group != null && c.state) s = `${grp(c.group)} is ${c.state}`;
  else if (c.group != null) { const which = c.gone ? 'gone' : c.collected != null ? 'collected' : c.defeated != null ? 'defeated' : 'still there'; s = `${c.n ?? c.value ?? 1} or more of ${grp(c.group)} are ${which}`; }
  else if (c.wearing != null) s = `the hero is ${c.is === false ? 'not ' : ''}wearing ${clothesName(c.wearing)}`;
  else if (c.owns != null) s = `the hero ${c.is === false ? 'does not own' : 'owns'} ${clothesName(c.owns)}`;
  else if (c.power != null) s = `the hero has the power ${c.power}`;
  else if (c.quest != null) s = `the quest ${q(c.quest)} is ${{ none: 'not begun', active: 'going on', started: 'begun' }[c.state] || 'done'}`;
  else if (c.goal != null) s = `the goal ${q(c.goal)} is ${c.is === false ? 'not reached' : 'reached'}`;
  else if (c.played != null) s = `${!c.played || c.played === 'me' ? 'the hero' : bare(c.played, '')} is ${c.is === false ? 'not ' : ''}the one played`;
  else if (c.skill != null) s = `the hero ${c.is === false ? 'does not know' : 'knows'} ${bare(c.skill, 'skill:')}`;
  else if (c.ability != null) s = `the hero ${c.has === false ? 'does not have' : 'has'} the ability ${c.ability}`;
  else if (c.day != null) s = 'it is day ' + q(c.day);
  else if (c.daysLeft != null) s = `there are ${q(c.daysLeft)} days left or fewer`;
  else if (c.calendar != null) s = 'the calendar matches ' + q(c.calendar);
  else if (c.time != null) s = `it is ${c.time}`;
  else if (c.chance != null) s = `a ${c.chance}% chance`;
  else if (c.rule != null) s = `the rule ${c.rule} has fired`;
  else s = 'something';
  return c.not ? 'not (' + s + ')' : s;
}
// "When the hero collects all of Bridge coins, make Bridge appear." (+ conditions / otherwise)
export function describeRule(r = {}) {
  const w = r.when || {};
  let s = describeTrigger(w);
  const ifs = Array.isArray(r.if) ? r.if : [];
  if (ifs.length) s += ', and ' + ifs.map(describeCondition).join(r.any || r.ifMode === 'any' ? ' or ' : ' and ');
  const th = (Array.isArray(r.then) ? r.then : []).map(describeAction);
  s += ', ' + (th.length ? th.join(', then ') : 'do nothing');
  const el = (Array.isArray(r.else) ? r.else : []).map(describeAction);
  if (el.length) s += '. Otherwise ' + el.join(', then ');
  return s + '.';
}
// Title auto-written from the sentence ("Bridge appears").
export function autoTitle(r = {}) {
  const a = (Array.isArray(r.then) ? r.then : [])[0]; if (!a) return describeTrigger(r.when || {}).replace(/^When /, '');
  const t = a.group ?? a.target;
  if (t && (a.do === 'appear' || a.do === 'vanish')) return `${grp(t)} ${a.do === 'appear' ? 'appears' : 'vanishes'}`;
  if (t && (a.do === 'open' || a.do === 'close')) return `${grp(t)} ${a.do}s`;
  const d = describeAction(a); return d.charAt(0).toUpperCase() + d.slice(1);
}
