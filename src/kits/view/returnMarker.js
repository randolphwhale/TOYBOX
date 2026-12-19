import * as THREE from 'three';

// Visible through scenery like other lane guides. Distinct silhouettes make
// the colour supplementary. A small upright pointer remains readable when the
// ground ring is almost edge-on or a platform is upside down.
const Z = new THREE.Vector3(0,0,1);
const INK = 0x211b3c;
const colours = {direct:0x46ffce,nearby:0xffc94b,origin:0xffc94b,blocked:0xff5977};
const shape = points => new THREE.ShapeGeometry(new THREE.Shape(points.map(([x,y])=>new THREE.Vector2(x,y))));
export function createReturnMarker(scene) {
  const root = new THREE.Group(), ring = new THREE.Group(), pin = new THREE.Group();
  root.name = 'Return to lane';
  root.add(ring,pin);scene.add(root);
  const outline = new THREE.MeshBasicMaterial({color:INK,transparent:true,opacity:.88,side:THREE.DoubleSide,depthWrite:false,depthTest:false});
  const accent = outline.clone();accent.opacity=.98;
  const add = (parent,geometry,material,order) => {
    const m=new THREE.Mesh(geometry,material);m.renderOrder=order;parent.add(m);return m;
  };
  add(ring,new THREE.RingGeometry(.32,.56,36),outline,30);
  add(ring,new THREE.RingGeometry(.39,.49,36),accent,31);
  add(pin,shape([[0,-.33],[-.285,.045],[-.285,.43],[.285,.43],[.285,.045]]),outline,32);
  add(pin,shape([[0,-.224],[-.22,.068],[-.22,.365],[.22,.365],[.22,.068]]),accent,33);
  const center = add(pin,new THREE.CircleGeometry(.098,16),outline,34);
  const alternate = add(pin,new THREE.PlaneGeometry(.185,.185),outline,34);
  alternate.rotation.z=Math.PI/4;
  const cross = [-1,1].map(sign=>{
    const arm = add(pin,new THREE.PlaneGeometry(.335,.084),outline,34);
    arm.rotation.z=sign*.785398;return arm;
  });
  for (const m of [center,alternate,...cross]) m.position.y=.154;
  return {
    show(result,camera,t,base) {
      const {at,up,status,airborne} = result;
      root.visible = true;
      root.position.copy(at).addScaledVector(up,.06);
      ring.quaternion.setFromUnitVectors(Z,up);
      root.userData.returnStatus = status;
      root.userData.airborne = !!airborne;
      accent.color.setHex(colours[status]);
      center.visible = status==='direct';
      alternate.visible = status==='nearby'||status==='origin';
      for (const m of cross) m.visible = status==='blocked';
      // Near the exact projection the ring is already under the avatar.
      // Keep the pointer off their body while they stand on the mark.
      pin.visible = status!=='direct' || airborne || !base || at.distanceToSquared(base)>.85;
      if(camera?.quaternion) pin.quaternion.copy(camera.quaternion);
      const dist = camera?.position?.distanceTo(at) || 10;
      const k=Math.max(.62, Math.min(2.6,dist*.075));
      pin.scale.setScalar(k);
      pin.position.copy(up).multiplyScalar((.65+.045*Math.sin(t*4))*k);
    },
    hide(){root.visible=false},
    dispose(){
      root.removeFromParent();
      root.traverse(o=>o.geometry?.dispose());
      outline.dispose();accent.dispose();
    }
  };
}
