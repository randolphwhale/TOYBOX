// Compare the lake, rafts and near wall in the actual Sunset level. A
// second view moves the camera underneath the water. Same geometry and
// camera on both builds. No postprocessing or per-material overrides.
import {heavySlot,puppeteer,opt} from './lib.mjs';
import {resolveGame} from './lib_game.mjs';
import {createHash} from 'node:crypto';
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const out=opt('out','/tmp/ice42'),before=opt('before',''),file=opt('file','../Toybox-Builder.html');
mkdirSync(out,{recursive:true});heavySlot();
const g=await resolveGame('tb-unboxing');
const timeout=480000;
const b=await (await puppeteer()).launch({headless:'shell',timeout,protocolTimeout:timeout,
 args:['--no-sandbox','--webgl-antialiasing-mode=none','--enable-unsafe-swiftshader']});
const results={},errors=[];
try{
 for(const [tag,path] of [['before',before],['after',file]]){
  if(!path)continue;
  const p=await b.newPage();p.setDefaultTimeout(timeout);
  p.on('pageerror',e=>errors.push(e.message));
  p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url().slice(0,80))});
  await p.setViewport({width:960,height:480});await p.setOfflineMode(true);
  const hash=createHash('sha256').update(readFileSync(path)).digest('hex');
  console.log(tag,hash);
  await p.goto(pathToFileURL(path).href+'?notitle');await p.waitForFunction(()=>!!window.app?.editor);
  await p.keyboard.press('Escape');
  await p.evaluate(async g=>{
   app.renderer.setAnimationLoop(null);await app.loadPlay();
   app.playGame(g,{skipTitle:true,from:'w3-c3',unlockAll:true});
  },g);
  await p.waitForFunction(()=>app.runner?.cur?.levelId==='w3-c3'&&app.world?.level?.name==='Melt and Set'&&!app._travelling&&!app._travelWait);
  const r=await p.evaluate(()=>{
   const w=app.world,p=w.player;
   p.respawn(p.pos.clone().set(0,1.01,41),0);
   for(let j=0;j<18;j++){w.update(1/60);app.env?.update?.(1/60,p.pos)}
   const parts=id=>w.entities.filter(e=>e.part?.type===id);
   const rafts=parts('crumb_ice_cube'),sheets=parts('frost_thin_ice'),wall=parts('frost_frozen_waterfall');
   const pool=parts('crumb_soup_lake').find(e=>e.pos.z>30);
   const cams={
     crossing:[[-21,14,39],[0,1,40],51],
     grazing:[[-18,2.4,39],[1,1.7,41],57],
     falls:[[8,7.8,18],[8,2.7,27.8],50],
     sheet:[[-7,6,39],[0,.85,41],50],
     below:[[-3,-.35,40.8],[0,.6,41],61],
   };
   const r=app.renderer,c=app.camera;
   w.root.updateMatrixWorld(true);r.setPixelRatio(1);r.setSize(960,480,false);
   window.paintIce=(label,water=true,fall=false)=>{
    // Keep the earlier-drawn lake bed as the background for the control.
    // Hiding the entire pool also changes the colour underneath the ice.
    // Only the two late water passes should be unable to paint over ice.
    pool.object3D.visible=water!==false;
    for(const name of ['waterSurface','waterSides'])pool.object3D.getObjectByName(name).visible=water===true;
    const [eye,at,fov]=cams[label];c.position.set(...eye);c.up.set(0,1,0);c.fov=fov;c.aspect=2;c.lookAt(...at);c.updateProjectionMatrix();c.updateMatrixWorld(true);
    if(fall){for(let j=0;j<100;j++)w.update(1/60);c.position.set(...eye);c.lookAt(...at);c.updateMatrixWorld(true)}
    r.render(app.scene,c);
    const d=r.domElement;
    const probe=(pt)=>{
     const ndc=p.pos.clone().set(...pt).project(c);
     const x=Math.round((1+ndc.x)*d.width/2),y=Math.round((1-ndc.y)*d.height/2);
     if(x<6||y<6||x>d.width-6||y>d.height-6)return null;
     const gl=r.getContext(),px=new Uint8Array(9*9*4);gl.readPixels(x-4,d.height-y-4,9,9,gl.RGBA,gl.UNSIGNED_BYTE,px);
     const rgb=[0,0,0];for(let i=0;i<px.length;i+=4)for(let j=0;j<3;j++)rgb[j]+=px[i+j];
     return [x,y,...rgb.map(z=>Math.round(z/81))];
    };
    const samples={};
    for(const [j,s] of sheets.entries())samples['sheet'+j]=probe([s.pos.x-.62,1,s.pos.z-.25]);
    for(const [j,e] of rafts.entries())samples['raft'+j]=probe([e.pos.x,e.pos.y+2,e.pos.z]);
    for(let i=0;i<6;i++)samples['fall'+i]=probe([6.4+i*.64,2.7,27.8]);
    return {data:d.toDataURL('image/png').split(',')[1],samples,calls:r.info.render.calls};
   };
   return {counts:[rafts.length,sheets.length,wall.length],pool:pool.pos.toArray(),state:p.state,ground:p.groundCollider?.owner?.part?.type,errors:!!w._pErr||w.entities.some(e=>e._errd)};
  });
  console.log(tag,r);
  assert.deepEqual(r.counts,[5,5,1]);assert(!r.errors);
  results[tag]={...r,hash,views:{}};
  for(const [label,water] of [['crossing',true],['grazing',true],['falls',true],['sheet',true],['below',true],['crossing','bed'],['falls','bed'],['crossing',false],['falls',false]]){
   const {data,...row}=await p.evaluate((l,w)=>paintIce(l,w),label,water);
   const name=label+(water==='bed'?'-bed':water?'':'-dry');
   writeFileSync(out+'/'+tag+'-'+name+'.png',Buffer.from(data,'base64'));
   results[tag].views[name]=row;
   console.log(tag,name,row.calls,JSON.stringify(row.samples.sheet1),JSON.stringify(row.samples.raft0),JSON.stringify(row.samples.fall2));
  }
  await p.close();
 }
}finally{await b.close();writeFileSync(out+'/ice.json',JSON.stringify({results,errors},null,2)+'\n')}
assert.deepEqual(errors,[]);
function loss(v,type,control='-bed'){
 const a=v.views[type==='fall'?'falls':'crossing'],d=v.views[(type==='fall'?'falls':'crossing')+control];
 const delta=Object.keys(a.samples).filter(k=>k.startsWith(type)&&a.samples[k]&&d.samples[k]).map(k=>Math.max(...a.samples[k].slice(2).map((x,i)=>Math.abs(x-d.samples[k][i+2]))));
 return delta;
}
for(const type of ['sheet','raft','fall']){
 console.log(type,'entire pool removed including the background',loss(results.after,type,'-dry'));
 const max=loss(results.after,type); console.log(type,'water behind front faces, max channel change',results.before&&loss(results.before,type),'→',max);
 assert(max.length>=3);assert(max.filter(n=>n<=3).length>=3,type+' still obscured');
}
console.log('PASS real world, ice above water at sunset');
