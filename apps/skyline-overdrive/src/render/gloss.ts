import * as THREE from 'three'

/**
 * What shiny things mirror besides the sky: the dark road below them and the towers around them.
 * The pattern hangs in the world rather than on the model, so it slides across the paint at speed.
 */
const SURROUNDINGS = /* glsl */ `
vec3 roadLight() {
  return uHorizon * 0.09 + uMid * 0.05 + uKeyColor * max(uKeyDir.y, 0.0) * 0.05 + uNight * vec3(0.035, 0.026, 0.02);
}

/** Under the roof of the hall: bright things at both sides, ribs of light rushing past, and three long lamps overhead. */
vec3 hallAround(vec3 dir, float soft) {
  vec3 miss = (vec3(-0.27, 0.0, 0.27) - dir.x / max(dir.y, 0.05)) / (0.045 + soft * 0.5);
  float lamps = dot(exp(-miss * miss), vec3(1.0)) * smoothstep(0.0, 0.2, dir.y);
  float wall = 14.0 / max(abs(dir.x), 0.05);
  float rib = abs(fract((vWorld.z + dir.z * wall) / 10.0) - 0.5) * 10.0;
  float ribs = exp(-rib * rib / (0.05 + soft * soft * 30.0)) * smoothstep(0.15, 0.5, abs(dir.x)) / (1.0 + soft * 6.0);
  float shops = texture2D(uNoise, vec2(vWorld.z + dir.z * wall, dir.y * wall) * 0.021).a;
  return uRoofGlow.rgb * (0.22 + 0.5 * shops) + mix(uRoofGlow.rgb, vec3(1.0), 0.45) * (lamps * 1.5 / (1.0 + soft * 5.0) + ribs * 2.2);
}

vec3 surroundings(vec3 dir, vec3 sky, float rough) {
  float soft = 0.03 + rough * 0.7;
  vec2 compass = normalize(dir.xz + vec2(1e-5));
  float mass = texture2D(uNoise, (vWorld.xz + compass * 34.0) * 0.012).a;
  float skyline = smoothstep(0.42, 0.66, mass) * 0.34 * (1.0 - uStorm * 0.7);
  vec3 tower = mix(uHorizon, uMid, 0.5) * 0.32 + uNight * vec3(0.10, 0.075, 0.045);
  vec3 c = mix(sky, tower, smoothstep(soft, -soft, dir.y - skyline) * 0.8);
  if (uRoof > 0.0) c = mix(c, hallAround(dir, soft), uRoof);
  vec2 spot = vWorld.xz + dir.xz / max(-dir.y, 0.08) * 0.6;
  float mottle = texture2D(uNoise, spot * 0.09).r;
  c = mix(c, roadLight() * (0.5 + mottle), smoothstep(soft, -soft, dir.y + 0.035));
  return mix(c, sky, uInside);
}

/** Soft light from all around. Undersides only get what the road throws back. */
vec3 groundedLight(vec3 facing, vec3 sky) {
  sky = mix(sky, uRoofGlow.rgb * (0.75 + 0.35 * facing.y), uRoof);
  return mix(roadLight() * 1.6, sky, max(smoothstep(-0.95, 0.25, facing.y), uInside));
}
`

/** The stock reflections, with the surroundings put in front of the sky. */
export const GLOSSY_REFLECTIONS = SURROUNDINGS + THREE.ShaderChunk.envmap_physical_pars_fragment
  .replace('envMapRotation * reflectVec, roughnessToMip( roughness ) );', /* glsl */ `envMapRotation * reflectVec, roughnessToMip( roughness ) );
    envMapColor.rgb = surroundings( reflectVec, envMapColor.rgb, roughness );`)
  .replace('envMapRotation * worldNormal, ENVMAP_MAX_LOD );', /* glsl */ `envMapRotation * worldNormal, ENVMAP_MAX_LOD );
    envMapColor.rgb = groundedLight( worldNormal, envMapColor.rgb );`)
