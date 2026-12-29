/** Small GLSL building blocks shared by every custom shader. */

export const HASH = /* glsl */ `
float hash11(float p) { p = fract(p * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
float hash21(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 hash22(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
`

/** Noise that repeats every \`period\` cells, so the baked textures tile without seams. */
export const TILE_NOISE = /* glsl */ `
${HASH}
float tileGradient(vec2 cell, vec2 offset, float period, float seed) {
  vec2 h = hash22(mod(cell, period) + seed * 17.13) * 2.0 - 1.0;
  return dot(h, offset);
}
float tileNoise(vec2 p, float period, float seed) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float a = tileGradient(i, f, period, seed);
  float b = tileGradient(i + vec2(1.0, 0.0), f - vec2(1.0, 0.0), period, seed);
  float c = tileGradient(i + vec2(0.0, 1.0), f - vec2(0.0, 1.0), period, seed);
  float d = tileGradient(i + vec2(1.0, 1.0), f - vec2(1.0, 1.0), period, seed);
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
float tileFbm(vec2 uv, float period, int octaves, float seed) {
  float sum = 0.0;
  float amp = 0.5;
  float total = 0.0;
  for (int i = 0; i < 8; i++) {
    if (i >= octaves) break;
    sum += amp * tileNoise(uv * period, period, seed + float(i));
    total += amp;
    amp *= 0.5;
    period *= 2.0;
  }
  return sum / total;
}
float tileCells(vec2 p, float period, float seed) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  float nearest = 8.0;
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 cell = vec2(float(x), float(y));
      vec2 point = hash22(mod(i + cell, period) + seed * 9.7);
      vec2 d = cell + point - f;
      nearest = min(nearest, dot(d, d));
    }
  }
  return sqrt(nearest);
}
/** Gravel seen from above. x: how far from the middle of the nearest stone, y: a random number for that stone. */
vec2 tileStones(vec2 p, float period, float seed) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 best = vec2(8.0, 0.0);
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 cell = vec2(float(x), float(y));
      vec2 id = mod(i + cell, period) + seed * 9.7;
      vec2 d = cell + hash22(id) * 0.8 + 0.1 - f;
      float away = dot(d, d);
      if (away < best.x) best = vec2(away, hash21(id + 3.7));
    }
  }
  return vec2(sqrt(best.x), best.y);
}
float tilePuffs(vec2 uv, float period, float seed) {
  float a = 1.0 - tileCells(uv * period, period, seed);
  float b = 1.0 - tileCells(uv * period * 2.0, period * 2.0, seed + 3.0);
  float c = 1.0 - tileCells(uv * period * 4.0, period * 4.0, seed + 7.0);
  return a * 0.58 + b * 0.28 + c * 0.14;
}
`
