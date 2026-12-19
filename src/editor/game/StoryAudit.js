// No simulated save or RNG. Only report contradictions we can prove from the
// declarations. Event, calendar and player-dependent checks remain playtests.
import { allLevelIds, getLevel } from '../../game/GameProject.js';
import { currentRoom, rooms } from '../../game/Areas.js';
import { validKey, storyContradictions } from '../../game/Threads.js';
import { questRows } from '../../game/QuestIndex.js';

// Work only on the draft. A file with a damaged reply should still open in
// Story paths, and cancelling must leave all imported data untouched.
export function storyDraft(source) {
  const book = structuredClone(source || { scenes: [] }), repairs = [];
  const record = x => x && typeof x === 'object' && !Array.isArray(x);
  if (!Array.isArray(book.scenes)) {
    repairs.push('The scene list was unreadable. Start a new list or cancel.');
    book.scenes = [];
  }
  const owners = new Map(), reserved = new Set();
  for (const row of book.scenes) {
    if (!validKey(row?.id) || !row.id.trim()) continue;
    reserved.add(row.id);
    // Runtime also keeps the first usable occurrence of an ID.
    if (!owners.has(row.id) && Array.isArray(row.answers)) owners.set(row.id, row);
  }
  let n = 0;
  book.scenes = book.scenes.map((row,i) => {
    const s = record(row) ? row : {};
    const label = 'Scene ' + (i+1);
    if (!validKey(s.id) || !s.id.trim() || (owners.has(s.id) && owners.get(s.id) !== s)) {
      do { s.id = 'recovered.' + (++n); } while (reserved.has(s.id));
      reserved.add(s.id);
      repairs.push(label + ' needs a separate ID. Check links to ' + s.id + '.');
    }
    owners.set(s.id, s);
    for (const key of ['title','text']) if (typeof s[key] !== 'string') {
      s[key] = key === 'title' ? label : '';
      repairs.push(label + ' needs a ' + (key === 'title' ? 'title' : 'line of dialogue') + '.');
    }
    if (!Array.isArray(s.answers) || !s.answers.length) {
      s.answers = [{label:''}];
      repairs.push(label + ' needs a reply.');
    }
    s.answers = s.answers.map((item,j) => {
      const a = record(item) ? item : {};
      if (typeof a.label !== 'string') {
        a.label = typeof item === 'string' ? item : '';
        repairs.push(label + ' needs a label for reply ' + (j+1) + '.');
      }
      return a;
    });
    return s;
  });
  return { book, repairs };
}

export function storyCatalog(game) {
  const levels = [], quests = new Map(), members = new Map();
  function addQuestDefs(source, where) {
    for (const q of questRows(source)) {
      if (!quests.has(q.id)) quests.set(q.id, []);
      quests.get(q.id).push({ q, where });
    }
  }
  addQuestDefs(game.story?.quests, 'Campaign');
  for (const id of allLevelIds(game)) {
    const level = getLevel(game, id);
    if (!level) continue;
    levels.push([id, level.name || id]);
    const areas = rooms(level);
    for (const area of areas.length ? areas : [null]) {
      const room = !area || area.id === currentRoom(level) ? level : area.level;
      const where = (level.name || id) + (area ? ' · ' + area.label : '');
      addQuestDefs(room?.ext?.rpg?.quests, where);
      for (const p of room?.parts || []) {
        if (p.type !== 'rpg_companion_recruit') continue;
        const x = p.props || {}, key = String(x.key || '').trim() || p.$pid || p.id;
        const name = x.name || x.archetype || 'retired_knight';
        if (!members.has(key)) members.set(key, []);
        members.get(key).push({ name, arch: x.archetype || 'retired_knight', where });
      }
    }
  }
  return { levels, quests, members, slots: game.saveSlots, gameRpg: !!game.systems?.rpg };
}

// Keep one route per scene for display. Explore alternate routes if (and only
// if) their locks differ. Cap the queue before appending, even with wide graphs.
// After an ending a player can still read conversations but no second ending.
export function traceStory(list, blocked, starts, firstJourney = false) {
  const ids = new Map(list.map(s => [s.id,s])), queue = [], states = new Set(), paths = new Map();
  const later = c => firstJourney && (c.plus || c.memory);
  let partial = false;
  function visit(scene, parent) {
    if (!scene || later(scene) || (parent?.ended && scene.ending)) return;
    const locks = parent?.locks || new Map(), group = scene.exclusive;
    if (group && locks.has(group) && locks.get(group) !== scene.id) return;
    const after = group && !locks.has(group) ? new Map(locks).set(group, scene.id) : locks;
    const ended = !!(parent?.ended || scene.ending);
    const key = JSON.stringify([scene.id, [...after].sort(), ended]);
    if (states.has(key)) return;
    if (states.size >= 4096) { partial = true; return; }
    states.add(key);
    const node = {scene,parent,locks:after,ended};
    if (!paths.has(scene)) paths.set(scene,node);
    queue.push(node);
  }
  for (const s of starts) visit(s);
  for (const node of queue) {
    if (partial) break;
    for (const a of node.scene.answers) if (!blocked.has(a) && !later(a)) visit(ids.get(a.next),node);
  }
  const routeTo = s => {
    const out = [];
    for (let n = paths.get(s); n; n = n.parent) out.push(n.scene);
    return out.reverse();
  };
  return { reachable:new Set(paths.keys()), routeTo, partial };
}

export function storyAudit(book, catalog) {
  const list = book.scenes, ids = new Map(), issues = [], blocked = new Set(), revisit = new Set();
  const issue = (s, message, a = null, error = false) => {
    const label = a ? ' · Reply ' + (s.answers.indexOf(a) + 1) : '';
    issues.push({ scene:s, answer:a, error, message:(s?.title || 'Story') + label + ' · ' + message });
    if (a && error) blocked.add(a);
  };
  for (const s of list) {
    if (ids.has(s.id) || !validKey(s.id)) issue(s, 'Use a unique scene ID.', null, true);
    ids.set(s.id, s);
    if (s.ending && s.repeat) issue(s, 'Endings cannot repeat.', null, true);
    if (s.place && catalog && !catalog.levels.some(([id]) => id === s.place)) issue(s, 'Choose an existing level.', null, true);
  }
  for (const s of list) {
    for (const c of [s, ...s.answers]) {
      const a = c === s ? null : c;
      if (c.memory && !ids.get(c.memory)?.ending) issue(s, 'Choose an existing ending memory.', a, true);
      if ((c.plus || c.memory) && (!book.plus || catalog?.slots < 2))
        issue(s, 'This needs New Game Plus and at least two save slots.', a);
      if (c.next && !ids.has(c.next)) issue(s, 'Replace the missing scene link.', a, true);
      if (c.next && s.exclusive && ids.get(c.next)?.exclusive === s.exclusive && c.next !== s.id)
        issue(s, 'This link points into the same exclusive group. Following it would lock its destination.', a, true);
      if (a) {
        const conflicts = storyContradictions(s, a, catalog);
        if (conflicts.length && s.repeat && !storyContradictions(s, {...a,join:null,advance:null,friend:null}, catalog).length) {
          revisit.add(a);
          issue(s, 'Only possible on a revisit, when one-time effects are skipped. ' + conflicts[0], a);
        } else for (const message of conflicts) issue(s, message, a, true);
      }
      if (!catalog) continue;
      for (const key of new Set([c.quest,c.join,c.advance].filter(Boolean))) {
        const matches = catalog.quests.get(key);
        if (!matches) issue(s, 'No RPG quest has ID “' + key + '”. Check the quest ID in RPG.', a);
        else {
          if (matches.length > 1) issue(s, '“' + key + '” has several definitions. Check the active level and area.', a);
          if (key === c.advance && c.goto && c.goto !== '$end' && !matches.some(({q}) =>
            Array.isArray(q.steps) && q.steps.some((x,i) => (x?.id || 's' + (i+1)) === c.goto || String(i+1) === c.goto)))
            issue(s, 'Cannot find step “' + c.goto + '” in ' + key + '.', a);
        }
      }
      for (const key of new Set([c.person,c.friend,c.left,c.right].filter(Boolean))) {
        const rows = catalog.members.get(key);
        if (rows) {
          if (rows.length > 1) issue(s, 'Several recruits share key “' + key + '”. They count as one companion.', a);
          continue;
        }
        const names = [...catalog.members.values()].filter(entries => entries.some(x => x.name === key || x.arch === key));
        if (!names.length) issue(s, 'No placed recruit matches “' + key + '”. Check a default name or a recruit spawned by an event.', a);
        if (names.length > 1) issue(s, 'Several recruits match “' + key + '”. Use a companion key to distinguish them.', a);
      }
    }
    if (s.answers.every(a => blocked.has(a) || revisit.has(a))) {
      issue(s, 'No reply can be offered on the first visit.', null, true);
      for (const a of s.answers) blocked.add(a);
    }
  }
  const starts = list.filter(s => s.start);
  const {reachable,partial} = traceStory(list,blocked,starts);
  if (partial) issue(null, 'Large branch graph. The path check stopped early. Test all remaining branches in play.');
  else for (const s of list) if (!reachable.has(s)) issue(s, 'No usable path from an entry point. Check links and exclusive groups.', null, true);
  if (book.plus && !partial) {
    const first = traceStory(list,blocked,starts,true);
    if (!first.partial && !list.some(s => s.ending && first.reachable.has(s) &&
        s.answers.some(a => !blocked.has(a) && !a.plus && !a.memory))) {
      issue(null, 'New Game Plus needs an ending reachable without a previous journey.');
    }
  }
  return { issues, reachable, blocked, partial };
}
