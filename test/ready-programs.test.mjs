import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readyPrograms } from '../public/ready-programs.js'

function pretend() {
  const log = []
  let target = null
  const renderer = {
    toneMapping: 4,
    info: { programs: [] },
    getRenderTarget: () => target,
    setRenderTarget: (next) => (target = next),
    renderBufferDirect: () => log.push('drawn'),
    compile(object) {
      log.push([object.name, target?.uuid, renderer.toneMapping])
      const program = { waits: 3, isReady: () => program.waits-- <= 0 }
      renderer.info.programs.push(program)
    },
  }
  return { renderer, log }
}
const scene = {}
const camera = {}

test('each material is asked for once per place it goes, and nothing is drawn', async () => {
  const { renderer, log } = pretend()
  const draw = renderer.renderBufferDirect
  const oak = {}
  const mesh = { name: 'desk', type: 'Mesh' }
  let pauses = 0
  await readyPrograms(
    renderer,
    () => {
      const show = (object, material) => renderer.renderBufferDirect(camera, scene, {}, material, object)
      show(mesh, oak)
      show({ ...mesh, name: 'same again' }, oak)
      show({ name: 'crowd', type: 'InstancedMesh' }, oak)
      renderer.renderBufferDirect(camera, null, {}, oak, mesh)
      renderer.setRenderTarget({ uuid: 'mirror' })
      renderer.toneMapping = 0
      show(mesh, oak)
      renderer.setRenderTarget(null)
      renderer.toneMapping = 4
    },
    { pause: async () => pauses++ },
  )
  assert.deepEqual(log, [
    ['desk', undefined, 4],
    ['crowd', undefined, 4],
    ['desk', 'mirror', 0],
  ])
  assert.ok(pauses > 0)
  assert.equal(renderer.renderBufferDirect, draw)
  assert.equal(renderer.getRenderTarget(), null)
  assert.equal(renderer.toneMapping, 4)
})

test('a slow or failing start never keeps the picture away', async () => {
  const { renderer } = pretend()
  renderer.info.programs.push({ isReady: () => false })
  let clock = 0
  await readyPrograms(renderer, () => {}, { limit: 50, now: () => clock, pause: async () => (clock += 16) })
  assert.ok(clock >= 50 && clock < 90)
  const draw = renderer.renderBufferDirect
  await assert.rejects(
    readyPrograms(renderer, () => {
      throw Error('no room')
    }),
    /no room/,
  )
  assert.equal(renderer.renderBufferDirect, draw)
})
