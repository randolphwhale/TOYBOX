// Two-sided lacquer tiles. A school's silhouette survives the card's spin.
// The lower stamp describes the verb and stays visible behind authored miniatures.
import * as THREE from 'three';
const symbols = {
  ember:[[-.68,-.4],[-.6,.28],[-.26,.04],[-.1,.97],[.45,.38],[.37,-.02],[.7,.18],[.64,-.5],[.28,-.81],[0,-.22],[-.24,-.82]],
  rime:[[0,1],[.62,.16],[.41,-.61],[0,-.94],[-.41,-.61],[-.62,.16]],
  tempest:[[.09,.94],[.75,.94],[.1,.14],[.59,.14],[-.45,-1],[-.16,-.19],[-.72,-.19]],
  tide:[[.96,-.4],[.5,-.73],[-.18,-.77],[-.77,-.46],[-.91,.02],[-.61,.54],[-.05,.79],[.6,.6],[.81,.12],[.53,.27],[.06,.21],[-.05,-.08],[.28,-.43]],
  grove:[[-.78,-.9],[-.64,-.31],[-.69,.24],[-.26,.68],[.85,.84],[.65,-.03],[.36,-.47],[-.31,-.63],[.4,.41],[-.9,-.68]],
  dawn:Array.from({length:16},(_,i)=>[Math.cos(i*Math.PI/8),Math.sin(i*Math.PI/8)].map(x=>x*(i%2?.57:1))),
  dusk:[[.51,.86],[-.03,.94],[-.57,.68],[-.87,.07],[-.66,-.58],[-.17,-.9],[.53,-.77],[.88,-.29],[.25,-.43],[-.12,-.18],[-.21,.32],[.04,.71]],
  clockwork:[[-.77,.93],[.77,.93],[.77,.67],[.55,.67],[.18,0],[.55,-.67],[.77,-.67],[.77,-.93],[-.77,-.93],[-.77,-.67],[-.55,-.67],[-.18,0],[-.55,.67],[-.77,.67]],
  bolt:[[-1,-.12],[.12,-.12],[.12,-.46],[.97,0],[.12,.46],[.12,.12],[-1,.12]],
  zone:[[-1,0],[0,.48],[1,0],[0,-.48]],
  ward:[[-.55,.5],[.55,.5],[.5,-.15],[0,-.61],[-.5,-.15]],
  move:[[-.8,.47],[.1,.47],[.83,0],[.1,-.47],[-.8,-.47],[-.07,0]],
  shape:[[-.84,-.42],[-.84,.04],[-.26,.04],[-.26,.5],[.26,.5],[.26,.04],[.84,.04],[.84,-.42]],
  summon:[[-.85,.4],[-.4,.2],[0,.64],[.4,.2],[.85,.4],[.59,-.47],[-.59,-.47]],
  charm:[[-.7,.17],[-.51,.48],[-.24,.48],[0,.19],[.24,.48],[.51,.48],[.7,.17],[0,-.62]],
  trick:[[-.86,.52],[0,.14],[.86,.52],[.86,-.52],[0,-.14],[-.86,-.52]],
};
export function seal(kit,key,col,size,y,z){
  const path = new THREE.Shape((symbols[key]||symbols.bolt).map(([x,y])=>new THREE.Vector2(x*size,y*size)));
  const geo=new THREE.ShapeGeometry(path);
  const mesh = new THREE.Mesh(geo,kit.mat(col));
  mesh.name='seal-'+key;
  mesh.position.set(0,y,z);
  return mesh;
}
export function printCard(kit,card,meta,color,hasMiniature){
  const ink=0x282b52, dark=new THREE.Color(color).lerp(new THREE.Color(ink),.4).getHex();
  for(const side of [-1,1]){
    const face=new THREE.Group(); face.rotation.y=side===1?0:Math.PI;
    if(side<0||!hasMiniature) {
      const disc=kit.cyl(.21,.21,.014,ink,24);
      disc.rotation.x=Math.PI/2;disc.position.set(0,.022,.057);face.add(disc);
      face.add(seal(kit,meta.school,color,.164,.027,.08));
    }
    face.add(seal(kit,meta.type,dark,.105,-.274,.063));
    card.add(face);
  }
}
