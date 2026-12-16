import test from 'node:test'
import assert from 'node:assert/strict'
import { DirectionalLight, Group, PerspectiveCamera } from '../public/three.js'
import { createAmbience } from '../public/ambience.js'
import { floorPlan } from '../public/blocking.js'
import { climate } from '../public/climate.js'
import { scatteredLight, windowLight } from '../public/daylight.js'
import { outdoors } from '../public/garden.js'
import { floorRise } from '../public/hillside.js'
import { rainfall } from '../public/snow.js'

test('an exterior shower only loads on demand and follows the lift without entering the reflection pass', () => {
  // A mild winter can still have rain even when the gardens stay green.
  const { scene, update } = outdoors(floorPlan(), 'Summer', 'socal')
  const camera = new PerspectiveCamera()
  const field = () => scene.getObjectByName('Coastal rainfall')
  const lake = scene.getObjectByName('Lake panorama').material.uniforms
  function render({ time = 3, level = 0, quiet = false, weather = true, rain = true, studio = false } = {}) {
    const view = studio ? null : { camera, level }
    update(time, 0.2, weather, 960, 0.51, 0.3, quiet, view, { rain })
  }
  render({ studio: true })
  assert.equal(lake.rain.value, 1)
  render({ studio: true, weather: false })
  assert.equal(lake.rain.value, 0)
  render({ rain: false })
  render({ quiet: true })
  render({ weather: false })
  assert.equal(field(), undefined)
  render()
  const shower = field()
  assert.ok(shower.visible && shower.isPoints)
  assert.equal(shower.layers.isEnabled(1), false)
  assert.equal(shower.material.depthWrite, false)
  assert.equal(shower.material.depthTest, true)
  const { position } = shower.geometry.attributes
  const version = position.version
  render({ time: 8, level: 0.45 })
  assert.equal(shower.material.uniforms.rise.value, floorRise(0.45))
  assert.equal(shower.material.uniforms.tick.value, 8)
  assert.equal(shower.material.uniforms.dusk.value, 0.2)
  for (const pause of [{ studio: true }, { rain: false }, { quiet: true }, { weather: false }]) {
    render(pause)
    assert.equal(shower.visible, false)
    render()
    assert.equal(field(), shower)
    assert.equal(shower.visible, true)
  }
  assert.equal(position.version, version)
})

test('a compact view draws fewer drops at every distance with the original buffer', () => {
  const scene = new Group()
  rainfall(scene, () => 0.5)
  const field = scene.getObjectByName('Coastal rainfall')
  const { geometry, material } = field
  const { position, flake } = geometry.attributes
  const render = (width, height) => {
    field.onBeforeRender({ domElement: { width: width * 2, height: height * 2 }, getPixelRatio: () => 2 })
    return geometry.drawRange.count
  }
  const full = render(1440, 900)
  assert.equal(full, position.count)
  const compact = render(390, 440)
  assert.ok(compact <= full / 2 && compact > 0)
  assert.ok(material.uniforms.exposure.value < 1)
  const range = new Set()
  for (let i = 0; i < compact; i++) range.add(flake.getX(i))
  assert.ok(Math.max(...range) >= 80 && Math.min(...range) <= 20)
  assert.equal(render(1440, 900), full)
  assert.equal(material.uniforms.exposure.value, 1)
})

test('weather off freezes wet glass while motion off also stops coffee steam', () => {
  const room = new Group()
  const { update } = createAmbience(room, floorPlan())
  const drops = room.getObjectByName('Rain on glass')
  const steam = room.getObjectByName('Morning steam')
  update({ rain: true, weather: false, time: 2 })
  assert.ok(drops.visible)
  assert.equal(drops.material.uniforms.clock.value, 0)
  assert.equal(steam.material.uniforms.clock.value, 2)
  update({ rain: true, quiet: true, time: 3 })
  assert.equal(drops.material.uniforms.clock.value, 0)
  assert.equal(steam.visible, false)
  update({ rain: true, time: 4 })
  assert.equal(drops.material.uniforms.clock.value, 4)
  update({ rain: false, time: 5 })
  assert.equal(drops.visible, false)
})

test('overcast skylight softens window beams while clear and partly cloudy skies keep their contrast', () => {
  const room = new Group()
  const sun = new DirectionalLight()
  const set = windowLight(room, floorPlan())
  const light = room.getObjectByName('Window light')
  const sample = (sky) => climate({ region: 'atlantic', season: 'Winter', sky, minutes: 738 })
  for (const sky of ['clear', 'partly']) assert.equal(scatteredLight(sample(sky)), 0)
  for (const sky of ['cloudy', 'rain', 'mist', 'snow']) {
    const air = sample(sky)
    const scatter = scatteredLight(air)
    assert.ok(scatter > 0.4 && scatter < 1)
    set(sun, air, 0)
    const density = light.material.uniforms.density.value
    assert.ok(density > 0 && density < 0.01)
    set(sun, air, 1)
    assert.equal(light.visible, false)
  }
})
