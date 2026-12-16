import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chooseNode, finderEnvironment, loginItem, toolFolders, windowsEnvironment } from './finder.mjs'

test('Finder starts in an empty private welcome folder and previews only a verified native Node path', async (t) => {
  const directory = mkdtempSync(join(tmpdir(), 'garden welcome '))
  t.after(() => rmSync(directory, { force: true, recursive: true }))
  const env = { PATH: '.:/tmp/a project', npm_node_execpath: '/path/to/Electron' }
  const verified = '/opt/homebrew/Cellar/node/22/bin/node'
  const root = await finderEnvironment(directory, env, async (path, expected) => {
    assert.equal(expected, 'node')
    if (path === '/opt/homebrew/bin/node') return { binary: verified }
    throw Error('Missing')
  })
  assert.equal(root, join(directory, 'Welcome'))
  assert.deepEqual(readdirSync(root), [])
  assert.equal(env.npm_node_execpath, verified)
  assert.ok(!env.PATH.includes('/tmp/a project'))
  assert.ok(toolFolders('/Users/garden').includes('/Users/garden/.local/bin'))
  assert.ok(!toolFolders('/Users/a:/tmp').some((path) => path.includes('/tmp')))
  await finderEnvironment(directory, env, async () => {
    throw Error('None')
  })
  assert.equal(env.npm_node_execpath, undefined)
})

test('Windows opens an empty welcome project and uses verified native Node from local install locations', async (t) => {
  const directory = mkdtempSync(join(tmpdir(), 'garden explorer '))
  t.after(() => rmSync(directory, { force: true, recursive: true }))
  const env = {
    ProgramFiles: 'C:\\Program Files',
    'ProgramFiles(x86)': '\\\\remote\\share',
    LOCALAPPDATA: 'D:\\profile',
    PATH: '.;C:\\untrusted-project',
    npm_node_execpath: 'C:\\untrusted-project\\node.exe',
  }
  const candidates = []
  const root = await windowsEnvironment(directory, env, async (path, expected) => {
    candidates.push(path)
    assert.equal(expected, 'node.exe')
    if (candidates.length === 1) throw Error('Not installed')
    return { binary: path }
  })
  assert.equal(root, join(directory, 'Welcome'))
  assert.deepEqual(readdirSync(root), [])
  assert.deepEqual(candidates, [
    'C:\\Program Files\\nodejs\\node.exe',
    'D:\\profile\\Programs\\nodejs\\node.exe',
  ])
  assert.equal(env.npm_node_execpath, candidates[1])
  env.ProgramFiles = 'local'
  env.LOCALAPPDATA = 'D:relative'
  await windowsEnvironment(directory, env, async (path) => candidates.push(path))
  assert.equal(candidates.length, 2)
  assert.equal(env.npm_node_execpath, undefined)
})

test('Node preview selection requires explicit confirmation, an unchanged program and the same window', async () => {
  const env = { npm_node_execpath: '/first/node' }
  let choice = 0,
    version = 1,
    active = true,
    change = false
  const run = () =>
    chooseNode({
      env,
      current: () => active,
      inspect: async (path, expected) => {
        assert.equal(path, '/usr/local/bin/node')
        assert.equal(expected, 'node')
        return { binary: path, version }
      },
      dialog: {
        showOpenDialog: async () => ({ filePaths: ['/usr/local/bin/node'] }),
        showMessageBox: async (_, options) => {
          assert.equal(options.defaultId, 0)
          assert.ok(options.detail.includes('/usr/local/bin/node'))
          if (change) version++
          return { response: choice }
        },
      },
    })
  await run()
  assert.equal(env.npm_node_execpath, '/first/node')
  choice = 1
  change = true
  await assert.rejects(run(), /Node changed/)
  change = false
  active = false
  await run()
  assert.equal(env.npm_node_execpath, '/first/node')
  active = true
  await run()
  assert.equal(env.npm_node_execpath, '/usr/local/bin/node')
})

test('the login menu never registers anything on launch and accepts the OS decision', () => {
  const attempts = []
  let state = { openAtLogin: false, status: 'not-registered' }
  let failed = 0
  const app = {
    getLoginItemSettings: () => state,
    setLoginItemSettings: (settings) => attempts.push(settings),
  }
  const item = loginItem(app, () => failed++)
  assert.equal(item.checked, false)
  assert.deepEqual(attempts, [])
  item.checked = true
  state = { openAtLogin: true, status: 'requires-approval' }
  item.click(item)
  assert.equal(item.checked, false)
  assert.equal(failed, 1)
  item.checked = true
  state.status = 'enabled'
  item.click(item)
  assert.equal(item.checked, true)
  assert.deepEqual(attempts, [{ openAtLogin: true }, { openAtLogin: true }])
  app.getLoginItemSettings = () => {
    throw Error('not available')
  }
  assert.equal(loginItem(app, () => {}).enabled, false)
})
