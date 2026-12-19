// Three first-tick dismounts from the old kart approach sweep. Compare actual
// geometry with the old start and check side grazes where only the chassis fits.
import {check,assert,mark,point,pos,up,fmt,finish,V} from './special40-world.mjs';
const fish='tide_shoal_wheel',ball='crumb_meatball_orbit',snow='frost_flurry_devil';
for(const type of [fish,ball,snow]){
 const props=type===snow?{flakes:2,range:0,radius:3,height:.9,spin:10}:type===fish?{count:4,gaps:'1,2,3'}:{arms:1};
 const centers=e=>type===fish?e.fish.filter((_,i)=>!e.gaps.has(i)).map(mark):type===snow?e.fl.slice(0,e.n).map(mark):e.rig.rot.children.slice(1).map(arm=>mark(arm.children[1]));
 const radius=type===fish?.35:type===snow?.3:.5;
 for(const kart of ['kart_racer','kart']){
  await check(type,'old-start',({e,p,k,tick,damage,hits})=>{
   const spawn=k.pos.clone(),normal=spawn.clone().setY(0).normalize();
   assert.ok(p.mount(k));tick();
   // Shortest 3-D gap between the initial kart cylinder and each live weapon centre.
   const gap=Math.min(...centers(e).map(v=>{
    const a=v.sub(spawn),y=a.dot(normal),r=a.addScaledVector(normal,-y).length();
    return Math.hypot(Math.max(0,r-k.body.radius),Math.max(0,-y,y-k.body.height));
   }));
   assert.ok(gap<radius,'weapon outside chassis at old start');damage();
   return 'gap='+fmt(gap)+' radius='+radius+' hit='+hits[0].time;
  },{kart,surfacePad:[16.15,0,-3]});
  await check(type,'approach-start',({p,k,tick,damage})=>{
   assert.ok(p.mount(k));tick(12);damage(0);
  },{kart,surfacePad:[14.2,0,-8]});
 }
 for(const kart of [null,'kart_racer','kart'])for(const test of ['edge','clear','above']){
  await check(type,test,({e,place,tick,damage})=>{
   tick(2);
   // Side grazes are outside the rider's reach, but inside a kart. Move
   // farther still in the clear case. Use a high jump as a separate control.
   const d=test==='edge'?radius+.50:test==='clear'?radius+1.08:0,h=test==='above'?2.5:.02;
   const at=type===snow?point(e,-2.4-d,h,0):point(e,-d,h,3);
   place(at);tick();
   damage(test==='edge'&&kart?1:0);
   return 'at='+pos(at);
  },{props,kart});
 }
 await check(type,'body',({e,tick,place,damage})=>{
  tick(2);const at=type===snow?point(e,2.4,.02,0):point(e,0,.02,3);
  place(at);tick();damage();
 },{props});
}
await check(fish,'empty-slot',({e,tick,place,damage})=>{
 tick(2);place(point(e,0,.02,3));tick(10);damage(0);assert.ok(!e.fish[0].children.length);
});
await check(ball,'stomp',({p,e,tick,place,damage})=>{
 tick(2);place(point(e,0,.96,3),up(e).multiplyScalar(-4));tick(3);damage(0);
 const vy=p.vel.dot(up(p));assert.ok(vy>8,'no upward rebound');return 'rebound='+fmt(vy);
});
await check(snow,'heat-and-return',({e,tick,damage})=>{
 tick(2);e.onHit({kind:'punch'});tick();assert.ok(!e.dying&&!e.dead);
 e.onHit({kind:'fire'});tick(16);assert.ok(e.dying||e.dead||e._respawnLeft>0,'fire did not melt');
 tick(125);assert.ok(!e.dead&&!e.dying&&e.object3D.visible,'did not reform');damage(0);
},{props:{respawn:'seconds',respawnTime:.6}});
finish();
