// From an unpacked marked@18.4.2, via node scripts/vendor-marked.mjs [package-dir].
// Ship its ESM lexer without a reference to an unshipped source map.
import { readFile, copyFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'

const source = process.argv[2] ?? 'node_modules/marked'
const js = await readFile(join(source, 'lib/marked.esm.js'), 'utf8')
assert.equal(
  createHash('sha256').update(js).digest('hex'),
  '04084ba8bdd3c68a4aa98b15159f931efa5177cfc2347e9924eda880c174fe8f',
)
await copyFile(join(source, 'LICENSE'), 'docs/MARKED-LICENSE.txt')
await writeFile('public/marked.js', js.replace(/^\/\/# sourceMappingURL=.*\n$/m, ''))
