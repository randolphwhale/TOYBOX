// W5a-SCHOOL: Hero Camp, the built-in game tb-school (V3_WAVE5 3.1 Wing A). A camp yard hub with a Level Door per lesson and eleven
// play lessons (levels.js). Plain data from the builder library: nothing here runs during play.
import { hub, BUILD, LESSONS, MEDALS } from './levels.js';

export const meta = { id: 'tb-school', title: 'Hero Camp' };

export function buildGame({ makeGame }) {
  const levels = { hub: hub() };
  for (const [id] of LESSONS) levels[id] = BUILD[id]();
  const ids = LESSONS.map(([id]) => id);
  const game = makeGame({
    id: 'tb-school', title: 'Hero Camp', author: 'Toybox', rev: 1,
    levels,
    worlds: [{ id: 'camp', name: 'Hero Camp', hub: 'hub', levels: ids, select: 'hub', chain: true, color: 0x52c76a }],
    titleScreen: { bg: 'hub', logo: 'Hero Camp', sub: 'Learn every move, then make your own', style: 'chunky', color: 0x52c76a, color2: 0xffc61a, particles: 'leaves' },
    credits: { sections: [{ title: 'Camp counsellors', names: ['The Toybox makers'] }, { title: 'Built with', names: ['The same editor you have'] }] },
    systems: { mode: true },
    saveSlots: 3,
  });
  for (const [id, m] of Object.entries(MEDALS)) if (game.levels[id]) game.levels[id].medals = m;
  return game;
}
