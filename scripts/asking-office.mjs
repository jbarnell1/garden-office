// A small office where somebody upstairs can ask for approval. Real HTTP
// routes and journal, synthetic sessions and an in-memory provider.
import { randomUUID } from 'node:crypto'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { startServer } from '../server.mjs'
import { hookConfig, recordHook } from '../observer/index.mjs'

export async function askingOffice(root, name) {
  const projectPath = join(root, name)
  await mkdir(projectPath)
  let host
  const server = await startServer({
    projectPath,
    conversationAdapters: {
      find: async (provider) => ({ file: 'synthetic-' + provider, stamp: 'fixture' }),
      async open(provider, { emit }) {
        host = { emit, decisions: [], messages: [] }
        emit({ type: 'ready', hostId: randomUUID(), model: 'fixture-model' })
        return {
          send: async (text) => void host.messages.push(text),
          interrupt: async () => emit({ type: 'done' }),
          respond: async (key, value) => void host.decisions.push([key, value]),
          close: async () => {},
        }
      },
    },
  })
  const hookKey = (await hookConfig(projectPath, 'claude')).hooks.SessionStart[0].hooks[0].args.at(-1)
  const hook = (session_id, hook_event_name, extra) =>
    recordHook(hookKey, 'claude', { cwd: projectPath, session_id, hook_event_name, ...extra })
  for (let i = 0; i < 4; i++) {
    await hook('desk-' + i, 'SessionStart')
    await hook('desk-' + i, 'PreToolUse', { tool_name: 'Edit' })
  }
  return {
    server, hook,
    get host() {
      return host
    },
    ask: (key, title = 'Write report?') =>
      host.emit({ type: 'approval', key, title, detail: 'sample.txt', options: ['allow', 'deny'] }),
    /** Start a fictional conversation upstairs and come back down. */
    async hire(page) {
      await page.goto(server.url)
      await page.waitForFunction(() => document.querySelectorAll('#people [data-person]').length === 4)
      await page.keyboard.press('Control+Shift+o')
      await page.click('label[data-provider=codex]')
      await page.click('.chat-launch [data-preferences] summary')
      await page.fill('.chat-launch [name=nickname]', 'Finch')
      await page.click('[data-preview]')
      await page.click('[data-trust]')
      await page.click('[data-open]')
      await page.waitForSelector('#conversation .cv-who strong:text-is("Finch")')
      const entry = '#conversation .cv-entry textarea'
      await page.fill(entry, 'Please write the report')
      await page.click('[data-chat=send]')
      await page.waitForFunction(() => document.querySelector('#floor').textContent.includes('Floor 02'))
      await page.fill(entry, 'An unsent thought')
      await page.keyboard.press('Escape')
      await page.waitForSelector('#conversation', { state: 'hidden' })
      const floor = () => page.textContent('#floor')
      if (!(await floor()).includes('Floor 01')) await page.keyboard.press('[')
      await page.waitForFunction(() => document.querySelector('#floor').textContent.includes('Floor 01'))
      await page.click('#scene', { position: { x: 20, y: 640 } })
      await page.keyboard.press('Escape')
    },
  }
}
