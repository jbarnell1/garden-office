// Fifteen subagents through the real local journal with synthetic hooks. They
// share their lead's desk, ask through the lead and leave no one behind.
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, realpath, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium } from 'playwright'
import { startServer } from '../server.mjs'
import { hookConfig, recordHook } from '../observer/index.mjs'

const { values } = parseArgs({ options: { channel: { type: 'string' }, shots: { type: 'string' } } })
const root = await mkdtemp(join(await realpath(tmpdir()), 'garden-helpers-'))
process.env.GARDEN_OFFICE_HOME = join(root, 'state')
const projectPath = join(root, 'orchard')
await mkdir(projectPath)
let browser, server
try {
  server = await startServer({ projectPath })
  browser = await chromium.launch({ channel: values.channel })
  const key = (await hookConfig(projectPath, 'claude')).hooks.SessionStart[0].hooks[0].args.at(-1)
  const hook = (hook_event_name, extra) =>
    recordHook(key, 'claude', { cwd: projectPath, session_id: 'lead', hook_event_name, ...extra })
  const helper = (n, name, extra) => hook(name, { agent_id: 'helper-' + n, ...extra })
  await hook('SessionStart')
  await hook('PreToolUse', { tool_name: 'Edit' })

  const issues = []
  const pages = await Promise.all(
    [
      { viewport: { width: 1280, height: 850 } },
      { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce' },
    ].map(async (options) => {
      const page = await browser.newPage(options)
      page.setDefaultTimeout(45000)
      page.on('pageerror', (e) => issues.push(e.message))
      await page.goto(server.url)
      await page.waitForSelector('#labels [data-person]')
      return page
    }),
  )
  const tag = '#labels [data-person]'
  const room = (page) =>
    page.evaluate(() => ({
      floor: document.querySelector('#floor').textContent,
      people: document.querySelectorAll('#people [data-person]').length,
      tags: document.querySelectorAll('#labels [data-person]').length,
      name: document.querySelector('#labels [data-person] span').textContent,
      seated: /(\d+ seated)/i.exec(document.querySelector('aside')?.innerText ?? '')?.[1].toLowerCase(),
    }))
  const before = await Promise.all(pages.map(room))
  const shot = async (page, name) => {
    if (!values.shots) return
    await page.waitForTimeout(350)
    await page.screenshot({ path: join(values.shots, `helpers-${name}-${page === pages[1] ? 'phone' : 'laptop'}.png`) })
  }
  const count = (page, text) =>
    page.waitForFunction((text) => document.querySelector('#labels .crew')?.textContent === text, text)

  for (let n = 1; n <= 15; n++) {
    await helper(n, 'SubagentStart')
    await helper(n, 'PreToolUse', { tool_name: n > 12 ? 'Edit' : 'Read' })
  }
  for (const [i, page] of pages.entries()) {
    await count(page, '+15')
    assert.deepEqual(await room(page), before[i])
    assert.match(await page.getAttribute(tag, 'aria-label'), /15 helpers/)
    await page.waitForFunction(() => /15\shelpers/.test(document.querySelector('#people small')?.textContent))
    await shot(page, 'count')
  }

  // The same bubble opens under a pointer or a tap.
  const [wide, phone] = pages
  await wide.hover(tag)
  await phone.tap(tag)
  for (const page of pages) {
    await page.waitForSelector('.peek-crew')
    assert.equal(await page.innerText('.peek-crew'), '15 helpers · 12 reading · 3 editing')
    assert.doesNotMatch(await page.innerText('#peek'), /Helper \d/)
    // The count stays inside its own name tag.
    const spill = await page.evaluate(() => {
      const chip = document.querySelector('#labels .crew')
      return chip.parentElement.getBoundingClientRect().right - chip.getBoundingClientRect().right
    })
    assert.ok(spill >= 3, 'The count spills out by ' + spill)
    const room = await page.evaluate(() => {
      const chip = document.querySelector('#labels .crew')
      const text = document.createRange()
      text.selectNodeContents(chip)
      return chip.getBoundingClientRect().width - text.getBoundingClientRect().width
    })
    assert.ok(room >= 6, 'The count is cramped by ' + room)
    await shot(page, 'bubble')
  }
  await wide.mouse.move(5, 5)
  await phone.tap('.peek-dismiss')

  // Two helpers ask. The lead turns amber once, and answers return the lead to work.
  await helper(3, 'PermissionRequest', { tool_name: 'Bash' })
  await helper(4, 'PermissionRequest', { tool_name: 'Bash' })
  for (const page of pages) {
    await page.waitForSelector(tag + '.ask')
    await page.waitForFunction(
      () => /Helper needs approval/.test(document.querySelector('#labels [data-person]').ariaLabel),
    )
    assert.equal((await room(page)).people, 1)
    await shot(page, 'asking')
  }
  // Claude Code runs helpers in the background. The lead's turn ends while they
  // wait, then a reminder arrives. The request still comes first in every label.
  await hook('Stop')
  await hook('Notification', { notification_type: 'permission_prompt' })
  for (const page of pages) {
    await page.waitForFunction(() => /Turn ended/.test(document.querySelector('#labels [data-person]').ariaLabel))
    await page.waitForFunction(() => /Helper needs approval/.test(document.querySelector('#people small').textContent))
    assert.doesNotMatch(await page.textContent('#people small'), /Turn ended/)
    assert.equal(await page.locator(tag + '.ask').count(), 1)
  }
  await wide.click(tag)
  await wide.waitForSelector('#profile .family .crew')
  assert.match(await wide.innerText('#profile .p-state'), /Helper needs approval/)
  assert.match(await wide.innerText('#profile .family'), /15 helpers\s+2 need you · 10 reading · 3 editing/)
  await shot(wide, 'profile')
  for (const n of [3, 4]) await helper(n, 'PostToolUse', { tool_name: 'Bash' })
  await hook('PreToolUse', { tool_name: 'Edit' })
  for (const page of pages) await page.waitForSelector(tag + ':not(.ask)')

  for (let n = 1; n <= 15; n++) await helper(n, 'SubagentStop')
  for (const [i, page] of pages.entries()) {
    await count(page, '')
    const after = await room(page)
    assert.deepEqual([after.floor, after.people, after.name], [before[i].floor, 1, before[i].name])
    // Helpers finishing is the lead's news to give, so no lamp lights.
    assert.doesNotMatch(await page.getAttribute(tag, 'aria-label'), /Turn ended|New reply/)
  }
  await wide.click('#profile [data-helper-log]')
  await wide.waitForSelector('#journal')
  await wide.waitForSelector('#journal .j-person:has-text("15 helpers")')
  assert.equal(await wide.locator('#journal .j-person').count(), 1)
  assert.equal(await wide.locator('#journal [data-visit]').count(), 0)
  await shot(wide, 'history')
  await phone.tap(tag)
  await phone.tap('.peek-visit')
  await phone.waitForSelector('#profile [data-helper-log]:has-text("15 helpers finished")')
  assert.deepEqual(issues, [])
  console.log('Fifteen helpers shared one desk, asked through their lead and left a history on both sizes.')
} finally {
  await browser?.close()
  await server?.close()
  await rm(root, { recursive: true, force: true, maxRetries: 5 })
}
