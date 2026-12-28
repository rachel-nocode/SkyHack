import * as THREE from 'three'

interface Particle {
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  life: number
  maxLife: number
  size: number
}

export class ParticleField {
  readonly points: THREE.Points
  private particles: Particle[]
  private positions: Float32Array
  private colors: Float32Array
  private sizes: Float32Array
  private color: THREE.Color

  constructor(count: number, color: string, size: number) {
    this.color = new THREE.Color(color)
    this.particles = Array.from({ length: count }, () => ({
      x: 0, y: -10, z: 0, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 1, size,
    }))
    this.positions = new Float32Array(count * 3)
    this.colors = new Float32Array(count * 3)
    this.sizes = new Float32Array(count)
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3))
    geo.setAttribute('color', new THREE.BufferAttribute(this.colors, 3))
    geo.setAttribute('size', new THREE.BufferAttribute(this.sizes, 1))
    const mat = new THREE.PointsMaterial({
      size,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    })
    this.points = new THREE.Points(geo, mat)
    this.points.frustumCulled = false
  }

  burst(x: number, y: number, z: number, count: number, speed: number, life: number): void {
    let spawned = 0
    for (const p of this.particles) {
      if (p.life > 0) continue
      const a = Math.random() * Math.PI * 2
      const b = Math.random() * Math.PI
      p.x = x
      p.y = y
      p.z = z
      p.vx = Math.cos(a) * Math.sin(b) * speed * (0.4 + Math.random())
      p.vy = Math.cos(b) * speed * 0.6 + 1.5
      p.vz = Math.sin(a) * Math.sin(b) * speed * (0.4 + Math.random())
      p.life = life
      p.maxLife = life
      spawned += 1
      if (spawned >= count) break
    }
  }

  emitTrail(x: number, y: number, z: number, vz: number): void {
    for (const p of this.particles) {
      if (p.life > 0) continue
      p.x = x + (Math.random() - 0.5) * 0.2
      p.y = y
      p.z = z
      p.vx = (Math.random() - 0.5) * 0.6
      p.vy = 0.4 + Math.random() * 0.8
      p.vz = vz - 4 - Math.random() * 6
      p.life = 0.35 + Math.random() * 0.25
      p.maxLife = p.life
      break
    }
  }

  update(dt: number): void {
    for (let i = 0; i < this.particles.length; i += 1) {
      const p = this.particles[i]
      if (p.life > 0) {
        p.life -= dt
        p.x += p.vx * dt
        p.y += p.vy * dt
        p.z += p.vz * dt
        p.vy -= 6 * dt
      }
      const t = Math.max(0, p.life / p.maxLife)
      this.positions[i * 3] = p.x
      this.positions[i * 3 + 1] = p.life > 0 ? p.y : -20
      this.positions[i * 3 + 2] = p.z
      this.colors[i * 3] = this.color.r * t
      this.colors[i * 3 + 1] = this.color.g * t
      this.colors[i * 3 + 2] = this.color.b * t
      this.sizes[i] = p.size * t
    }
    this.points.geometry.attributes.position.needsUpdate = true
    this.points.geometry.attributes.color.needsUpdate = true
  }

  dispose(): void {
    this.points.geometry.dispose()
    ;(this.points.material as THREE.Material).dispose()
  }
}

export class RainField {
  readonly points: THREE.Points
  private positions: Float32Array
  private count: number

  constructor(count = 900) {
    this.count = count
    this.positions = new Float32Array(count * 3)
    for (let i = 0; i < count; i += 1) {
      this.positions[i * 3] = (Math.random() - 0.5) * 40
      this.positions[i * 3 + 1] = Math.random() * 18
      this.positions[i * 3 + 2] = Math.random() * 80
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3))
    const mat = new THREE.PointsMaterial({
      color: '#c9def0',
      size: 0.08,
      transparent: true,
      opacity: 0.7,
      depthWrite: false,
    })
    this.points = new THREE.Points(geo, mat)
    this.points.frustumCulled = false
  }

  update(dt: number, originZ: number, speed: number): void {
    for (let i = 0; i < this.count; i += 1) {
      this.positions[i * 3 + 1] -= (10 + speed * 0.04) * dt
      this.positions[i * 3 + 2] -= speed * 0.15 * dt
      if (this.positions[i * 3 + 1] < 0) {
        this.positions[i * 3] = (Math.random() - 0.5) * 40
        this.positions[i * 3 + 1] = 12 + Math.random() * 8
        this.positions[i * 3 + 2] = originZ + Math.random() * 70 - 10
      }
    }
    this.points.geometry.attributes.position.needsUpdate = true
  }

  dispose(): void {
    this.points.geometry.dispose()
    ;(this.points.material as THREE.Material).dispose()
  }
}
