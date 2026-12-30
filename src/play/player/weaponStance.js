import * as THREE from 'three';
// How Lad stands with the remade weapons (a weapon names one with `stance`). The numbers come from the approved views in the Remodel gallery:
// chest, head, and where the weapon is, in metres round his feet, facing +Z; hands are told in the weapon's own space, so they stay on it
// whichever way he aims. at: middle of the mitten, dir: where the fingers point, thumb: where the thumb points, pole: where the elbow goes.
// carry: [at, turn] while he runs and is not aiming. Each has up to two frames: [at rest, fully drawn] for the Bow and Slingshot, [ready, pump back] for the shotgun, [ready, rope pulls] for the hook.
const V = (a) => new THREE.Vector3(...a), Q = (a) => new THREE.Quaternion(...a).normalize();
const frame = ({ chest, head, at, turn, main, off }) => ({ chest: Q(chest), head: Q(head), at: V(at), turn: Q(turn), main: main.map(V), off: off?.map(V) });
const S = (o) => ({ ...o, frames: o.frames.map(frame), ...(o.carry && { carry: { at: V(o.carry[0]), turn: new THREE.Quaternion().setFromEuler(new THREE.Euler(...o.carry[1], 'YXZ')) } }) });
export const STANCES = {
  bow: S({ feet: [[0.15, -0.13, 0.6], [0.16, 0.12, -0.2]], kick: 0.4, frames: [ // side-on like an archer, the string beside his face
    { chest: [0.127, -0.527, -0.16, 0.825], head: [0.034, -0.246, -0.045, 0.968], at: [-0.178, 0.699, 0.555], turn: [-0.02, 0.096, 0.203, 0.974], main: [[-0.851, 0.38, 0.361], [0.033, 0.726, -0.687], [0, 0, -1]], off: [[-0.001, 0.166, -0.356], [-0.794, 0.108, 0.598], [0.605, 0.232, 0.761], [-0.1, 0.1, -1]] },
    { chest: [0.118, -0.714, -0.124, 0.679], head: [0.034, -0.246, -0.045, 0.968], at: [-0.28, 0.702, 0.642], turn: [-0.007, 0.043, 0.164, 0.985], main: [[-0.736, 0.198, 0.647], [-0.658, 0.014, -0.753], [0, 0, -1]], off: [[0.033, 0.156, -0.646], [-0.951, 0.208, 0.23], [0.297, 0.394, 0.87], [0.1, 0.1, -1]] }] }),
  slingshot: S({ feet: [[0.17, -0.17, 0.95], [0.14, 0.16, -0.46]], kick: 0.5, frames: [
    { chest: [0.006, -0.739, -0.089, 0.668], head: [0.007, -0.05, -0.049, 0.997], at: [-0.326, 0.488, 0.189], turn: [0, 0, 0.174, 0.985], main: [[-0.999, 0, -0.044], [0, 1, 0], [0.2, -1, 0]], off: [[0.088, 0.362, -0.196], [-0.902, 0.255, 0.349], [0.414, 0.279, 0.866], [0.2, -1, -0.5]] },
    { chest: [-0.014, -0.745, -0.059, 0.664], head: [-0.005, -0.075, -0.07, 0.995], at: [-0.337, 0.483, 0.199], turn: [0, 0, 0.174, 0.985], main: [[-1, 0, 0.018], [0, 1, 0], [0.2, -1, 0]], off: [[0.088, 0.374, -0.396], [-0.902, 0.255, 0.349], [0.414, 0.279, 0.866], [0.2, -1, -0.5]] }] }),
  blaster: S({ carry: [[0.5, 0.64, 0.17], [0.3, -0.1, 0]], frames: [{ chest: [0.032, -0.198, -0.036, 0.979], head: [0.028, -0.02, 0.002, 0.999], at: [0.629, 0.759, 0.223], turn: [0, 0, -0.07, 0.998], main: [[0.967, 0.039, 0.25], [-0.243, -0.135, 0.961], [0.3, -0.6, -0.6]] }] }),
  hook: S({ carry: [[0.5, 0.64, 0.14], [0.25, -0.1, 0]], frames: [
    { chest: [0.015, 0.025, 0.015, 0.999], head: [-0.003, 0.04, 0.071, 0.997], at: [0.594, 0.774, 0.159], turn: [0, 0, 0, 1], main: [[0.9, -0.059, 0.432], [-0.382, 0.368, 0.848], [0.3, -0.6, -0.6]] },
    { chest: [-0.084, 0.026, 0.013, 0.996], head: [-0.102, 0.047, 0.07, 0.991], at: [0.595, 0.791, 0.088], turn: [0, 0, 0, 1], main: [[0.905, -0.015, 0.426], [-0.351, 0.538, 0.766], [0.3, -0.6, -0.6]] }] }),
  shotgun: S({ carry: [[0.4, 0.56, 0.12], [-0.4, -0.75, 0]], feet: [[0.135, 0.13, -0.38], [0.13, -0.14, 0.82]], frames: [
    { chest: [0.129, 0.527, -0.008, 0.84], head: [0.105, 0.047, -0.046, 0.992], at: [0.475, 0.58, -0.01], turn: [-0.02, 0.1, 0.002, 0.995], main: [[0.61, -0.609, 0.506], [0.719, 0.159, -0.677], [0.6, -0.5, -0.8]], off: [[-0.183, 0.003, 0.335], [0.883, -0.375, 0.282], [0.207, 0.851, 0.483], [-0.6, -1, -0.2]] },
    { chest: [0.113, 0.414, -0.022, 0.903], head: [0.09, 0.048, -0.04, 0.994], at: [0.475, 0.571, -0.045], turn: [-0.045, 0.1, 0.004, 0.994], main: [[0.54, -0.689, 0.483], [0.713, 0.07, -0.698], [0.6, -0.5, -0.8]], off: [[-0.225, 0.021, 0.251], [0.913, -0.388, 0.127], [0.29, 0.836, 0.467], [-0.6, -1, -0.8]] }] }),
  // it leans back beside his shoulder, clear of his hat
  mallet: S({ rest: true, frames: [{ chest: [0.01, 0, 0, 1], head: [0, 0, 0, 1], at: [0.457, 0.733, 0.327], turn: [-0.389, -0.063, -0.286, 0.873], main: [[0.804, -0.366, 0.468], [-0.035, 0.757, 0.652], [0.5, -0.6, -0.5]] }] }),
};

const { clamp, smoothstep } = THREE.MathUtils, step = (a, b, x) => smoothstep(x, a, b), X = new THREE.Vector3(1, 0, 0), Z = new THREE.Vector3(0, 0, 1), WAIST = 0.43125;
const ROLL = new Set(['roll', 'rollout', 'jump3', 'pound', 'poundjump', 'spin', 'airspin', 'twirl', 'swim']);
const _q = new THREE.Quaternion(), _r = new THREE.Quaternion(), _p = new THREE.Vector3(), _d = new THREE.Vector3(), _t = new THREE.Vector3(), _palm = new THREE.Vector3(), _pole = new THREE.Vector3();
const HIP = new THREE.Vector3(-0.46, 0.52, 0.05), KNOB = [[-0.13, 0.12, 0.06], [0.95, 0, 0.3], [0, 1, 0]].map(V); // where a new arrow or pebble comes from; where the other hand works in a reload
export const pumpAt = (shot) => step(0.16, 0.32, shot) * (1 - step(0.4, 0.56, shot));

export class WeaponStance {
  constructor() { this.w = 0; this.c = 0; this.f = 0; this.pitch = 0; this.shot = 9; this.chest = new THREE.Quaternion(); this.head = new THREE.Quaternion(); this.turn = new THREE.Quaternion(); this.at = new THREE.Vector3(); this.S = null; }
  // A: LadAnim. Sets both hand contacts; returns false when he is not in this stance now
  pose(A, dt, p, st) {
    const m = A.m, S = STANCES[m.heldRec?.stance], L = m.weaponLive; if (!S || !L) { this.w = 0; this.S = null; return false; }
    if (S !== this.S) { this.S = S; this.w = 0; this.f = 0; this.c = 0; this.pitch = 0; }
    const pull = L.hook && L.grapple, aim = m.aimOn || m.drawOn || m.recoilT > 0 || L.shot < 0.6 || pull || m.reloadT > 0, calm = st === 'idle' && !p.mounted;
    const want = m.swingA || (ROLL.has(st) && !pull && !(aim && st === 'swim')) ? 0 : S.rest ? 1 : aim || (S.carry && !p.mounted) ? 1 : 0;
    this.w += (want - this.w) * (1 - Math.exp(-dt / (m.swingA ? 0.02 : 0.05))); if (this.w < 0.004 && !want) { this.w = 0; return false; }
    // how far drawn: it follows the string, and after the shot he keeps his place a moment before he lets the next one down
    const goal = S === STANCES.shotgun ? pumpAt(L.shot) : S === STANCES.hook ? +!!pull : L.shot < 0.3 ? this.f : L.charge;
    this.f += (goal - this.f) * (S === STANCES.shotgun || L.charge > 0 ? 1 : 1 - Math.exp(-dt / 0.09));
    this.c += ((S.carry && !aim && !calm ? 1 : 0) - this.c) * (1 - Math.exp(-dt / (aim ? 0.03 : 0.08))); const c = this.c;
    const a = S.frames[0], b = S.frames[1] || a, f = this.f, kick = step(0, 0.04, L.shot) * (1 - step(0.06, 0.28, L.shot)) * (S.kick ?? 1), load = m.reloadT > 0 ? Math.sin((1 - m.reloadT / m.reloadDur) * Math.PI) : 0;
    let up = S.rest ? 0 : m.aimOn ? clamp(-(m.ctx.camera?.pitch ?? 0.3) + 0.3, -0.9, 0.9) : 0; if (pull) up = clamp(L.up, -1.2, 1.3);
    this.pitch += (up - this.pitch) * (1 - Math.exp(-dt / 0.05)); const body = clamp(this.pitch, -0.4, 0.4), rest = this.pitch - body;
    _q.setFromAxisAngle(X, -body);
    this.chest.slerpQuaternions(a.chest, b.chest, f).premultiply(_q); this.head.slerpQuaternions(a.head, b.head, f).premultiply(_r.setFromAxisAngle(X, clamp(-this.pitch, -0.6, 0.45)));
    this.at.lerpVectors(a.at, b.at, f); this.at.y += 0.03 * kick - WAIST; this.at.z -= 0.055 * kick; this.at.applyQuaternion(_q); this.at.y += WAIST;
    this.turn.slerpQuaternions(a.turn, b.turn, f).premultiply(_r.setFromAxisAngle(X, -0.16 * kick - 0.45 * load - rest)).premultiply(_q); if (load) this.turn.multiply(_r.setFromAxisAngle(Z, 0.45 * load));
    if (c > 0.001) { const s = (A.m.tgt.armRX || 0) * 0.07; _p.copy(S.carry.at); _p.y += Math.abs(s); _p.z -= s; this.at.lerp(_p, c); this.turn.slerp(S.carry.turn, c); } // it swings a little with his steps
    if (this.w < 0.5 && !want) return true; // on the way out the hands go back to the ordinary pose by themselves
    const mix = (i, k) => _t.lerpVectors(a[k][i], b[k][i], f).applyQuaternion(this.turn);
    const put = (j, at, d, t, pole, o) => { // the back of the hand follows from fingers and thumb
      _d.copy(d); _palm.copy(d).negate().cross(t).multiplyScalar(j ? -1 : 1); A.hand(j, j ? at.x : -at.x, at.y, at.z, { tag: 'weapon', fast: true, dir: _d, palm: _palm, pole, ...o });
    };
    const d0 = mix(0, 'main').clone(), t0 = mix(1, 'main').clone(); _pole.lerpVectors(a.main[2], b.main[2], f); put(1, this.at, d0, t0, _pole, null);
    if (a.off) {
      _p.copy(mix(0, 'off')).add(this.at); const d1 = mix(1, 'off').clone(), t1 = mix(2, 'off').clone(); let k = 1;
      if (S.feet && S !== STANCES.shotgun && L.shot < 0.5) { const s = L.shot, back = step(0, 0.08, s), down = step(0.1, 0.24, s), on = step(0.27, 0.42, s); _p.z -= 0.05 * back * (1 - down); _p.lerp(HIP, down * (1 - on)); } // he lets go, fetches the next one at his belt and sets it on the string
      _pole.lerpVectors(a.off[3], b.off[3], f); put(0, _p, d1, t1, _pole, { k });
    } else if (load) { _p.copy(KNOB[0]).applyQuaternion(this.turn).add(this.at); put(0, _p, _t.copy(KNOB[1]).applyQuaternion(this.turn).clone(), _t.copy(KNOB[2]).applyQuaternion(this.turn).clone(), _pole.set(-0.6, -1, 0), { k: load }); }
    if (S.feet && aim && calm && p.grounded) for (const j of [0, 1]) { const [x, z, yaw] = S.feet[j]; A.foot(j, x, z, { yaw, tag: 'aim' }); }
    return true;
  }
  // after the ordinary joints are set, before the arms are solved
  body(m) { if (!this.w) return; const w = this.S.rest ? 0 : this.w * (1 - this.c); if (!w) return; m.torso.quaternion.slerp(this.chest, w); _q.copy(m.torso.quaternion).invert().multiply(this.head); m.head.quaternion.slerp(_q, w); }
  // after the arms are solved: the weapon points where the stance says, whatever the wrist does
  weapon(m) {
    if (!this.w) return; const g = m.grip; m.bodyG.updateWorldMatrix(true, true); m.bodyG.getWorldQuaternion(_q); g.parent.getWorldQuaternion(_r).invert().multiply(_q).multiply(this.turn);
    this.rest ??= new THREE.Euler(); this.rest.copy(g.rotation); this.held = true; g.quaternion.slerp(_r, this.w);
  }
  restore(m) { if (this.held) { m.grip.rotation.copy(this.rest); this.held = false; } }
}
