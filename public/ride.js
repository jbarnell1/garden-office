import * as T from './three.js'
import { seedGround } from './exterior-depth.js'
import { smooth } from './blocking.js'

// Measure both floors relative to the same travelling cab. A single
// monotonic camera offset carries through to the next walk.
export function ridePose(progress, direction, lowerLevel = 0) {
  const travel = direction * 3.48
  const follow = travel * progress
  const outgoing = 1 - smooth(progress, 0.23, 0.87)
  const incoming = smooth(progress, 0.13, 0.81)
  const from = -follow,
    to = travel - follow
  // The base meets the upper slab as that storey becomes visible.
  const upper = direction > 0 ? incoming : outgoing
  const base = lowerLevel === 0 ? Math.max(from, to) : from + (to - from) * incoming
  return { from, to, outgoing, incoming, base, coverage: lowerLevel === 0 ? upper : 1 }
}

// Fade whole storeys after depth testing, so walls stay solid and panes
// retain their own transparency. Copy the resolved canvas to keep the same
// antialiasing and tone mapping used during normal playback.
export function liftLayers(renderer) {
  const size = new T.Vector2()
  const screen = new T.Scene()
  const eye = new T.OrthographicCamera(-1, 1, 1, -1, 0, 2)
  const uniforms = { depart: { value: null }, arrive: { value: null }, weights: { value: new T.Vector2() } }
  const surface = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      uniforms,
      transparent: true,
      premultipliedAlpha: true,
      depthTest: false,
      depthWrite: false,
      vertexShader: `varying vec2 st;
   void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}`,
      fragmentShader: `varying vec2 st;
   uniform vec2 weights;
   uniform sampler2D depart,arrive;
   void main(){
    vec4 a=texture2D(depart,st)*weights.x;
    vec4 b=texture2D(arrive,st)*weights.y;
    gl_FragColor=b+a*(1.-b.a);
   }`,
    }),
  )
  surface.frustumCulled = false
  screen.add(surface)
  function prepare() {
    renderer.getDrawingBufferSize(size)
    for (const u of [uniforms.depart, uniforms.arrive]) {
      if (u.value?.image.width === size.x && u.value.image.height === size.y) continue
      u.value?.dispose()
      u.value = new T.FramebufferTexture(size.x, size.y)
      renderer.initTexture(u.value)
    }
  }
  function capture(arriving, scene, camera, exterior) {
    renderer.clear()
    if (exterior) seedGround(renderer, camera, exterior)
    renderer.render(scene, camera)
    renderer.copyFramebufferToTexture(arriving ? uniforms.arrive.value : uniforms.depart.value)
  }
  function composite(pose) {
    uniforms.weights.value.set(pose.outgoing, pose.incoming)
    renderer.render(screen, eye)
  }
  return { prepare, capture, composite }
}
