import * as THREE from 'three'

/** Shapes made from plain lists of numbers, and how to let go of them. */

/** Every list by its name in the shader, with how many of its numbers belong to one corner. */
type Lists = Readonly<Record<string, readonly [values: readonly number[], size: number]>>

export function shapeFrom(lists: Lists, index: number[]): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry()
  for (const [name, [values, size]] of Object.entries(lists)) geometry.setAttribute(name, new THREE.Float32BufferAttribute(values, size))
  geometry.setIndex(index)
  return geometry
}

/** For a mesh that shares its shape and its paint with nothing else. */
export function scrap(mesh: THREE.Mesh<THREE.BufferGeometry, THREE.Material>): void {
  mesh.geometry.dispose()
  mesh.material.dispose()
  if (mesh instanceof THREE.InstancedMesh) mesh.dispose()
}
