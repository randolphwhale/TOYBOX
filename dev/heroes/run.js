window.run=async({who,name,before,mode})=>{
 const clip=mode==='clip',keys={
 out:[[10,''],[1,'Mouse2'],[95,'']],
 aim:[[10,'Mouse1'],[1,'Mouse1 Mouse2'],[65,'Mouse1'],[30,'']],
 up:[[10,'ShiftLeft'],[1,'ShiftLeft Mouse2'],[95,'']],
 down:[[14,'Space'],[1,'ShiftLeft Mouse2'],[95,'']],
 spin:[[10,''],[1,'Mouse0 Mouse2'],[95,'']],
 ring:[[10,'ShiftLeft'],[1,'ShiftLeft Mouse0 Mouse2'],[115,'']],
 roll:[[18,'KeyW'],[1,'KeyW ShiftLeft Mouse2'],[90,'KeyW']],
 run:[[18,'KeyW'],[1,'KeyW Mouse2'],[90,'KeyW']],
 wait:[[10,''],[43,'Mouse2'],[60,'']],
 swim:[[16,'KeyW'],[1,'KeyW Mouse2'],[90,'KeyW']]
 }[name];
 const setup="w.ctx.equipment.give('discus');"+(before?"p.model.lad.discThrow=undefined;":"")+"for(let i=0;i<30;i++)step();window.seen=[];const m=p.model,orig=m.update.bind(m);m.update=(...a)=>{orig(...a);let l=m.discLive;const v=[p.state,l?.kind,l?.mode,l?.caught<.05?'catch':''].join('/');if(seen.at(-1)!==v)seen.push(v)}";
 const lake=name==='swim'?{noGround:true,level:[lab.P('p','start',[0,0,0]),lab.P('g','block',[0,-6,0],[60,1,60]),lab.P('sea','water_sea',[0,1.5,0])]}:{};
 const count=({out:43,wait:50,run:43,aim:54,up:40,down:68,roll:56,spin:41,ring:68,swim:45})[name];
 return lab.film({who,setup,keys,clip,...lake,w:clip?320:135,h:clip?300:145,views:clip?['q','back']:['q','back','side'],every:clip?2:6,count:clip?count:15,dist:1.18,probe:'return window.seen'});
}
