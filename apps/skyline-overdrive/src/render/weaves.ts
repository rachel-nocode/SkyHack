/**
 * Fine textures that are too small to sculpt, worked out on the model itself so they never swim.
 * The numbers match the weaves in `art/finishes.py`.
 */
export const WEAVES = /* glsl */ `
#define CARBON 1
#define LEATHER 2
#define MESH 3
#define BRUSHED 4
#define KNURLED 5
#define CAST 6
#define PERFORATED 7

struct Weave {
  /** How steeply the surface climbs along each axis of the model. */
  vec3 slope;
  float tone;
  float rough;
};

/** \`grainX\` and \`grainY\` are how far one pixel moves across the model. */
Weave weaveAt(vec3 grainX, vec3 grainY) {
  Weave w = Weave(vec3(0.0), 1.0, 0.0);
  float pixel = length(grainX) + length(grainY);
  if (vWeave == 0 || pixel > 0.008) return w;
  vec3 facing = abs(vFacing);
  bool side = facing.x >= max(facing.y, facing.z);
  bool top = !side && facing.y >= facing.z;
  vec2 cloth = side ? vLocal.zy : top ? vLocal.xz : vLocal.xy;
  vec2 slope = vec2(0.0);
  float size = 0.004;
  if (vWeave == CARBON) {
    vec2 tow = cloth / 0.005;
    vec2 cell = floor(tow);
    vec2 inside = fract(tow) - 0.5;
    bool lengthways = mod(cell.x + cell.y, 4.0) < 2.0;
    slope = -inside * (lengthways ? vec2(0.9, 0.25) : vec2(0.25, 0.9));
    w.tone = lengthways ? 1.9 : 0.75;
    size = 0.006;
  } else if (vWeave == LEATHER) {
    const float STEP = 0.0005;
    float high = textureLod(uNoise, cloth * 36.0, 0.0).g;
    float nextX = textureLod(uNoise, (cloth + vec2(STEP, 0.0)) * 36.0, 0.0).g;
    float nextY = textureLod(uNoise, (cloth + vec2(0.0, STEP)) * 36.0, 0.0).g;
    slope = (vec2(nextX, nextY) - high) / STEP * 0.0011;
    w.tone = 0.7 + high * 0.6;
    w.rough = (0.5 - high) * 0.2;
  } else if (vWeave == MESH) {
    vec2 inside = abs(fract(cloth / 0.006) - 0.5);
    float wire = smoothstep(0.30, 0.38, max(inside.x, inside.y));
    w.tone = mix(0.12, 1.7, wire);
    w.rough = 0.35 * (1.0 - wire);
    size = 0.005;
  } else if (vWeave == BRUSHED) {
    float streak = textureLod(uNoise, vec2(cloth.x * 2.0, cloth.y * 60.0), 0.0).b - 0.5;
    slope = vec2(0.0, streak * 0.16);
    w.tone = 1.0 + streak * 0.3;
    w.rough = streak * 0.3;
  } else if (vWeave == KNURLED) {
    vec2 inside = fract(vec2(cloth.x + cloth.y, cloth.x - cloth.y) / 0.0042) - 0.5;
    vec2 cut = sign(inside) * -0.42;
    slope = vec2(cut.x + cut.y, cut.x - cut.y);
    w.tone = 0.7 + smoothstep(0.5, 0.0, max(abs(inside.x), abs(inside.y))) * 0.9;
  } else if (vWeave == CAST) {
    float speck = textureLod(uNoise, cloth * 24.0, 0.0).b - 0.5;
    w.tone = 1.0 + speck * 0.5;
    w.rough = speck * 0.4;
  } else if (vWeave == PERFORATED) {
    // Rows of tiny air holes, every second row shifted by half a step.
    vec2 rows = cloth / vec2(0.0046, 0.0040);
    rows.x += mod(floor(rows.y), 2.0) * 0.5;
    float away = length((fract(rows) - 0.5) * vec2(0.0046, 0.0040));
    float skin = smoothstep(0.0007, 0.0012, away);
    float high = textureLod(uNoise, cloth * 36.0, 0.0).g;
    w.tone = mix(0.12, 0.75 + high * 0.5, skin);
    w.rough = 0.3 * (1.0 - skin) + (0.5 - high) * 0.16;
  }
  // Fades out before it gets too small to draw, or it would shimmer.
  float seen = 1.0 - smoothstep(size * 0.35, size, pixel);
  w.slope = (side ? vec3(0.0, slope.y, slope.x) : top ? vec3(slope.x, 0.0, slope.y) : vec3(slope, 0.0)) * seen;
  w.tone = mix(1.0, w.tone, seen);
  w.rough *= seen;
  return w;
}

/** Tips a normal by a slope on the model. \`spotX\` and \`spotY\` are how far one pixel moves in front of the camera. */
vec3 tip(vec3 facing, vec3 slope, vec3 grainX, vec3 grainY, vec3 spotX, vec3 spotY) {
  vec3 alongX = cross(spotY, facing);
  vec3 alongY = cross(facing, spotX);
  float area = dot(spotX, alongX);
  vec3 climb = sign(area) * (dot(slope, grainX) * alongX + dot(slope, grainY) * alongY);
  vec3 tipped = abs(area) * facing - climb;
  return dot(tipped, tipped) > 0.0 ? normalize(tipped) : facing;
}
`
