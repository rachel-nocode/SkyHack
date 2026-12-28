import * as THREE from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'

const MotionBlurShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uStrength: { value: 0.0 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uStrength;
    varying vec2 vUv;
    void main() {
      vec2 center = vUv - 0.5;
      float dist = length(center);
      vec4 color = texture2D(tDiffuse, vUv);
      if (uStrength > 0.001) {
        vec4 acc = color;
        for (int i = 1; i <= 6; i++) {
          float t = float(i) / 6.0;
          vec2 uv = 0.5 + center * (1.0 - uStrength * t * dist * 1.8);
          acc += texture2D(tDiffuse, uv);
        }
        color = acc / 7.0;
        float lines = smoothstep(0.35, 0.95, dist) * uStrength;
        color.rgb += vec3(0.55, 0.8, 1.0) * lines * 0.08;
      }
      gl_FragColor = color;
    }
  `,
}

const ColorGradeShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uVignette: { value: 0.42 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uVignette;
    varying vec2 vUv;
    void main() {
      vec4 src = texture2D(tDiffuse, vUv);
      vec3 c = src.rgb;
      float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
      vec3 shadows = vec3(0.72, 0.92, 1.08);
      vec3 highlights = vec3(1.12, 0.98, 0.86);
      c *= mix(shadows, highlights, smoothstep(0.18, 0.82, luma));
      c = (c - 0.5) * 1.12 + 0.5;
      float vig = smoothstep(0.95, 0.25, length(vUv - 0.5));
      c *= mix(1.0 - uVignette, 1.0, vig);
      gl_FragColor = vec4(c, src.a);
    }
  `,
}

export class PostPipeline {
  readonly composer: EffectComposer
  private motion: ShaderPass
  private bloom: UnrealBloomPass

  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, width: number, height: number) {
    this.composer = new EffectComposer(renderer)
    this.composer.addPass(new RenderPass(scene, camera))
    this.bloom = new UnrealBloomPass(new THREE.Vector2(width, height), 0.42, 0.38, 0.82)
    this.composer.addPass(this.bloom)
    this.motion = new ShaderPass(MotionBlurShader)
    this.composer.addPass(this.motion)
    this.composer.addPass(new ShaderPass(ColorGradeShader))
    this.composer.addPass(new OutputPass())
  }

  setSize(width: number, height: number): void {
    this.composer.setSize(width, height)
    this.bloom.setSize(width, height)
  }

  setSpeed(speedNorm: number, boosting: boolean): void {
    const strength = Math.min(0.5, Math.max(0, speedNorm - 0.28) * 0.4 + (boosting ? 0.24 : 0))
    this.motion.uniforms.uStrength.value = strength
    this.bloom.strength = boosting ? 0.7 : 0.42
  }

  render(): void {
    this.composer.render()
  }

  dispose(): void {
    this.composer.dispose()
  }
}
