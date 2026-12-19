// Play through the actual court controllers and the match physics. Teleport
// between tables only. Neither the score nor the signal channels are injected.
import assert from 'node:assert/strict';
import { openGame } from './lib_game.mjs';
import { heavySlot } from './lib.mjs';
import { PingPongBot } from '../../src/minigames/pingpong/bot.js';
heavySlot('g8_ladder');
for(const mode of ['keys','mouse']) {
  const G=await openGame('tb-arcade',{fresh:true});
  try {
    G.travel('pong');
    G.frames(15);
    const w=G.world(), hub=w.ctx.volley;
    assert.equal(hub.nets.length,3);
    const goal=w.entities.find(e=>e.part.type==='goal_star');
    let seconds=0;
    for(const [i,n] of hub.nets.entries()) {
      const c=n.court;
      assert.equal(c.miniOn,true);
      assert.equal(c.winChannel,'ABC'[i]);
      assert.equal(c.target,[3,5,7][i]);
      assert.equal(!goal.inactive,false);
      G.hero().teleport(c.fromCourt(-4.8,0,1.25),0);
      G.frames(6);
      assert.equal(hub.active===c,true);
      c.openMinigame();
      await new Promise(r=>setTimeout(r,80));
      const m=c.mini;
      assert.ok(m,'minigame opened');
      // A virtual controller replaces the idle browser input reader for this fixture.
      m.input?.dispose(); m.input=null;
      for(let attempt=0;attempt<5;attempt++) {
        if(attempt) m._newGame();
        const g=m.game;
        g.setController('player',new PingPongBot({mode,skill:'strong'}));
        g.start();
        for(let j=0;j<60*180 && m.state!=='end';j++) {
          m.step(1/60);
          if(j%6===0) m.frame(0.1);
          seconds+=1/60;
        }
        assert.equal(m.state,'end');
        process.stdout.write([mode,c.rivalName,g.score.winner,JSON.stringify(g.score.history)].join(' ')+'\n');
        if(g.score.winner==='player') break;
      }
      assert.equal(m.game.score.winner,'player');
      m.exit();
      G.frames(10);
      assert.equal(!goal.inactive,i===2);
    }
    process.stdout.write(mode+' match seconds '+seconds.toFixed(1)+'\n');
    G.hero().teleport(goal.pos.clone(),0);
    G.frames(15);
    assert.ok(G.save.isCleared('pong'));
  } finally {
    const errors=G.close();
    if(errors.length) console.error(errors.slice(0,4));
    assert.equal(errors.length,0);
  }
}
console.log('PASS both table tennis ladders');
