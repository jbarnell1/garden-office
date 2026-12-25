import { readFile, readdir } from 'node:fs/promises'
import { posix } from 'node:path'
import { pathToFileURL } from 'node:url'
import ts from 'typescript'

const root = new URL('../../', import.meta.url)
const contracts = (name) => name.startsWith('public/contracts-')
// These shared, browser-safe modules also have Node consumers. New protocol
// contracts live alongside them so Pages and Electron ship identical code.
const shared = new Set(
  [
    'core',
    'signal-health',
    'codex-link',
    'web-address',
    'site-policy',
    'delivery-request',
    'host-files',
    'display',
    'wardrobe',
    'floor-names',
    'preferred-desks',
    'release-info',
    'branch-step',
    'climate',
    'decor',
    'look',
    'review-stages',
    'decisions',
  ].map((name) => 'public/' + name + '.js'),
)
const domain = (name) => contracts(name) || shared.has(name)
const native = new Set(['server.mjs', 'lib', 'observer', 'desktop'])

function imports(name, code, problems) {
  const deps = new Set()
  const file = ts.createSourceFile(name, code, ts.ScriptTarget.Latest, false, ts.ScriptKind.JS)
  function add(node) {
    if (node && ts.isStringLiteralLike(node)) deps.add(node.text)
    else problems.push(name + ' uses a computed module path')
  }
  function visit(node) {
    if (ts.isImportDeclaration(node) || (ts.isExportDeclaration(node) && node.moduleSpecifier))
      add(node.moduleSpecifier)
    if (
      ts.isCallExpression(node) &&
      (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
        (ts.isIdentifier(node.expression) && node.expression.text === 'require'))
    )
      add(node.arguments[0])
    ts.forEachChild(node, visit)
  }
  visit(file)
  return deps
}

export function checkGraph(files) {
  const problems = [],
    graph = new Map()
  for (const [name, source] of files) {
    const zone = name.split('/')[0]
    const edges = []
    for (const spec of imports(name, source, problems)) {
      if (!spec.startsWith('.')) {
        if (zone === 'public' || (!spec.startsWith('node:') && !(zone === 'desktop' && spec === 'electron')))
          problems.push(name + ' cannot load ' + spec)
        continue
      }
      const dest = posix.normalize(posix.join(posix.dirname(name), spec))
      const target = dest.split('/')[0]
      if (!files.has(dest)) problems.push(name + ' missing runtime module ' + dest)
      if (
        (contracts(name) && !contracts(dest)) ||
        (domain(name) && !domain(dest)) ||
        (zone === 'public' && target !== 'public') ||
        (native.has(zone) && target === 'public' && !domain(dest)) ||
        (['lib', 'observer'].includes(zone) && ['desktop', 'server.mjs', 'scripts'].includes(target)) ||
        (zone === 'server.mjs' && target === 'desktop')
      )
        problems.push(name + ' cannot depend on ' + dest)
      edges.push(dest)
    }
    graph.set(name, edges)
  }
  const active = new Set(),
    visited = new Set()
  function walk(name, path) {
    if (active.has(name)) {
      problems.push('cycle ' + [...path.slice(path.indexOf(name)), name].join(' → '))
      return
    }
    if (visited.has(name)) return
    visited.add(name)
    active.add(name)
    for (const dest of graph.get(name) ?? []) walk(dest, [...path, name])
    active.delete(name)
  }
  for (const name of graph.keys()) walk(name, [])
  return problems
}

async function runtime() {
  const paths = ['server.mjs']
  for (const folder of ['public', 'lib', 'observer', 'desktop']) {
    for (const file of await readdir(new URL(folder + '/', root))) {
      if (/^[\w-]+\.(?:js|mjs|cjs)$/.test(file)) paths.push(folder + '/' + file)
    }
  }
  return new Map(
    await Promise.all(
      paths.map(async (name) => [
        name,
        name === 'public/three.js' ? '' : await readFile(new URL(name, root), 'utf8'),
      ]),
    ),
  )
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const files = await runtime()
  const errors = checkGraph(files)
  if (errors.length) {
    console.error(errors.join('\n'))
    process.exitCode = 1
  } else
    console.log(
      'Architecture passed for ' + files.size + ' runtime modules, treating bundled Three.js as a leaf.',
    )
}
