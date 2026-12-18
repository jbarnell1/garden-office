import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from '../public/three.js'
import { createPerson } from '../public/characters.js'
import { faces, swatches, dressedLook } from '../public/wardrobe.js'
import { portraitRegions } from '../public/portrait-backdrop.js'
import { printOptions, printSet, portraitPoses, exposePrint, imageOnly } from '../public/portrait-print.js'

test('the print contract keeps only the outfit number, packaged region, pose and bounded size', () => {
  assert.deepEqual(printOptions(0, { name: 'private', directory: 'work', avatar: 'file://local' }), {
    look: 0,
    region: 'cascadia',
    pose: 'wave',
    size: 1200,
  })
  for (const bad of [-1, 1.2, faces * swatches.length, null, '0', {}]) assert.throws(() => printOptions(bad))
  for (const options of [
    { region: '../custom' },
    { region: '__proto__' },
    { pose: 'wait' },
    { size: 319 },
    { size: 1601 },
    { size: '900' },
  ])
    assert.throws(() => printOptions(0, options))
  assert.equal(printOptions(faces * swatches.length - 1, { size: 1600 }).size, 1600)
  assert.equal(printOptions(2, { size: 320 }).size, 320)
})

test('all faces fit inside the frame with matching sweater colors and isolated materials', () => {
  const v = new Vector3()
  for (let face = 0; face < faces; face++) {
    const look = dressedLook(face, swatches[1 + (face % (swatches.length - 1))].name)
    const active = createPerson(look)
    const garment = (actor) => actor.getObjectByName('Knit pullover')
    const clothes = garment(active.root)
    let leaked = false
    const mark = () => {
      leaked = true
    }
    clothes.material.addEventListener('dispose', mark)
    for (const [i, pose] of portraitPoses.entries()) {
      const set = printSet(printOptions(look, { region: portraitRegions[(face + i) % portraitRegions.length], pose }))
      const { scene, camera } = set
      assert.notEqual(garment(scene).material, clothes.material)
      assert.notEqual(garment(scene).geometry, clothes.geometry)
      assert.deepEqual(
        garment(scene).geometry.attributes.color.array,
        clothes.geometry.attributes.color.array,
      )
      assert.equal(scene.getObjectByName('Coffee').visible, pose === 'coffee')
      assert.equal(!!scene.getObjectByName('Marmalade'), pose === 'cat')
      scene.updateMatrixWorld(true)
      const models = ['Hair', 'Face']
      if (pose === 'wave') models.push('Hand')
      if (pose === 'coffee') models.push('Coffee')
      if (pose === 'cat') models.push('Marmalade')
      for (const name of models)
        scene.getObjectByName(name).traverse((mesh) => {
          if (!mesh.geometry) return
          for (let j = 0; j < mesh.geometry.attributes.position.count; j++) {
            mesh.getVertexPosition(j, v).applyMatrix4(mesh.matrixWorld).project(camera)
            assert.ok(Math.abs(v.x) < 0.98 && Math.abs(v.y) < 0.98 && Math.abs(v.z) < 1, name)
          }
        })
      const owned = new Set()
      scene.traverse(({ geometry, material }) => {
        if (geometry) owned.add(geometry)
        if (material) owned.add(material)
      })
      for (const asset of owned) asset.addEventListener('dispose', () => owned.delete(asset))
      set.dispose()
      assert.equal(owned.size, 0)
    }
    assert.equal(leaked, false)
    clothes.material.removeEventListener('dispose', mark)
  }
})

test('the borrowed renderer returns to its exact target and shadow state on success, interruption or failure', () => {
  for (const mode of ['ok', 'lost', 'error', 'blank']) {
    const previous = {},
      shadowMap = { autoUpdate: false, needsUpdate: true }
    let active = previous,
      released = false
    const renderer = {
      shadowMap,
      capabilities: { maxSamples: 2 },
      getRenderTarget: () => active,
      getActiveCubeFace: () => 2,
      getActiveMipmapLevel: () => 3,
      setRenderTarget(target, face, mip) {
        active = target
        if (target === previous) assert.deepEqual([face, mip], [2, 3])
        else
          target.addEventListener('dispose', () => {
            released = true
          })
      },
      clear() {
        assert.notEqual(active, previous)
      },
      render() {
        assert.equal(active.samples, 2)
        assert.equal(shadowMap.autoUpdate, true)
        shadowMap.needsUpdate = false
        if (mode === 'error') throw Error('draw failed')
      },
      readRenderTargetPixels(target, x, y, w, h, buffer) {
        assert.equal(target, active)
        if (mode !== 'blank') buffer.fill(83)
      },
      getContext: () => ({ isContextLost: () => mode === 'lost' }),
    }
    const run = () => exposePrint(renderer, { scene: {}, camera: {} }, 8)
    if (mode === 'ok') assert.equal(run().at(-1), 83)
    else assert.throws(run, { lost: /interrupted/, error: /draw failed/, blank: /unavailable/ }[mode])
    assert.equal(active, previous)
    assert.equal(released, true)
    assert.deepEqual(shadowMap, { autoUpdate: false, needsUpdate: true })
  }
})

test('the PNG path retains only encoded pixel chunks and drops auxiliary data', async () => {
  const signature = Buffer.from('89504e470d0a1a0a', 'hex')
  function chunk(type, body = '') {
    const data = Buffer.from(body)
    const length = Buffer.alloc(4)
    length.writeUInt32BE(data.length)
    return Buffer.concat([length, Buffer.from(type), data, Buffer.alloc(4)])
  }
  const image = [signature, chunk('IHDR'), chunk('IDAT', 'unchanged'), chunk('IEND')]
  const extras = ['tEXt', 'eXIf', 'pHYs', 'iTXt', 'tIME'].map((type) => chunk(type, 'private'))
  const file = await imageOnly(new Blob([signature, image[1], ...extras, ...image.slice(2)]))
  assert.equal(file.type, 'image/png')
  assert.deepEqual(Buffer.from(await file.arrayBuffer()), Buffer.concat(image))
  await assert.rejects(imageOnly(new Blob(image.slice(0, -1))), /Incomplete/)
})
