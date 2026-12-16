import test from 'node:test'
import assert from 'node:assert/strict'
import { floorPlan } from '../public/blocking.js'
import { outdoors, growInside } from '../public/garden.js'
import { floorRise } from '../public/hillside.js'
import { createAmbience } from '../public/ambience.js'
import { Group, PerspectiveCamera, EqualStencilFunc } from '../public/three.js'

test('winter snow covers the coast and follows the lift without rebuilding the field', () => {
  const { scene, update } = outdoors(floorPlan(), 'Winter', 'atlantic')
  const renderer = { getRenderTarget: () => null, setRenderTarget() {}, clear() {}, render() {} }
  const camera = new PerspectiveCamera(45, 1, 0.1, 1200)
  camera.position.set(9, 8, 16)
  camera.lookAt(0, 1, 0)
  camera.updateMatrixWorld()
  const draw = (time, level) =>
    update(time, 0, true, 720, 0.5, 0.4, false, { camera, level, renderer }, { snow: true })
  draw(3, 0)
  const field = scene.getObjectByName('Coastal snowfall')
  assert.ok(field.visible)
  assert.equal(field.frustumCulled, false)
  assert.equal(field.material.stencilWrite, false)
  assert.equal(field.material.depthWrite, false)
  const { position, flake } = field.geometry.attributes
  const ranges = new Set()
  for (let i = 0; i < position.count; i++) ranges.add(flake.getX(i))
  assert.ok(Math.max(...ranges) >= 80 && Math.min(...ranges) <= 20)
  const version = position.version
  draw(6, 0.6)
  assert.equal(scene.getObjectByName(field.name), field)
  assert.equal(position.version, version)
  assert.equal(field.material.uniforms.tick.value, 6)
  assert.equal(field.material.uniforms.rise.value, floorRise(0.6))
})

test('a snowless winter has bare window trees and no petals, with cool foothills in both views', () => {
  const { scene, update } = outdoors(floorPlan(), 'Dormant', 'cascadia')
  const camera = new PerspectiveCamera(45, 1, 0.1, 1200)
  camera.position.set(9, 8, 16)
  camera.lookAt(0, 1, 0)
  camera.updateMatrixWorld()
  const renderer = { getRenderTarget: () => null, setRenderTarget() {}, clear() {}, render() {} }
  update(1, 0, true, 720, 0.5, 0.4, false, null, { snow: false })
  assert.equal(scene.getObjectByProperty('isPoints', true), undefined)
  update(3, 0, true, 720, 0.5, 0.4, false, { camera, level: 0, renderer }, { rain: true })
  const tint = scene.getObjectByName('Daylight dome').material.uniforms.winter.value
  assert.ok(tint > 0 && tint < 1)
  const garden = scene.getObjectByName('Alpine headland').geometry
  for (const field of ['color', 'position', 'normal'])
    assert.ok(garden.attributes[field].array.every(Number.isFinite))
  assert.equal(garden.attributes.position.count, garden.attributes.color.count)
})

test('season changes swap the planter in an existing room without rebuilding it', () => {
  const plan = floorPlan()
  const room = new Group()
  const inside = growInside(plan)
  const { update } = createAmbience(room, plan, inside)
  for (const season of ['Summer', 'Autumn', 'Dormant', 'Winter', 'Spring']) {
    update({ season, quiet: true })
    assert.equal(inside.getObjectByName('Planter blooms').visible, ['Spring', 'Summer'].includes(season))
    assert.equal(room.getObjectByName('Winter').visible, ['Dormant', 'Winter'].includes(season))
  }
})
test('studio snow stays in the windows and respects the forecast, motion and weather controls', () => {
  const { scene, update } = outdoors(floorPlan(), 'Winter')
  const field = scene.getObjectByName('Coastal snowfall')
  const show = (snow, quiet, weather) => {
    update(2, 0, weather, 720, 0.5, 0.4, quiet, null, { snow })
    return field.visible
  }
  assert.equal(show(true, false, true), true)
  assert.equal(field.material.stencilWrite, true)
  assert.equal(field.material.stencilFunc, EqualStencilFunc)
  assert.equal(show(false, false, true), false)
  assert.equal(show(true, true, true), false)
  assert.equal(show(true, false, false), false)
  assert.equal(outdoors(floorPlan(), 'Spring').scene.getObjectByName(field.name), undefined)
})
