// Thin white lines drawn into what he is charging: the fist, the boot, or his whole coiled body. They are what shows the strength gathering
// (w: the fist and the boot themselves must not grow): few and slow at first, more and quicker the stronger the blow will be.
// Each line is a spindle, pointed at both ends, so that it reads from every side; like the swipes it comes and goes by growing and thinning.
import * as THREE from 'three';

const N = 18, V = 5, FACE = [0, 2, 1, 0, 3, 2, 0, 1, 3, 4, 1, 2, 4, 2, 3, 4, 3, 1];
const _to = new THREE.Vector3(), _d = new THREE.Vector3(), _u = new THREE.Vector3(), _w = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), SIDE = new THREE.Vector3(1, 0, 0);

export class ChargeLines {
  constructor(root) {
    const idx = []; for (let i = 0; i < N; i++) for (const f of FACE) idx.push(i * V + f);
    this.pos = new Float32Array(N * V * 3); const g = (this.geo = new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setIndex(idx); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.8, 0), 3);
    this.mat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, toneMapped: false, fog: false });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.name = 'chargeLines'; this.mesh.visible = false; this.mesh.userData.noBatch = true; root.add(this.mesh);
    this.root = root; this.lines = Array.from({ length: N }, () => ({ t: 1, life: 1, dir: new THREE.Vector3() })); this.wait = 0; this.n = 0;
  }
  // charge = { t: seconds held, k: 0..1 }, or null; nodes = what the lines run into (the middle of them); far = where they start, near = where they end
  update(dt, charge, nodes, far = 0.8, near = 0.16) {
    const L = this.lines;
    if (!charge) { this.wait = 0; if (this.mesh.visible) { this.mesh.visible = false; for (const l of L) l.t = l.life; } return; }
    if (charge.t > 0.16) { // a quick press shows none
      this.wait -= dt;
      while (this.wait <= 0) {
        const l = L.find((x) => x.t >= x.life); this.wait += 0.034 - 0.014 * charge.k; if (!l) break;
        const i = this.n++, y = 1 - 2 * ((i * 0.7549 + 0.1) % 1), a = i * 3.5802, r = Math.sqrt(1 - y * y); l.dir.set(Math.cos(a) * r, y * 0.9, Math.sin(a) * r).normalize(); l.t = 0; l.life = 0.32 - 0.1 * charge.k; l.far = far * (0.85 + 0.3 * ((i * 0.37) % 1));
      }
    }
    _to.set(0, 0, 0); this.root.updateWorldMatrix(true, false); for (const n of nodes) { n.updateWorldMatrix(true, false); _to.add(_w.setFromMatrixPosition(n.matrixWorld)); } this.root.worldToLocal(_to.divideScalar(nodes.length));
    const P = this.pos; let any = false;
    for (let i = 0; i < N; i++) {
      const l = L[i], o = i * V * 3; if (l.t < l.life) l.t += dt;
      if (l.t >= l.life) { P.fill(0, o, o + V * 3); for (let v = 0; v < V; v++) _to.toArray(P, o + v * 3); continue; }
      any = true; const u = l.t / l.life, go = u * (0.35 + 0.65 * u), head = l.far + (near - l.far) * go, len = Math.min(0.75 * Math.sin(Math.PI * Math.min(1, u * 0.7 + 0.2)), l.far * 1.3 - head), w = 0.04 * Math.sin(Math.PI * Math.min(1, u * 0.8 + 0.15));
      _d.copy(l.dir); _u.crossVectors(_d, Math.abs(_d.y) > 0.8 ? SIDE : UP).normalize(); _w.crossVectors(_d, _u);
      const put = (v, r, a, b) => { const k = o + v * 3; P[k] = _to.x + _d.x * r + _u.x * a + _w.x * b; P[k + 1] = _to.y + _d.y * r + _u.y * a + _w.y * b; P[k + 2] = _to.z + _d.z * r + _u.z * a + _w.z * b; };
      put(0, head, 0, 0); for (let v = 0; v < 3; v++) put(v + 1, head + len * 0.35, Math.cos(v * 2.0944) * w, Math.sin(v * 2.0944) * w); put(4, head + len, 0, 0);
    }
    this.mesh.visible = any; this.geo.attributes.position.needsUpdate = true;
  }
  dispose() { this.mesh.removeFromParent(); this.geo.dispose(); this.mat.dispose(); }
}
