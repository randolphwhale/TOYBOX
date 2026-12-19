// Render every hazard using the production palette meshes and renderer.
import { openApp } from './lib.mjs';
import fs from 'node:fs';
import path from 'node:path';
const appSession=await openApp(path.resolve(process.argv[2]||'dist'),{width:1100,height:700});
try {
  const data=await appSession.pg.evaluate(()=>{
    app.renderer.setAnimationLoop(null);
    const {registry,kit}=app.editor,T=kit.THREE;
    const defs=registry.allDefs().filter(d=>d.id.startsWith('festival_'));
    if(defs.length!==48)throw Error('Missing hazards: '+defs.length);
    const out=document.createElement('canvas');
    out.width=8*164;out.height=6*156;
    const c=out.getContext('2d');
    c.fillStyle='#e5ecfb';c.fillRect(0,0,out.width,out.height);
    c.fillStyle='#213453';c.font='bold 12px sans-serif';c.textAlign='center';
    const scene=new T.Scene(), key=new T.DirectionalLight(0xfff6e6,1.8);
    key.position.set(-3,6,4);scene.add(key,new T.HemisphereLight(0xffffff,0xffeeee,2.0));
    scene.background=new T.Color(0xe5ecfb);
    const renderer=app.renderer;
    renderer.setPixelRatio(1);renderer.setSize(256,256);
    const cam=new T.OrthographicCamera(-1,1,1,-1,.1,100);
    defs.forEach((d,i)=>{
      const m=d.buildMesh({type:d.id,props:{}},kit);
      scene.add(m);
      const box=new T.Box3().setFromObject(m),center=box.getCenter(new T.Vector3());
      cam.position.copy(center).add(new T.Vector3(5,8,12));
      cam.lookAt(center);cam.zoom=1.44/Math.max(...box.getSize(new T.Vector3()).toArray());
      cam.updateProjectionMatrix();
      renderer.render(scene,cam);
      const x=(i%8)*164,y=Math.floor(i/8)*156;
      c.drawImage(renderer.domElement,x+15,y,134,134);
      c.fillText(d.label,x+82,y+146);
      scene.remove(m);
    });
    return out.toDataURL('image/png').split(',')[1];
  });
  fs.writeFileSync(process.argv[3]||'festival.png',Buffer.from(data,'base64'));
} finally {await appSession.close()}
