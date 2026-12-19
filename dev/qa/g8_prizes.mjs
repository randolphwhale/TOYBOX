// Cabinet controls only. No demo mode, score writes or modified cabinet state.
import assert from 'node:assert/strict';
import {createSaveApi,emptySave} from '../../src/game/GameSave.js';
import { openGame } from './lib_game.mjs';
import { heavySlot } from './lib.mjs';
import { wallet, goals, rank } from '../../src/ui/arcade/prizes.js';
heavySlot('g8_prizes');
function policy(m,f) {
  const s=m.s, p={x:0,z:0,press:false};
  const toward=d=>Math.abs(d)<2?0:Math.sign(d);
  switch(m.game.id) {
    case 'brick_bopper': {
      const b=s.balls.reduce((a,b)=>b.y>a.y?b:a);
      p.x=toward(b.x-s.px+4*Math.cos(f/19)); p.press=b.stuck; break;
    }
    case 'hop_lane': {
      if(s.hopT>0||f%3) break;
      const n=s.row+1;
      if(!m.game.blocked(s,n,s.px,m.api) && [0.12,0.23,0.31].every(t=>m.game._safe(s,n,s.px,t,m.api))) p.z=1;
      else if(Math.abs(s.px-80)>22) p.x=toward(80-s.px);
      break;
    }
    case 'star_shoo': {
      const enemy=s.foes.filter(x=>x.hp>0).sort((a,b)=>Math.abs(a.x-s.x)-Math.abs(b.x-s.x))[0];
      const threat=s.bombs.find(x=>x.y>94 && Math.abs(x.x-s.x)<10);
      p.x=threat?(threat.x>s.x?-1:1):enemy?toward(enemy.x-s.x):0; p.press=true;break;
    }
    case 'wiggle': {
      if(s.q.length||f%2) break;
      const h=s.body[0], t=s.gold||s.food;
      const dist=([x,y])=>Math.abs(h.x+x-t.x)+Math.abs(h.y+y-t.y);
      const next=[[0,1],[1,0],[0,-1],[-1,0]].filter(([x,y])=>m.game._free(s,h.x+x,h.y+y)).sort((a,b)=>dist(a)-dist(b))[0];
      if(next) {p.x=next[0];p.z=-next[1];}
      break;
    }
    case 'beat_tapper': {
      const n=s.notes.find(n=>!n.hit&&Math.abs(n.t-s.time)<0.03);
      if(n) {p.x=n.lane-1;p.press=n.lane===1;}
      break;
    }
    case 'sky_stacker': p.press=Math.abs(s.cur.x-s.stack.at(-1).x)<1.25;break;
    case 'kite_mail': p.press=s.y+s.v*.18>(s.gates.find(b=>!b.done)?.y??70);break;
    case 'parcel_pop': {
      const q=s.boxes[0];if(!q||f%6) break;
      const src=s.bins.indexOf(q.color);
      if(src===q.lane) break;
      const slot=(src+1)%3===q.lane?src:q.lane;
      p.x=Math.sign(slot-s.lane);p.press=slot===s.lane;
    }
  }
  return p;
}
function drive(c,{x=0,z=0,press=false}={}) {
  c.drive({move:{x,z},jump:{pressed:press&&!c.wasDown,held:press}},1/60);
  c.wasDown=press;
}
const G=await openGame('tb-arcade',{fresh:true});
try {
  G.frames(6);
  const machines=G.world().entities.filter(c=>c.machine);
  const desk=machines.find(c=>c.desk);
  assert.ok(desk);
  desk.machine.start();drive(desk,{press:true});drive(desk);
  assert.equal(wallet(G.save).left,0);
  assert.equal(wallet(G.save).held.skin,undefined);
  for(const c of machines.filter(c=>!c.desk)) {
    const m=c.machine,id=m.game.id;
    assert.ok(m.opts.medals);
    const gold=goals[id][2];
    for(let run=0;run<10&&m.hiscore()<gold;run++) {
      m.start();drive(c);
      for(let f=0;f<60*90&&m.mode==='play'&&m.score<gold;f++) drive(c,policy(m,f));
      c.onDismount();
    }
    process.stdout.write(id+' '+m.hiscore()+' / '+gold+'\n');
    assert.equal(rank(id,m.hiscore()),3);
  }
  assert.equal(wallet(G.save).left,24);
  drive(desk,{press:true});drive(desk);
  assert.equal(wallet(G.save).left,23);
  assert.equal(wallet(G.save).held.skin,'berry');
  for(let j=0;j<3;j++) {drive(desk,{z:-1});drive(desk);}
  drive(desk,{press:true});drive(desk);G.frames(4);
  assert.equal(wallet(G.save).left,21);
  assert.equal(wallet(G.save).held.decor,'orbit');
  assert.ok(machines.every(e=>e.charm?.children.length===3));
  assert.ok(machines.every(e=>e.panel?.color?.getHex()===0xff498a));
  const loaded=createSaveApi({gameId:G.save.gameId,slot:G.save.slot});
  assert.equal(wallet(loaded).left,21);
  assert.equal(wallet(loaded).held.decor,'orbit');
  const another=createSaveApi({gameId:G.save.gameId,slot:2,data:emptySave()});
  assert.equal(wallet(another).left,0);
  assert.equal(wallet(another).held.decor,undefined);
  loaded.data.medals={pong:'Bronze'};
  assert.equal(wallet(loaded).left,22);
  loaded.data.medals.pong='Gold';
  assert.equal(wallet(loaded).left,24);
  drive(desk,{press:true});drive(desk);G.frames(4);
  assert.equal(wallet(G.save).left,21);
  assert.ok(machines.every(e=>!e.charm));
} finally {
  const errors=G.close();
  if(errors.length)console.error(errors.slice(0,3));assert.equal(errors.length,0);
}
console.log('PASS cabinet goals, prize purchases and shelf customisation');
