// Disposable Electron profile and made-up companies. Real HTTPS servers on this
// computer stand in for GitHub, Jira and an identity provider, so requests take
// the same path as a live sign-in. No account, provider or outside address.
import assert from 'node:assert/strict'
import { app, dialog, shell } from 'electron'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer as plain } from 'node:http'
import { createServer } from 'node:https'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { siteRules } from '../public/site-policy.js'
import { sites } from './sites.mjs'
import { verifierPorts } from './workspace-policy.mjs'

const reviewed = 'https://code.example.invalid'
sites.splice(
  0,
  sites.length,
  ...siteRules([
    { origin: reviewed, service: 'github', mode: 'remember', signIn: ['https://login.example.invalid'] },
  ]),
)
const home = process.env.GARDEN_CHECK_HOME
const profile = join(home, 'profile')
mkdirSync(profile, { recursive: true })
app.setPath('userData', profile)
app.setPath('sessionData', profile)
process.env.GARDEN_OFFICE_HOME = join(home, 'office')
process.argv.splice(2, Infinity, '--project', join(home, 'Juniper Studio'))
app.commandLine.appendSwitch('disable-renderer-backgrounding')
app.commandLine.appendSwitch('disable-background-timer-throttling')

const fail = (error) => {
  console.error(error)
  app.exit(1)
}
process.on('unhandledRejection', fail)
dialog.showErrorBox = () => fail('Startup failed')
const answers = [],
  questions = [],
  opened = []
dialog.showMessageBox = async (_win, { message, detail }) => {
  questions.push(message)
  const next = answers.shift()
  if (next === undefined) return fail('Unexpected question: ' + message)
  try {
    assert.match(message, next.about)
    if (next.detail) assert.match(detail, next.detail)
    await next.meanwhile?.()
  } catch (error) {
    fail(error)
  }
  return { response: next.choose }
}
const [cancel, browser, here] = [0, 1, 2]
shell.openExternal = async (url) => void opened.push(url)

const [key, cert] = ['key.pem', 'cert.pem'].map((name) => join(home, name))
const seen = []
const long = 'x'.repeat(9000)
const html = (body) => ({ body: '<!doctype html><title>Fixture</title>' + body })
const to = (location, cookie) => ({ status: 302, location, cookie })
const send = (action, name, value) =>
  html(`<form method=post action="${action}"><input type=hidden name="${name}" value="${value}"></form><script>document.forms[0].submit()</script>`)
let verifier
function respond(host, path, query, body, cookies) {
  const signedIn = cookies.includes('seat=')
  if (host === 'github.com' || host === new URL(reviewed).host) {
    if (path === '/orgs/canopy/sso') return to(`https://login.example.invalid/saml?SAMLRequest=${long}&back=${host}`)
    if (path === '/orgs/canopy/consume')
      return body === 'SAMLResponse=signed' ? to('/orgs/canopy', 'seat=mika; Path=/; Secure') : { status: 400 }
    if (path === '/posts') return send('https://post.example.invalid/saml', 'SAMLRequest', 'by-form')
    if (path === '/twice') return to('https://login.example.invalid/again?SAMLRequest=1')
    return html(`<p id=who>${signedIn ? 'Signed in' : 'Signed out'}</p>`)
  }
  if (host === 'login.example.invalid') {
    if (path === '/saml')
      return html(`<script src="https://cdn.example.invalid/widget.js"></script><script>
        (async () => {
          const ask = (url) => fetch(url).then((r) => r.text(), () => 'refused')
          const checks = [await ask('http://127.0.0.1:${verifier}/probe'), await ask('http://127.0.0.1:${office}/api/state')]
          location = '/checked?widget=' + window.widget + '&checks=' + checks + '&back=${query.get('back')}'
        })()</script>`)
    if (path === '/checked') return send(`https://${query.get('back')}/orgs/canopy/consume`, 'SAMLResponse', 'signed')
    if (path === '/again') return to('https://factor.example.invalid/prompt')
    if (path === '/popup') return html(`<script>opener.postMessage('code', '*'); setTimeout(close, 300)</script>`)
  }
  if (host === 'canopy.atlassian.net')
    return path === '/login'
      ? to('https://id.atlassian.com/login')
      : html(`<script src="https://app.prod.public.atl-paas.net/widget.js"></script><p id=who>Board</p>`)
  if (host === 'id.atlassian.com') return to('https://login.example.invalid/again?SAMLRequest=2')
  if (path === '/widget.js') return { type: 'text/javascript', body: 'window.widget="loaded"' }
  return html('<p id=who>' + host + '</p>')
}
const server = createServer({ key: readFileSync(key), cert: readFileSync(cert) }, async (req, res) => {
  let body = ''
  for await (const chunk of req) body += chunk
  const { pathname, searchParams } = new URL(req.url, 'https://' + req.headers.host)
  if (pathname === '/favicon.ico') return res.writeHead(404).end()
  seen.push({ host: req.headers.host, path: pathname, method: req.method, body, query: searchParams })
  const out = respond(req.headers.host, pathname, searchParams, body, req.headers.cookie ?? '')
  res.writeHead(out.status ?? 200, {
    'Content-Type': out.type ?? 'text/html',
    ...(out.location && { Location: out.location }),
    ...(out.cookie && { 'Set-Cookie': out.cookie }),
  })
  res.end(out.body ?? '')
})
const listen = (it, port = 0) =>
  new Promise((resolve, reject) => it.once('error', reject).listen(port, '127.0.0.1', () => resolve(it.address().port)))
const port = await listen(server)
// Okta Verify may really be running here. Take a port it left free.
let probes = 0
const answering = () =>
  plain((_req, res) => {
    probes++
    res.writeHead(200, { 'Access-Control-Allow-Origin': '*' }).end('present')
  })
for (const candidate of [...verifierPorts].reverse()) {
  verifier = await listen(answering(), candidate).catch(() => undefined)
  if (verifier) break
}
assert.ok(verifier, 'No free verifier port')
let strays = 0
const office = await listen(plain((_req, res) => (strays++, res.writeHead(200, { 'Access-Control-Allow-Origin': '*' }).end('stray'))))
app.commandLine.appendSwitch('host-resolver-rules', `MAP *:443 127.0.0.1:${port}, EXCLUDE 127.0.0.1`)
app.commandLine.appendSwitch('ignore-certificate-errors')

async function until(ready, label) {
  for (let i = 0; i < 80; i++) {
    if (await ready()) return
    await delay(100)
  }
  throw Error('Timeout: ' + label + '\n' + JSON.stringify({ questions, seen: seen.slice(-8).map((r) => r.method + ' ' + r.host + r.path) }))
}
const visits = (host) => seen.filter((r) => r.host === host).length

async function verify(win) {
  const run = (code) => win.webContents.executeJavaScript(code, true)
  await until(() => run("document.querySelector('#loading')?.hidden"), 'studio')
  const child = () => win.contentView.children.find((o) => o.webContents && o.webContents !== win.webContents)
  const note = () => run("document.querySelector('.ws-note')?.textContent ?? ''")
  const title = () => run("document.querySelector('#ws-origin').textContent")
  const click = (name) => run(`document.querySelector('#workspace [data-ws=${name}]').click()`)
  const at = () => child()?.webContents.mainFrame.url
  const inside = (code) => child().webContents.executeJavaScript(code, true)
  async function open(url, as) {
    await run(`import('./workspace.js').then(({showWorkspace})=>showWorkspace(document.querySelector('button'),'${url}'))`)
    await run(`(()=>{const s=document.querySelector('#workspace select');s.value='${as}';s.dispatchEvent(new Event('change'))})()`)
    await click('open')
  }
  async function close() {
    await click('close')
    await until(async () => !child() && (await run("!document.querySelector('#workspace')")), 'closed')
  }
  const step = (text) => console.log('  ' + text)

  await delay(400)
  answers.push({
    about: /^Continue to login\.example\.invalid to sign in\?$/,
    detail: /^GitHub sent you to this address:\nhttps:\/\/login\.example\.invalid\n[^]*Work session remembers/,
    choose: cancel,
    meanwhile: () => assert.equal(visits('login.example.invalid'), 0, 'Nothing is sent before the answer'),
  })
  await open('https://github.com/orgs/canopy/sso', 'work')
  await until(async () => (await note()).startsWith('Sign-in paused'), 'declined')
  assert.equal(visits('login.example.invalid'), 0)
  step('Cancel sends nothing to the sign-in page')

  answers.push({ about: /login\.example/, choose: here })
  await click('reload')
  await until(() => at() === 'https://github.com/orgs/canopy', 'signed in')
  await until(() => child().getVisible(), 'visible')
  assert.equal(await inside('document.querySelector("#who").textContent'), 'Signed in')
  const checked = seen.find((r) => r.path === '/checked').query
  assert.equal(checked.get('widget'), 'loaded')
  assert.equal(checked.get('checks'), 'present,refused')
  assert.ok(probes > 0)
  assert.equal(strays, 0)
  assert.equal(await title(), 'github.com')
  step('A long redirect, the sign-in page’s own scripts, a local verifier and a signed form all work')

  const before = questions.length
  await inside("location.assign('https://other.invalid/');void 0")
  await until(async () => (await note()).includes('another site'), 'ordinary link')
  await inside("window.open('https://other.invalid/');void 0")
  await delay(300)
  assert.equal(visits('other.invalid'), 0)
  assert.equal(at(), 'https://github.com/orgs/canopy')
  assert.equal(questions.length, before)
  step('An ordinary link elsewhere stays blocked without a question')

  answers.push({ about: /post\.example/, choose: here })
  await inside("location.assign('/posts');void 0")
  await until(() => at() === 'https://post.example.invalid/saml', 'posted')
  const posts = seen.filter((r) => r.host === 'post.example.invalid')
  assert.deepEqual(posts.map((r) => [r.method, r.body]), [['POST', 'SAMLRequest=by-form']])
  await until(async () => (await title()) === 'post.example.invalid', 'real host in the frame')
  step('A posted request waits for the answer, arrives once and the frame names the page')
  await click('back')
  await until(() => at() === 'https://github.com/orgs/canopy', 'back')

  answers.push({ about: /factor\.example/, choose: here })
  await inside("location.assign('/twice');void 0")
  await until(() => at() === 'https://factor.example.invalid/prompt', 'second step')
  step('A second sign-in step asks for its own address')
  await close()

  await open('https://github.com/orgs/canopy/sso', 'work')
  await until(() => at() === 'https://github.com/orgs/canopy', 'remembered')
  assert.equal(answers.length, 0)
  const file = join(profile, 'garden-sign-in.json')
  assert.deepEqual(Object.keys(JSON.parse(readFileSync(file, 'utf8'))), ['github-work'])
  step('The answer is remembered for Work')

  const { BrowserWindow } = await import('electron')
  const others = () => BrowserWindow.getAllWindows().filter((w) => w !== win)
  await inside(`addEventListener('message', (e) => document.title = 'got ' + e.data);
    window.open('https://login.example.invalid/popup?client_id=a&response_type=code', 'login', 'width=500,height=600');void 0`)
  await until(() => others().length === 1, 'pop-up')
  const [popup] = others()
  assert.equal(popup.webContents.session, child().webContents.session)
  assert.equal(popup.webContents.getLastWebPreferences().sandbox, true)
  assert.equal(popup.getParentWindow(), win)
  await until(() => popup.isDestroyed() || popup.getTitle() === 'login.example.invalid', 'pop-up names its host')
  await until(async () => (await inside('document.title')) === 'got code', 'pop-up answers')
  await until(() => !others().length, 'pop-up closes')
  await inside("window.open('https://github.com/left-open');void 0")
  await until(() => others().length === 1, 'second window')
  await close()
  await until(() => !others().length, 'closing the page closes its windows')
  step('A pop-up answers the page, stays sealed and closes with it')

  answers.push({ about: /login\.example/, detail: /when you close the page/, choose: browser })
  await open('https://github.com/orgs/canopy/sso', 'temporary')
  await until(() => opened.length === 1, 'browser')
  assert.deepEqual(opened, ['https://github.com/orgs/canopy/sso'])
  await close()
  step('The browser gets the original link, never the redirect')

  answers.push({ about: /login\.example/, detail: /^Jira sent/, choose: here }, { about: /factor\.example/, choose: here })
  await open('https://canopy.atlassian.net/browse/SEAT-1', 'work')
  await until(() => child()?.getVisible(), 'Jira')
  assert.equal(await inside('window.widget'), 'loaded')
  await inside("location.assign('/login');void 0")
  await until(() => at() === 'https://factor.example.invalid/prompt', 'Jira sign-in')
  assert.ok(!questions.some((q) => q.includes('atlassian')))
  await close()
  step('Jira Cloud loads its own files and signs in through Atlassian')

  const asked = questions.length
  await open(reviewed + '/orgs/canopy/sso', 'work')
  await until(() => at() === reviewed + '/orgs/canopy', 'reviewed')
  await inside("location.assign('/twice');void 0")
  await until(async () => (await note()).includes('another site'), 'outside the reviewed list')
  assert.equal(questions.length, asked)
  assert.equal(answers.length, 0)
  await close()
  step('A reviewed build list never asks and allows nothing else')

  answers.push({ about: /Forget the work sign-in for github/, choose: 1 })
  await run(`import('./workspace.js').then(({showWorkspace})=>showWorkspace(document.querySelector('button'),'https://github.com/orgs/canopy/sso'))`)
  await run(`(()=>{const s=document.querySelector('#workspace select');s.value='work';s.dispatchEvent(new Event('change'))})()`)
  await click('forget')
  await until(() => !JSON.parse(readFileSync(file, 'utf8'))['github-work'], 'forgotten')
  answers.push({ about: /login\.example/, choose: cancel })
  await click('open')
  await until(() => !answers.length, 'asks again')
  assert.ok(existsSync(file))
  step('Forget sign-in asks again')
  writeFileSync(join(home, 'passed'), 'ok')
  app.exit(0)
}
let first = true
app.on('browser-window-created', (_, win) => {
  win.show = () => {}
  win.focus = () => {}
  if (!first) return
  first = false
  win.isFocused = () => true
  win.webContents.once('did-finish-load', () => verify(win).catch(fail))
})
await import('./main.mjs')
