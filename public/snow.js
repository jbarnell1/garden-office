import * as T from './three.js'
import { floorRise } from './hillside.js'

// Each band repeats in world space. Only its nearest copy is drawn, fading
// before the wrap so an orbit or a lift ride never reveals the volume edges.
export function snowfall(scene, random) {
  const bands = [
    [16, 5200],
    [40, 8200],
    [96, 9600],
  ]
  const count = bands.reduce((sum, [, n]) => sum + n, 0)
  const positions = new Float32Array(count * 3)
  const flakes = new Float32Array(count * 3)
  let i = 0
  for (const [radius, n] of bands) {
    for (let j = 0; j < n; j++) {
      for (let axis = 0; axis < 3; axis++) positions[i + axis] = (2 * random() - 1) * radius
      flakes[i] = radius
      flakes[i + 1] = random()
      flakes[i + 2] = random()
      i += 3
    }
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.BufferAttribute(positions, 3))
  geometry.setAttribute('flake', new T.BufferAttribute(flakes, 3))
  const uniforms = { tick: { value: 0 }, rise: { value: 0 }, pixelRatio: { value: 1 } }
  const material = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    stencilFunc: T.EqualStencilFunc,
    stencilRef: 1,
    stencilWriteMask: 0,
    vertexShader: `
      uniform float tick, rise, pixelRatio;
      attribute vec3 flake;
      varying float opacity;
      void main() {
        float radius = flake.x;
        float phase = 6.283185 * flake.y;
        float gust = tick * (0.45 + 0.3 * flake.z) + phase;
        vec3 drift = vec3(0.17 * tick + 0.32 * sin(gust),
                         -tick * (0.43 + 0.46 * flake.z), 0.22 * cos(gust));
        vec3 eye = cameraPosition + vec3(0., rise, 0.);
        vec3 delta = mod(position + drift - eye + radius, 2. * radius) - radius;
        float depth = max(length(delta), 1.);
        float d = depth / radius;
        float fade = smoothstep(0.16, 0.36, d) * (1. - smoothstep(0.78, 1., d));
        opacity = fade * mix(0.84, 0.42, smoothstep(8., 82., depth));
        gl_PointSize = pixelRatio * clamp((1.65 + 29. / depth) * (0.74 + 0.56 * flake.y), 1.4, 6.5);
        gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * delta, 1.);
      }`,
    fragmentShader: `
      varying float opacity;
      void main() {
        float r = length(gl_PointCoord - 0.5);
        gl_FragColor = vec4(0.99, 1., 1., opacity * (1. - smoothstep(0.12, 0.5, r)));
      }`,
  })
  const field = new T.Points(geometry, material)
  field.name = 'Coastal snowfall'
  field.frustumCulled = false
  field.renderOrder = 10
  field.onBeforeRender = (renderer) => {
    uniforms.pixelRatio.value = renderer.getPixelRatio()
  }
  scene.add(field)
  return (time, view, enabled) => {
    field.visible = enabled
    material.stencilWrite = !view
    uniforms.tick.value = time
    uniforms.rise.value = floorRise(view?.level ?? 0)
  }
}
