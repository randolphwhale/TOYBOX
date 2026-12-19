import { scheduleIssues } from '../../../systems/calendar.js';
// W3-08 RPG layer: the quest model (cards_home_rpg 4.6). 17 step types, 8 one-click templates, normalisation and plain-English
// sentences for the editor's sentence cards and the quest log. The runtime lives in ../engine.js (quest section).
// quest = { id, name, giver?, summary, steps:[step], rewards:{xp, sparks, items:[{id,n}], gear?, table?, skill?, flag?}, repeat?, tracked? }
// step  = { type, ...fields, hint?, optional? }   steps run in order; a Choice step jumps with goto (index or step id).
// Stored in level.ext.rpg.quests (one level) or GameProject story.quests (whole game; the engine reads both).
export const STEP_TYPES = [
  { type: 'talk', label: 'Talk', icon: 'chat', fields: [['who', 'Who (name or quest tag)', 'text', '']], say: (s) => `Talk to ${b(s.who || 'someone')}` },
  { type: 'visit', label: 'Timed visit', icon: 'clock', fields: [['where','Place or marker','text',''],['during','Calendar condition','text','dusk'],['radius','Within (m)','number',4]],
    say: s=> 'Visit ' + b(s.where || 'the marked place') + ' during ' + b(s.during || 'any time') },
  { type: 'donate', label: 'Donate', icon:'gift', fields:[['what','Museum item ID (blank for any)','text',''],['n','Different donations','number',1]],
    say: s=> 'Donate ' + b(s.what || (s.n || 1) + ' different finds') + ' to the museum' },
  { type: 'decorate', label: 'Furnish', icon:'hammer', fields:[['what','Furniture ID (blank for any)','text',''],['n','Pieces in one room or plot','number',3]],
    say: s=> 'Display ' + b((s.n || 1) + ' ' + (s.what || 'furnishings')) + ' in one room or plot' },
  { type: 'goto', label: 'Go to', icon: 'flag', fields: [['where', 'Place (part name, group or map marker)', 'text', ''], ['radius', 'Within (m)', 'number', 4], ['time', 'Time limit (s, 0 = none)', 'number', 0]],
    say: (s) => `Go to ${b(s.where || 'the marked place')}${+s.time > 0 ? ` within ${s.time} s` : ''}` },
  { type: 'collect', label: 'Collect', icon: 'bag', fields: [['item', 'Item (id, or coin / star / key)', 'item', 'coin'], ['n', 'How many', 'number', 5]], say: (s) => `Collect ${b((s.n || 1) + ' ' + itemName(s.item, s.n))}` },
  { type: 'defeat', label: 'Defeat', icon: 'sword', fields: [['enemy', 'Enemy (type, group or tag; blank = any)', 'text', ''], ['n', 'How many', 'number', 3], ['with', 'Using (blank = anything)', 'select', '', [['', 'Anything'], ['melee', 'Melee'], ['ranged', 'Ranged'], ['spell', 'Spells'], ['move', 'Stomps and moves']]]],
    say: (s) => `Defeat ${b((s.n || 1) + ' ' + (s.enemy ? prettify(s.enemy) : 'foes'))}${s.with ? ' with ' + s.with : ''}` },
  { type: 'bring', label: 'Bring', icon: 'gift', fields: [['item', 'Item', 'item', 'honeycomb'], ['n', 'How many', 'number', 1], ['who', 'To (name or quest tag)', 'text', ''], ['keep', 'They keep it', 'bool', true]],
    say: (s) => `Bring ${b((s.n || 1) + ' ' + itemName(s.item, s.n))} to ${b(s.who || 'the quest giver')}` },
  { type: 'escort', label: 'Escort', icon: 'people', fields: [['who', 'Who (name or quest tag)', 'text', ''], ['where', 'To (part name, group or marker)', 'text', ''], ['radius', 'Within (m)', 'number', 3]],
    say: (s) => `Lead ${b(s.who || 'them')} to ${b(s.where || 'safety')}` },
  { type: 'useAt', label: 'Use at', icon: 'hand', fields: [['item', 'Item (blank = just interact)', 'item', ''], ['where', 'At (map marker or part name)', 'text', ''], ['verb', 'Verb shown', 'text', 'Use']],
    say: (s) => `${s.verb || 'Use'} ${s.item ? b(itemName(s.item, 1)) + ' ' : ''}at ${b(s.where || 'the marked spot')}` },
  { type: 'make', label: 'Make', icon: 'hammer', fields: [['item', 'What (craft id or tag; blank = anything)', 'text', ''], ['n', 'How many', 'number', 1]], say: (s) => `Make ${b((s.n || 1) + ' ' + (s.item ? prettify(s.item) : 'things'))} at a workbench` },
  { type: 'catch', label: 'Catch', icon: 'net', fields: [['what', 'What (creature or catch tag; blank = any)', 'text', ''], ['n', 'How many', 'number', 1]], say: (s) => `Catch ${b((s.n || 1) + ' ' + (s.what ? prettify(s.what) : 'creatures'))}` },
  { type: 'win', label: 'Win', icon: 'trophy', fields: [['contest', 'Contest', 'select', 'any', [['any', 'Any contest'], ['race', 'A race'], ['battle', 'A pet battle'], ['duel', 'A card duel'], ['match', 'A sports match'], ['party', 'A party game']]], ['n', 'How many', 'number', 1]],
    say: (s) => `Win ${b(s.n > 1 ? s.n + ' ' : '') + b(s.contest && s.contest !== 'any' ? s.contest + (s.n > 1 ? 's' : '') : 'a contest')}` },
  { type: 'photo', label: 'Photo', icon: 'camera', fields: [['subject', 'Subject (tag or type)', 'text', ''], ['n', 'How many', 'number', 1]], say: (s) => `Photograph ${b(s.subject ? prettify(s.subject) : 'something')}${s.n > 1 ? ' x' + s.n : ''}` },
  { type: 'survive', label: 'Survive', icon: 'clock', fields: [['time', 'Seconds', 'number', 30]], say: (s) => `Survive for ${b((s.time || 30) + ' s')} without falling` },
  { type: 'choice', label: 'Choice', icon: 'fork', fields: [['prompt', 'Question', 'text', 'What will you do?'], ['options', 'Options', 'options', [{ label: 'Help them', goto: '' }, { label: 'Walk away', goto: '' }]]],
    say: (s) => `Choose: ${(s.options || []).map((o) => b(o.label)).join(' or ') || '...'}` },
  { type: 'waitFor', label: 'Wait for', icon: 'hourglass', fields: [['cond', 'Condition', 'select', 'level', [['level', 'Hero level at least'], ['flag', 'Game flag is on'], ['var', 'Variable at least'], ['time', 'Time of day is'], ['quest', 'Another quest is done'], ['party', 'Companions at least']]], ['value', 'Value', 'text', '3'], ['name', 'Name (flag / variable / quest)', 'text', '']],
    say: (s) => ({ level: `Reach hero level ${b(s.value || 1)}`, flag: `Wait until ${b(s.name || 'a flag')} is on`, var: `Raise ${b(s.name || 'a variable')} to ${b(s.value || 1)}`, time: `Wait until it is ${b(s.value || 'night')}`, quest: `Finish the quest ${b(s.name || '...')}`, party: `Have ${b(s.value || 1)} companions` }[s.cond || 'level']) },
];
export const STEP = Object.fromEntries(STEP_TYPES.map((t) => [t.type, t]));
export const STEP_TYPE_IDS = STEP_TYPES.map((t) => t.type);
const b = (t) => `**${t}**`;
export const prettify = (s) => String(s || '').replace(/^(npc|enemy|cw|rpg)_/, '').replace(/_/g, ' ');
let nameOf = (id) => prettify(id);
export function setItemNamer(fn) { nameOf = fn; }
function itemName(id, n) { const nm = id === 'coin' ? 'coin' : id === 'star' ? 'star' : id === 'key' ? 'key' : nameOf(id); return (n || 1) > 1 && !/s$/.test(nm) ? nm + 's' : nm; }
export function stepSentence(s, plain = false) { const t = STEP[s?.type]; let txt = t ? t.say(s) : 'Unknown step'; if (plain) txt = txt.replace(/\*\*/g, ''); return txt; }
export function stepDefaults(type) { const t = STEP[type]; const o = { type }; for (const [k, , , d] of t?.fields || []) o[k] = structuredClone(d); return o; }

let qn = 0;
export function normalizeQuest(q, i = 0) {
  if (!q || typeof q !== 'object') return null;
  const steps = (Array.isArray(q.steps) ? q.steps : []).filter((s) => s && STEP[s.type]).map((s, k) => ({ ...stepDefaults(s.type), ...s, id: s.id || 's' + (k + 1) }));
  const r = q.rewards && typeof q.rewards === 'object' ? q.rewards : {};
  return {
    id: String(q.id || 'quest' + (i + 1) + '_' + (++qn)), name: String(q.name || 'Untitled quest'), giver: String(q.giver || ''), summary: String(q.summary || ''),
    steps, rewards: { xp: Math.max(0, +r.xp || 0), sparks: Math.max(0, +r.sparks || 0), items: Array.isArray(r.items) ? r.items.filter((x) => x && x.id) : [], table: r.table || '', gear: r.gear || '', skill: Math.max(0, +r.skill || 0), stat: Math.max(0, +r.stat || 0), flag: r.flag || '', channel: r.channel || '' },
    available: String(q.available || '').trim(), repeat: !!q.repeat, tracked: q.tracked !== false, requires: q.requires || '', autoStart: !!q.autoStart, thanks: String(q.thanks || ''), busy: String(q.busy || ''), offer: String(q.offer || ''),
  };
}
// quest problems for the editor ("tags that match nothing", unreachable steps)
export function lintQuest(q, level) {
  const out = []; if (!q) return out;
  if (!q.steps.length) out.push('This quest has no steps yet.');
  out.push(...scheduleIssues(q.available, level));
  const names = new Set(); for (const p of level?.parts || []) { const P = p.props || {}; for (const v of [P.name, P.tag, P.label, P.$group, ...(P.$tags || [])].flat()) if (v) names.add(String(v).toLowerCase()); names.add(String(p.type).toLowerCase()); }
  q.steps.forEach((s, i) => {
    if (s.type === 'visit') {
      if (!s.where) out.push('Choose a destination for the timed visit.');
      out.push(...scheduleIssues(s.during,level));
    }
    if (s.type === 'donate' && !level?.parts?.some(p=>p.type==='home_museum')) out.push('This step requires a museum desk here or in another level.');
    if (s.type === 'decorate' && !level?.parts?.some(p=>/^home_(room|plot|house_)/.test(p.type))) out.push('Place a room or plot for this furnishing objective.');
    for (const k of ['who', 'where']) if (k in s && s[k] && !names.has(String(s[k]).toLowerCase())) out.push(`Step ${i + 1}: nothing in this level is called "${s[k]}".`);
    if ((s.type === 'talk' || s.type === 'bring' || s.type === 'escort') && !s.who && !q.giver) out.push(`Step ${i + 1}: say who.`);
    if (s.type === 'choice') for (const o of s.options || []) if (o.goto !== '' && o.goto != null && !q.steps.some((x, j) => x.id === o.goto || String(j + 1) === String(o.goto))) out.push(`Step ${i + 1}: "${o.label}" jumps to a step that does not exist.`);
  });
  return out;
}

// one-click templates (cards_home_rpg 4.6): each returns a quest the maker then edits
export const QUEST_TEMPLATES = [
  { id: 'fetch', label: 'Fetch errand', make: (g = 'Baker') => ({ name: 'A Sticky Errand', giver: g, summary: `${g} needs honeycomb for the festival cakes.`, offer: 'The bees in the east grove make the best honeycomb. Bring me three?',
    steps: [{ type: 'collect', item: 'honeycomb', n: 3 }, { type: 'bring', item: 'honeycomb', n: 3, who: g }], rewards: { xp: 60, sparks: 20, items: [{ id: 'honey_toast', n: 2 }] } }) },
  { id: 'hunt', label: 'Monster hunt', make: (g = 'Captain') => ({ name: 'Clear the Road', giver: g, summary: 'Wild critters keep ambushing travellers on the road.', offer: 'Thin them out, would you? Five should teach the rest some manners.',
    steps: [{ type: 'defeat', enemy: '', n: 5 }, { type: 'talk', who: g }], rewards: { xp: 90, sparks: 30, table: 'treasure_s' } }) },
  { id: 'delivery', label: 'Delivery run', make: (g = 'Postie') => ({ name: 'Special Delivery', giver: g, summary: 'A sealed letter must reach the far tower.', offer: 'My knees say no to stairs. Take this letter up for me?',
    steps: [{ type: 'talk', who: g }, { type: 'goto', where: 'tower', radius: 5 }, { type: 'bring', item: 'sealed_letter', n: 1, who: 'Keeper' }], rewards: { xp: 70, sparks: 25 } }) },
  { id: 'mystery', label: 'Mystery', make: (g = 'Inspector') => ({ name: 'The Missing Bell Clapper', giver: g, summary: 'The village bell has gone quiet. Someone took the clapper.', offer: 'Ask around. Somebody saw something.',
    steps: [{ type: 'talk', who: 'Farmer' }, { type: 'talk', who: 'Smith' }, { type: 'choice', prompt: 'Who took it?', options: [{ label: 'Accuse the crows', goto: 's4' }, { label: 'Accuse the smith', goto: 's5' }] },
      { type: 'visit', label: 'Timed visit', icon: 'clock', fields: [['where','Place or marker','text',''],['during','Calendar condition','text','dusk'],['radius','Within (m)','number',4]],
    say: s=> 'Visit ' + b(s.where || 'the marked place') + ' during ' + b(s.during || 'any time') },
  { type: 'donate', label: 'Donate', icon:'gift', fields:[['what','Museum item ID (blank for any)','text',''],['n','Different donations','number',1]],
    say: s=> 'Donate ' + b(s.what || (s.n || 1) + ' different finds') + ' to the museum' },
  { type: 'decorate', label: 'Furnish', icon:'hammer', fields:[['what','Furniture ID (blank for any)','text',''],['n','Pieces in one room or plot','number',3]],
    say: s=> 'Display ' + b((s.n || 1) + ' ' + (s.what || 'furnishings')) + ' in one room or plot' },
  { type: 'goto', where: 'crow_nest', radius: 4, id: 's4' }, { type: 'talk', who: g, id: 's5' }], rewards: { xp: 120, sparks: 30 } }) },
  { id: 'tournament', label: 'Tournament', make: (g = 'Herald') => ({ name: 'The Toybox Cup', giver: g, summary: 'Three rounds, one cup.', offer: 'Sign up! Win three contests to lift the cup.',
    steps: [{ type: 'win', contest: 'any', n: 1 }, { type: 'win', contest: 'any', n: 1 }, { type: 'win', contest: 'any', n: 1 }, { type: 'talk', who: g }], rewards: { xp: 200, sparks: 60, table: 'treasure_m' } }) },
  { id: 'collector', label: 'Collector', make: (g = 'Naturalist') => ({ name: 'Field Notes', giver: g, summary: 'Catalogue the local critters.', offer: 'Catch three creatures for my notes. Gently!',
    steps: [{ type: 'catch', what: '', n: 3 }, { type: 'talk', who: g }], rewards: { xp: 80, sparks: 25, items: [{ id: 'growth_gummy', n: 1 }] } }) },
  { id: 'rescue', label: 'Rescue', make: (g = 'Mother') => ({ name: 'Lost in the Woods', giver: g, summary: 'A child wandered off into the woods.', offer: 'Please, find my little one and bring them home!',
    steps: [{ type: 'goto', where: 'Lost Kid', radius: 4 }, { type: 'escort', who: 'Lost Kid', where: g, radius: 3 }], rewards: { xp: 100, sparks: 30, items: [{ id: 'bond_biscuit', n: 1 }] } }) },
  { id: 'build', label: 'Build project', make: (g = 'Builder') => ({ name: 'Mend the Bridge', giver: g, summary: 'The rope bridge needs planks.', offer: 'Craft two planks at a workbench and I will do the rest.',
    steps: [{ type: 'make', item: '', n: 2 }, { type: 'useAt', item: '', where: 'bridge', verb: 'Lay planks' }, { type: 'talk', who: g }], rewards: { xp: 90, sparks: 30 } }) },
];
