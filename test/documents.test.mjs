import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, realpath, rm, symlink, writeFile, utimes } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { request as httpRequest } from 'node:http'
import { startServer } from '../server.mjs'
import { documents } from '../lib/documents.mjs'
import { findDocuments, insideFolder, readDocument } from '../lib/document-files.mjs'
import { besideDocument, documentKind, documentLimits, documentPath } from '../public/contracts-documents.js'

const windows = process.platform === 'win32'
async function folder(t) {
  const base = await mkdtemp(join(await realpath(tmpdir()), 'garden-documents-'))
  t.after(() => rm(base, { recursive: true, force: true }))
  const root = join(base, 'project')
  await mkdir(join(root, 'docs'), { recursive: true })
  await mkdir(join(root, '.git'))
  await mkdir(join(root, 'node_modules', 'other'), { recursive: true })
  await writeFile(join(root, 'docs', 'plan.md'), '# Plan\n\n![Chart](chart.svg)')
  await writeFile(join(root, 'docs', 'chart.svg'), '<svg xmlns="http://www.w3.org/2000/svg"/>')
  await writeFile(join(root, 'report.html'), '<h1>Report</h1><script src="report.js"></script>')
  await writeFile(join(root, 'report.js'), 'document.title = "ran"')
  await writeFile(join(root, 'quiet.html'), '<h1>Quiet</h1>')
  await writeFile(join(root, 'notes.txt'), 'private')
  await writeFile(join(root, '.git', 'notes.md'), 'git')
  await writeFile(join(root, 'node_modules', 'other', 'README.md'), 'theirs')
  await writeFile(join(base, 'outside.md'), 'outside')
  return { base, root }
}
const status = (promise) => promise.then((file) => file.kind, (error) => error.status)

test('paths are read the way agents write them, and addresses are left alone', () => {
  assert.equal(documentPath('docs/plan.md:12'), 'docs/plan.md')
  assert.equal(documentPath('docs/plan.md:12-30'), 'docs/plan.md')
  assert.equal(documentPath('docs/a%20plan.md#goals'), 'docs/a plan.md')
  assert.equal(documentPath('C:\\work\\plan.md'), 'C:\\work\\plan.md')
  for (const other of [
    'https://example.invalid/plan.md', '//host/plan.md', '\\\\host\\plan.md', 'file:///plan.md', 'plan.js',
    'plan.md:stream', 'javascript:x.md', '.md', 'plan.md\0', 'a'.repeat(documentLimits.path) + '.md', '%zz%20.md', 4,
  ])
    assert.equal(documentPath(other), undefined, String(other))
  assert.equal(documentKind('a/b.HTML'), 'page')
  assert.equal(documentKind('a.constructor'), undefined)
  assert.equal(besideDocument('docs/plan.md', '../README.md#top'), 'README.md')
  assert.equal(besideDocument('docs/plan.md', './more/a.md'), 'docs/more/a.md')
  assert.equal(besideDocument('plan.md', '../a.md'), undefined)
  assert.equal(besideDocument('plan.md', '/etc/a.md'), undefined)
})

test('a document has to be a real file inside the folder', async (t) => {
  const { base, root } = await folder(t)
  const plan = await readDocument(root, 'docs/plan.md:3')
  assert.equal(plan.path, 'docs/plan.md')
  assert.match(plan.text, /^# Plan/)
  assert.equal(await status(readDocument(root, join(root, 'docs', 'plan.md'))), 'words')
  assert.equal(await status(readDocument(root, '../outside.md')), 'outside')
  assert.equal(await status(readDocument(root, 'docs/../../outside.md')), 'outside')
  assert.equal(await status(readDocument(root, join(base, 'outside.md'))), 'outside')
  assert.equal(await status(readDocument(root, join(base, 'project-two', 'a.md'))), 'outside')
  assert.equal(await status(readDocument(root, 'docs/missing.md')), 'missing')
  assert.equal(await status(readDocument(root, 'notes.txt')), 'unsupported')
  assert.equal(await status(readDocument(root, '.git/notes.md')), 'unavailable')
  if (windows) for (const name of ['con.md', 'docs /plan.md']) assert.throws(() => insideFolder(root, name))
  await writeFile(join(root, 'big.md'), 'a'.repeat(documentLimits.words + 1))
  assert.equal(await status(readDocument(root, 'big.md')), 'tooLarge')
  await writeFile(join(root, 'binary.md'), Buffer.from([0xff, 0xfe, 0]))
  assert.equal(await status(readDocument(root, 'binary.md')), 'unsupported')
  await mkdir(join(root, 'folder.md'))
  assert.equal(await status(readDocument(root, 'folder.md')), 'unavailable')
})

test('links on the way to a file are never followed', async (t) => {
  const { base, root } = await folder(t)
  await symlink(base, join(root, 'away'), 'junction')
  assert.equal(await status(readDocument(root, 'away/outside.md')), 'unavailable')
  const linked = await symlink(join(base, 'outside.md'), join(root, 'linked.md')).then(() => true, () => false)
  if (linked) assert.equal(await status(readDocument(root, 'linked.md')), 'unavailable')
  const { rows } = await findDocuments(root)
  assert.ok(!rows.some((row) => row.path.startsWith('away')))
})

test('the newest pages come first and dependencies stay out', async (t) => {
  const { root } = await folder(t)
  const at = Date.now() / 1000
  await utimes(join(root, 'docs', 'plan.md'), at, at + 60)
  const { rows, partial } = await findDocuments(root)
  assert.deepEqual(rows.map((row) => row.path).slice(0, 1), ['docs/plan.md'])
  assert.deepEqual(rows.map((row) => row.path).sort(), ['docs/plan.md', 'quiet.html', 'report.html'])
  assert.equal(partial, false)
  assert.equal((await findDocuments(root, undefined, { entries: 0, depth: 6, time: 2000 })).partial, true)
})

test('requests are exact, scoped to a checked folder and expire with it', async (t) => {
  const { root } = await folder(t)
  const chat = 'a'.repeat(24)
  let current = root
  const room = documents(async (body) => (body.chat === chat ? current : undefined))
  const wrong = [
    null, [], { action: 'read' }, { action: 'open', path: 'quiet.html' }, { action: 'constructor' },
    { action: 'open', chat, tree: null, path: 'quiet.html' }, { action: 'open', chat: '../x', path: 'quiet.html' },
    { action: 'open', chat, path: 'quiet.html', root }, { action: 'show', text: '' },
    { action: 'show', text: 'a'.repeat(documentLimits.reply + 1) }, { action: 'run', ticket: 'x' },
  ]
  for (const body of wrong) await assert.rejects(room.request(body), RangeError)
  assert.deepEqual(await room.request({ action: 'open', tree: null, path: 'quiet.html' }), { status: 'unavailable' })
  const origin = 'http://127.0.0.1:1'
  const plan = await room.request({ action: 'open', chat, path: 'docs/plan.md' })
  const at = (path, { ticket } = plan) => '/' + ticket + '/' + path
  assert.equal((await room.serve(at('docs/chart.svg'), origin)).type, 'image/svg+xml')
  assert.equal(await room.serve(at('docs/plan.md'), origin), undefined)
  for (const path of ['notes.txt', '..%2foutside.md', '%2e%2e/outside.svg', 'report.js', 'missing.png', '%zz.png'])
    assert.equal(await room.serve(at(path), origin), undefined, path)
  current = undefined
  assert.equal(await room.serve(at('docs/chart.svg'), origin), undefined, 'a closed desk stops serving')
  current = root
  const shown = await room.request({ action: 'show', text: '<p onclick="x()">Hi</p>' })
  assert.equal(shown.scripts, true)
  assert.equal(await room.serve(at('docs/chart.svg', shown), origin), undefined, 'a page from a reply has no folder')
  for (let i = 0; i < 8; i++) await room.request({ action: 'show', text: 'page ' + i })
  assert.equal(room.holds(at('page.html', shown)), false, 'old pages make room for new ones')
  assert.deepEqual(await room.request({ action: 'run', ticket: shown.ticket }), { status: 'expired' })
})

test('outside parts are noticed, ordinary links are not', async () => {
  const room = documents(async () => undefined)
  const look = async (text) => (await room.request({ action: 'show', text })).outside
  assert.equal(await look('<script src="https://cdn.invalid/a.js"></script>'), true)
  assert.equal(await look('<link rel=stylesheet href=//cdn.invalid/a.css>'), true)
  assert.equal(await look('<style>body{background:url(https://cdn.invalid/a.png)}</style>'), true)
  assert.equal(await look('<a href="https://example.invalid">Read more</a>'), false)
})

test('the server keeps a page apart from the office', async (t) => {
  const { base, root } = await folder(t)
  const previous = process.env.GARDEN_OFFICE_HOME
  process.env.GARDEN_OFFICE_HOME = join(base, 'private')
  const app = await startServer({ projectPath: root, conversationAdapters: { find: async () => undefined } })
  t.after(async () => {
    await app.close()
    if (previous === undefined) delete process.env.GARDEN_OFFICE_HOME
    else process.env.GARDEN_OFFICE_HOME = previous
  })
  const { origin, pathname } = new URL(app.url)
  const call = (body, headers = {}) =>
    fetch(app.url + 'api/documents', {
      method: 'POST',
      headers: { origin, 'x-garden': 'documents', 'content-type': 'application/json', ...headers },
      body: JSON.stringify(body),
    })
  const body = { action: 'open', tree: null, path: 'report.html' }
  assert.equal((await call(body, { 'x-garden': 'changes' })).status, 403)
  assert.equal((await call(body, { origin: 'null' })).status, 403)
  assert.equal((await call({ ...body, extra: 1 })).status, 400)
  const report = await (await call(body)).json()
  assert.equal(report.scripts, true)
  assert.equal('text' in report, false)
  const url = origin + '/' + report.ticket + '/report.html'
  assert.ok(!url.includes(pathname))
  const page = await fetch(url)
  const policy = page.headers.get('content-security-policy')
  assert.match(policy, /^sandbox; default-src 'none'; style-src/)
  assert.match(policy, /connect-src 'none'/)
  assert.match(policy, new RegExp('frame-ancestors ' + origin))
  assert.doesNotMatch(policy, /script-src/)
  const script = origin + '/' + report.ticket + '/report.js'
  assert.equal((await fetch(script)).status, 404, 'scripts wait until the page is allowed to run')
  assert.deepEqual(await (await call({ action: 'run', ticket: report.ticket })).json(), { status: 'ok' })
  assert.match((await fetch(url)).headers.get('content-security-policy'), /^sandbox allow-scripts;.*script-src/)
  assert.equal((await fetch(script)).status, 200)
  assert.equal((await fetch(url, { method: 'POST' })).status, 403)
  assert.equal((await fetch(url, { headers: { origin: 'null' } })).status, 403)
  const foreign = await new Promise((done) =>
    httpRequest(url, { headers: { host: 'elsewhere.invalid' } }, (res) => done(res.resume().statusCode)).end(),
  )
  assert.equal(foreign, 403)
  await writeFile(join(root, 'report.html'), 'changed')
  assert.match(await (await fetch(url)).text(), /Report/, 'what was looked at is what stays open')
  await call({ action: 'close', ticket: report.ticket })
  assert.equal((await fetch(url)).status, 403)
  const list = await (await call({ action: 'list', tree: null })).json()
  assert.equal(list.rows.length, 3)
})
