import * as T from './three.js'

// Three things sunlight does in a room that a plain material leaves out. A
// cloud's edge crosses the floor, a leaf glows when the sun is behind it, and
// moving water throws light onto whatever stands beside it. One patch adds
// all three, so every room keeps the same programs.
export function roomLight() {
  const uniforms = {
    cloudBand: { value: new T.Vector2() },
    // Middle and half size of the water, then its height, clock and strength.
    pool: { value: new T.Vector4() },
    glint: { value: new T.Vector3() },
  }
  const declare = `
uniform vec2 cloudBand;
uniform vec4 pool;
uniform vec3 glint;
float waterLight(vec2 p,float t){
  float a=sin(p.x*7.+sin(p.y*11.+t)+t*.54)+cos(p.y*13.+1.4*sin(4.*p.x-t)-t*.34);
  float b=sin(p.y*19.+1.4*sin(p.x*6.+t)+a-t*.87);
  return 1.-smoothstep(.02,.42,abs(a+.34*b));
}
`
  const apply = (leaf) => `#include <lights_fragment_end>
          vec3 gardenPoint = cameraPosition - vViewPosition * mat3(viewMatrix);
          float gap = abs(gardenPoint.x*.009 + gardenPoint.z*.003 - cloudBand.x);
          float shadow = cloudBand.y * (1.-smoothstep(.056,.14,gap));
          ${
            leaf
              ? `#if NUM_DIR_LIGHTS > 0
            float behind = max(0., -dot(geometryNormal, directionalLights[0].direction));
            #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
              vec4 lit = vDirectionalShadowCoord[0];
              behind *= .3 + .7 * texture2DCompare(directionalShadowMap[0], lit.xy / lit.w, lit.z / lit.w - .003);
            #endif
            // Chlorophyll keeps green and yellow. Thin tips let more through.
            reflectedLight.directDiffuse += behind * directionalLights[0].color * RECIPROCAL_PI
              * diffuseColor.rgb * vec3(1.35, 1.3, .5) * .8;
          #endif`
              : ''
          }
          reflectedLight.directDiffuse *= 1. - shadow*.78;
          reflectedLight.directSpecular *= 1. - shadow*.86;
          if (glint.z > 0. && gardenPoint.y > glint.x) {
            float rise = gardenPoint.y - glint.x;
            vec2 side = gardenPoint.xz - pool.xy;
            vec2 away = max(abs(side) - pool.zw, 0.);
            float near = exp(-2.1 * length(away) - 1.15 * rise);
            if (near > .03) {
              vec3 facing = geometryNormal * mat3(viewMatrix);
              // Light rises from the surface. The top of a rail stays dry.
              float toward = clamp(.62 - .9 * facing.y - .3 * dot(facing.xz, normalize(side + .001)), 0., 1.);
              float ripple = waterLight(gardenPoint.xz + rise * vec2(.7, -.5), glint.y);
              reflectedLight.directDiffuse += glint.z * near * toward * ripple * diffuseColor.rgb * vec3(.86, 1., .9);
            }
          }`
  function catchLight(root) {
    root.traverse(({ material: mat }) => {
      if (!mat?.isMeshStandardMaterial || mat.transparent || mat.userData.cloud) return
      mat.userData.cloud = true
      const before = mat.onBeforeCompile.bind(mat)
      const leaf = mat.side === T.DoubleSide && mat.vertexColors
      const key = mat.customProgramCacheKey() + (leaf ? '-leaf' : '') + '-cloud'
      mat.customProgramCacheKey = () => key
      mat.onBeforeCompile = (shader, renderer) => {
        before(shader, renderer)
        Object.assign(shader.uniforms, uniforms)
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <clipping_planes_pars_fragment>', '#include <clipping_planes_pars_fragment>\n' + declare)
          .replace('#include <lights_fragment_end>', () => apply(leaf))
      }
    })
  }
  // Only a sunlit surface can throw light. Rain breaks it up.
  function water(garden, level, time, strength) {
    if (!garden || strength <= 0) return void (uniforms.glint.value.z = 0)
    const { x, z, sx, sz } = garden
    uniforms.pool.value.set(x, z, 1.15 * sx, 0.6 * sz)
    uniforms.glint.value.set(level, time * 0.8, strength)
  }
  return { catchLight, water, cloudBand: uniforms.cloudBand }
}
