import {makeWorld,engine,setInput,stubInput} from '../lib.mjs';
export const {THREE,registry,kit,World}=await engine();
export const pt=(id,type,pos,props={},yaw=0,s=1,rot=0)=>({id,type,pos,props,yaw,rot,scale:Array.isArray(s)?s:[s,s,s]});
export const course=(name,parts,start=[0,1,6],settings={})=>({
  name,version:1,settings:{killY:-30,...settings},
  parts:[pt('s','start',start),pt('g','ground_slab',[0,0,0],{},0,[36,1,36]),...parts],
});
export async function sim(level,options={}){
  const w=options.save?new World(structuredClone(level),{
    scene:new THREE.Scene(),camera:new THREE.PerspectiveCamera(60,16/9,.1,600),dom:null,
    registry,kit,save:options.save,sfx:{play(){},setListener(){}},particles:{burst(){},clear(){}},onExit(){}
  }):await makeWorld(level,options);
  const p=w.player,inp=stubInput();
  setInput(w,inp);
  const H=w.ctx.kits.home,D=H?.decor;
  const tick=(n=8,fn=null)=>{for(let i=0;i<n;i++){fn?.(i);w.update(1/60);inp.clearEdges();}};
  tick();
  const spot=(pos,yaw=0)=>{p.teleport(pos,yaw);tick(10);};
  const run=(yaw,n)=>tick(n,()=>{
    const a=yaw-(w.camera.inputYaw??w.camera.yaw);
    inp.move.x=-Math.sin(a);inp.move.z=Math.cos(a);
  });
  const stop=()=>{inp.move.x=inp.move.z=0;tick(10);};
  return {w,p,H,D,inp,tick,run,stop,spot,done:()=>w.dispose()};
}
