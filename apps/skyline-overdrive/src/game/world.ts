import * as THREE from 'three'
import { Reflector } from 'three/addons/objects/Reflector.js'
import { CHUNK_COUNT, CHUNK_LENGTH, ROAD_WIDTH } from './constants'
import { enableAoUv2, type MaterialLibrary } from './materials'
import { createGodRay } from './vehicles'
import { fbm2 } from './noise'

export interface HighwayWorld {
  root: THREE.Group
  reflector: Reflector
  update: (playerZ: number) => void
  dispose: () => void
}

function roadGeometry(): THREE.PlaneGeometry {
  const geo = new THREE.PlaneGeometry(ROAD_WIDTH, CHUNK_LENGTH, 8, 16)
  enableAoUv2(geo)
  return geo
}

function scaleBoxUVs(geo: THREE.BoxGeometry, u: number, v: number): THREE.BoxGeometry {
  const uv = geo.attributes.uv
  for (let i = 0; i < uv.count; i += 1) {
    uv.setXY(i, uv.getX(i) * u, uv.getY(i) * v)
  }
  uv.needsUpdate = true
  return geo
}

function makeChunk(mats: MaterialLibrary, index: number): THREE.Group {
  const chunk = new THREE.Group()
  const road = new THREE.Mesh(roadGeometry(), mats.asphalt)
  road.rotation.x = -Math.PI / 2
  road.receiveShadow = true
  chunk.add(road)

  const lineMat = new THREE.MeshStandardMaterial({
    color: '#f2f4f7',
    emissive: '#dfe7f2',
    emissiveIntensity: 0.25,
    roughness: 0.45,
  })
  for (const x of [-3.6, 0, 3.6]) {
    for (let z = -CHUNK_LENGTH / 2 + 2; z < CHUNK_LENGTH / 2; z += 6) {
      const dash = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 2.8), lineMat)
      dash.rotation.x = -Math.PI / 2
      dash.position.set(x, 0.045, z)
      chunk.add(dash)
    }
  }

  const edgeMat = new THREE.MeshStandardMaterial({
    color: '#f5c542',
    emissive: '#c98a12',
    emissiveIntensity: 0.35,
    roughness: 0.4,
  })
  for (const x of [-ROAD_WIDTH / 2 + 0.25, ROAD_WIDTH / 2 - 0.25]) {
    const edge = new THREE.Mesh(new THREE.PlaneGeometry(0.16, CHUNK_LENGTH), edgeMat)
    edge.rotation.x = -Math.PI / 2
    edge.position.set(x, 0.046, 0)
    chunk.add(edge)
  }

  const barrierGeo = new THREE.BoxGeometry(0.45, 0.9, CHUNK_LENGTH)
  enableAoUv2(barrierGeo)
  for (const x of [-ROAD_WIDTH / 2 - 0.4, ROAD_WIDTH / 2 + 0.4]) {
    const barrier = new THREE.Mesh(barrierGeo, mats.concrete)
    barrier.position.set(x, 0.45, 0)
    barrier.castShadow = true
    barrier.receiveShadow = true
    chunk.add(barrier)
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, CHUNK_LENGTH), mats.chrome)
    rail.position.set(x, 0.95, 0)
    chunk.add(rail)
  }

  const neon = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 0.18, CHUNK_LENGTH),
    index % 2 === 0 ? mats.neonCyan : mats.neonMagenta,
  )
  neon.position.set(-ROAD_WIDTH / 2 - 0.15, 0.55, 0)
  chunk.add(neon)

  for (const side of [-1, 1]) {
    const shoulder = new THREE.Mesh(new THREE.PlaneGeometry(10, CHUNK_LENGTH), mats.terrain)
    shoulder.rotation.x = -Math.PI / 2
    shoulder.position.set(side * (ROAD_WIDTH / 2 + 5.4), -0.02, 0)
    shoulder.receiveShadow = true
    chunk.add(shoulder)

    if (side === 1) {
      const water = new THREE.Mesh(new THREE.PlaneGeometry(28, CHUNK_LENGTH), mats.water)
      water.rotation.x = -Math.PI / 2
      water.position.set(ROAD_WIDTH / 2 + 24, -0.55, 0)
      chunk.add(water)
    }

    const buildingCount = 4
    for (let i = 0; i < buildingCount; i += 1) {
      const w = 8 + ((index + i) % 4) * 2.1
      const h = (i % 3 === 0 ? 22 : 36) + ((index * 3 + i * 5) % 7) * 7
      const d = 9 + (i % 3) * 2.4
      const glassTower = i % 2 === 0
      const buildingGeo = scaleBoxUVs(
        new THREE.BoxGeometry(w, h, d),
        Math.max(1, w / 14),
        Math.max(1.4, h / 24),
      )
      const building = new THREE.Mesh(buildingGeo, glassTower ? mats.window : mats.concrete)
      const x = side * (23 + (i % 2) * 10)
      const z = -CHUNK_LENGTH / 2 + 6 + i * 9.5
      building.position.set(x, h / 2 - 0.2, z)
      building.castShadow = true
      building.receiveShadow = true
      if (!glassTower) {
        const faceGeo = new THREE.PlaneGeometry(d * 0.9, h * 0.9)
        const faceUv = faceGeo.attributes.uv
        for (let u = 0; u < faceUv.count; u += 1) {
          faceUv.setXY(u, faceUv.getX(u) * Math.max(1, d / 14), faceUv.getY(u) * Math.max(1.4, h / 24))
        }
        const face = new THREE.Mesh(faceGeo, mats.window)
        face.position.set(x - side * (w / 2 + 0.04), h / 2 - 0.2, z)
        face.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2
        chunk.add(face)
      }
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.6, 1.6, d + 0.6), mats.concrete)
      plinth.position.set(x, 0.7, z)
      plinth.castShadow = true
      const roof = new THREE.Mesh(new THREE.BoxGeometry(w * 0.78, 1.6, d * 0.78), mats.carbon)
      roof.position.set(x, h + 0.6, z)
      roof.castShadow = true
      const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 4.2, 6), mats.chrome)
      antenna.position.set(x, h + 3.2, z)
      const beacon = new THREE.Mesh(
        new THREE.SphereGeometry(0.16, 8, 8),
        new THREE.MeshStandardMaterial({
          color: '#ff4d6d',
          emissive: '#ff3355',
          emissiveIntensity: 2.4,
        }),
      )
      beacon.position.set(x, h + 5.3, z)
      const floors = Math.min(6, Math.max(3, Math.floor(h / 10)))
      for (let f = 1; f <= floors; f += 1) {
        const ledge = new THREE.Mesh(new THREE.BoxGeometry(w + 0.35, 0.16, d + 0.35), mats.concrete)
        ledge.position.set(x, (h / (floors + 1)) * f, z)
        chunk.add(ledge)
      }
      for (const fx of [-w / 2, w / 2]) {
        const fin = new THREE.Mesh(new THREE.BoxGeometry(0.28, h, 0.28), mats.concrete)
        fin.position.set(x + fx, h / 2 - 0.2, z - side * 0.02)
        fin.castShadow = true
        chunk.add(fin)
      }
      if (i % 2 === 0) {
        const sign = new THREE.Mesh(
          new THREE.BoxGeometry(0.1, 0.7, 2.4),
          index % 2 === 0 ? mats.neonCyan : mats.neonMagenta,
        )
        sign.position.set(x - side * (w / 2 + 0.08), 10 + (i % 3) * 4, z)
        chunk.add(sign)
      }
      chunk.add(building, plinth, roof, antenna, beacon)
    }

    for (let i = 0; i < 5; i += 1) {
      const z = -CHUNK_LENGTH / 2 + 4 + i * 8
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.2, 1.8, 7), mats.carbon)
      trunk.position.set(side * 12.8, 0.9, z)
      trunk.castShadow = true
      chunk.add(trunk)
      for (let layer = 0; layer < 3; layer += 1) {
        const crown = new THREE.Mesh(
          new THREE.ConeGeometry(1.25 - layer * 0.28, 1.8, 8),
          mats.terrain,
        )
        crown.position.set(side * 12.8, 2.1 + layer * 1.05, z)
        crown.castShadow = true
        chunk.add(crown)
      }
    }
  }

  if (index % 3 === 0) {
    const gantry = new THREE.Group()
    const pillarL = new THREE.Mesh(new THREE.BoxGeometry(0.35, 7.2, 0.35), mats.concrete)
    const pillarR = pillarL.clone()
    pillarL.position.set(-9.4, 3.6, 0)
    pillarR.position.set(9.4, 3.6, 0)
    const beam = new THREE.Mesh(new THREE.BoxGeometry(19.2, 0.35, 0.45), mats.chrome)
    beam.position.set(0, 7.1, 0)
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(4.2, 1.1, 0.12),
      new THREE.MeshStandardMaterial({
        color: '#071018',
        emissive: '#00AEEF',
        emissiveIntensity: 0.8,
      }),
    )
    sign.position.set(0, 6.3, 0)
    const lampL = new THREE.SpotLight('#ffe2b8', 22, 28, 0.7, 0.5, 1.1)
    lampL.position.set(-4, 6.9, 0)
    lampL.target.position.set(-3, 0, 4)
    const lampR = lampL.clone()
    lampR.position.x = 4
    lampR.target.position.x = 3
    const rayL = createGodRay()
    rayL.position.set(-4, 6.6, 0)
    const rayR = createGodRay()
    rayR.position.set(4, 6.6, 0)
    gantry.add(pillarL, pillarR, beam, sign, lampL, lampL.target, lampR, lampR.target, rayL, rayR)
    pillarL.castShadow = true
    pillarR.castShadow = true
    chunk.add(gantry)
  }

  const marker = new THREE.Mesh(
    new THREE.BoxGeometry(0.12, 0.7, 0.12),
    new THREE.MeshStandardMaterial({ color: '#ffb347', emissive: '#ff8a3c', emissiveIntensity: 1.6 }),
  )
  marker.position.set(-ROAD_WIDTH / 2 - 0.7, 0.4, 0)
  chunk.add(marker)

  return chunk
}

function mountainRange(mats: MaterialLibrary, side: number): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(80, 420, 24, 48)
  const pos = geo.attributes.position
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    const h = 8 + fbm2(x * 0.04, y * 0.02, 4, 12 + side) * 16
    pos.setZ(i, h)
  }
  geo.computeVertexNormals()
  enableAoUv2(geo)
  const mesh = new THREE.Mesh(geo, mats.terrain)
  mesh.rotation.x = -Math.PI / 2
  mesh.position.set(side * 62, -2.2, 190)
  mesh.receiveShadow = true
  return mesh
}

export function createHighwayWorld(mats: MaterialLibrary): HighwayWorld {
  const root = new THREE.Group()
  const chunks: THREE.Group[] = []
  for (let i = 0; i < CHUNK_COUNT; i += 1) {
    const chunk = makeChunk(mats, i)
    chunk.position.z = i * CHUNK_LENGTH
    chunks.push(chunk)
    root.add(chunk)
  }

  const reflector = new Reflector(new THREE.PlaneGeometry(ROAD_WIDTH - 0.4, 78), {
    clipBias: 0.003,
    textureWidth: 512,
    textureHeight: 512,
    color: 0x8ea0b8,
  })
  reflector.rotation.x = -Math.PI / 2
  reflector.position.y = 0.018
  const reflectorMat = reflector.material as THREE.ShaderMaterial
  reflectorMat.transparent = true
  reflectorMat.opacity = 0.34
  reflectorMat.depthWrite = false
  root.add(reflector)

  root.add(mountainRange(mats, -1), mountainRange(mats, 1))

  const haze = new THREE.Mesh(
    new THREE.PlaneGeometry(220, 40),
    new THREE.MeshBasicMaterial({
      color: '#ff9a62',
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  )
  haze.position.set(0, 8, 180)
  root.add(haze)

  return {
    root,
    reflector,
    update: (playerZ: number) => {
      reflector.position.z = playerZ + 18
      const span = CHUNK_COUNT * CHUNK_LENGTH
      for (const chunk of chunks) {
        while (chunk.position.z + CHUNK_LENGTH < playerZ - CHUNK_LENGTH) {
          chunk.position.z += span
        }
      }
      haze.position.z = playerZ + 160
    },
    dispose: () => {
      reflector.dispose()
    },
  }
}
