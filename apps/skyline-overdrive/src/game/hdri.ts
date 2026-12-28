import * as THREE from 'three'
import { fbm2 } from './noise'

export function createDuskEnvironment(renderer: THREE.WebGLRenderer): {
  envMap: THREE.Texture
  background: THREE.Texture
  dispose: () => void
} {
  const width = 1024
  const height = 512
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('HDRI canvas unavailable')

  const image = ctx.createImageData(width, height)
  for (let y = 0; y < height; y += 1) {
    const v = y / (height - 1)
    for (let x = 0; x < width; x += 1) {
      const u = x / width
      const horizon = Math.exp(-((v - 0.52) ** 2) / 0.012)
      const sun = Math.exp(-(((u - 0.72) ** 2) / 0.004 + ((v - 0.5) ** 2) / 0.003))
      const clouds = fbm2(u * 6, v * 3, 5, 2) * 0.5 + 0.5
      let r = 0
      let g = 0
      let b = 0
      if (v < 0.5) {
        const t = v / 0.5
        r = 18 + t * 70 + horizon * 180 + sun * 255
        g = 22 + t * 40 + horizon * 70 + sun * 170
        b = 48 + t * 30 + horizon * 40 + sun * 60
      } else {
        const t = (v - 0.5) / 0.5
        r = 90 - t * 70 + horizon * 80
        g = 48 - t * 28 + horizon * 30
        b = 62 - t * 20
      }
      r += clouds * 18
      g += clouds * 10
      b += clouds * 16
      const i = (y * width + x) * 4
      image.data[i] = Math.min(255, r)
      image.data[i + 1] = Math.min(255, g)
      image.data[i + 2] = Math.min(255, b)
      image.data[i + 3] = 255
    }
  }
  ctx.putImageData(image, 0, 0)

  const equirect = new THREE.CanvasTexture(canvas)
  equirect.mapping = THREE.EquirectangularReflectionMapping
  equirect.colorSpace = THREE.SRGBColorSpace
  equirect.needsUpdate = true

  const pmrem = new THREE.PMREMGenerator(renderer)
  pmrem.compileEquirectangularShader()
  const envMap = pmrem.fromEquirectangular(equirect).texture
  pmrem.dispose()

  return {
    envMap,
    background: equirect,
    dispose: () => {
      envMap.dispose()
      equirect.dispose()
    },
  }
}

export function createSkyDome(): THREE.Mesh {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor: { value: new THREE.Color('#0b1633') },
      midColor: { value: new THREE.Color('#3a2a68') },
      horizonColor: { value: new THREE.Color('#ff8a4c') },
      sunColor: { value: new THREE.Color('#ffd19a') },
    },
    vertexShader: `
      varying vec3 vWorld;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vWorld = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: `
      varying vec3 vWorld;
      uniform vec3 topColor;
      uniform vec3 midColor;
      uniform vec3 horizonColor;
      uniform vec3 sunColor;
      void main() {
        vec3 dir = normalize(vWorld);
        float h = dir.y;
        vec3 col = mix(horizonColor, midColor, smoothstep(-0.02, 0.22, h));
        col = mix(col, topColor, smoothstep(0.18, 0.72, h));
        float sun = pow(max(dot(dir, normalize(vec3(0.55, 0.08, 0.82))), 0.0), 48.0);
        col += sunColor * sun * 1.8;
        float haze = exp(-abs(h) * 8.0);
        col += horizonColor * haze * 0.35;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  })
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(420, 32, 20), material)
  mesh.frustumCulled = false
  return mesh
}
