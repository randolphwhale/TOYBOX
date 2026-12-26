// Lad's soft limbs (successor model). The classic hero had one rigid stick per arm and leg, so he could not bend a knee, hug
// his shins or keep a hand on a ledge. Here each sleeve and trouser leg is a short tube that is bent along a curve every
// frame (about 100 vertices each, only when its shape changed), and the hand or boot is placed at the end of that same curve.
// A hand therefore cannot come apart from its arm in any pose, at any reach.
//
// The joints stay where every costume, suit and socket expects them: pm.arms[i] / pm.legs[i] turn at the shoulder / hip and
// pm.mittens[i] / pm.boots[i] are their children. Side index 0 is the -X side and 1 the +X side (the code calls them L and R;
// Lad faces +Z, so index 1 is HIS left hand, which is also the hand that holds gear).
import * as THREE from 'three';

const V3 = THREE.Vector3;
const TABLE = 24, S0 = 0.12, S1 = 0.88; // the bend is spread over this part of the limb (a soft elbow, not a hinge)
const MAX_BEND = 2.75;
const smooth = (t) => { t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); };
const share = (s) => smooth((s - S0) / (S1 - S0));

// Unit-length limb hanging down -Y, bent by B toward `sign` z: chord length and chord angle, sampled over the bend range.
function chordTable() {
  const len = [], ang = [];
  for (let i = 0; i <= 40; i++) {
    const B = (i / 40) * MAX_BEND; let y = 0, z = 0;
    for (let k = 0; k < TABLE; k++) { const a = B * share((k + 0.5) / TABLE); y -= Math.cos(a) / TABLE; z += Math.sin(a) / TABLE; }
    len.push(Math.hypot(y, z)); ang.push(Math.atan2(z, -y));
  }
  return { len, ang };
}
const CH = chordTable();
const SOFT0 = 0.8, SOFT1 = 1.1, HAIR = (3 / 40) * MAX_BEND, SOFT_BEND = (() => { let i = 3; while (CH.len[i + 1] > SOFT0) i++; return ((i + (CH.len[i] - SOFT0) / (CH.len[i] - CH.len[i + 1])) / 40) * MAX_BEND; })();

export class Limb {
  // geo: a tube along -Y in the pivot's space (y 0 = joint, y -length = wrist / ankle); end: the hand or boot group
  constructor(mesh, end, length, sign) {
    this.mesh = mesh; this.end = end; this.length = length; this.sign = sign;
    const g = mesh.geometry;
    this.p0 = Float32Array.from(g.attributes.position.array); this.n0 = Float32Array.from(g.attributes.normal.array);
    g.attributes.position.setUsage(THREE.DynamicDrawUsage); g.attributes.normal.setUsage(THREE.DynamicDrawUsage);
    g.boundingSphere = new THREE.Sphere(new V3(), length * 3.2); // covers every pose, so it never needs recomputing
    g.boundingBox = new THREE.Box3(new V3(-1, -1, -1).multiplyScalar(length * 3), new V3(1, 1, 1).multiplyScalar(length * 3));
    mesh.userData.noBatch = true; // the draw-call merger copies vertices once; this mesh changes shape
    this.bend = this.stretch = NaN;
    this.cy = new Float32Array(TABLE + 1); this.cz = new Float32Array(TABLE + 1); this.ca = new Float32Array(TABLE + 1);
    this.tilt = 0; // rotation about X of the limb's end
    this.set(0, 1);
  }
  // where the knee (the middle of the limb) and the wrist or ankle would be with this bend and stretch, in the joint's own space, without reshaping anything
  pointsOf(bend, stretch, knee, end) {
    bend = Math.min(MAX_BEND, Math.max(-0.6, bend)); stretch = Math.min(4, Math.max(0.55, stretch));
    const step = (this.length * stretch) / TABLE; let y = 0, z = 0;
    for (let k = 0; k < TABLE; k++) { const a = bend * share((k + 0.5) / TABLE); y -= Math.cos(a) * step; z += this.sign * Math.sin(a) * step; if (k === TABLE / 2 - 1) knee.set(0, y, z); }
    end.set(0, y, z);
  }
  // even (0..1): a long stretch thins the whole limb alike, shoulder to wrist, instead of keeping the top half thick
  set(bend, stretch = 1, even = 0) {
    bend = Math.min(MAX_BEND, Math.max(-0.6, bend)); stretch = Math.min(4, Math.max(0.55, stretch));
    if (Math.abs(bend - this.bend) < 5e-4 && Math.abs(stretch - this.stretch) < 5e-4 && Math.abs(even - this.even) < 5e-3) return;
    this.bend = bend; this.stretch = stretch; this.even = even;
    const { cy, cz, ca, length: L, sign } = this, step = (L * stretch) / TABLE;
    cy[0] = cz[0] = ca[0] = 0;
    for (let k = 0; k < TABLE; k++) {
      const a = bend * share((k + 0.5) / TABLE);
      cy[k + 1] = cy[k] - Math.cos(a) * step; cz[k + 1] = cz[k] + sign * Math.sin(a) * step; ca[k + 1] = -sign * bend * share((k + 1) / TABLE);
    }
    this.thin = 1 / Math.sqrt(Math.max(1, stretch * 0.75 + 0.25));
    this.shape(this.mesh.geometry, this.p0, this.n0); if (this.worn) for (const w of this.worn) this.shape(w.mesh.geometry, w.p, w.n);
    this.tilt = ca[TABLE];
    this.end.position.set(0, cy[TABLE], cz[TABLE]);
  }
  // bend one tube (rest shape p, n) along the limb as it is now
  shape(g, p, n) {
    const { cy, cz, ca, length: L, thin, even } = this, P = g.attributes.position.array, N = g.attributes.normal.array;
    for (let i = 0; i < p.length; i += 3) {
      const y = p[i + 1];
      let oy = 0, oz = 0, a = 0, extra = y, k0 = 1 + (thin - 1) * even;
      if (y < 0) {
        const s = Math.min(1, -y / L), f = s * TABLE, j = Math.min(TABLE - 1, f | 0), u = f - j;
        oy = cy[j] + (cy[j + 1] - cy[j]) * u; oz = cz[j] + (cz[j + 1] - cz[j]) * u; a = ca[j] + (ca[j + 1] - ca[j]) * u;
        extra = -y > L ? y + L : 0; k0 = 1 + (thin - 1) * Math.max(even, smooth(s * 2));
      }
      const c = Math.cos(a), q = Math.sin(a), z = p[i + 2] * k0;
      P[i] = p[i] * k0; P[i + 1] = oy + extra * c - z * q; P[i + 2] = oz + extra * q + z * c;
      N[i] = n[i]; N[i + 1] = n[i + 1] * c - n[i + 2] * q; N[i + 2] = n[i + 1] * q + n[i + 2] * c;
    }
    g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true;
  }
  // a sleeve or trouser leg worn over it bends the same way: mesh in the pivot's space, like the limb's own
  wear(mesh) {
    const g = mesh.geometry, w = { mesh, p: Float32Array.from(g.attributes.position.array), n: Float32Array.from(g.attributes.normal.array) };
    g.attributes.position.setUsage(THREE.DynamicDrawUsage); g.attributes.normal.setUsage(THREE.DynamicDrawUsage);
    g.boundingSphere = this.mesh.geometry.boundingSphere.clone(); g.boundingBox = this.mesh.geometry.boundingBox.clone(); mesh.userData.noBatch = true;
    (this.worn ||= []).push(w); this.shape(g, w.p, w.n);
  }
  unwear(mesh) { this.worn = this.worn?.filter((w) => w.mesh !== mesh); }
}

// ---- reaching: turn the joint and bend the limb so its end lands on `target` (pivot space, relative to the joint). `pole` is
// where the elbow or knee should point. Short reaches fold the limb; long ones stretch it, evenly, like rubber.
const _t = new V3(), _p = new V3(), _u = new V3(), _e = new V3(), _w = new V3(), _tw = new V3(), _X = new V3(1, 0, 0);
const _ma = new THREE.Matrix4(), _mb = new THREE.Matrix4();
export function reach(limb, target, pole, out) {
  const d = Math.max(1e-4, target.length());
  const L = limb.length;
  let r = d / L, bend = 0, ang = 0, stretch = 1;
  const { len, ang: an } = CH;
  // Nearly straight, the elbow of a fixed-length arm snaps open or shut for a tiny change of distance. So the last part of the way
  // is shared: it opens evenly while the limb gives a few percent. A hair of bend always stays.
  const at = (B) => { const x = Math.min(39.999, (B / MAX_BEND) * 40), i = x | 0, f = x - i; ang = an[i] + (an[i + 1] - an[i]) * f; return len[i] + (len[i + 1] - len[i]) * f; };
  if (r > SOFT0) { bend = SOFT_BEND + (HAIR - SOFT_BEND) * Math.min(1, (r - SOFT0) / (SOFT1 - SOFT0)); stretch = r / at(bend); }
  else {
    let i = 3; while (i < 39 && len[i + 1] > r) i++;
    if (len[i + 1] > r) { bend = MAX_BEND; ang = an[40]; stretch = r / len[40]; }
    else { const f = (len[i] - r) / Math.max(1e-6, len[i] - len[i + 1]); bend = ((i + f) / 40) * MAX_BEND; ang = an[i] + (an[i + 1] - an[i]) * f; }
  }
  const sg = limb.sign;
  _u.set(0, -Math.cos(ang), sg * Math.sin(ang)); // chord, in limb space
  _e.set(0, 0, -sg).addScaledVector(_u, sg * _u.z).normalize(); // side the elbow bulges to
  _w.crossVectors(_u, _e);
  _t.copy(target).multiplyScalar(1 / d);
  _p.copy(pole).addScaledVector(_t, -pole.dot(_t)); if (_p.lengthSq() < 1e-6) _p.copy(_X).addScaledVector(_t, -_t.x); _p.normalize();
  _tw.crossVectors(_t, _p);
  _ma.makeBasis(_t, _p, _tw); _mb.makeBasis(_u, _e, _w).transpose();
  out.q.setFromRotationMatrix(_ma.multiply(_mb)); out.bend = bend; out.stretch = stretch;
  return out;
}
