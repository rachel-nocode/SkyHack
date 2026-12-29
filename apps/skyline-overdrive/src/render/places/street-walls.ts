import * as THREE from 'three'
import { withAir } from '../atmosphere'
import { WINDOW_KIT } from './facade'
import { NEON_GLSL } from './neon-tubes'
import type { Painted } from './painted'
import { ROOM_GLSL } from './room-art'

/** Walls for a street so narrow that riders look right into the rooms: flats, offices, pods and moving screens, over a row of shops. */

export const FLATS = 0
export const OFFICES = 1
export const PODS = 2
export const SCREEN = 3

/** Height on the pattern where the road runs past. The first storey over the shops starts a bit higher. */
export const STREET = 96
export const SHOPS_TOP = 5.6

const HEADER = /* glsl */ `
flat varying vec3 vFacade;
varying vec2 vWall;
vec3 shining = vec3(0.0);
${WINDOW_KIT}
${NEON_GLSL}
${ROOM_GLSL}
/** How much of a stripe of half width \`reach\` one pixel sees. Pixels wider than the pattern see its average. */
float stripe(float x, float gap, float reach, float fine) {
  float off = abs(fract(x / gap) - 0.5) * gap;
  float edge = clamp(fine, 0.002, gap) * 0.7;
  return mix(smoothstep(reach + edge, reach - edge, off), reach * 2.0 / gap, smoothstep(gap * 0.3, gap, fine));
}

/** A painted room, seen through one spot on its window: \`wall\` is the picture on all of its walls. */
vec3 paintedRoom(float index, vec2 at, vec2 size, vec3 ray, float dist) {
  const float DEEP = 4.6;
  const float NEAR = 0.55;
  vec4 hit = lookInside(at, vec3(size, DEEP), ray);
  float lod = log2(max((dist + hit.z) * uPixel * TEXELS * 1.3, 1.0));
  float high = hit.y / size.y;
  vec3 c;
  if (hit.w < 0.5) {
    // The ceiling and the floor catch the colours of the wall next to them.
    c = picture(index, vec2(hit.x / size.x, high > 0.5 ? 0.97 : 0.06), max(lod, 3.0)).rgb * (high > 0.5 ? 1.25 : 0.45);
  } else {
    float along = hit.w > 1.5 ? hit.x / size.x : ray.x > 0.0 ? 1.0 - hit.z / DEEP : hit.z / DEEP;
    c = picture(index, vec2(along, high), lod).rgb * (hit.w > 1.5 ? 1.0 : 0.85);
  }
  vec2 near = at + ray.xy / max(ray.z, 0.05) * NEAR;
  float inside = step(0.0, near.x) * step(near.x, size.x) * step(0.0, near.y) * step(near.y, size.y);
  float shape = clamp((1.0 - picture(index, near / size, lod).a) * 2.0, 0.0, 1.0);
  return c * (1.0 - 0.9 * shape * inside);
}

/** A wall of small lamps. Posters take turns with a pattern, and everybody gets to see the one of the rider. */
vec3 screen(vec2 at, vec3 own, vec2 fine, float dist) {
  const float LAMP = 0.25;
  const vec2 POSTER = vec2(24.0, 21.0);
  vec2 lamp = (floor(at / LAMP) + 0.5) * LAMP;
  float t = uTime + vFacade.y * 60.0;
  float turn = floor(t / 9.0);
  float gone = t - turn * 9.0;
  float index = SHOP_PICTURES + HOME_PICTURES + (mod(turn, 2.0) < 0.5 ? 0.0 : 1.0 + floor(pick(vec2(turn, 3.0)) * (POSTER_PICTURES - 1.0)));
  vec2 on = lamp / POSTER;
  vec3 poster = picture(index, vec2(on.x, fract(on.y)), log2(max(dist * uPixel * 16.0, 1.0))).rgb * step(on.y, 1.0);
  // Between two posters, and above them, chevrons climb the wall.
  float climb = fract((lamp.y - abs(lamp.x - 12.0) * 0.7) / 9.0 - t * 0.55);
  vec3 pattern = mix(own, neon(fract(vFacade.z + 0.35)), clamp(lamp.y / 40.0, 0.0, 1.0)) * (smoothstep(0.45, 0.55, climb) * 0.75 + 0.05);
  float wipe = smoothstep(0.0, 0.7, gone - on.y * 0.5) * smoothstep(9.0, 8.3, gone + on.y * 0.5);
  vec3 c = mix(pattern, poster, wipe * step(on.y, 1.0));
  return c * stripe(at.x, LAMP, 0.09, fine.x) * stripe(at.y, LAMP, 0.09, fine.y) * 3.6;
}
`

const PATTERN = /* glsl */ `
{
  vec3 toEye = cameraPosition - vWorld;
  float dist = length(toEye);
  toEye /= dist;
  vec3 out_ = inverseTransformDirection(normal, viewMatrix);
  vec3 side = normalize(vec3(out_.z, 0.0, -out_.x) + vec3(1e-5, 0.0, 0.0));
  vec3 ray = vec3(dot(-toEye, side), -toEye.y, max(dot(toEye, out_), 0.02));
  float up = vWall.y - STREET;
  vec2 fine = fwidth(vWall);
  int style = int(vFacade.x + 0.5);
  vec3 own = neon(vFacade.z);
  bool shop = up > -1.4 && up < SHOPS_TOP;

  vec2 bay = shop ? vec2(5.4, 7.0) : style == FLATS ? vec2(3.0, 3.2) : style == OFFICES ? vec2(4.0, 3.6) : vec2(3.3, 3.3);
  vec2 reach = shop ? vec2(2.5, 2.3) : style == FLATS ? vec2(0.95, 0.85) : style == OFFICES ? vec2(1.93, 1.05) : vec2(1.2, 1.2);
  vec2 at = vec2(vWall.x, up - (shop ? -1.9 : SHOPS_TOP + 0.4));
  vec2 id = floor(at / bay);
  vec2 local = at - id * bay;
  vec2 sharp = 1.0 - smoothstep(bay * 0.18, bay * 0.6, fine);
  vec2 inside = smoothstep(reach + fine * 0.7, reach - fine * 0.7, abs(local - bay * 0.5));
  if (style == PODS && !shop) {
    float round_ = length(max(abs(local - bay * 0.5) - reach + 0.7, 0.0)) - 0.7;
    inside = mix(inside, vec2(smoothstep(fine.y, -fine.y, round_), 1.0), sharp.x);
  }
  vec2 cover = mix(reach * 2.0 / bay, inside, sharp);
  float glass = cover.x * cover.y;

  // Who is at home. Far off along the wall the rooms of one floor run together.
  float chance = pick(id), mood = pick(id + 5.0);
  float busy = pick(vec2(3.0, id.y));
  float on = mix(0.2 + 0.35 * busy, step(0.62 - busy * 0.3, chance), sharp.x);
  float index = SHOP_PICTURES + floor(mood * HOME_PICTURES);
  vec3 lamp = mix(vec3(1.0, 0.72, 0.48), neon(chance), step(0.8, fract(mood * 7.0)) * 0.7) * (0.8 + 1.2 * fract(mood * 13.0));
  vec3 average = vec3(0.3, 0.2, 0.14);
  vec2 low = vec2(0.0);
  vec2 size = bay;
  if (shop) {
    index = floor(chance * SHOP_PICTURES);
    on = 1.0 - 0.94 * step(0.94, mood);
    lamp = vec3(1.75);
    average = vec3(0.3, 0.2, 0.2);
    low = vec2(0.0, 1.2);
    size = vec2(5.4, 4.7);
  }
  vec3 room = average;
  if (sharp.x > 0.0) room = mix(room, paintedRoom(index, local - low, size, ray, dist), sharp.x);
  shining = lamp * on * room * glass;
  // Seen along the wall, the glass shows the lights across the street.
  float slant = pow(1.0 - clamp(dot(toEye, out_), 0.0, 1.0), 4.0);
  float across = textureLod(uNoise, vec2(vWall.x * 0.035 + toEye.y, vFacade.y + id.y * 0.13), 2.0).g;
  shining += mix(own, neon(fract(vFacade.y * 7.0)), across) * smoothstep(0.35, 0.75, across) * slant * glass * 0.5;

  float grime = texture2D(uNoise, vWall * vec2(0.03, 0.009) + vFacade.y).a;
  vec3 wall = mix(vec3(0.20, 0.16, 0.24), vec3(0.13, 0.17, 0.22), vFacade.y) * (0.55 + grime * 0.9);
  float board = smoothstep(4.35, 4.45, up) * smoothstep(5.45, 5.35, up);
  if (board > 0.0) {
    vec3 name = shopName(floor(chance * SHOP_PICTURES), vec2(local.x / 5.4, clamp(up - 4.4, 0.0, 1.0)), log2(max(dist * uPixel * TEXELS * 1.3, 1.0)));
    shining = mix(shining, name * 1.6 * on, board);
    glass = 0.0;
  }
  if (style == SCREEN && !shop && board == 0.0) {
    shining = screen(vec2(vWall.x, up - SHOPS_TOP - 1.2), own, fine, dist);
    glass = 0.6;
  }
  diffuseColor.rgb = wall * (1.0 - glass * 0.85);
  // The street throws its own colours up the walls.
  vec3 spill = mix(own, vec3(1.0, 0.3, 0.55), 0.35) * exp(-max(up - 4.0, 0.0) * 0.07) * 0.5 + uLampTone * 0.05;
  totalEmissiveRadiance += shining + wall * spill * (1.0 - glass);
}
`

export function streetWallMaterial(rooms: Painted): THREE.Material {
  const material = new THREE.MeshStandardMaterial({ metalness: 0, roughness: 0.7 })
  const numbers = { STREET, SHOPS_TOP, FLATS, OFFICES, PODS, SCREEN }
  const filled = Object.entries(numbers).reduce((glsl, [name, value]) =>
    glsl.replace(new RegExp(`\\b${name}\\b`, 'g'), name === 'STREET' || name === 'SHOPS_TOP' ? value.toFixed(1) : String(value)), PATTERN)
  return withAir(material, { key: 'street-walls', extend: (shader) => {
    shader.uniforms.uRooms = { value: rooms.texture }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 facade;\nflat varying vec3 vFacade;\nvarying vec2 vWall;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFacade = facade;\nvWall = uv;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${HEADER}`)
      .replace('#include <emissivemap_fragment>', filled)
      .replace('#include <fog_fragment>', /* glsl */ `
        #include <fog_fragment>
        float dist = length(vWorld - cameraPosition);
        gl_FragColor.rgb += shining * gleam(hazeTo(vWorld, cameraPosition, dist), dist);
      `)
  } })
}
