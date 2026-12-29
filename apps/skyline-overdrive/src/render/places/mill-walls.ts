import * as THREE from 'three'
import { withAir } from '../atmosphere'

/** Walls for the halls of a steel mill: ribbed steel with bands of dirty windows, and fire behind them. */

const HEADER = /* glsl */ `
flat varying vec3 vFacade;
varying vec2 vWall;
vec3 furnaceLight = vec3(0.0);
float roll(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233)) + vFacade.y * 41.7) * 43758.5453); }
/** 1 between two heights, with edges as soft as one pixel. */
float between(float at, float low, float high, float soft) { return smoothstep(low - soft, low + soft, at) * smoothstep(high + soft, high - soft, at); }
`

const PATTERN = /* glsl */ `
  vec2 fine = fwidth(vWall);
  // Columns every nine metres, a band of windows on every floor, panes a metre wide.
  float bay = vWall.x / 9.0;
  float floorHeight = 15.0;
  float level = vWall.y / floorHeight;
  float column = 1.0 - between(fract(bay), 0.05, 0.95, fine.x / 9.0);
  float band = between(fract(level), 0.36, 0.84, fine.y / floorHeight) * (1.0 - column);
  vec2 pane = vWall / vec2(1.0, 1.44);
  vec2 inPane = fract(pane);
  float bars = between(inPane.x, 0.07, 0.93, fine.x) * between(inPane.y, 0.06, 0.94, fine.y / 1.44);
  float sharp = 1.0 - smoothstep(0.3, 1.0, max(fine.x, fine.y));
  float glass = band * mix(0.8, bars, sharp);

  float ribs = 0.5 + 0.5 * sin(vWall.x * 14.0);
  float runs = texture2D(uNoise, vec2(vWall.x * 0.09, vWall.y * 0.014) + vFacade.y).a;
  float patches = texture2D(uNoise, vWall * 0.03 + vFacade.y * 3.0).a;
  vec3 steel = mix(vec3(0.30, 0.23, 0.19), vec3(0.24, 0.27, 0.28), vFacade.z);
  steel = mix(steel, vec3(0.25, 0.09, 0.035), smoothstep(0.42, 0.72, runs * 0.6 + patches * 0.5) * 0.8);
  steel *= mix(0.86, 0.7 + ribs * 0.4, sharp * (1.0 - column)) * (1.0 + column * 0.35);
  diffuseColor.rgb = steel * (1.0 - glass);

  // Whatever burns inside is low down, so the bottom panes are the brightest.
  vec2 room = vec2(floor(bay), floor(level));
  float burning = 0.45 + 0.55 * step(0.42, roll(room)) + 0.18 * sin(uTime * (5.0 + 7.0 * roll(room + 3.0)) + roll(room) * 40.0) * roll(room + 5.0);
  float dirt = mix(0.72, 0.4 + 0.6 * roll(floor(pane) + 9.0), sharp) * step(0.07, roll(floor(pane) + 21.0) + 1.0 - sharp);
  float low = 1.0 - smoothstep(0.36, 0.9, fract(level));
  furnaceLight = mix(vec3(1.0, 0.22, 0.05), vec3(1.0, 0.56, 0.2), low) * (0.35 + 1.5 * low) * burning * dirt * glass;
`

export function millWallMaterial(): THREE.Material {
  const material = new THREE.MeshStandardMaterial({ metalness: 0, roughness: 0.8 })
  return withAir(material, { key: 'mill-walls', extend: (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 facade;\nflat varying vec3 vFacade;\nvarying vec2 vWall;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFacade = facade;\nvWall = uv;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${HEADER}`)
      .replace('#include <map_fragment>', PATTERN)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += furnaceLight;')
      .replace('#include <fog_fragment>', /* glsl */ `
        #include <fog_fragment>
        float dist = length(vWorld - cameraPosition);
        gl_FragColor.rgb += furnaceLight * gleam(hazeTo(vWorld, cameraPosition, dist), dist);
      `)
  } })
}
