import test from 'node:test'
import assert from 'node:assert/strict'
import { decorChoices, cleanDecor } from '../public/decor.js'
import { postcardLink, readPostcard, postcards } from '../public/postcards.js'
import { displayPrefs } from '../public/display.js'

test('all 256 sets of furnishings round trip without changing original postcards', () => {
  const { plan, light, link } = postcards[2]
  const seen = new Set()
  for (const gallery of decorChoices.gallery)
    for (const planter of decorChoices.planter)
      for (const rug of decorChoices.rug)
        for (const nook of decorChoices.nook) {
          const decor = { gallery, planter, rug, nook }
          const style = cleanDecor(decor)
          const url = postcardLink(plan, { ...light, decor })
          assert.deepEqual(readPostcard(url), {
            plan,
            light: Object.keys(style).length ? { ...light, decor: style } : light,
          })
          assert.deepEqual(displayPrefs({ decor }), { decor: style })
          assert.equal(url === link, Object.keys(style).length === 0)
          seen.add(url)
        }
  assert.equal(seen.size, 256)
  assert.equal(
    postcardLink(plan, { ...light, decor: { nook: 'rose', gallery: 'vinyl' } }),
    link.replace('=1.', '=2.') + '.1002',
  )
})

test('import rejects extra fields, unknown keys, private text and noncanonical decoration codes', () => {
  const { plan, light, link } = postcards[0]
  for (const decor of [{ gallery: 'private' }, { name: 'private' }, [], null, 'vinyl', { nook: ['moss'] }]) {
    assert.throws(() => postcardLink(plan, { ...light, decor }))
    assert.deepEqual(displayPrefs({ decor }), {})
  }
  for (const code of ['', '0000', '0400', '-100', '0100.extra', '01000', 'cat', '💡', '__proto__', '0123\n'])
    assert.equal(readPostcard(link.replace('=1.', '=2.') + '.' + code), undefined)
  assert.equal(readPostcard(link + '.0100'), undefined)
})
