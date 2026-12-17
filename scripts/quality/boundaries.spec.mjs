import { test } from 'node:test'
import assert from 'node:assert/strict'
import { checkGraph } from './boundaries.mjs'

test('re-exports, dynamic imports, CommonJS and path normalization obey the same layer rules', () => {
  for (const [owner, code] of [
    ['public/contracts-x.js', "export { foo } from './folder/../core.js'"],
    ['public/screen.js', "import('node:fs')"],
    ['lib/runner.mjs', "import('../desktop/reader.mjs')"],
    ['lib/session.mjs', "import '../public/studio.js'"],
    ['lib/worker.mjs', 'import(target)'],
    ['lib/worker.mjs', "import './lost.mjs'"],
    ['desktop/preload.cjs', "require('foreign-package')"],
  ]) {
    const graph = new Map([
      [owner, code],
      ['public/core.js', ''],
      ['public/studio.js', ''],
      ['desktop/reader.mjs', ''],
    ])
    assert.equal(checkGraph(graph).length, 1, code)
  }
})

test('pure contracts are usable in both hosts, cycles fail and string examples are ignored', () => {
  const files = new Map([
    ['public/contracts-a.js', "export * from './contracts-b.js'"],
    ['public/contracts-b.js', 'const stub = "require(\'node:fs\')"'],
    ['public/screen.js', "import './contracts-a.js'"],
    ['lib/runner.mjs', "import '../public/contracts-b.js'"],
  ])
  assert.deepEqual(checkGraph(files), [])
  files.set('public/contracts-b.js', "import('./contracts-a.js')")
  assert.match(checkGraph(files)[0], /cycle/)
})
