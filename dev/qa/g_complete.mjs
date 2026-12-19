// W5a-INFRA (V3_WAVE5 1.5): one save, new file to credits. Starts a fresh file through GameRunner, then repeatedly takes the first level
// (game order: worlds, hub first) that is unlocked, not cleared and has a route, travels there WITHOUT forcing (so the unlock rules must
// really be satisfiable) and runs its route. Passes when the finale is cleared (save.finished) and the credits roll.
// --full also runs every extra route ('<levelId>:<name>', star routes) and asserts 100 % (every level cleared, every star, every $pid).
// Usage: node dev/qa/g_complete.mjs --game <id> [--full] [--json]
import path from 'path';
import { finish, log, flag, opt, table, ROOT } from './lib.mjs';
import { openGame } from './lib_game.mjs';
import { runRoute, loadRoutes, levelOfKey } from './gamebot/bot.mjs';

const gameId = opt('game', 'tb-fixture'); const full = flag('full');
const GP = await import(path.join(ROOT, 'src/game/GameProject.js'));
const routes = await loadRoutes(gameId);
const G = await openGame(gameId, { fresh: true });
const game = G.game; const order = GP.allLevelIds(game); const rows = [], offenders = []; let frames = 0;
const run = (key) => {
  const lid = levelOfKey(key); const t0 = frames;
  if (!G.runner.travelTo('game:' + lid + (routes[key].entrance ? '#' + routes[key].entrance : ''))) { offenders.push(`${key}: locked or missing when its turn came (${G.runner.lockText(lid)})`); return false; }
  const r = runRoute(G, routes[key], { levelId: lid }); frames += r.frames;
  rows.push({ step: rows.length + 1, route: key, ok: r.ok ? 'yes' : 'NO', s: +(r.frames / 60).toFixed(1), stars: G.save.stars(), why: (r.reason || '').slice(0, 60) });
  if (!r.ok) offenders.push(`${key}: ${r.reason}`);
  return r.ok;
};
try {
  for (let guard = 0; guard < order.length + 2; guard++) {
    const next = order.find((id) => routes[id] && !G.save.isCleared(id) && G.runner.isUnlocked(id) && !(GP.isHub(game, id) && routes[id].expect?.cleared === undefined && G.save.isGot(id, '__visited')));
    if (!next) break;
    if (!run(next)) break;
    if (GP.isHub(game, next)) G.save.markGot(next, '__visited');
  }
  if(full && gameId==='tb-unboxing' && !offenders.length){
    // Real return trips. Never force locked levels or award the pickup here.
    const paths=(await import('./games/tb-unboxing/treasures.json',{with:{type:'json'}})).default;
    const hunt=(pid,id,steps)=>{
      if(G.save.isGot(id,pid)||!G.runner.isUnlocked(id))return;
      const key=id+':hunt-'+pid;
      routes[key]={steps:steps.map(s=>['go','jumpTo','swimTo'].includes(s.v)?{...s,until:G=>G.save.isGot(id,pid)||s.past&&G.hero().pos.z>=s.past||!!s.until?.(G)||(s.above!=null&&G.hero().pos.y>=s.above)}:s),expect:{pids:[pid]}};
      run(key);delete routes[key];
    };
    for(const [pid,[id,steps]] of Object.entries(paths))if(!id.endsWith('-secret'))hunt(pid,id,steps);
    const {go,steer,wait,press,checkpoint}=await import('./gamebot/dsl.mjs');
    const {dive}=await import('./games/tb-unboxing/routes.w2.mjs');
    hunt('w2-c5-button-air','w2-c5',[go([-5,1,6]),dive('w2-c5','button-air',-7,15)]);
    // Hop onto the spring, then turn left as soon as it launches us.
    hunt('attic-lid','attic',[go([5,1,10]),steer(G=>{
      const h=G.hero(),cam=G.world().ctx.camera,a=cam.inputYaw??cam.yaw??0;
      const x=(h.pos.y<2.5&&h.pos.x>3.5?4.5:0)-h.pos.x,z=17-h.pos.z,d=Math.max(1,Math.hypot(x,z));
      return {buttons:h.pos.y<1.2&&h.pos.z>14?['jump']:[],
        x:(-x*Math.cos(a)+z*Math.sin(a))/d,z:(x*Math.sin(a)+z*Math.cos(a))/d};
    },G=>G.save.isGot('attic','attic-lid'),{timeout:9})]);
    // In a low-gravity bubble, ground pound when directly over the island.
    const step=(x,z)=>go([x,1,z]);
    const land=(x,z)=>[go([x,1,z],{until:G=>Math.hypot(G.hero().pos.x-x,G.hero().pos.z-z)<.7}),
      press('crouch',{hold:30}),wait(.6),step(x,z)];
    hunt('w8-c2-orbit','w8-c2',[step(-5,4),...land(-7,9)]);
    hunt('w8-c2-vacuum','w8-c2',[step(0,26),step(-5,27),...land(-7,33),...land(-10,39)]);
    hunt('w8-c2-lunar','w8-c2',[step(0,26),step(0,51),checkpoint(),step(0,74),step(-6,74),...land(-7,69)]);
    const {pearls}=await import('./games/tb-unboxing/pearls.mjs');
    routes['w2-c4:regatta']={steps:[pearls(31)],expect:{pids:['w2-c4-button-north','w2-c4-button-east','w2-c4-kink']}};
    run('w2-c4:regatta');delete routes['w2-c4:regatta'];
    for(const id of order.filter(id=>id.endsWith('-secret')&&G.runner.isUnlocked(id))){
      for(const [pid,[k,steps]]of Object.entries(paths))if(k===id)hunt(pid,id,steps);
      if(!G.save.isCleared(id)&&routes[id])run(id);
    }
    for(const id of order){
      const left=GP.levelStats(game,id).pids.filter(pid=>!G.save.isGot(id,pid));
      if(left.length)log('Missing '+id+': '+left.join(', '));
    }
  }
  if (full && !offenders.length) for (const key of Object.keys(routes).filter((k) => k.includes(':'))) if (!run(key)) break;
} catch (e) { offenders.push('THROW ' + e.message); }
const fin = GP.finaleLevel(game); const finished = !!G.save.data.finished;
if (!finished) offenders.push(`the finale (${fin}) was not cleared: ${order.filter((id) => !GP.isHub(game, id) && !G.save.isCleared(id)).join(', ') || 'none'} left`);
let creditsOk = false; const phases = []; const show = G.runner._show.bind(G.runner); G.runner._show = (ph, open) => { phases.push(ph); return show(ph, open); };
try { G.runner.credits(); creditsOk = phases.includes('credits'); } catch (e) { offenders.push('credits threw: ' + e.message); }
if (finished && !creditsOk) offenders.push('credits did not start');
const pct = GP.completion(game, G.save.data); const t = GP.gameTotals(game);
if (full && pct < 0.999) offenders.push(`--full: completion ${(pct * 100).toFixed(1)} % (${G.save.stars()}/${t.starsMax} stars, ${order.reduce((n,id)=>n+GP.levelStats(game,id).pids.filter(pid=>G.save.isGot(id,pid)).length,0)}/${t.pidsMax} $pids)`);
G.close();
log(table(rows));
finish({ name: 'g_complete', status: offenders.length ? 'FAIL' : 'PASS', summary: `${gameId}: ${finished ? 'new file to credits' : 'NOT finished'} in ${(frames / 60).toFixed(0)} s of play, ${rows.length} routes, ${(pct * 100).toFixed(0)} %${full ? ' (--full)' : ''}`, metrics: { routes: rows.length, seconds: +(frames / 60).toFixed(1), pct: +(pct * 100).toFixed(1), finished }, offenders });
