import * as K from '../kit.js';
export default { id:'_test', label:'Kit test', old:'enemy_walker', family:'Test', hitbox:[{type:'capsule',size:[0.5,1]}], anims:['idle','walk'],
 build(){ const M=new K.Model('t'); M.joint('body',null,[0,0,0]); 
  const g=K.sculpt([{t:'ball',p:[0,.45,0],r:[.48,.42,.45]},{t:'ball',p:[0,.8,0],r:.22,k:.2},{t:'limb',a:[.35,.4,.05],b:[.62,.25,.15],r:[.12,.09],k:.08,color:'#ffd23f'}],{mirror:true,color:'#8a4dd0',res:34}); K.shadeBelow(g,0,.4);
  M.add(g,K.mat('#ffffff',{finish:'satin'}),'body');
  const t=K.sticker(128,g=>K.eye(g,{s:1})),t2=K.sticker(128,g=>K.eye(g,{s:-1}));
  M.each((s)=>M.add(K.decal(g,{from:[s*.17,.55,2],w:.2,h:.3}),K.stickerMat(s>0?t:t2),'body'));
  M.add(K.rbox(.4,.3,.3,.08),K.mat('#e33',{finish:'gloss'}),'body',{p:[1.1,.15,0]}); M.add(K.ball(.2),K.mat('#d9a520',{finish:'metal'}),'body',{p:[1.1,.5,0]});
  return M.bake(); }, animate(g,t){ const J=g.userData.model.rest(); K.squash(J.body, .1*Math.sin(t*6)); } };
