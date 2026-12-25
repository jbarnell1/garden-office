import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from '../public/three.js'
import { createPerson } from '../public/characters.js'

const read = (mesh, i) => new T.Vector3().fromBufferAttribute(mesh.geometry.attributes.position, i)
function rig(look) {
  const person = createPerson(look)
  const chest = person.root.getObjectByName('Knit pullover'),
    head = person.root.getObjectByName('Head')
  person.pose({ time: 0, still: true })
  return { person, chest, head, every: Array.from({ length: chest.geometry.attributes.position.count }, (_, i) => i) }
}

test('the top of the neck stays in the skull when someone looks down', () => {
  for (let look = 0; look < 16; look++) {
    const { person, chest, head, every } = rig(look)
    const turn = new T.Quaternion()
    const inSkull = (i) => read(chest, i).sub(head.position).applyQuaternion(turn.copy(head.quaternion).invert())
    const rim = every.filter((i) => read(chest, i).y > 0.605 && Math.abs(read(chest, i).x) < 0.075)
    const before = rim.map(inSkull)
    person.pose({ time: 2, sit: 1, reading: 1 })
    assert.ok(rim.length > 20, `${look}`)
    assert.ok(head.rotation.x > 0.3, 'the head goes down to read')
    rim.forEach((i, k) => assert.ok(inSkull(i).distanceTo(before[k]) < 0.012, `${look}`))
  }
})

test('a shoulder rises with its own arm and settles again', () => {
  const { person, chest, every } = rig(1)
  const top = (side) => Math.max(...every.map((i) => read(chest, i)).filter((p) => p.x * side > 0.1 && p.x * side < 0.14).map((p) => p.y))
  const rest = [top(-1), top(1)]
  person.pose({ time: 1, wave: 1 })
  assert.ok(top(-1) > rest[0] + 0.006)
  assert.ok(Math.abs(top(1) - rest[1]) < 0.001)
  person.pose({ time: 0, still: true })
  assert.ok(Math.abs(top(-1) - rest[0]) < 1e-6)
})
