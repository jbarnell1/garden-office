import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Group } from '../public/three.js'
import { cleanDecor } from '../public/decor.js'
import { checkFrameImage, frameImage } from '../public/frame-image.js'
import { floorPlan } from '../public/blocking.js'
import { decorateRooms, decorView } from '../public/decor-scene.js'

const png = (width, height) => {
  const bytes = new ArrayBuffer(33)
  const header = new DataView(bytes)
  ;[0x89504e47, 0x0d0a1a0a, 13, 0x49484452, width, height].forEach((n, i) => header.setUint32(4 * i, n))
  return bytes
}
const jpeg = (width, height, marker = 0xc0) => {
  const bytes = new Uint8Array([
    0xff,
    0xd8,
    0xff,
    0xe1,
    0,
    6,
    0xff,
    0xc0,
    1,
    2,
    0xff,
    marker,
    0,
    11,
    8,
    0,
    0,
    0,
    0,
    1,
    0,
    0,
    0,
    0,
  ])
  const header = new DataView(bytes.buffer)
  header.setUint16(15, height)
  header.setUint16(17, width)
  return bytes.buffer
}

test('tabletop prints reject active formats, oversized dimensions and corrupt segments before decoding', async () => {
  for (const [make, type] of [
    [png, 'image/png'],
    [jpeg, 'image/jpeg'],
  ]) {
    checkFrameImage(make(4096, 4096), type)
    assert.throws(() => checkFrameImage(make(1, 0), type))
    assert.throws(() => checkFrameImage(make(4096, 4097), type))
    assert.throws(() => checkFrameImage(make(8193, 2), type))
    assert.throws(() => checkFrameImage(make(40, 40), 'image/svg+xml'))
    assert.throws(() =>
      checkFrameImage(new TextEncoder().encode('<svg><image href="file"/></svg>').buffer, type),
    )
  }
  checkFrameImage(jpeg(650, 479, 0xc2), 'image/jpeg')
  assert.throws(() => checkFrameImage(png(50, 50), 'image/jpeg'))
  assert.throws(() => checkFrameImage(jpeg(50, 50), 'image/png'))
  const corrupt = jpeg(16, 16)
  new DataView(corrupt).setUint16(4, 0xffff)
  assert.throws(() => checkFrameImage(corrupt, 'image/jpeg'))
  await assert.rejects(
    frameImage({ size: 8 * 1024 * 1024 + 1, arrayBuffer: () => assert.fail() }),
    RangeError,
  )
})

test('private prints respect the counter, aspect ratio and per-room disposal boundaries', () => {
  const removed = []
  const create = decorateRooms(
    () => {},
    (obj) => removed.push(obj),
  )
  const stock = { gallery: 'terrarium' }
  const images = [
    { width: 480, height: 640 },
    { width: 768, height: 432 },
    { width: 512, height: 512 },
  ]
  const textures = new Set()
  for (const spec of [
    { width: 9.6, depth: 7.6, glass: true },
    { width: 17.6, depth: 12.6, floor: 1 },
  ]) {
    const plan = floorPlan(spec)
    const room = new Group()
    const decor = create(plan, room, {})
    const prop = () => room.getObjectByName('Decor gallery')
    const target = decorView(plan, 'picture')
    decor.apply(stock, 'cascadia')
    const original = prop()
    for (const image of images) {
      decor.apply(stock, 'cascadia', image)
      const frame = prop()
      assert.ok(frame && frame !== original)
      const bounds = new Box3().setFromObject(frame)
      assert.ok(bounds.min.y >= 0.518 && bounds.max.y < 0.91)
      assert.ok(bounds.min.z >= -plan.depth / 2 + 0.142 && bounds.max.z <= -plan.depth / 2 + 0.449)
      assert.ok(bounds.containsPoint(target.at))
      const print = frame.children[0]
      const { width, height } = print.geometry.parameters
      assert.ok(Math.abs(width / height - image.width / image.height) < 0.0001)
      assert.equal(print.material.map.image, image)
      assert.ok(!textures.has(print.material.map))
      textures.add(print.material.map)
      decor.apply(stock, 'socal', image)
      assert.equal(prop(), frame)
      decor.apply(stock, 'socal')
      assert.equal(removed.at(-1), frame)
      assert.notEqual(prop(), frame)
      assert.deepEqual(cleanDecor({ ...stock, picture: image }), stock)
    }
  }
})
