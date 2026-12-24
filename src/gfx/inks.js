// Marks drawn in the shader, for patterns that keep their size in metres on a piece of any size. Every mark is a shape with an exact
// distance to its edge, and the edge is always one screen pixel soft: as clean close up on a hill-sized log as on a small one.
// Far away, a mark thinner than a pixel fades evenly into the colour around it, so the pattern never turns into noise.
// Used through terrainMaterial({ink}); the geometry's uv says where on the surface a point is.
const EDGE = /* glsl */`
// how much of a pixel a stroke covers: d = distance from its middle line, h = half its width, px = the size of a pixel, all in metres
float inkLine(float d, float h, float px){ px = max(px, 1e-5); return clamp((h - abs(d)) / px + 0.5, 0.0, 1.0) * min(1.0, 2.0 * max(h, 0.0) / px); }
float inkStep(float d){ return clamp(d / max(fwidth(d), 1e-5) + 0.5, 0.0, 1.0); } // 1 where d > 0
`;
export const BARK_STEP = 1024, BARK_PLANK = 1.15; // see barkUV
// Bark: uv = how far round (0..1), and how far along in metres. The number of planks is packed into the second.
// Lengths are measured as if every plank were BARK_PLANK wide, so the marks shrink on a log too thin for full-size ones.
export const barkUV = (round, along, planks, width) => [round, along * BARK_PLANK / width + planks * BARK_STEP];
export const BARK = { key: 'bark', glsl: EDGE + /* glsl */`
vec3 tbInk(vec2 uv, vec3 c){
  float N = floor(uv.y / ${BARK_STEP}.0 + 0.5), s = uv.y - N * ${BARK_STEP}.0, x = uv.x * N, W = ${BARK_PLANK};
  vec2 dx = vec2(dFdx(uv.x) * N * W, dFdx(uv.y)), dy = vec2(dFdy(uv.x) * N * W, dFdy(uv.y));
  float dark = 0.0, light = 0.0, base = floor(x), under = -9.0;
  for (int n = -1; n <= 2; n++) {
    float i = base + float(n), k = mod(i, N) * 2.39996;
    // a groove, wavering from end to end and swelling and thinning like a brush stroke
    float at = i + 0.24 * sin(s * 0.5 + k * 3.0) + 0.13 * sin(s * 1.15 + k * 5.0), lean = W * (0.12 * cos(s * 0.5 + k * 3.0) + 0.15 * cos(s * 1.15 + k * 5.0));
    vec2 across = vec2(1.0, -lean) / sqrt(1.0 + lean * lean);
    float d = (x - at) * W * across.x, px = length(vec2(dot(dx, across), dot(dy, across)));
    float h = 0.105 + 0.045 * sin(s * 0.83 + k * 7.0) + 0.02 * sin(s * 2.1 + k * 11.0);
    dark = max(dark, inkLine(d, h, px)); light = max(light, inkLine(d - h - 0.04, 0.04, px));
    if (d > 0.0) under = max(under, i);
    // a short stroke in the middle of the plank, pointed at both ends, here and there
    float cell = s / 3.7 + fract(k * 1.7), j = floor(cell), f = (cell - j - 0.5) * 3.7, pick = fract(sin(k * 12.9 + j * 78.2) * 437.5), len = 0.8 + 0.8 * fract(pick * 7.0);
    float e = (x - at - 0.5 - 0.16 * (pick - 0.5)) * W * across.x;
    if (pick > 0.72) dark = max(dark, inkLine(e, 0.06 * (1.0 - f * f / (len * len)), px));
  }
  float tone = fract(mod(under, N) * 0.618) - 0.5; // each plank its own shade, a little
  c *= 1.0 + 0.1 * tone;
  return mix(mix(c, min(c * 1.17, 1.0), light * (1.0 - dark)), c * vec3(0.5, 0.44, 0.42), dark);
}
` };
// Cut wood: uv = how far out, in rings (a ring is WOOD_RING metres wide on any but a thin log), and the angle.
export const WOOD_RING = 0.76;
export const WOOD = { key: 'wood', glsl: EDGE + /* glsl */`
vec3 tbInk(vec2 uv, vec3 c){
  float n = floor(uv.x + 0.5), k = n * 2.39996, a = uv.y, px = length(vec2(dFdx(uv.x), dFdy(uv.x))) * ${WOOD_RING};
  float bend = 0.05 * sin(a * 3.0 + k) + 0.03 * sin(a * 7.0 + k * 2.0), h = 0.055 + 0.022 * sin(a * 2.0 + k * 3.0) + 0.008 * sin(a * 5.0 + k);
  float ring = n < 0.5 ? 0.0 : inkLine((uv.x - n - bend) * ${WOOD_RING}, h, px), heart = inkStep(0.34 + 0.03 * sin(a * 3.0) - uv.x);
  return mix(c, c * vec3(0.8, 0.68, 0.53), max(ring, heart));
}
` };
// Dough: uv = metres below the icing's edge, and the height in the pale band that runs round the middle (its edges at -1 and 1).
export const DOUGH = { key: 'dough', glsl: EDGE + /* glsl */`
vec3 tbInk(vec2 uv, vec3 c){
  c = mix(c, mix(c, vec3(1.0, 0.86, 0.58), 0.62), inkStep(1.0 - abs(uv.y)));
  return mix(c, c * vec3(0.82, 0.7, 0.6), inkStep(0.13 - uv.x)); // the shade under the icing's lip
}
` };
