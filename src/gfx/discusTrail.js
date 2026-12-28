import * as THREE from 'three';
// The white streak behind the flying discus (systems/discus.js): one plain ribbon in the plane of the disc, as wide as the disc, narrowing
// to nothing over the last tenth of a second. Drawn in scene space from where the disc was drawn, so it is right on planets as well.
const N = 16, LIFE = 0.13, WIDE = 0.27, _n = new THREE.Vector3(), _s = new THREE.Vector3(), _d = new THREE.Vector3();
let MAT; const mat = () => (MAT ??= new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide,
  vertexShader: 'attribute float fade; varying float vF; void main() { vF = fade; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: 'varying float vF; void main() { gl_FragColor = vec4(1.0, 1.0, 1.0, vF); }' }));

export class DiscusTrail {
  constructor(disc) {
    this.rewindSkip = true; this.disc = disc; this.ctx = disc.ctx; this.at = []; this.mesh = null;
    this.off = this.ctx.registerSystem?.({ rewindSkip: true, update() {}, frameUpdate: (dt) => this.frame(dt) }, { phase: 'world', name: 'discusTrail' });
  }
  frame(dt) {
    const o = this.disc?.object3D, root = this.ctx.root || this.ctx.scene || o?.parent; if (!o || !root || !(dt > 0)) return;
    if (!this.mesh) {
      const g = new THREE.BufferGeometry(), idx = []; for (let i = 0; i < N - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 6), 3)); g.setAttribute('fade', new THREE.BufferAttribute(new Float32Array(N * 2), 1)); g.setIndex(idx);
      this.mesh = new THREE.Mesh(g, mat()); this.mesh.frustumCulled = false; this.mesh.name = 'discusTrail'; this.mesh.userData.keepOnRewind = true; root.add(this.mesh);
    }
    o.updateWorldMatrix(true, true); const tilt = this.disc.tilt || o, p = tilt.getWorldPosition(new THREE.Vector3()); _n.set(0, 1, 0).transformDirection(tilt.matrixWorld);
    for (const q of this.at) q.age += dt; while (this.at.length && this.at[this.at.length - 1].age > LIFE) this.at.pop();
    const prev = this.at[0]?.p; _d.copy(p); if (prev) _d.sub(prev); else _d.set(0, 0, 0);
    if (!prev || _d.length() > 0.02) { _s.copy(_n).cross(_d); if (_s.lengthSq() > 1e-8) _s.normalize(); else if (this.at[0]) _s.copy(this.at[0].s); this.at.unshift({ p, s: _s.clone(), age: 0 }); if (this.at.length > N) this.at.length = N; if (this.at.length === 2) this.at[1].s.copy(_s); }
    const P = this.mesh.geometry.attributes.position, F = this.mesh.geometry.attributes.fade, L = this.at.length, w0 = WIDE * (this.disc.big ? 1.3 : 1);
    this.mesh.visible = L > 1; if (L < 2) return;
    for (let i = 0; i < N; i++) { const q = this.at[Math.min(i, L - 1)], k = Math.max(0, 1 - q.age / LIFE), w = w0 * Math.sqrt(k); for (const e of [0, 1]) { const m = e ? w : -w; P.setXYZ(i * 2 + e, q.p.x + q.s.x * m, q.p.y + q.s.y * m, q.p.z + q.s.z * m); F.setX(i * 2 + e, i >= L - 1 ? 0 : 0.6 * k); } }
    P.needsUpdate = F.needsUpdate = true;
  }
  dispose() { this.off?.(); this.off = null; this.mesh?.removeFromParent(); this.mesh?.geometry.dispose(); this.mesh = null; this.disc = null; }
}
