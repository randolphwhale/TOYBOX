// Studio review. Load the offline editor registry, stage production meshes
// on a neutral background, normalise framing and label the scale. Poses are
// deliberately sampled for inspection. See browser.mjs for live gameplay.
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {puppeteer,heavySlot} from '../lib.mjs';
import {core} from './core.mjs';
const [file,out,...args]=process.argv.slice(2);
assert(file&&out,'Specify offline HTML and a destination directory');
mkdirSync(out,{recursive:true});
const plain=args.includes('--defaults');
const selected=args.filter(s=>!s.startsWith('--'));
const ids=selected.length?selected:Object.keys(core);
heavySlot('boss45-gallery');
const P=await puppeteer();
const b=await P.launch({headless:'shell',protocolTimeout:420000,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 const pg=await b.newPage(),errors=[];
 pg.on('pageerror',e=>{errors.push(e.message);console.error(e.stack)});
 pg.on('console',m=>{if(m.type()==='error'){errors.push(m.text().slice(0,380));console.error(errors.at(-1))}});
 await pg.setOfflineMode(true);
 const cols=4,rows=3,S=306;
 await pg.setViewport({width:S*cols,height:S*rows,deviceScaleFactor:1});
 await pg.goto(pathToFileURL(file).href+'?notitle');
 await pg.waitForFunction(()=>!!window.app?.editor,{timeout:80000});
 await pg.keyboard.press('Escape');
 await pg.evaluate(async ids=>{
  app.renderer.setAnimationLoop(null);
  const {registry}=app.editor;
  await registry.ensureFor({parts:ids.map(type=>({type,props:{}}))});
  app.uiRoot.style.display='none';
  document.body.replaceChildren(app.renderer.domElement);
 },ids);
 for(const size of plain?[null]:[null,1,4]){
  for(let i=0;i<ids.length;i+=cols*rows){
   const batch=ids.slice(i,i+cols*rows);
   const result=await pg.evaluate(({batch,size,cols,rows,S})=>{
    const {kit,registry}=app.editor,T=kit.THREE;
    const scene=new T.Scene(),cam=new T.OrthographicCamera(0,cols,rows,0,.1,50);
    scene.background=new T.Color(0x1b2337);
    const sky=new T.HemisphereLight(0xe9fbff,0x8d92b5,1.37);
    const key=new T.DirectionalLight(0xfff1df,2.34);
    key.position.set(-4,5,7);
    const rim=new T.DirectionalLight(0xb3d5ff,2.7);rim.position.set(2,4,-4);
    cam.position.z=10;scene.add(sky,key,rim);
    for(const d of document.querySelectorAll('.label'))d.remove();
    const info=batch.map((id,j)=>{
     const x=j%cols,y=Math.floor(j/cols),d=registry.getDef(id);
     const props=size?{size,color:size===4?'#23e185':d.props.color.default}:{};
     const actor=d.buildMesh({id:'review',type:id,pos:[0,0,0],scale:[1,1,1],rot:0,yaw:0,props},kit);
     const pose=actor.userData.poseBoss;
     if(size&&pose){
      const phase=size===1?1:3;
      pose({t:.65,clock:.54,tick:.5,step:.985,speed:.8,open:0,charge:false,wind:size===4?.83:0,strike:size===1?.75:0,guard:size===1,phase,copy:false,id:'slam_ring'},{gens:[{alive:true}],phase});
     }
     const tilt=kit.group(actor);tilt.rotation.set(.175,size===1?-.49:size===4?.55:.28,0);
     tilt.updateMatrixWorld(true);
     const box=new T.Box3();
     tilt.traverseVisible(m=>{
      if(!m.isMesh)return;
      const g=m.geometry;if(!g.boundingBox)g.computeBoundingBox();
      box.union(g.boundingBox.clone().applyMatrix4(m.matrixWorld));
     });
     const center=box.getCenter(new T.Vector3()),extent=box.getSize(new T.Vector3());
     const k=.805/Math.max(extent.x,extent.y);
     if(!Number.isFinite(k))throw Error('Invalid mesh '+id);
     tilt.scale.setScalar(k);
     tilt.position.set(x+.5-center.x*k,rows-y-.45-center.y*k,-center.z*k);
     scene.add(tilt);
     const label=document.createElement('div');label.className='label';
     label.style.cssText='position:fixed;z-index:10;text-align:center;color:#d8e7ee;font:600 15px system-ui;letter-spacing:.2px;left:'+x*S+'px;top:'+(y+.874)*S+'px;width:'+S+'px';
     const name=(d.bossName||d.label||id).replace(/ \((mini-)?boss\)$/,'');
     const chosen=size||d.props?.size?.default;
     label.textContent=name+(chosen?'  /  '+chosen:'');
     document.body.append(label);
     return {id,size:chosen,pose:size&&pose?size===1?'strike':'windup':'editor',recolor:size===4};
    });
    app.renderer.render(scene,cam);
    scene.traverse(m=>m.geometry?.dispose());
    return info;
   },{batch,size,cols,rows,S});
   console.log(JSON.stringify(result));
   await pg.screenshot({path:out+'/models-'+(size||'default')+'-'+(1+i/(cols*rows))+'.jpg',type:'jpeg',quality:90});
  }
 }
 assert.deepEqual(errors,[]);
}finally{await b.close()}
