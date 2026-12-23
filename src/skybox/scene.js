// Draws a skybox (spec.js) around the level. In play the pieces are merged by direction (six wedges, so what is behind the camera is
// skipped, plus one mesh for drifting clouds): at most eight draw calls with the meadow, however many pieces.
// While editing, each piece is its own object, so it can be picked and moved without a rebuild.
//
// createSkybox(parent, { time }) -> {
//   group, set(spec), spec, setEditing(on), pieces(), updatePiece(i, piece), objectFor(i), pick(raycaster) -> index | -1, mark(selected, hovered),
//   place(object, piece), ghost(piece | null), uniforms, stats(), dispose() }
// The group follows the view on X and Z (environment.js). Light, night and haze come in through `uniforms`, so one set of colours
// works for every sky preset, hour and weather. No fog, no shadows, no lights.
import * as THREE from 'three';
import { pieceGeometry, freePieceGeometry, skyboxPiece } from './pieces.js';
import { skyboxPieces, cleanSkybox } from './spec.js';
import { BASES } from './presets.js';

export const MEADOW_Y = -34, MEADOW_R = 462;
const rad = Math.PI / 180;

const COMMON = /* glsl */`
  uniform vec3 uTint, uShade, uHaze, uSun, uGrey; uniform float uHazeK, uNight, uOver, uTime;
  // the sky colour behind a point (the dome darkens a touch below the horizon)
  vec3 hazeAt(vec3 dir) { return uHaze * mix(1.0, 0.92, smoothstep(0.0, -0.25, dir.y)); }
  vec3 toned(vec3 c, float lit) { c *= mix(uShade, vec3(1.0), lit) * uTint; return mix(c, dot(c, vec3(0.3, 0.55, 0.15)) * uGrey, uOver * 0.62); }
  // haze goes on after the colour conversion, like the sky dome does it, so the far edge meets the sky in every look
  vec4 finish(vec3 c, float haze, vec3 dir) { vec4 o = linearToOutputTexel(vec4(c, 1.0)); return vec4(mix(o.rgb, linearToOutputTexel(vec4(hazeAt(dir), 1.0)).rgb, clamp(haze, 0.0, 1.0)), 1.0); }`;

const PIECE_VERT = /* glsl */`
  attribute vec3 aux; attribute float drift; uniform float uTime, uClouds; uniform vec3 uCenter;
  varying vec3 vCol, vN, vRel, vAux, vDir;
  void main() {
    vec4 w = modelMatrix * vec4(position, 1.0); vec3 n = mat3(modelMatrix) * normal; vec3 rel = w.xyz - uCenter;
    float a = drift * uTime, s = sin(a), c = cos(a); rel.xz = mat2(c, -s, s, c) * rel.xz; n.xz = mat2(c, -s, s, c) * n.xz;
    vCol = color; vAux = aux; vN = n; vRel = rel; w.xyz = rel + uCenter; vDir = w.xyz - cameraPosition;
    gl_Position = projectionMatrix * viewMatrix * w;
    if (aux.y > 0.5 && aux.y < 1.5 && uClouds < 0.5) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); // no clouds in space or under water
  }`;
const PIECE_FRAG = /* glsl */`
  varying vec3 vCol, vN, vRel, vAux, vDir; uniform vec4 uMark; ${COMMON}
  void main() {
    vec3 n = normalize(vN), c = vCol, dir = normalize(vDir); float d = length(vRel.xz), cloud = step(0.5, vAux.y) * step(vAux.y, 1.5), light = step(1.5, vAux.y);
    if (vAux.z > 0.0) { float f = fract(vAux.z), e = fwidth(vAux.z); c *= mix(0.93, 1.07, smoothstep(0.0, e, f) * (1.0 - smoothstep(0.5, 0.5 + e, f))); }
    float l = dot(n, normalize(mix(uSun, vec3(uSun.x * 0.5, 1.0, uSun.z * 0.5), cloud * 0.6)));
    float lit = max(smoothstep(-0.12, 0.16, l) * 0.8 + 0.2 * smoothstep(0.3, 0.9, l), light); lit = mix(lit, 1.0, cloud * 0.35);
    c = toned(c, lit);
    c = mix(c, vec3(1.0, 0.72, 0.28), vAux.x * uNight);
    // far things melt into the sky, and so do the feet of hills
    float h = smoothstep(110.0, 420.0, d), low = 1.0 - smoothstep(${(MEADOW_Y - 4).toFixed(1)}, ${(MEADOW_Y + 62).toFixed(1)}, vRel.y);
    float haze = uHazeK * (h * mix(0.56, 0.28, cloud) + h * low * 0.32 * (1.0 - cloud)) + light * 0.5;
    haze *= 1.0 - vAux.x * uNight * 0.6;
    gl_FragColor = finish(c, haze, dir);
    gl_FragColor.rgb = mix(gl_FragColor.rgb, uMark.rgb, uMark.a);
  }`;
const MEADOW_VERT = /* glsl */`
  varying vec3 vW, vRel; uniform vec3 uCenter;
  void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vRel = w.xyz - uCenter; gl_Position = projectionMatrix * viewMatrix * w; }`;
// The meadow's pattern stays put in the world (it slides past as you walk), and fades out before the hills, which travel with the view.
const MEADOW_FRAG = /* glsl */`
  varying vec3 vW, vRel; ${COMMON}
  float h2(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.13); }
  float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
  float edge(float e, float v) { float w = max(fwidth(v), 0.004); return smoothstep(e - w, e + w, v); }
  void main() {
    float d = length(vRel.xz); vec3 dir = normalize(vW - cameraPosition); float near = 1.0 - smoothstep(130.0, 330.0, d);
    vec2 p = vW.xz; float a = vn(p / 46.0) * 0.7 + vn(p / 19.0 + 7.0) * 0.3;
    vec3 lo = vec3(0.118, 0.468, 0.122), mid = vec3(0.196, 0.590, 0.140), hi = vec3(0.330, 0.694, 0.150);
    vec3 c = mix(mid, mix(mix(lo, mid, edge(0.40, a)), hi, edge(0.60, a)), near * 0.75 + 0.1);
    // round clumps of taller grass, and a few flowers
    vec2 q = p / 7.5, g = floor(q); float r = h2(g); vec2 o = fract(q) - 0.5 - (vec2(h2(g + 5.0), h2(g + 9.0)) - 0.5) * 0.5; float dd = length(o), nearer = 1.0 - smoothstep(70.0, 210.0, d);
    c = mix(c, c * 0.80, nearer * step(0.62, r) * (1.0 - edge(0.12 + r * 0.14, dd)));
    c = mix(c, r > 0.12 ? vec3(1.0, 0.95, 0.72) : vec3(1.0, 0.62, 0.66), nearer * step(r, 0.2) * (1.0 - edge(0.075, dd)));
    // slow cloud shadows
    float s = vn(p / 88.0 + vec2(uTime * 0.012, uTime * 0.004)); c *= 1.0 - 0.13 * edge(0.60, s) * near * (1.0 - uOver) * (1.0 - uNight);
    c = toned(c, 1.0);
    float hz = smoothstep(90.0, 400.0, d);
    gl_FragColor = finish(c, uHazeK * hz * 0.95, dir);
  }`;

export function createSkybox(parent, { time = { value: 0 } } = {}) {
  const U = {
    uTime: time, uCenter: { value: new THREE.Vector3() }, uTint: { value: new THREE.Color(1, 1, 1) }, uShade: { value: new THREE.Color(0.7, 0.78, 0.92) }, uHaze: { value: new THREE.Color(0xc6ecff) },
    uGrey: { value: new THREE.Color(0.9, 0.95, 1.05) }, uSun: { value: new THREE.Vector3(0.4, 0.8, 0.4) }, uHazeK: { value: 1 }, uNight: { value: 0 }, uOver: { value: 0 }, uClouds: { value: 1 },
  };
  const group = new THREE.Group(); group.name = 'skybox'; parent.add(group);
  const make = (mark) => new THREE.ShaderMaterial({ uniforms: { ...U, uMark: { value: mark } }, vertexShader: PIECE_VERT, fragmentShader: PIECE_FRAG, vertexColors: true, fog: false, toneMapped: false });
  const mat = make(new THREE.Vector4(0, 0, 0, 0)), matHover = make(new THREE.Vector4(1, 1, 1, 0.18)), matSel = make(new THREE.Vector4(1, 0.76, 0.15, 0.42)), matGhost = make(new THREE.Vector4(1, 1, 1, 0.38));
  const meadowMat = new THREE.ShaderMaterial({ uniforms: { ...U }, vertexShader: MEADOW_VERT, fragmentShader: MEADOW_FRAG, fog: false, toneMapped: false });
  const meadow = new THREE.Mesh(new THREE.CircleGeometry(MEADOW_R, 72).rotateX(-Math.PI / 2), meadowMat);
  meadow.position.y = MEADOW_Y; meadow.name = 'skyboxMeadow'; meadow.frustumCulled = false; meadow.renderOrder = -999; group.add(meadow);
  const WEDGES = 6;
  let spec = null, key = '', editing = false, merged = [], list = [], objs = [], ghostObj = null, sel = -1, hov = -1;

  // piece -> transform. Its front faces the level; `r` turns it from there.
  const place = (o, p) => {
    const a = p.a * rad; o.position.set(Math.sin(a) * p.d, MEADOW_Y + p.y, Math.cos(a) * p.d); o.rotation.set(0, a + Math.PI + (p.r || 0) * rad, 0); o.scale.set(p.f ? -p.s : p.s, p.s, p.s); o.updateMatrix(); return o;
  };
  const clear = () => { for (const m of merged) { group.remove(m); m.geometry.dispose(); } merged = []; for (const o of objs) if (o) group.remove(o); objs = []; };
  const single = (p, i) => {
    const g = pieceGeometry(p.k, p.c || 0); if (!g) return null;
    if (!g.attributes.drift) g.setAttribute('drift', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count), 1)); // still while you arrange them
    const o = new THREE.Mesh(g, mat); o.name = 'skyboxPiece'; o.userData.index = i; group.add(place(o, p)); return o;
  };
  const merge = () => { const bins = Array.from({ length: WEDGES + 1 }, () => []); for (const p of list) bins[p.m ? WEDGES : Math.floor((((p.a % 360) + 360) % 360) / (360 / WEDGES)) % WEDGES].push(p); bins.forEach((b, i) => mergeBin(b, i === WEDGES)); };
  const mergeBin = (list, drifts) => {
    const M = new THREE.Object3D(), NM = new THREE.Matrix3(), v = new THREE.Vector3(); let nv = 0, ni = 0; const use = [];
    for (const p of list) { const g = pieceGeometry(p.k, p.c || 0); if (g) { use.push([p, g]); nv += g.attributes.position.count; ni += g.index.count; } } if (!nv) return;
    const pos = new Float32Array(nv * 3), nor = new Int8Array(nv * 3), col = new Uint8Array(nv * 3), aux = new Float32Array(nv * 3), dr = new Float32Array(nv), idx = new Uint32Array(ni); let bv = 0, bi = 0;
    // back to front would waste fill: near pieces first, so what they hide is never shaded
    use.sort((A, B) => A[0].d - B[0].d);
    for (const [p, g] of use) {
      place(M, p); NM.getNormalMatrix(M.matrix); const P = g.attributes.position, N = g.attributes.normal, C = g.attributes.color, X = g.attributes.aux, I = g.index, w = -(p.m || 0) / Math.max(1, p.d);
      for (let i = 0; i < P.count; i++) {
        const k = (bv + i) * 3; v.fromBufferAttribute(P, i).applyMatrix4(M.matrix).toArray(pos, k); v.fromBufferAttribute(N, i).applyMatrix3(NM).normalize(); nor[k] = v.x * 127; nor[k + 1] = v.y * 127; nor[k + 2] = v.z * 127;
        v.fromBufferAttribute(C, i); col[k] = Math.sqrt(v.x) * 255 + 0.5; col[k + 1] = Math.sqrt(v.y) * 255 + 0.5; col[k + 2] = Math.sqrt(v.z) * 255 + 0.5; v.fromBufferAttribute(X, i).toArray(aux, k); dr[bv + i] = w;
      }
      for (let i = 0; i < I.count; i += 3) { idx[bi + i] = bv + I.getX(i); idx[bi + i + 1] = bv + I.getX(i + (p.f ? 2 : 1)); idx[bi + i + 2] = bv + I.getX(i + (p.f ? 1 : 2)); }
      bv += P.count; bi += I.count;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3, true)); g.setAttribute('color', new THREE.BufferAttribute(col, 3, true));
    g.setAttribute('aux', new THREE.BufferAttribute(aux, 3)); g.setAttribute('drift', new THREE.BufferAttribute(dr, 1)); g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.computeBoundingSphere();
    const o = new THREE.Mesh(g, matMerged); o.name = 'skyboxPieces'; o.frustumCulled = !drifts; o.renderOrder = -998; group.add(o); merged.push(o);
  };
  // the merged mesh stores colours as square roots in bytes (small, no banding in the darks); undo that in its own vertex shader
  const matMerged = make(new THREE.Vector4(0, 0, 0, 0)); matMerged.vertexShader = PIECE_VERT.replace('vCol = color;', 'vCol = color * color;');
  const paint = () => objs.forEach((o, i) => { if (o) o.material = i === sel ? matSel : i === hov ? matHover : mat; });
  const build = () => { clear(); if (!spec) return; meadow.visible = !!BASES[spec.base]?.floor; if (editing) { objs = list.map(single); paint(); } else merge(); };
  const api = {
    group, uniforms: U, place,
    get spec() { return spec; }, get editing() { return editing; }, get own() { return !!spec?.pieces; },
    // draw this skybox (null = nothing). Cheap when nothing changed. Returns true when it was rebuilt.
    set(next) {
      const s = cleanSkybox(next), k = s ? JSON.stringify(s) : ''; if (k === key) return false;
      key = k; spec = s; list = s ? skyboxPieces(s).map((p) => ({ ...p })) : []; group.visible = !!s; build(); return true;
    },
    setEditing(on) { on = !!on; if (on === editing) return; editing = on; sel = hov = -1; if (!on) api.ghost(null); build(); },
    pieces: () => list,
    // move or restyle one piece without touching the others (editing only)
    updatePiece(i, p) { const old = list[i], o = objs[i]; if (!old) return; list[i] = { ...p }; key = ''; if (!editing) return; if (o && old.k === p.k && (old.c || 0) === (p.c || 0)) place(o, p); else { if (o) group.remove(o); objs[i] = single(p, i); paint(); } },
    objectFor: (i) => objs[i] || null,
    pick(ray) { let best = -1, bd = Infinity; for (const hit of ray.intersectObjects(objs.filter(Boolean), false)) if (hit.distance < bd) { bd = hit.distance; best = hit.object.userData.index; } return best; },
    mark(selected = -1, hovered = -1) { if (selected === sel && hovered === hov) return; sel = selected; hov = hovered; paint(); },
    ghost(p) {
      const g = p && pieceGeometry(p.k, p.c || 0); if (!g) { if (ghostObj) group.remove(ghostObj); ghostObj = null; return null; }
      if (!ghostObj) { ghostObj = new THREE.Mesh(g, matGhost); group.add(ghostObj); } if (!g.attributes.drift) g.setAttribute('drift', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count), 1)); ghostObj.geometry = g; return place(ghostObj, p);
    },
    stats() { let tris = 0, calls = 0; group.traverse((o) => { if (o.isMesh && o.visible) { calls++; tris += (o.geometry.index?.count || o.geometry.attributes.position.count) / 3; } }); return { calls: group.visible ? calls : 0, tris: group.visible ? tris : 0, pieces: list.length, unknown: list.filter((p) => !skyboxPiece(p.k)).length }; },
    dispose() { clear(); api.ghost(null); parent.remove(group); meadow.geometry.dispose(); for (const m of [mat, matHover, matSel, matGhost, matMerged, meadowMat]) m.dispose(); freePieceGeometry(); },
  };
  group.visible = false;
  return api;
}
