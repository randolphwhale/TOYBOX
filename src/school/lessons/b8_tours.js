// W5a-SCHOOL Maker's Trail, track B8 Take It Apart: guided tours of six built-in levels, one per genre. A tour copies one level of a
// built-in game into the scratch slot (the game itself is read-only and never touched), then walks the maker from maker note to maker
// note (level.ext.editor.notes, W5a-INFRA I10), asks for one change of their own, and plays it.
// The steps come from the level's notes, so lesson.load() runs first (startLesson awaits it): it fills lesson._level and lesson.steps.
import { panelOpen, ofType, patch, select } from '../util.js';
import { LIB } from '../lib.js';
import { playStep, backStep } from './b1_basics.js';

const MAX_NOTES = 4;
const notesOf = (lvl) => (Array.isArray(lvl?.ext?.editor?.notes) ? lvl.ext.editor.notes.filter((n) => Array.isArray(n?.at) && n.text) : []);
const camAt = (ed) => { const t = ed.cam?.goalTarget || ed.cam?.target; return t ? [t.x, t.y, t.z] : null; };
const dist = (a, b) => (a && b ? Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) : Infinity);
const sig = (ed) => JSON.stringify(ed.store.parts.map((p) => [p.type, p.pos, p.yaw, p.rot, p.scale, p.props]));
// the level a tour opens: the first level of the first world that carries notes (most notes wins), else the first level
const levelOf = (game, id) => { try { return LIB.gameProject.getLevel(game, id); } catch (e) { return null; } }; // game levels are stored minified
function pickLevel(game, prefer) {
  const ids = (game.worlds || []).flatMap((w) => [...w.levels, w.hub].filter(Boolean));
  if (prefer && game.levels[prefer]) return prefer;
  let best = ids[0] || Object.keys(game.levels)[0], n = -1;
  for (const id of ids.slice(0, 6)) { const k = notesOf(levelOf(game, id)).length; if (k > n) { n = k; best = id; } }
  return best;
}
function noteStep(note, i, total) {
  const head = note.title ? `**${note.title}**: ` : '';
  return {
    say: `Note ${i + 1} of ${total}. In the Notes panel, press *Fly to it* on ${note.title ? '“' + note.title + '”' : 'the next note'}.`, sub: head + note.text,
    enter: (ed, s) => { s.L.flight = ed.cam?.flightId || 0; },
    done: (ed, s) => (ed.cam?.flightId || 0) > s.L.flight && dist(camAt(ed), note.at) < 0.1,
    demo: async (ed) => { const T = ed.cam?.goalTarget?.constructor; if (T) ed.cam.flyTo(new T(...note.at), 3); else ed.cam.flyTo({ x: note.at[0], y: note.at[1], z: note.at[2] }, 3); await new Promise((r) => setTimeout(r, 950)); },
  };
}
function tour(id, gameId, genre, title, change, prefer) {
  const L = {
    id, track: 'B8', title, minutes: 4, blurb: `A ${genre} level, taken apart`, keywords: `tour notes built-in ${genre} how is it made ${gameId}`, game: gameId,
    start: () => ({ version: 1, name: title, settings: { sky: 'day', killY: -30, timeLimit: 0 }, parts: [] }),
    finish: { say: 'Every built-in level is made from the same parts you have. Open any of them from Games ▸ Edit a copy and read its notes.' },
    steps: [],
    async load() {
      const G = await import('../../games/index.js');
      const game = await G.loadBuiltinGame(gameId);
      const lid = pickLevel(game, prefer); const lvl = structuredClone(levelOf(game, lid));
      const notes = notesOf(lvl).slice(0, MAX_NOTES);
      if (!notes.length) throw new Error(`${G.builtinEntry(gameId)?.title || 'That game'} has no maker notes yet: this tour opens when it does`);
      lvl.name = (lvl.name || title) + ' (tour copy)';
      L._level = lvl;
      L.steps = [
        { say: `This is **${lvl.name.replace(/ \(tour copy\)$/, '') || title}** from *${game.title}*, copied for you. Open the **Notes** panel (*Panels ▸ Notes*) to see how it is built.`, sub: 'Yellow pins in the view are the same notes.',
          done: (ed) => panelOpen(ed, 'notes'), demo: async (ed) => { ed.ui.openPanel('notes'); } },
        ...notes.map((n, i) => noteStep(n, i, notes.length)),
        { say: `Now make it yours: ${change}`, sub: 'Anything counts: move, add, delete or change a setting. It is your copy.',
          enter: (ed, s) => { s.L.sig = sig(ed); }, done: (ed, s) => s.L.sig != null && sig(ed) !== s.L.sig,
          demo: async (ed) => { const p = ofType(ed, (q) => !['start', 'ground_slab', 'terrain_block'].includes(q.type) && Array.isArray(q.pos))[0]; if (!p) return; select(ed, p); patch(ed, p, (q) => ({ pos: [q.pos[0], q.pos[1] + 1, q.pos[2]] }), 'Move'); } },
        playStep('Play your version and see what your change did.'),
        backStep(),
      ];
    },
  };
  return L;
}

export default [
  tour('b8-tour-platformer', 'tb-unboxing', 'platformer', 'Tour: a Platformer Level', 'move one platform or coin somewhere new.'),
  tour('b8-tour-racing', 'tb-grandprix', 'racing', 'Tour: a Race Track', 'change one piece of the track or add an item box.'),
  tour('b8-tour-rpg', 'tb-palbound', 'pet adventure', 'Tour: a Pet Adventure Route', 'change what a trainer says or move the encounter grass.'),
  tour('b8-tour-adventure', 'tb-underclock', 'adventure', 'Tour: an Adventure Room', 'move a gate or change what it needs.'),
  tour('b8-tour-challenge', 'tb-gauntlet', 'challenge', 'Tour: a Challenge Course', 'change a medal time or move a hazard.'),
  tour('b8-tour-cosy', 'tb-buttonwood', 'cosy', 'Tour: a Cosy Village Corner', 'rename a villager or move the fishing spot.'),
];
