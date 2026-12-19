import {openGame} from './lib_game.mjs';
import {loadRoutes,runRoute} from './gamebot/bot.mjs';
const routes=await loadRoutes('tb-unboxing'),g=await openGame('tb-unboxing',{fresh:true});
g.travel('w8-c4');const w=g.world(),ev=[],tick=g.step.bind(g);let hp=20;
g.step=dt=>{tick(dt);const guard=w.entities.find(e=>e.part.type==='md_guard_target');if(guard&&guard.hp!==hp)ev.push([w.ctx.time,hp=guard.hp]);if(w.ctx.time>32&&w.ctx.time<32.05)ev.push(['active',!w.entities.find(e=>e.part.props.$pid==='w8-c4-watch')?.inactive])};
const guard=w.entities.find(e=>e.isGuardTarget);
if(process.argv[2])guard.part.props.regen=+process.argv[2];
const out=runRoute(g,routes['w8-c4']);const got=g.save.isGot('w8-c4','w8-c4-watch'),spent=guard.spent;g.travel('w8-c4');const idle=g.world().entities.find(e=>e.isGuardTarget);if(process.argv[2])idle.part.props.regen=+process.argv[2];g.frames(48*60);g.close();console.log(JSON.stringify({got,spent,out:out.ok,lowest:Math.min(...ev.filter(a=>typeof a[0]==='number').map(a=>a[1])),active:ev.filter(a=>a[0]==='active').slice(0,3),idle:idle.hp}));
