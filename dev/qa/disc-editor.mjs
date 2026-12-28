import {openApp,sleep} from './lib.mjs';
const {pg,errors,close}=await openApp(process.env.QA_DIST,{width:1120,height:700});
try {
  await pg.evaluate(async()=>{
    const ed=app.editor;
    await ed.registry.ensureAll();
    ed.setTool('select');
    const part=(id,type,pos,scale=[1,1,1])=>({id,type,pos,scale,rot:0,yaw:0,props:{}});
    ed.replaceLevel({version:1,name:'Disc',settings:{sky:'day',killY:-40},parts:[
      part('ground','terrain_block',[0,-1,0],[8,1,8]),part('hero','start',[-1,0,0]),
      part('disc','gear_discus',[1,0,0])]},'test');
    ed.setSelection(['disc']);
  });
  await sleep(1600);
  await pg.screenshot({path:'editor.jpg'});
  if(errors.length) throw Error(errors.join('\n'));
}finally{await close()}
