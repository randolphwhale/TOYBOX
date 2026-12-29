// How much of Lad is hidden, and how much of the screen something right at the lens fills. Measured on the picture itself, so it
// counts what is really drawn (leaves, banners and moving things included), whatever collision the pieces have.
//
// How: small patches are tested against the depth of the drawn world with the graphics card's own visibility queries. They draw nothing.
//  - HIM: 18 patches spread over his body, tested just before he is drawn himself. A patch is covered when no pixel of it shows.
//  - LENS: a 5 x 4 grid over the screen, `near` metres from the lens. A patch is filled when something nearer covers all of it. Only
//    tested while he is mostly covered.
// A round of patches goes out every few frames and the answers arrive a frame or two later without waiting for the graphics card.
//
// w's rules, with a gap between on and off so that neither flickers:
//   covered  he is MOSTLY covered: on at 75 % of him, off below 60 %
//   filled   covered, and one or more pieces very close to the lens fill MOST of the screen: on at 65 % of it, off below 45 %
//
// const c = createCover();
//   c.update(dt, { scene, camera, foot, up, side, scale, height, near, open, live })   every frame, before the draw
//       foot / up / side: his feet, his up and the screen's sideways as unit vectors; open: the peephole is open now;
//       height: from his feet to the top of his hat;
//       live = false: nothing to measure (he is not drawn)
//   c.hidden, c.fill   the last measurements, 0..1 ; c.covered, c.filled ; c.reset() ; c.dispose()
import * as THREE from 'three';
import { SHAPE_ORDER, BIAS } from './silhouette.js';

export const COVER_ON = 0.75, COVER_OFF = 0.6, FILL_ON = 0.65, FILL_OFF = 0.45;
const EVERY = 4, GIVE_UP = 30; // frames between rounds; frames to wait for an answer (a lost context, a paused picture)
// [sideways in metres, up as a share of his height with his hat on]; the wide rows are his head
const BODY = [];
for (const [y, x] of [[0.08, 0.13], [0.24, 0.17], [0.4, 0.24], [0.56, 0.3], [0.72, 0.3], [0.87, 0.16]]) for (const s of [-1, 0, 1]) BODY.push([s * x, y]);
const GRID = [];
for (const x of [-0.8, -0.4, 0, 0.4, 0.8]) for (const y of [-0.75, -0.25, 0.25, 0.75]) GRID.push([x, y]);

const VS = `
attribute vec2 at;
uniform vec3 uFoot;
uniform vec3 uUp;
uniform vec3 uSide;
uniform float uSize;
uniform float uPx;
uniform vec2 uVp;
void main() {
  vec4 mv = viewMatrix * vec4(uFoot + uSide * at.x + uUp * at.y, 1.0);
  if (projectionMatrix[3][3] > 0.5) mv.z += ${BIAS}; // (an orthographic lens)
  else mv.xyz *= max(0.05, 1.0 - ${BIAS} / max(length(mv.xyz), 0.001));
  vec4 c = projectionMatrix * mv;
  vec2 r = max(vec2(projectionMatrix[0][0], projectionMatrix[1][1]) * uSize, uPx / uVp * c.w);
  gl_Position = c + vec4(position.xy * r, 0.0, 0.0);
}`;
const VS_LENS = `
attribute vec2 at;
uniform float uNear;
void main() {
  vec4 c = projectionMatrix * vec4(0.0, 0.0, -uNear, 1.0);
  gl_Position = vec4(at + position.xy * vec2(0.03, 0.05), c.z / c.w, 1.0);
}`;
const FS = 'void main() { gl_FragColor = vec4(1.0); }';

// (a class, not an object literal: the bundler took a literal's `state` for a constant and threw the queries away)
class Patch {
  constructor(mesh, x, y, body) { this.mesh = mesh; this.x = x; this.y = y; this.body = body; this.query = null; this.set('idle'); }
  set(state) { this.state = state; } // idle, armed (goes out with the next picture), asking, sent
}
const _p = new THREE.Vector3(), _vp = new THREE.Vector4();
export function createCover() {
  const U = { uFoot: { value: new THREE.Vector3() }, uUp: { value: new THREE.Vector3(0, 1, 0) }, uSide: { value: new THREE.Vector3(1, 0, 0) }, uSize: { value: 0.06 }, uPx: { value: 4 }, uVp: { value: new THREE.Vector2(1, 1) }, uNear: { value: 2 } };
  const material = (vertexShader) => {
    const m = new THREE.ShaderMaterial({ uniforms: U, vertexShader, fragmentShader: FS, colorWrite: false, depthWrite: false, side: THREE.DoubleSide, fog: false });
    m.name = 'tbCover'; m.userData.noBatch = true; m.userData.noOccDither = true;
    return m;
  };
  const bodyMat = material(VS), lensMat = material(VS_LENS), group = new THREE.Group();
  group.name = 'cover'; group.userData.noBatch = true;
  let home = null, camera = null, gl = null, open = false, asked = 0, age = 0, wait = 0;
  const patch = ([x, y], mat, body) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    g.setAttribute('at', new THREE.BufferAttribute(new Float32Array(12), 2));
    for (let i = 0; i < 6; i++) g.attributes.at.setXY(i, x, y);
    const mesh = new THREE.Mesh(g, mat), P = new Patch(mesh, x, y, body);
    mesh.renderOrder = SHAPE_ORDER - 0.5; mesh.frustumCulled = false; mesh.visible = false; mesh.userData.noBatch = true; mesh.raycast = () => {};
    mesh.onBeforeRender = (renderer, scene, cam) => {
      if (P.state !== 'armed' || cam !== camera) return;
      if (!gl) { gl = renderer.getContext(); gl.canvas.addEventListener('webglcontextlost', lost); }
      renderer.getCurrentViewport(_vp); U.uVp.value.set(_vp.z, _vp.w);
      P.query ||= gl.createQuery();
      gl.beginQuery(gl.ANY_SAMPLES_PASSED, P.query); P.set('asking');
    };
    mesh.onAfterRender = () => { if (P.state === 'asking') { gl.endQuery(gl.ANY_SAMPLES_PASSED); P.set('sent'); } };
    group.add(mesh);
    return P;
  };
  const body = BODY.map((at) => patch(at, bodyMat, true)), lens = GRID.map((at) => patch(at, lensMat, false)), all = [...body, ...lens];
  const lost = () => { for (const P of all) P.query = null; stop(); }; // a reset of the graphics card: the old queries mean nothing to the new context
  const stop = () => { for (const P of all) { P.set('idle'); P.mesh.visible = false; } asked = 0; };

  const api = {
    hidden: 0, fill: 0, covered: false, filled: false,
    reset() { stop(); wait = 0; api.take(0, 0); },
    // one finished round
    take(hidden, fill) {
      api.hidden = hidden; api.fill = fill;
      api.covered = hidden >= (api.covered ? COVER_OFF : COVER_ON);
      api.filled = api.covered && fill >= (api.filled ? FILL_OFF : FILL_ON);
    },
    update(dt, o) {
      if (!o.scene || o.live === false) { if (asked || api.hidden) api.reset(); return; }
      if (home !== o.scene) { stop(); home = o.scene; home.add(group); } // (a world's `scene` may hand things on to another parent)
      camera = o.camera;
      U.uFoot.value.copy(o.foot); U.uUp.value.copy(o.up); U.uSide.value.copy(o.side).multiplyScalar(o.scale); U.uUp.value.multiplyScalar(o.height); U.uSize.value = 0.06 * o.scale; U.uNear.value = o.near;
      if (asked) {
        const mine = all.filter((P) => P.state !== 'idle');
        if (mine.some((P) => P.state !== 'sent')) { if (++age > GIVE_UP) stop(); return; } // not drawn yet
        for (const P of mine) P.mesh.visible = false;
        if (gl.isContextLost()) { stop(); return; }
        if (!mine.every((P) => gl.getQueryParameter(P.query, gl.QUERY_RESULT_AVAILABLE))) { if (++age > GIVE_UP) stop(); return; }
        const share = (list) => { let n = 0, hit = 0; for (const P of list) if (P.state === 'sent') { n++; const passed = !!gl.getQueryParameter(P.query, gl.QUERY_RESULT); if (P.body && open ? passed : !passed) hit++; } return n >= 5 ? hit / n : 0; };
        const hidden = share(body), fill = share(lens);
        stop(); wait = EVERY; api.take(hidden, fill);
      }
      if (--wait > 0) return;
      // Through the open peephole he shows between the dots of the piece that hides him. While it is open a patch therefore counts as
      // covered when ANY pixel of it is hidden, or the hole would close itself.
      open = !!o.open; bodyMat.depthFunc = open ? THREE.GreaterDepth : THREE.LessEqualDepth;
      camera.updateMatrixWorld(); age = 0;
      for (const P of body) {
        _p.copy(U.uFoot.value).addScaledVector(U.uSide.value, P.x).addScaledVector(U.uUp.value, P.y).project(camera);
        if (Math.abs(_p.x) < 1 && Math.abs(_p.y) < 1 && _p.z < 1) { P.set('armed'); P.mesh.visible = true; asked++; }
      }
      if (api.covered) for (const P of lens) { P.set('armed'); P.mesh.visible = true; asked++; }
      if (!asked) api.take(0, 0);
    },
    dispose() {
      stop(); gl?.canvas.removeEventListener('webglcontextlost', lost); group.parent?.remove(group); bodyMat.dispose(); lensMat.dispose();
      for (const P of all) { P.mesh.geometry.dispose(); if (P.query) gl?.deleteQuery(P.query); }
    },
  };
  return api;
}
