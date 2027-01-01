import * as THREE from 'three'
import { screenMaterial, type FullscreenPass } from './bake'

/**
 * The last safety net against flashing light, which can harm people with epilepsy. Big lights ask `dazzle.ts` first,
 * but smaller ones add up in ways nobody has thought of. So this looks at every finished picture and counts its flashes
 * the way the rule does: no more than three in a second, over a quarter of the picture, be it of light or of strong red.
 * When there have been enough it closes a little, like the iris of an eye, until the second is over.
 * It all happens on the graphics card. Asking the card what it has drawn would hold up the game.
 */

/** The picture is measured with this many samples, in this many pieces. Four by two of them are a quarter of it. */
const SAMPLES = { across: 96, down: 48 }
const PIECES = { across: 8, down: 4 }
/** Every place where a quarter fits. */
const QUARTERS = (PIECES.across / 2 + 1) * (PIECES.down / 2 + 1)
/** Each quarter has a column for its light and one for its red, and each column three rows: see `COUNT`. */
const MEMORY = { across: QUARTERS * 2, down: 3 }

const MEASURE = /* glsl */ `
uniform sampler2D uSamples;
const ivec2 SIZE = ivec2(${SAMPLES.across / PIECES.across}, ${SAMPLES.down / PIECES.down});
void main() {
  ivec2 corner = ivec2(gl_FragCoord.xy) * SIZE;
  vec4 sum = vec4(0.0);
  for (int y = 0; y < SIZE.y; y++) for (int x = 0; x < SIZE.x; x++) sum += texelFetch(uSamples, corner + ivec2(x, y), 0);
  gl_FragColor = sum / float(SIZE.x * SIZE.y);
}
`

/**
 * First row: the least and the most there has been since the last change, whether that was for more or for less,
 * and how far the iris is open. The other two: how many seconds ago the last eight changes were, newest first.
 */
const COUNT = /* glsl */ `
uniform sampler2D uPieces;
uniform sampler2D uBefore;
uniform float uStep;
const int QUARTERS = ${QUARTERS};
const int ACROSS = ${PIECES.across / 2 + 1};
/** How much more or less counts as a change, and how much more there may still be after enough of them. First for light and then for red, and a little stricter than the rule. */
const vec2 CLEARLY = vec2(0.085, 0.052);
const vec2 HELD = vec2(0.07, 0.042);
/** Share of the way it opens again in a second. */
const float REOPENS = 2.5;

bool red(int column) { return column >= QUARTERS; }
vec4 was(int column, int row) { return texelFetch(uBefore, ivec2(column, row), 0); }
float amount(int column) {
  int quarter = column % QUARTERS;
  ivec2 corner = ivec2(quarter % ACROSS, quarter / ACROSS);
  vec2 sum = vec2(0.0);
  for (int i = 0; i < ${PIECES.across}; i++) sum += texelFetch(uPieces, corner + ivec2(i % ${PIECES.across / 2}, i / ${PIECES.across / 2}), 0).rg;
  return (red(column) ? sum.g : sum.r) / ${PIECES.across.toFixed(1)};
}
void main() {
  ivec2 cell = ivec2(gl_FragCoord.xy);
  if (uStep < 0.0) {
    gl_FragColor = cell.y == 0 ? vec4(1.0, 0.0, 0.0, 1.0) : vec4(9.0);
    return;
  }
  float open = min(1.0, was(0, 0).a + uStep * REOPENS);
  for (int column = 0; column < QUARTERS * 2; column++) {
    vec4 since = was(column, 0);
    // After five changes one more flash would be too many. It may go dark, but not bright again.
    bool enough = since.z < 0.0 && was(column, 2).x < 1.0;
    if (enough) open = min(open, (since.x + (red(column) ? HELD.y : HELD.x)) / max(amount(column), 1e-4));
  }
  vec4 since = was(cell.x, 0);
  vec4 recent = was(cell.x, 1) + uStep, older = was(cell.x, 2) + uStep;
  float shown = amount(cell.x) * open;
  float least = min(since.x, shown), most = max(since.y, shown);
  float clearly = red(cell.x) ? CLEARLY.y : CLEARLY.x;
  // Nobody sees a flash between two pictures that are both very bright.
  float glare = red(cell.x) ? 2.0 : 0.8;
  bool more = since.z <= 0.0 && shown - least >= clearly && least < glare;
  bool less = since.z >= 0.0 && most - shown >= clearly && shown < glare;
  if (more || less) {
    older = vec4(recent.w, older.xyz);
    recent = vec4(0.0, recent.xyz);
    least = most = shown;
  }
  float way = more ? 1.0 : less ? -1.0 : since.z;
  gl_FragColor = cell.y == 0 ? vec4(least, most, way, open) : min(cell.y == 1 ? recent : older, vec4(9.0));
}
`

/** For the shader that finishes the picture: how far the iris is open. 1 is all the way. */
export const IRIS = /* glsl */ `
uniform sampler2D uIris;
float iris() { return texelFetch(uIris, ivec2(0), 0).a; }
/** What the iris wants to know about a colour on the screen: its light, and how much strong red there is in it. */
vec4 measured(vec3 color) {
  vec3 light = pow(color, vec3(2.2));
  bool strong = light.r >= 0.8 * (light.r + light.g + light.b);
  return vec4(dot(light, vec3(0.2126, 0.7152, 0.0722)), strong ? light.r - light.g - light.b : 0.0, 0.0, 1.0);
}
`

const target = ({ across, down }: { across: number; down: number }) => new THREE.WebGLRenderTarget(across, down, {
  type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter,
})

export class Iris {
  private readonly samples = target(SAMPLES)
  private readonly pieces = target(PIECES)
  /** What it remembers, and the page it writes that down on next time. */
  private memory = target(MEMORY)
  private blank = target(MEMORY)
  private readonly measure = screenMaterial(MEASURE, { uSamples: { value: this.samples.texture } })
  private readonly count = screenMaterial(COUNT, { uPieces: { value: this.pieces.texture }, uBefore: { value: null }, uStep: { value: -1 } })
  /** When it last looked. Before the first time there is nothing to remember. */
  private seen: number | null = null

  /** Looks at the picture after `watched` seconds, which `gauge` draws with `measured`. Gives back what `iris` reads from. */
  look(renderer: THREE.WebGLRenderer, pass: FullscreenPass, gauge: THREE.Material, watched: number): THREE.Texture {
    const { samples, pieces, measure, count, memory, blank } = this
    const { uBefore, uStep } = count.uniforms
    uBefore.value = memory.texture
    uStep.value = this.seen === null ? -1 : watched - this.seen
    pass.render(renderer, gauge, samples)
    pass.render(renderer, measure, pieces)
    pass.render(renderer, count, blank)
    this.seen = watched
    this.memory = blank
    this.blank = memory
    return blank.texture
  }

  compile(renderer: THREE.WebGLRenderer, pass: FullscreenPass, gauge: THREE.Material): void {
    pass.compile(renderer, gauge, this.samples)
    pass.compile(renderer, this.measure, this.pieces)
    pass.compile(renderer, this.count, this.memory)
  }

  dispose(): void {
    for (const thing of [this.samples, this.pieces, this.memory, this.blank, this.measure, this.count]) thing.dispose()
  }
}
