import { build } from 'esbuild'
import { copyFile, writeFile } from 'node:fs/promises'
const common = { bundle: true, format: 'esm', write: false }
const three = await build({
  ...common,
  entryPoints: ['node_modules/three/build/three.module.js'],
  minify: true,
})
const extras = await build({
  ...common,
  external: ['three'],
  stdin: {
    resolveDir: process.cwd(),
    contents: [
      "export {mergeGeometries,mergeVertices} from './node_modules/three/examples/jsm/utils/BufferGeometryUtils.js'",
      "export {RoundedBoxGeometry} from './node_modules/three/examples/jsm/geometries/RoundedBoxGeometry.js'",
    ].join('\n'),
  },
})
await writeFile('public/three.js', three.outputFiles[0].text.replace(/[ \t]+$/gm, ''))
await writeFile('public/merge.js', extras.outputFiles[0].text.replaceAll('from "three"', 'from "./three.js"'))
await copyFile('node_modules/three/LICENSE', 'docs/THREE-LICENSE.txt')
