// Integration test: real worlds and controls. Simulated results exercise
// medal storage and the gate independently from the genre-specific bot tests.
import assert from 'node:assert/strict';
import { openGame } from './lib_game.mjs';
import { heavySlot } from './lib.mjs';
heavySlot('g8_shelf');
const G=await openGame('tb-arcade',{fresh:true});
try {
  G.frames(10);
  const parts=G.world().level.parts;
  const doors=parts.filter(p=>p.type==='progress_door');
  assert.equal(doors.length,24);
  assert.equal(new Set(doors.map(p=>p.props.target)).size,24);
  const cabs=G.world().entities.filter(e=>e.machine?.hiscore&&!e.desk);
  assert.equal(cabs.length,8);
  for(const c of cabs) {
    const m=c.machine;
    m.start();
    for(let j=0;j<60*45&&m.mode==='play';j++) m.update(1/60,{demo:true,x:0,y:0});
    if(m.mode==='play') m._over();
    assert.equal(G.save.data.arcadeBest?.[m.game.id]||0,m.hiscore());
    process.stdout.write(m.game.id+' '+m.hiscore()+'\n');
    if(['kite_mail','parcel_pop'].includes(m.game.id)) assert.ok(m.hiscore()>=m.target);
  }
  assert.equal(G.runner.isUnlocked('final'),false);
  let noteLaunches=0;
  G.app.editCurrentLevel=({showNotes})=>{if(showNotes) noteLaunches++;};
  for(const door of doors){
    const id=door.props.target;
    assert.ok(G.runner.travelTo('game:'+id),id);
    G.frames(30);
    assert.ok(G.hero()&&!G.hero().dead,id);
    const e=G.game.levels[id];
    assert.ok(e.blurb&&e.medals.bronze>e.medals.silver&&e.medals.silver>e.medals.gold,id);
    G.clear({time:e.medals.silver});
    assert.equal(G.save.data.medals[id],'Silver',id);
    assert.ok(G.runner.lastClear.buttons.includes('make'),id);
    G.runner._afterClear('make',id);
    const ed=G.world().level.ext.editor;
    assert.ok(ed.starter===id && ed.notes[1].text.length>30);
    assert.notDeepEqual(ed.notes[1].at,ed.notes[0].at,id+' has a distinct maker note');
  }
  assert.equal(noteLaunches,24);
  assert.ok(G.save.data.finished);
} finally {
  const errors=G.close();if(errors.length) console.error(errors.slice(0,4));assert.equal(errors.length,0);
}
console.log('PASS all 24 destinations, 8 cabinet machines, save, medal and gate checks');
