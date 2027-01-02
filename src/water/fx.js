// V1-07 Water. Surface feedback shared by every water body: expanding ripple rings (pooled meshes, one shader), splash
// crowns and drips through ctx.particles. createWaterFx(ctx) -> { ring(pos, normal?, size?, strength?), splash(pos, normal,
// speed, liquid?), frameUpdate(dt), dispose() }. Rings lie on the surface they were spawned on (normal = up for pools, the
// boundary normal for blobs) and fade out in ~0.9 s. Nothing here affects gameplay.
import * as THREE from 'three';

const N_RINGS = 24;
let ringGeo = null, ringMat = null;
function ringAssets() {
  if (ringGeo) return;
  ringGeo = new THREE.RingGeometry(0.82, 1, 40, 1); ringGeo.rotateX(-Math.PI / 2); ringGeo.userData.shared = true;
  ringMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uK: { value: 0 }, uA: { value: 1 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform float uK; uniform float uA; varying vec2 vUv; void main(){ float a = (1.0 - uK) * uA; gl_FragColor = vec4(vec3(1.0), a * 0.75); }',
  });
}

export function createWaterFx(ctx) {
  const root = ctx.root || ctx.scene || null;
  const rings = [];
  const up = new THREE.Vector3(0, 1, 0), _q = new THREE.Quaternion(), _n = new THREE.Vector3();
  let next = 0;
  function getRing() {
    if (!root) return null;
    ringAssets();
    if (rings.length < N_RINGS) {
      const m = new THREE.Mesh(ringGeo, ringMat.clone()); m.renderOrder = 3; m.frustumCulled = false; m.visible = false; m.name = 'waterRing';
      root.add(m); const r = { m, t: 1, life: 0.9, size: 1 }; rings.push(r); return r;
    }
    const r = rings[next]; next = (next + 1) % rings.length; return r;
  }
  return {
    ring(pos, normal, size = 1, strength = 1) {
      const r = getRing(); if (!r || !pos) return;
      r.m.position.copy(pos);
      _n.set(normal?.x ?? 0, normal?.y ?? 1, normal?.z ?? 0); if (_n.lengthSq() < 1e-6) _n.set(0, 1, 0); _n.normalize();
      r.m.position.addScaledVector(_n,.025);r.m.quaternion.copy(_q.setFromUnitVectors(up, _n));
      r.t = 0; r.size = Math.max(0.3, size); r.life = 0.7 + 0.35 * Math.min(2, size); r.m.material.uniforms.uA.value = Math.min(1, strength); r.m.visible = true;
    },
    splash(pos, normal, speed=4, liquid='water', scale=1) {
      if(!pos)return;
      const impact=Math.min(1,speed/15),size=Math.min(1.5,Math.max(.45,scale));
      const frame=new THREE.Quaternion().setFromUnitVectors(up,_n.copy(normal||up).normalize());
      ctx.particles?.burst?.('splash',pos,{count:4+Math.round(impact*9),speed:1.3+2.5*impact,size,noRing:true,frame,
        color:liquid==='lava'?0xffa040:liquid==='goo'?0xa8f070:undefined});
      if(!this.own)this.ring(pos,normal,(.31+.26*impact)*size,.6+.35*impact);
    },
    frameUpdate(dt) {
      for (const r of rings) {
        if (!r.m.visible) continue;
        r.t += dt / r.life;
        if (r.t >= 1) { r.m.visible = false; continue; }
        const e = 1 - Math.pow(1 - r.t, 2.2), s = r.size * (0.35 + 1.9 * e);
        r.m.scale.set(s, 1, s); r.m.material.uniforms.uK.value = r.t;
      }
    },
    dispose() { for (const r of rings) { r.m.parent?.remove(r.m); r.m.material.dispose(); } rings.length = 0; },
  };
}
