import {engine,makeWorld} from './lib.mjs';
import {trials} from '../../src/parts/orbitTrials.js';
import assert from 'node:assert/strict';
const {registry}=await engine();await registry.ensureAll();
const {gameStarters}=await import('../../src/editor/game/templates.js');
const {getLevel,validateGame}=await import('../../src/game/GameProject.js');
const t=gameStarters().find(t=>t.id==='view_orbit_trials');
assert(t);
const g=validateGame(JSON.parse(JSON.stringify(t.build()))).game;
export const courses=g.worlds[0].levels.map(id=>getLevel(g,id));
assert.equal(courses.length,trials.length);
for(const [i,l] of courses.entries()){
 assert(l.parts.some(p=>p.type===trials[i][0]));
 assert.equal(l.ext.view.preset,'first');
 console.log(l.name,l.parts.length,g.levels['arena'+i].blurb);
}
const w=await makeWorld(courses[1]),e=w.entities.find(e=>e.part.type==='dune_dune_leviathan');
const run=n=>{while(n-->0)w.update(1/60)};
run(10);
for(const ch of ['A','A','B','C'])w.signals.pulse(ch);
run(3);console.log(e.stage,e.strandT,e.drained);
assert.equal(e.drained.size,3);assert.equal(e.stage,1);
run(380);assert(e.strandT<=0);
run(240);assert(e.strandT>0);assert.equal(e.hp,3);assert.equal(e.stage,1);
console.log('Missed opening restored, no damage or skipped drain');w.dispose();
