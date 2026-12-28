import * as THREE from 'three'
import { enableAoUv2, type MaterialLibrary } from './materials'

export interface BikeRig {
  root: THREE.Group
  lean: THREE.Group
  body: THREE.Group
  wheels: THREE.Object3D[]
  headlight: THREE.SpotLight
  beam: THREE.Mesh
  nitroTrail: THREE.Mesh
  baton: THREE.Mesh
  rider: THREE.Group
}

function shadowPlane(mats: MaterialLibrary, w: number, d: number): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mats.contactShadow)
  mesh.rotation.x = -Math.PI / 2
  mesh.position.y = 0.03
  mesh.renderOrder = 1
  return mesh
}

function wheel(mats: MaterialLibrary): THREE.Group {
  const group = new THREE.Group()
  const tireGeo = new THREE.TorusGeometry(0.36, 0.12, 14, 28)
  enableAoUv2(tireGeo)
  const tire = new THREE.Mesh(tireGeo, mats.rubber)
  tire.rotation.y = Math.PI / 2
  tire.castShadow = true
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.1, 18), mats.chrome)
  rim.rotation.z = Math.PI / 2
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.14, 12), mats.carbon)
  hub.rotation.z = Math.PI / 2
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.03, 18), mats.chrome)
  disc.rotation.z = Math.PI / 2
  disc.position.x = 0.06
  for (let i = 0; i < 6; i += 1) {
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.42, 0.03), mats.chrome)
    spoke.rotation.z = (i / 6) * Math.PI
    group.add(spoke)
  }
  group.add(tire, rim, hub, disc)
  return group
}

function volumetricBeam(color: string, length: number, radius: number): THREE.Mesh {
  const geo = new THREE.ConeGeometry(radius, length, 20, 1, true)
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uOpacity: { value: 0.14 },
    },
    vertexShader: `
      varying float vY;
      varying vec3 vNormal;
      varying vec3 vView;
      void main() {
        vY = uv.y;
        vec4 world = modelMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vView = normalize(cameraPosition - world.xyz);
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: `
      varying float vY;
      varying vec3 vNormal;
      varying vec3 vView;
      uniform vec3 uColor;
      uniform float uOpacity;
      void main() {
        float fres = pow(1.0 - abs(dot(normalize(vNormal), normalize(vView))), 1.4);
        float fade = smoothstep(0.0, 0.25, vY) * (1.0 - vY);
        gl_FragColor = vec4(uColor, uOpacity * fade * (0.35 + fres));
      }
    `,
  })
  const mesh = new THREE.Mesh(geo, mat)
  mesh.rotation.x = Math.PI / 2
  return mesh
}

export function createBike(mats: MaterialLibrary, paintHex: string, accentHex: string): BikeRig {
  const root = new THREE.Group()
  const lean = new THREE.Group()
  const body = new THREE.Group()
  root.add(lean)
  lean.add(body)

  const paint = mats.paint(paintHex)
  const accent = mats.paint(accentHex)

  const noseGeo = new THREE.SphereGeometry(0.28, 18, 14)
  noseGeo.scale(0.95, 0.72, 1.55)
  enableAoUv2(noseGeo)
  const nose = new THREE.Mesh(noseGeo, paint)
  nose.position.set(0, 0.58, 0.42)
  nose.castShadow = true

  const tankGeo = new THREE.SphereGeometry(0.24, 16, 12)
  tankGeo.scale(0.95, 0.7, 1.35)
  const tank = new THREE.Mesh(tankGeo, accent)
  tank.position.set(0, 0.78, 0.02)
  tank.castShadow = true

  const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.28, 0.95), paint)
  sideL.position.set(-0.28, 0.58, 0.12)
  sideL.rotation.z = 0.12
  const sideR = sideL.clone()
  sideR.position.x = 0.28
  sideR.rotation.z = -0.12

  const belly = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.16, 0.9), mats.carbon)
  belly.position.set(0, 0.42, 0.05)

  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.18, 0.62), paint)
  tail.position.set(0, 0.72, -0.62)
  tail.castShadow = true
  const tailCowl = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.38), accent)
  tailCowl.position.set(0, 0.82, -0.78)

  const screen = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10, 0, Math.PI), mats.glass)
  screen.position.set(0, 0.9, 0.38)
  screen.rotation.x = -0.55
  screen.scale.set(1.05, 0.7, 0.55)

  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.07, 0.4), mats.rubber)
  seat.position.set(0, 0.76, -0.32)

  const swing = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.72), mats.chrome)
  swing.position.set(0.14, 0.36, -0.42)
  const swingL = swing.clone()
  swingL.position.x = -0.14

  const forkL = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.62, 8), mats.chrome)
  forkL.position.set(-0.1, 0.62, 0.72)
  forkL.rotation.x = 0.28
  const forkR = forkL.clone()
  forkR.position.x = 0.1

  const exhaustL = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 0.58, 12), mats.chrome)
  exhaustL.rotation.x = Math.PI / 2
  exhaustL.position.set(-0.16, 0.38, -0.58)
  const exhaustR = exhaustL.clone()
  exhaustR.position.x = 0.16

  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.68, 8), mats.chrome)
  bar.rotation.z = Math.PI / 2
  bar.position.set(0, 0.94, 0.34)
  const gripL = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.1, 8), mats.rubber)
  gripL.rotation.z = Math.PI / 2
  gripL.position.set(-0.32, 0.94, 0.34)
  const gripR = gripL.clone()
  gripR.position.x = 0.32

  const mirrorL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.05, 0.03), mats.chrome)
  mirrorL.position.set(-0.28, 1.02, 0.28)
  const mirrorR = mirrorL.clone()
  mirrorR.position.x = 0.28

  const front = wheel(mats)
  front.position.set(0, 0.36, 0.82)
  const rear = wheel(mats)
  rear.position.set(0, 0.36, -0.74)
  const fender = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.035, 8, 16, Math.PI), paint)
  fender.rotation.y = Math.PI / 2
  fender.rotation.z = Math.PI
  fender.position.set(0, 0.36, -0.74)

  const rider = new THREE.Group()
  const suit = mats.carbon
  const hips = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.22), suit)
  hips.position.set(0, 0.86, -0.28)
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.15, 0.3, 6, 10), suit)
  torso.position.set(0, 1.04, -0.1)
  torso.rotation.x = 0.52
  torso.castShadow = true
  const chest = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.12), accent)
  chest.position.set(0, 1.08, 0.02)
  chest.rotation.x = 0.4
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.155, 16, 12), paint)
  helmet.position.set(0, 1.3, 0.1)
  helmet.castShadow = true
  const visor = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10, 0, Math.PI), mats.glass)
  visor.position.set(0, 1.3, 0.16)
  visor.rotation.y = Math.PI
  const armL = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.3, 4, 8), suit)
  armL.position.set(-0.22, 1.02, 0.14)
  armL.rotation.x = 1.15
  armL.rotation.z = 0.25
  const armR = armL.clone()
  armR.position.x = 0.22
  armR.rotation.z = -0.25
  const thighL = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.22, 4, 8), suit)
  thighL.position.set(-0.14, 0.72, -0.18)
  thighL.rotation.x = 1.15
  const thighR = thighL.clone()
  thighR.position.x = 0.14
  const bootL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, 0.22), mats.rubber)
  bootL.position.set(-0.16, 0.48, -0.08)
  const bootR = bootL.clone()
  bootR.position.x = 0.16
  rider.add(hips, torso, chest, helmet, visor, armL, armR, thighL, thighR, bootL, bootR)

  const baton = new THREE.Mesh(
    new THREE.CylinderGeometry(0.028, 0.028, 0.78, 8),
    new THREE.MeshStandardMaterial({
      color: accentHex,
      emissive: accentHex,
      emissiveIntensity: 2.4,
      roughness: 0.28,
    }),
  )
  baton.position.set(0.4, 0.98, 0.02)
  baton.rotation.z = 0.45
  baton.visible = false

  const headLampL = new THREE.Mesh(
    new THREE.SphereGeometry(0.055, 10, 8),
    new THREE.MeshStandardMaterial({ color: '#fff6d8', emissive: '#ffe7b0', emissiveIntensity: 5 }),
  )
  headLampL.position.set(-0.1, 0.58, 0.78)
  const headLampR = headLampL.clone()
  headLampR.position.x = 0.1

  const tailLamp = new THREE.Mesh(
    new THREE.BoxGeometry(0.2, 0.045, 0.035),
    new THREE.MeshStandardMaterial({ color: '#ff3355', emissive: '#ff2244', emissiveIntensity: 3.6 }),
  )
  tailLamp.position.set(0, 0.74, -0.94)

  const halo = new THREE.Mesh(
    new THREE.SphereGeometry(0.14, 10, 8),
    new THREE.MeshBasicMaterial({
      color: '#ff4466',
      transparent: true,
      opacity: 0.32,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  )
  halo.position.copy(tailLamp.position)

  const plate = new THREE.Mesh(
    new THREE.BoxGeometry(0.16, 0.08, 0.02),
    new THREE.MeshStandardMaterial({ color: '#f4f1e8', roughness: 0.5 }),
  )
  plate.position.set(0, 0.62, -0.93)

  const headlight = new THREE.SpotLight('#ffe6b8', 10, 34, 0.4, 0.45, 1.3)
  headlight.position.set(0, 0.62, 0.78)
  headlight.target.position.set(0, 0.15, 14)
  headlight.castShadow = false
  body.add(headlight, headlight.target)

  const beam = volumetricBeam('#ffd7a0', 18, 1.55)
  beam.position.set(0, 0.5, 9.2)

  const nitroTrail = new THREE.Mesh(
    new THREE.ConeGeometry(0.14, 1.7, 12, 1, true),
    new THREE.MeshBasicMaterial({
      color: '#00AEEF',
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  )
  nitroTrail.rotation.x = -Math.PI / 2
  nitroTrail.position.set(0, 0.4, -1.45)

  body.add(
    nose, tank, sideL, sideR, belly, tail, tailCowl, screen, seat,
    swing, swingL, forkL, forkR, exhaustL, exhaustR, bar, gripL, gripR,
    mirrorL, mirrorR, front, rear, fender, rider, baton,
    headLampL, headLampR, tailLamp, halo, plate, beam, nitroTrail,
  )
  root.add(shadowPlane(mats, 1.55, 2.7))

  return { root, lean, body, wheels: [front, rear], headlight, beam, nitroTrail, baton, rider }
}

export function createCar(mats: MaterialLibrary, paintHex: string): THREE.Group {
  const root = new THREE.Group()
  const paint = mats.paint(paintHex)
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.42, 4.2), paint)
  body.position.y = 0.5
  body.castShadow = true
  body.receiveShadow = true
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.42, 1.7), mats.glass)
  cabin.position.set(0, 0.92, -0.18)
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.08, 1.55), paint)
  roof.position.set(0, 1.14, -0.2)
  const hood = new THREE.Mesh(new THREE.BoxGeometry(1.64, 0.1, 1.25), paint)
  hood.position.set(0, 0.74, 1.18)
  hood.rotation.x = -0.08
  const trunk = new THREE.Mesh(new THREE.BoxGeometry(1.64, 0.1, 0.85), paint)
  trunk.position.set(0, 0.74, -1.45)
  const bumperF = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.16, 0.18), mats.carbon)
  bumperF.position.set(0, 0.38, 2.12)
  const bumperR = bumperF.clone()
  bumperR.position.z = -2.12
  const mirrorL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 0.1), mats.carbon)
  mirrorL.position.set(-0.9, 0.92, 0.45)
  const mirrorR = mirrorL.clone()
  mirrorR.position.x = 0.9

  const wheelGeo = new THREE.CylinderGeometry(0.33, 0.33, 0.22, 16)
  const rimGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.24, 12)
  const positions: Array<[number, number]> = [
    [-0.84, 1.28], [0.84, 1.28], [-0.84, -1.28], [0.84, -1.28],
  ]
  for (const [x, z] of positions) {
    const w = new THREE.Mesh(wheelGeo, mats.rubber)
    w.rotation.z = Math.PI / 2
    w.position.set(x, 0.33, z)
    w.castShadow = true
    const rim = new THREE.Mesh(rimGeo, mats.chrome)
    rim.rotation.z = Math.PI / 2
    rim.position.set(x, 0.33, z)
    root.add(w, rim)
  }
  const makeLamp = (color: string, emissive: string, x: number, z: number) => {
    const lamp = new THREE.Mesh(
      new THREE.BoxGeometry(0.3, 0.1, 0.08),
      new THREE.MeshStandardMaterial({ color, emissive, emissiveIntensity: 2.2 }),
    )
    lamp.position.set(x, 0.54, z)
    const glow = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 8, 8),
      new THREE.MeshBasicMaterial({
        color: emissive,
        transparent: true,
        opacity: 0.28,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    )
    glow.position.copy(lamp.position)
    root.add(lamp, glow)
  }
  makeLamp('#fff4cc', '#ffe0a0', -0.55, 2.12)
  makeLamp('#fff4cc', '#ffe0a0', 0.55, 2.12)
  makeLamp('#ff3355', '#ff2244', -0.55, -2.12)
  makeLamp('#ff3355', '#ff2244', 0.55, -2.12)

  const beam = volumetricBeam('#ffe2b0', 14, 1.45)
  beam.position.set(0, 0.5, 8.4)
  root.add(body, cabin, roof, hood, trunk, bumperF, bumperR, mirrorL, mirrorR, beam, shadowPlane(mats, 2.3, 4.7))
  return root
}

export function createGodRay(): THREE.Mesh {
  const geo = new THREE.ConeGeometry(2.6, 18, 16, 1, true)
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uColor: { value: new THREE.Color('#ffd7a8') },
    },
    vertexShader: `
      varying float vY;
      void main() {
        vY = uv.y;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying float vY;
      uniform vec3 uColor;
      void main() {
        float fade = smoothstep(0.0, 0.2, vY) * (1.0 - vY);
        gl_FragColor = vec4(uColor, 0.1 * fade);
      }
    `,
  })
  const mesh = new THREE.Mesh(geo, mat)
  mesh.rotation.x = Math.PI
  return mesh
}
