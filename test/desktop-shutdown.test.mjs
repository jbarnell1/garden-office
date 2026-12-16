import assert from 'node:assert/strict'
import { channel } from 'node:diagnostics_channel'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { startServer } from '../server.mjs'

test('closing a project drops a final accepted request without serving the retired office', async (t) => {
  const home = await mkdtemp(join(tmpdir(), 'garden closing '))
  t.after(() => rm(home, { recursive: true, force: true }))
  const app = await startServer({ exampleRoot: home, native: true })
  const url = new URL('api/project', app.url)
  const requests = channel('http.server.request.start')
  let closing
  // Close just after Node accepts the request and before the viewer handles
  // it, without depending on the timing of a real window being destroyed.
  function close({ request }) {
    if (request.url === url.pathname) closing ??= app.close()
  }
  requests.subscribe(close)
  try {
    await assert.rejects(fetch(url, { signal: AbortSignal.timeout(3000) }), TypeError)
    assert.ok(closing)
  } finally {
    requests.unsubscribe(close)
    await (closing ?? app.close())
  }
})
