// Real checkout, server and desk. All Git writes stay inside a throwaway project,
// and follow-ups go to an in-memory provider with no accounts or provider CLI.
// Pass --delivery to add a local commit and simulate publishing via local refs.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { setTimeout as delay } from 'node:timers/promises'
import { chromium } from 'playwright'
import { startServer } from '../server.mjs'

const { values } = parseArgs({
  options: { channel: { type: 'string' }, shots: { type: 'string' }, delivery: { type: 'boolean' } },
})
const temp = fileURLToPath(new URL('../.tmp/', import.meta.url))
await mkdir(temp, { recursive: true })
const home = await mkdtemp(join(await realpath(temp), 'check-review-'))

const repo = 'garden-sample/calendar'
const base = 'trunk'
const branch = 'calendar'
const remote = 'refs/remotes/origin/'

async function checkout(folder, delivery) {
  await mkdir(folder)
  const git = (...args) =>
    execFileSync('git', ['-c', 'core.hooksPath=/dev/null', ...args], {
      cwd: folder,
      encoding: 'utf8',
      windowsHide: true,
      stdio: 'pipe',
      env: {
        ...process.env,
        GIT_CEILING_DIRECTORIES: home,
        GIT_CONFIG_NOSYSTEM: '1',
        GIT_CONFIG_GLOBAL: join(home, 'absent'),
        GIT_ALLOW_PROTOCOL: '',
        GIT_TERMINAL_PROMPT: '0',
        GIT_AUTHOR_NAME: 'Garden',
        GIT_AUTHOR_EMAIL: 'garden@example.invalid',
        GIT_COMMITTER_NAME: 'Garden',
        GIT_COMMITTER_EMAIL: 'garden@example.invalid',
      },
    }).trim()
  git('init', '-q', '--template=', '-b', branch)
  assert.equal(await realpath(git('rev-parse', '--show-toplevel')), folder)
  git('config', 'core.autocrlf', 'false')
  const edit = (value) => writeFile(join(folder, 'calendar.js'), 'export const startHour = ' + value + '\n')
  await edit(8)
  git('add', 'calendar.js')
  git('commit', '-qm', 'Morning calendar')
  const head = git('rev-parse', 'HEAD')
  await edit(9)
  git('add', 'calendar.js')
  if (delivery) {
    // Local tracking fixtures only. No fetch, push or GitHub client.
    git('remote', 'add', 'origin', 'https://github.com/' + repo + '.git')
    git('update-ref', remote + base, head)
    git('symbolic-ref', remote + 'HEAD', remote + base)
    return { head, edit, git }
  }
  await edit(10)
  await writeFile(join(folder, 'personal.txt'), 'Untracked sample')
  return { head, edit, git }
}

async function checkDelivery({ git, head, page, click, shot, messages, requests, permit }) {
  const root = page.locator('#delivery-review')
  const authorize = root.locator('[type=checkbox]')
  const request = root.locator('.dl-review button.primary')
  const proof = page.locator('#review-desk [data-commit]')
  assert.ok(await proof.isHidden())
  const target = repo + ':' + branch
  const steps = ['Local commit', 'Push one commit', 'Draft pull request']
  let committed
  for (const [index, step] of steps.entries()) {
    await click(index === 2 ? '[data-delivery-refresh]' : '[data-delivery-open]')
    await root.locator('.dl-target strong').waitFor()
    assert.equal(await root.locator('.dl-target strong').innerText(), step)
    assert.match(await root.locator('.cr-patch').innerText(), /\+export const startHour = 9/)
    const text = await root.locator('pre').textContent()
    assert.ok(text.includes(git('rev-parse', 'HEAD')))
    assert.doesNotMatch(text, /diff --git|startHour/)
    assert.ok(await request.isDisabled())
    if (!index) {
      const digest = createHash('sha256')
        .update(git('ls-files', '--stage', '-z'))
        .digest('hex')
      assert.ok(text.includes(digest))
      assert.match(text, /Commit the current index once/)
    } else {
      const field = root.locator('[type=text]')
      assert.equal(await root.locator('.dl-verify').innerText(), target)
      assert.ok(text.includes(head) && text.includes(git('rev-parse', 'HEAD^{tree}')))
      assert.match(text, index === 1 ? /push exactly this HEAD/ : /open one draft pull request/)
      await field.fill(target + '-other')
      assert.ok(await authorize.isDisabled())
      await field.fill(target)
      assert.ok(!(await authorize.isChecked()) && (await request.isDisabled()))
    }
    await click('#delivery-review [type=checkbox]')
    assert.ok(await request.isEnabled())
    await request.scrollIntoViewIfNeeded()
    await shot(['commit', 'push', 'draft'][index], root)
    assert.equal(messages.length, index)
    permit(text)
    await click('#delivery-review .dl-review button.primary')
    await root.locator('[role=status]:has-text("Request submitted")').waitFor()
    assert.equal(await root.locator('.dl-review').count(), 0)
    assert.equal(messages.length, index + 1)
    assert.deepEqual(messages[index], { text, files: [] })
    if (!index) {
      committed = git('rev-parse', 'HEAD')
      assert.notEqual(committed, head)
      assert.equal(git('show', '-s', '--format=%P', 'HEAD'), head)
      assert.equal(git('show', 'HEAD:calendar.js'), 'export const startHour = 9')
      // The provider response alone cannot establish the new HEAD. Check
      // only on an explicit ordinary refresh and when reopening the review.
      assert.ok(await proof.isHidden())
      for (const reopen of [false, true]) {
        if (reopen) await page.keyboard.press('Escape')
        await click(reopen ? '[data-chat=review]' : '#review-desk [data-refresh]')
        await proof.waitFor()
        assert.match(await proof.innerText(), /Local commit matches the requested content, branch and parent/)
        assert.equal(await page.innerText('#review-desk .cr-revision code'), 'HEAD ' + committed)
        assert.equal(messages.length, 1)
      }
      await shot('proof')
    } else assert.equal(git('rev-parse', remote + branch), committed)
    assert.equal(git('rev-parse', 'HEAD'), committed)
    assert.equal(git('status', '--porcelain'), '')
  }
  assert.deepEqual(
    requests.map((r) => r.action),
    ['review', 'delivery', 'send', 'review', 'review', 'delivery', 'send', 'delivery', 'send'],
  )
  const sends = requests.filter((r) => r.action === 'send')
  assert.deepEqual(
    sends.map((r) => r.text),
    messages.map((m) => m.text),
  )
  assert.ok(sends.every((r) => /^[a-f0-9]{24}$/.test(r.delivery)))
  assert.equal(new Set(sends.map((r) => r.delivery)).size, 3)
  assert.doesNotMatch(JSON.stringify(requests), /diff --git|startHour/)
}

async function run(browser, touch, delivery = false) {
  const label = (touch ? 'Phone' : 'Laptop') + (delivery ? '-delivery' : '')
  const provider = touch ? 'claude' : 'codex'
  const folder = join(home, label + ' calendar')
  const { head, edit, git } = await checkout(folder, delivery)
  let permitted
  let closed = 0
  const messages = [],
    requests = [],
    errors = []
  const conversationAdapters = {
    find: async (name) => ({ file: 'sample-' + name, stamp: 'fixture' }),
    async open(name, { cwd, emit }) {
      assert.equal(name, provider)
      assert.equal(cwd, folder)
      emit({ type: 'ready', hostId: randomUUID() })
      return {
        async send(text, files = []) {
          if (delivery) {
            assert.equal(text, permitted)
            permitted = undefined
            // Never execute any received text. Model only the fixed local
            // effects of the approved commit and tracking-ref update.
            if (!messages.length) git('commit', '-qm', 'Change calendar opening time')
            else if (messages.length === 1) git('update-ref', remote + branch, 'HEAD')
          }
          messages.push({ text, files })
          const response = text.includes('Test this commit')
            ? 'Calendar tests · 12 passed in the sample. <b>Fixture</b>'
            : delivery
              ? 'Simulated delivery step.'
              : 'The calendar test is ready.'
          emit({ type: 'text', text: response })
          emit({ type: 'done' })
        },
        async close() {
          closed++
        },
      }
    },
  }
  const app = await startServer({ projectPath: folder, conversationAdapters })
  const page = await browser.newPage({
    viewport: touch ? { width: 390, height: 844 } : { width: 1280, height: 800 },
    hasTouch: touch,
    isMobile: touch,
    reducedMotion: touch ? 'reduce' : 'no-preference',
    serviceWorkers: 'block',
  })
  page.on('pageerror', (error) => errors.push(error.message))
  page.setDefaultTimeout(16000)
  const click = (selector) => (touch ? page.tap(selector) : page.click(selector))
  const review = page.locator('#review-desk')
  const draft = review.locator('.cr-follow textarea')
  const submit = review.locator('button[type=submit]')
  const patch = review.locator('#cr-patch')
  const shot = async (stage, panel = review) => {
    assert.ok(
      await panel.evaluate((el) => el.scrollWidth <= el.clientWidth + 2),
      'Horizontal overflow in ' + stage,
    )
    if (!values.shots) return
    if (touch) await delay(400)
    await page.screenshot({ path: join(values.shots, label + '-' + stage + '.png'), animations: 'disabled' })
  }
  try {
    // Never interact with the system clipboard. Delay one result across a
    // refresh so a previous receipt cannot update the newly opened one.
    await page.addInitScript(() => {
      window.copies = []
      Object.defineProperty(navigator, 'clipboard', {
        value: {
          async writeText(value) {
            if (window.denyCopy) throw Error('Permission denied')
            window.copies.push(value)
            if (window.deferCopy) await new Promise((resolve) => (window.finishCopy = resolve))
          },
        },
      })
    })
    await page.route('**/*', (route) => {
      const req = route.request()
      if (!req.url().startsWith(app.url)) {
        errors.push('Blocked non-local request')
        return route.abort()
      }
      if (req.url() === app.url + 'api/conversations') {
        const body = req.postDataJSON()
        if (['send', 'review', 'delivery'].includes(body.action)) requests.push(body)
      }
      return route.continue()
    })
    await page.goto(app.url)
    await click('[data-act=invite]')
    await click('label[data-provider=' + provider + ']')
    if (await page.isVisible('.chat-launch [data-preferences]:not([open]) summary'))
      await page.click('.chat-launch [data-preferences] summary')
    await page.fill('.chat-launch [name=nickname]', 'Finch')
    await click('[data-preview]')
    await click('[data-trust]')
    await click('[data-open]')
    await page.waitForSelector('#conversation .cv-who strong:text-is("Finch")')
    await click('[data-chat=review]')
    await patch.waitFor()
    if (delivery) {
      await checkDelivery({
        git,
        head,
        page,
        click,
        shot,
        messages,
        requests,
        permit(text) {
          permitted = text
        },
      })
      await click('#review-desk [data-refresh]')
      await click('.cr-follow summary')
      await click('[data-preset=tests]')
      const check = await draft.inputValue()
      assert.ok(check.includes(git('rev-parse', 'HEAD')))
      assert.match(check, /Test this commit/)
      assert.ok(await review.locator('[data-include]').isHidden())
      permitted = check
      await shot('test-commit')
      await click('.cr-follow [type=submit]')
      await review.locator('[data-send]:has-text("Follow-up submitted")').waitFor()
      assert.equal(messages.length, 4)
      assert.deepEqual(messages[3], { text: check, files: [] })
      assert.ok(requests.at(-1).expected)
      await click('#review-desk [data-refresh]')
      const receipt = review.locator('.cr-report')
      await receipt.locator('summary:has-text("Reply to your request")').waitFor()
      assert.ok((await receipt.innerText()).includes(git('rev-parse', 'HEAD').slice(0, 12)))
      assert.ok(await receipt.locator('p').first().isHidden())
      await click('.cr-report summary')
      assert.match(await receipt.innerText(), /matches the reviewed snapshot/)
      assert.equal(await receipt.locator('p').last().textContent(), check)
      assert.match(await receipt.locator('p').first().textContent(), /12 passed.*<b>Fixture<\/b>/)
      assert.equal(await receipt.locator('p b').count(), 0)
      await receipt.scrollIntoViewIfNeeded()
      await shot('review-reply')
      const copy = '.cr-report [data-copy-exchange]'
      const copied = () => page.evaluate(() => window.copies)
      assert.deepEqual(await copied(), [])
      const requestCount = requests.length
      if (touch) await click(copy)
      else await page.locator(copy).press('Enter')
      await receipt.locator('[role=status]:has-text("Copied to clipboard")').waitFor()
      const [value] = await copied()
      assert.ok(value.startsWith('Reviewed commit ' + git('rev-parse', 'HEAD')))
      assert.ok(value.includes(check))
      assert.match(value, /matches the reviewed snapshot/)
      assert.match(value, /12 passed.*<b>Fixture<\/b>/)
      assert.doesNotMatch(value, /Simulated delivery step|diff --git|personal\.txt/)
      assert.equal(requests.length, requestCount)
      assert.equal(await draft.inputValue(), '')
      await page.evaluate(() => (window.deferCopy = true))
      await click(copy)
      await page.waitForFunction(() => !!window.finishCopy)
      await page.locator(copy).dispatchEvent('click')
      assert.equal((await copied()).length, 2)
      await edit(11)
      await click('#review-desk [data-refresh]')
      await receipt.locator('summary:has-text("Changed")').waitFor()
      assert.ok(await receipt.locator('p').first().isHidden())
      await click('.cr-report summary')
      await page.evaluate(() => {
        window.finishCopy()
        window.deferCopy = false
        window.denyCopy = true
      })
      assert.equal(await receipt.locator('[role=status]').textContent(), '')
      await click(copy)
      const fallback = receipt.locator('textarea:focus')
      await fallback.waitFor()
      const attempted = await fallback.inputValue()
      assert.match(attempted, /checkout has changed/)
      assert.ok(attempted.includes(check))
      assert.ok(
        await fallback.evaluate(
          (el) => el.readOnly && !el.selectionStart && el.selectionEnd === el.value.length,
        ),
      )
      await shot('review-copy')
      assert.equal((await copied()).length, 2)
      assert.equal(await draft.inputValue(), '')
      assert.equal(requests.length, requestCount + 1)
      assert.equal(messages.length, 4)
      await page.keyboard.press('Escape')
      await page.waitForSelector('.cv-feed:has-text("12 passed")')
      await click('[data-chat=back]')
      await click('#gather')
      const card = page.locator('.standup-card')
      await card.locator('[data-act=openReply]:has-text("Review reply")').waitFor()
      assert.doesNotMatch(await card.innerText(), /12 passed|Test this commit|Fixture/)
      await click('[data-act=openReply]')
      await receipt.locator('summary:focus').waitFor()
      assert.ok(await receipt.locator('p').first().isVisible())
      assert.match(await receipt.innerText(), /12 passed/)
      assert.match(await receipt.innerText(), /checkout has changed/)
      assert.equal(requests.length, requestCount + 2)
      assert.equal(messages.length, 4)
      await shot('standup-exchange')
      assert.deepEqual(errors, [])
      console.log(label + ' passed. Local commit, simulated tracking ref, draft request and testing at HEAD.')
      return
    }
    assert.equal(await review.locator('.cr-revision code').innerText(), 'HEAD ' + head)
    assert.match(await patch.innerText(), /\+export const startHour = 9/)
    await click('[data-phase=unstaged]')
    assert.match(await patch.innerText(), /\+export const startHour = 10/)
    assert.doesNotMatch(await review.innerText(), /personal\.txt|Untracked sample/)
    await shot('patch')
    await click('.cr-follow summary')
    await click('[data-preset=revision]')
    assert.ok(await submit.isDisabled())
    const suggestion = await draft.inputValue()
    assert.ok(suggestion.includes(head))
    const text = suggestion.replace(
      '[Describe the specific change]',
      'Check the opening hour in local calendar time.',
    )
    await draft.fill(text)
    await click('#review-desk [data-include]')
    assert.match(await draft.inputValue(), /diff --git/)
    await click('#review-desk [data-include]')
    assert.equal(await draft.inputValue(), text)
    assert.deepEqual(messages, [])
    assert.deepEqual(
      requests.map((r) => r.action),
      ['review'],
    )

    // Only the worktree content changes. The file name, index and HEAD stay put.
    await edit(11)
    await click('#review-desk button[type=submit]')
    await review.locator('[data-send]:has-text("Refresh the patch")').waitFor()
    assert.ok(await submit.isDisabled())
    assert.equal(await draft.inputValue(), text)
    assert.deepEqual(messages, [])
    await shot('stale')
    await click('#review-desk [data-refresh]')
    await review.locator('[data-confirm]').waitFor()
    await click('[data-phase=unstaged]')
    assert.match(await patch.innerText(), /\+export const startHour = 11/)
    assert.equal(await draft.inputValue(), text)
    const edited = text.replace('opening hour', '11 AM opening hour')
    await draft.fill(edited)
    assert.ok(await submit.isDisabled())
    await click('#review-desk [data-confirm]')
    assert.ok(await submit.isEnabled())
    await submit.scrollIntoViewIfNeeded()
    await shot('checked')
    await click('#review-desk button[type=submit]')
    await review.locator('[data-send]:has-text("Follow-up submitted")').waitFor()
    assert.ok(await submit.isDisabled())
    assert.equal(await draft.inputValue(), '')
    assert.deepEqual(messages, [{ text: edited, files: [] }])
    assert.deepEqual(
      requests.map((r) => r.action),
      ['review', 'send', 'review', 'send'],
    )
    assert.notEqual(requests[1].expected, requests[3].expected)
    assert.equal(requests[1].turn, requests[3].turn)
    assert.equal(requests[1].text, text)
    assert.equal(requests[3].text, edited)
    assert.doesNotMatch(JSON.stringify(requests), /diff --git|Untracked sample|startHour/)
    await shot('sent')
    await page.keyboard.press('Escape')
    await page.waitForSelector('.cv-feed:has-text("The calendar test is ready.")')
    await click('[data-chat=review]')
    await patch.waitFor()
    await click('[data-branch-open]')
    await page.fill('#branch-review input[type=text]', 'sunroom')
    await page.selectOption('#branch-review select', branch)
    const textOfRequest = await page.locator('#branch-review pre').textContent()
    assert.ok(textOfRequest.includes(head))
    assert.match(textOfRequest, /garden\/sunroom/)
    await click('#branch-review input[type=checkbox]')
    await shot('worktree')
    await click('#branch-review button.primary')
    await page.locator('[data-branch-status]:has-text("Request submitted")').waitFor()
    assert.deepEqual(messages[1], { text: textOfRequest, files: [] })
    assert.equal(git('branch', '--list', 'garden/sunroom'), '')
    await click('#review-desk [data-refresh]')
    await review.locator('[data-worktree-proof]:has-text("No new worktree found")').waitFor()
    assert.equal(messages.length, 2)
    assert.equal(git('branch', '--list', 'garden/sunroom'), '')
    await page.keyboard.press('Escape')
    await click('[data-chat=end]')
    const note = page.locator('.cv-action [role=status]:has-text("1 tracked path · 1 untracked")')
    await note.waitFor()
    assert.match(await note.innerText(), /Files and commits stay here/)
    await shot('departure', page.locator('.cv-action'))
    assert.equal(closed, 0)
    await click('.cv-action .cv-danger')
    await page.locator('#conversation').waitFor({ state: 'hidden' })
    assert.equal(closed, 1)
    assert.equal(git('rev-parse', 'HEAD'), head)
    assert.match(git('diff', '--cached'), /\+export const startHour = 9/)
    assert.match(git('diff'), /\+export const startHour = 11/)
    assert.equal(await readFile(join(folder, 'personal.txt'), 'utf8'), 'Untracked sample')
    assert.equal(messages.length, 2)
    assert.deepEqual(errors, [])
    console.log(
      label +
        ' passed. Both patch views, stale guard, fresh consent, edited follow-up once and safe departure.',
    )
  } catch (error) {
    console.error(label, errors, (await page.locator('body').innerText()).replaceAll(home, '…').slice(-600))
    throw error
  } finally {
    await page.close()
    await app.close()
  }
}

const previous = process.env
let browser
try {
  browser = await chromium.launch({ headless: true, channel: values.channel })
  process.env = Object.fromEntries(Object.entries(previous).filter(([key]) => !/^GIT_/i.test(key)))
  Object.assign(process.env, {
    HOME: home,
    USERPROFILE: home,
    XDG_CONFIG_HOME: home,
    GARDEN_OFFICE_HOME: join(home, 'settings'),
  })
  await run(browser, false)
  await run(browser, true)
  if (values.delivery) {
    await run(browser, false, true)
    await run(browser, true, true)
  }
} finally {
  process.env = previous
  await browser?.close()
  await rm(home, { recursive: true, force: true, maxRetries: 3 })
}
