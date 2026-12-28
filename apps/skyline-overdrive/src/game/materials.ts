import * as THREE from 'three'
import {
  createAsphaltTextures,
  createCarbonTextures,
  createConcreteTextures,
  createContactShadowTexture,
  createPaintTextures,
  createTerrainTextures,
  createWindowTexture,
  disposeTextureSet,
  type TextureSet,
} from './textures'

export interface MaterialLibrary {
  asphalt: THREE.MeshPhysicalMaterial
  concrete: THREE.MeshStandardMaterial
  terrain: THREE.MeshStandardMaterial
  carbon: THREE.MeshPhysicalMaterial
  rubber: THREE.MeshStandardMaterial
  chrome: THREE.MeshPhysicalMaterial
  glass: THREE.MeshPhysicalMaterial
  neonCyan: THREE.MeshPhysicalMaterial
  neonMagenta: THREE.MeshPhysicalMaterial
  window: THREE.MeshStandardMaterial
  water: THREE.MeshPhysicalMaterial
  contactShadow: THREE.MeshBasicMaterial
  paint: (hex: string) => THREE.MeshPhysicalMaterial
  dispose: () => void
}

function applyMaps(material: THREE.MeshStandardMaterial, set: TextureSet, normalScale = 1): void {
  material.map = set.map
  material.normalMap = set.normalMap
  material.normalScale = new THREE.Vector2(normalScale, normalScale)
  material.roughnessMap = set.roughnessMap
  material.aoMap = set.aoMap
  material.aoMapIntensity = 0.85
}

export function createMaterialLibrary(envMap: THREE.Texture): MaterialLibrary {
  const asphaltMaps = createAsphaltTextures(1024)
  const carbonMaps = createCarbonTextures(512)
  const concreteMaps = createConcreteTextures(512)
  const terrainMaps = createTerrainTextures(512)
  const windowMap = createWindowTexture(256)
  const shadowMap = createContactShadowTexture(128)
  const paintCache = new Map<string, { material: THREE.MeshPhysicalMaterial; maps: TextureSet }>()

  const asphalt = new THREE.MeshPhysicalMaterial({
    color: '#1a1f26',
    metalness: 0.18,
    roughness: 0.42,
    clearcoat: 0.55,
    clearcoatRoughness: 0.28,
    envMap,
    envMapIntensity: 0.85,
  })
  applyMaps(asphalt, asphaltMaps, 1.15)

  const concrete = new THREE.MeshStandardMaterial({
    color: '#8b8680',
    metalness: 0.05,
    roughness: 0.88,
    envMap,
    envMapIntensity: 0.45,
  })
  applyMaps(concrete, concreteMaps, 0.9)

  const terrain = new THREE.MeshStandardMaterial({
    color: '#2a3330',
    metalness: 0.02,
    roughness: 0.95,
    envMap,
    envMapIntensity: 0.3,
  })
  applyMaps(terrain, terrainMaps, 1.2)

  const carbon = new THREE.MeshPhysicalMaterial({
    color: '#1a1d22',
    metalness: 0.55,
    roughness: 0.32,
    clearcoat: 0.4,
    envMap,
    envMapIntensity: 1.1,
  })
  applyMaps(carbon, carbonMaps, 0.8)

  const rubber = new THREE.MeshStandardMaterial({
    color: '#111214',
    metalness: 0.05,
    roughness: 0.92,
    envMap,
    envMapIntensity: 0.25,
  })

  const chrome = new THREE.MeshPhysicalMaterial({
    color: '#d7dde6',
    metalness: 1,
    roughness: 0.12,
    envMap,
    envMapIntensity: 1.6,
  })

  const glass = new THREE.MeshPhysicalMaterial({
    color: '#9ad7ff',
    metalness: 0.1,
    roughness: 0.05,
    transparent: true,
    opacity: 0.42,
    envMap,
    envMapIntensity: 1.4,
  })

  const neonCyan = new THREE.MeshPhysicalMaterial({
    color: '#00AEEF',
    emissive: '#00AEEF',
    emissiveIntensity: 2.4,
    metalness: 0.2,
    roughness: 0.25,
    transparent: true,
    opacity: 0.82,
  })

  const neonMagenta = new THREE.MeshPhysicalMaterial({
    color: '#ff4d8d',
    emissive: '#ff4d8d',
    emissiveIntensity: 2.1,
    metalness: 0.2,
    roughness: 0.28,
    transparent: true,
    opacity: 0.8,
  })

  const windowMat = new THREE.MeshStandardMaterial({
    map: windowMap,
    emissive: '#ffffff',
    emissiveMap: windowMap,
    emissiveIntensity: 1.15,
    roughness: 0.38,
    metalness: 0.22,
    envMap,
    envMapIntensity: 0.4,
  })

  const water = new THREE.MeshPhysicalMaterial({
    color: '#0b2433',
    metalness: 0.35,
    roughness: 0.12,
    clearcoat: 0.8,
    clearcoatRoughness: 0.18,
    envMap,
    envMapIntensity: 1.35,
  })

  const contactShadow = new THREE.MeshBasicMaterial({
    map: shadowMap,
    transparent: true,
    depthWrite: false,
    opacity: 0.9,
  })

  const paint = (hex: string) => {
    const cached = paintCache.get(hex)
    if (cached) return cached.material
    const maps = createPaintTextures(hex, 512)
    const material = new THREE.MeshPhysicalMaterial({
      color: hex,
      metalness: 0.62,
      roughness: 0.22,
      clearcoat: 1,
      clearcoatRoughness: 0.12,
      envMap,
      envMapIntensity: 1.45,
    })
    applyMaps(material, maps, 0.55)
    paintCache.set(hex, { material, maps })
    return material
  }

  return {
    asphalt,
    concrete,
    terrain,
    carbon,
    rubber,
    chrome,
    glass,
    neonCyan,
    neonMagenta,
    window: windowMat,
    water,
    contactShadow,
    paint,
    dispose: () => {
      disposeTextureSet(asphaltMaps)
      disposeTextureSet(carbonMaps)
      disposeTextureSet(concreteMaps)
      disposeTextureSet(terrainMaps)
      windowMap.dispose()
      shadowMap.dispose()
      asphalt.dispose()
      concrete.dispose()
      terrain.dispose()
      carbon.dispose()
      rubber.dispose()
      chrome.dispose()
      glass.dispose()
      neonCyan.dispose()
      neonMagenta.dispose()
      windowMat.dispose()
      water.dispose()
      contactShadow.dispose()
      for (const entry of paintCache.values()) {
        disposeTextureSet(entry.maps)
        entry.material.dispose()
      }
    },
  }
}

export function enableAoUv2(geometry: THREE.BufferGeometry): void {
  const uv = geometry.getAttribute('uv')
  if (uv && !geometry.getAttribute('uv2')) {
    geometry.setAttribute('uv2', uv.clone())
  }
}
