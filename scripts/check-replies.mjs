// Isolate the real transcript rendering and style from the 3D scene and providers.
// Only in-memory files from the assembled demo can be loaded.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { parseArgs } from 'node:util'
import { chromium } from 'playwright'
import { assembleSite } from './site.mjs'
import { fixturePage } from './fixture-site.mjs'

const { values } = parseArgs({ options: { channel: { type: 'string' }, shots: { type: 'boolean' } } })
const files = await assembleSite()
assert.ok(files.has('MARKED-LICENSE.txt'))
const head = files.get('index.html').toString().split('</head>')[0]
const fixture = head + '<style>body { display:block; margin:auto; overflow:auto; height:auto; }' +
  '#conversation { width:min(100%,410px); padding:18px; margin:auto; }</style></head>' +
  '<body><section id="conversation"><div class="cv-feed"></div></section></body></html>'
files.set('index.html', Buffer.from(fixture))
const sample = [
  '# A calmer inbox',
  'The new \x60digest\x60 groups **related updates** and keeps requests separate.',
  '',
  '| Channel | Before | Now |', '|:--|--:|--:|', '| Requests | 2 | **2** |', '| Updates | 12 | 3 |',
  '',
  '- [x] Group notifications', '- [ ] Review tomorrow’s digest',
  '## A morning check-in',
  '~~~mermaid', 'sequenceDiagram', 'participant Maya', 'participant Theo',
  'Maya->>Theo: Any news?', 'Theo-->>Maya: All tests passed', '~~~',
  '~~~plantuml', '@startuml', 'class Project {', '+id', '+open()', '}',
  'class Desk {', '+name', '}', 'Project "1" *-- "*" Desk : hosts', '@enduml', '~~~',
  '~~~mermaid', 'flowchart TD', 'A[Run checks] --> B{Ready?}',
  'B -->|Yes| C[Merge]', 'B -->|No| D[Review]', '~~~',
].join('\n')
const inert = [
  '<img src="https://elsewhere.invalid/a.png" onerror="alert(1)">',
  '',
  '[run](javascript:alert(1)) ![beacon](https://elsewhere.invalid/b.png)',
  '~~~js', '<script>alert(1)</script>', '~~~',
  '~~~mermaid', 'graph LR', 'A --> B', 'click A "https://elsewhere.invalid/"', '~~~',
].join('\n')
const browser = await chromium.launch({ channel: values.channel })
try {
  for (const width of [390, 1280]) {
    const { page, base, issues } = await fixturePage(browser, files, { width, height: 844 }, width < 600)
    await page.goto(base)
    const pending = await page.evaluate(async (text) => {
      const { streamLog } = await import('./conversation-text.js')
      const feed = document.querySelector('.cv-feed')
      const log = streamLog(feed.parentNode, feed, document.createElement('button'), () => {})
      const rows = [{ type: 'text', text }]
      log(rows, true, true)
      const count = feed.querySelectorAll('.cv-drawing').length
      log(rows, false, false)
      window.appendReply = (text) => log([...rows, { type: 'user', text }, { type: 'text', text }])
      await document.fonts.ready
      return count
    }, sample)
    assert.equal(pending, 0)
    assert.equal(await page.locator('.cv-drawing').count(), 3)
    assert.equal(await page.locator('.cv-signal').count(), 2)
    assert.equal(await page.locator('.cv-member').count(), 3)
    assert.equal(await page.locator('.cv-task').count(), 2)
    assert.equal(await page.locator('th[scope="col"]').count(), 3)
    assert.equal(await page.locator('td strong').textContent(), '2')
    assert.equal(await page.locator('code').textContent(), 'digest')
    assert.equal(await page.locator('.cv-text').evaluate(el => el.scrollWidth <= el.clientWidth), true)
    if (values.shots) {
      await mkdir('.tmp', { recursive: true })
      await page.screenshot({ path: '.tmp/replies-' + width + '.png', fullPage: true })
    }
    await page.locator('.cv-source summary').first().click()
    await page.evaluate(text => window.appendReply(text), inert)
    assert.equal(await page.locator('.cv-source[open] pre').textContent(), sample.split('~~~')[1].slice(8, -1))
    assert.equal(await page.locator('.cv-user').textContent(), inert)
    assert.equal(await page.locator('.cv-text img, .cv-text a, .cv-text script, .cv-text iframe, .cv-drawing svg').count(), 0)
    assert.equal(await page.locator('.cv-drawing').count(), 3)
    assert.match(await page.locator('.cv-code pre').last().textContent(), /click A/)
    const long = await page.evaluate(() => {
      const code = 'const ticket = "<img src=x onerror=alert(1)>"'
      const patch = '--- a/login.js\n+++ b/login.js\n@@ -2 +2 @@\n-return false\n+return true'
      appendReply(['# Release review', ...Array.from({length:60}, (_, i) => '## Step '+ i +'\nReview status before continuing.\n'), '~~~js', code, '~~~', '~~~diff', patch, '~~~'].join('\n'))
      const feed = document.querySelector('.cv-feed')
      const result = Array.from(feed.querySelectorAll('.cv-code pre')).slice(-2)
      return [result[0].textContent === code, result[1].textContent === patch,
        !!feed.querySelector('.cv-syntax-keyword'), !!feed.querySelector('.cv-syntax-add'),
        !!feed.querySelector('.cv-syntax-remove'), !feed.querySelector('img')]
    })
    assert.ok(long.every(Boolean), String(long))
    await page.evaluate(async () => {
      const { bindWorkspace } = await import('./workspace.js')
      bindWorkspace()
      window.appendReply(
        'See [patch](https://github.com/a/b/pull/12/files), https://example.org/q?a=1&b=2. Or docs.example.org/help and localhost:8080.\n\n|File|\n|---|\n|[see](https://example.org/file)|\n\n`https://hidden.invalid` [run](javascript:alert(1))\n\n[**Docs**](docs.example.org/path) www.example.org example.com http://[::1]:3000 [github.com](https://other.example.org) [file](file:///local)\n\n[guide][1]\n\n[1]: https://example.org/guide',
      )
    })
    const links = page.locator('.cv-text .ws-link')
    assert.equal(await links.count(), 11)
    assert.equal(await links.nth(5).innerText(), 'Docs')
    assert.equal(await links.nth(5).getAttribute('data-web-link'), 'https://docs.example.org/path')
    assert.equal(await links.nth(9).getAttribute('data-web-link'), 'https://other.example.org/')
    assert.equal(await links.nth(1).getAttribute('data-web-link'), 'https://example.org/q?a=1&b=2')
    await links.first().click()
    await page.waitForSelector('#workspace[open]')
    assert.equal(await page.locator('#ws-origin').innerText(), 'github.com')
    assert.equal(
      await page.locator('#workspace a').getAttribute('href'),
      'https://github.com/a/b/pull/12/files',
    )
    assert.ok(await page.locator('#workspace').evaluate((el) => el.scrollWidth <= el.clientWidth))
    await page.keyboard.press('Escape')
    await page.waitForSelector('#workspace', { state: 'detached' })
    assert.ok(await links.first().evaluate((el) => el === document.activeElement))
    assert.deepEqual(issues, [])
    await page.close()
    console.log('Transcript rendering passed at ' + width + 'px')
  }
} finally {
  await browser.close()
}
