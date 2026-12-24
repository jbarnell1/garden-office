import * as T from './three.js'
import { floorRise } from './hillside.js'

export function snowfall(scene, random) {
  return precipitation(scene, random, false, [
    [16, 5200],
    [40, 8200],
    [96, 9600],
  ])
}

export function rainfall(scene, random) {
  // A compact viewport draws less of the buffer. Interleave near and
  // distant drops so a phone still sees the whole shower at half density.
  const bands = [
    [18, 470],
    [42, 540],
    [88, 350],
  ]
  return precipitation(scene, random, true, Array(10).fill(bands).flat())
}

// Each band repeats in world space. Only its nearest copy is drawn, fading
// before the wrap so an orbit or a lift ride never reveals the volume edges.
function precipitation(scene, random, rain, bands) {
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
  const uniforms = {
    tick: { value: 0 },
    rise: { value: 0 },
    pixelRatio: { value: 1 },
    dusk: { value: 0 },
    exposure: { value: 1 },
  }
  const material = new T.ShaderMaterial({
    defines: rain ? { RAIN: 1 } : {},
    uniforms,
    transparent: true,
    depthWrite: false,
    stencilFunc: T.EqualStencilFunc,
    stencilRef: 1,
    stencilWriteMask: 0,
    vertexShader: `
      uniform float tick, rise, pixelRatio, dusk, exposure;
      attribute vec3 flake;
      varying float opacity;
      #ifdef RAIN
        varying vec2 heading;
        varying float span;
      #endif
      void main() {
        float radius = flake.x;
      #ifdef RAIN
        float gust = tick * .64 + flake.y * 1.6;
        float speed = 3.5 + 2. * flake.z;
        vec3 wind = vec3(.16, -1., -.085);
        vec3 drift = speed * (tick * wind + vec3(.083 * sin(gust), 0., 0.));
      #else
        float phase = 6.283185 * flake.y;
        float gust = tick * (0.45 + 0.3 * flake.z) + phase;
        vec3 drift = vec3(0.17 * tick + 0.32 * sin(gust),
                         -tick * (0.43 + 0.46 * flake.z), 0.22 * cos(gust));
      #endif
        vec3 eye = cameraPosition + vec3(0., rise, 0.);
        vec3 delta = mod(position + drift - eye + radius, 2. * radius) - radius;
        float depth = max(length(delta), 1.);
        float d = depth / radius;
        float fade = smoothstep(0.16, 0.36, d) * (1. - smoothstep(0.78, 1., d));
        vec3 p = mat3(viewMatrix) * delta;
      #ifdef RAIN
        // Project the drop velocity, including its depth component. A drop
        // aimed at the eye becomes a glint instead of a long vertical slash.
        vec3 v = mat3(viewMatrix) * (wind + vec3(.053 * cos(gust), 0., 0.));
        vec2 projected = (v.xy + p.xy * v.z / max(-p.z, .01)) * vec2(1., -1.);
        float slope = length(projected);
        heading = slope > .001 ? projected / slope : vec2(0., 1.);
        span = clamp(1.45 + 36. * speed * slope / depth, 2., 15.) * exposure;
        opacity = fade * mix(.60, .21, smoothstep(7., 60., depth)) * (.7 + .3 * flake.y) * (1. - .59 * dusk);
        gl_PointSize = pixelRatio * span;
      #else
        opacity = fade * mix(0.84, 0.42, smoothstep(8., 82., depth));
        gl_PointSize = pixelRatio * clamp((1.65 + 29. / depth) * (0.74 + 0.56 * flake.y), 1.4, 6.5);
      #endif
        gl_Position = projectionMatrix * vec4(p, 1.);
      }`,
    fragmentShader: `
      varying float opacity;
      #ifdef RAIN
        varying vec2 heading;
        varying float span;
      #endif
      void main() {
      #ifdef RAIN
        vec2 uv = gl_PointCoord - .5;
        float along = dot(uv, heading);
        float across = span * abs(dot(uv, vec2(-heading.y, heading.x)));
        float tail = smoothstep(-.5, .24, along) * (1. - smoothstep(.33, .48, along));
        gl_FragColor = vec4(.89, .97, 1., opacity * tail * (1. - smoothstep(.13, .89, across)));
      #else
        float r = length(gl_PointCoord - 0.5);
        gl_FragColor = vec4(0.99, 1., 1., opacity * (1. - smoothstep(0.12, 0.5, r)));
      #endif
      }`,
  })
  const field = new T.Points(geometry, material)
  field.name = rain ? 'Coastal rainfall' : 'Coastal snowfall'
  field.frustumCulled = false
  field.renderOrder = 10
  field.onBeforeRender = (renderer) => {
    uniforms.pixelRatio.value = renderer.getPixelRatio()
    if (rain) {
      const { width, height } = renderer.domElement
      const scale = T.MathUtils.clamp(Math.max(width, height) / uniforms.pixelRatio.value / 960, 0.46, 1)
      geometry.setDrawRange(0, Math.round(count * scale))
      uniforms.exposure.value = 0.6 + 0.4 * scale
    }
  }
  scene.add(field)
  return (time, view, enabled, dusk = 0) => {
    field.visible = enabled
    material.stencilWrite = !view
    uniforms.tick.value = time
    uniforms.dusk.value = dusk
    uniforms.rise.value = view?.rise ?? floorRise(view?.level ?? 0)
  }
}
