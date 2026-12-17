// Keep timing checks out of the parallel unit suite. Sample warmed CPU work,
// independent of renderer/GPU speed, network and provider response time.
import assert from 'node:assert/strict'
import { performance } from 'node:perf_hooks'
import { buildOffice } from '../../public/work.js'
import { buildingDirectory } from '../../public/directory.js'
import { roster } from '../../public/roster.js'
import { applyPresence } from '../../public/contracts-presence.js'
import { conversationLimits } from '../../public/contracts-conversation.js'
import { append } from '../../lib/conversation-state.mjs'

const now = 1800000000000
const key = (i) => i.toString(16).padStart(24, '0')
const history = Array.from({ length: 3000 }, (_, i) => ({
  id: key(10000 + i),
  session: key(i % 50),
  host: 'codex',
  at: now - 3000 + i,
  type: 'working',
}))
const desks = Array.from({ length: conversationLimits.active }, (_, i) => ({
  id: key(100 + i),
  tree: null,
  session: key(i),
  character: key(300 + i),
  at: now,
  provider: 'codex',
  name: 'Oak ' + i,
  state: 'working',
}))

function measure(label, limit, work) {
  const times = []
  for (let i = 0; i < 35; i++) {
    const start = performance.now()
    work()
    if (i >= 5) times.push(performance.now() - start)
  }
  times.sort((a, b) => a - b)
  const median = times[Math.floor(times.length / 2)]
  console.log(`${label} · median ${median.toFixed(2)} ms · budget ${limit} ms`)
  assert.ok(median < limit, label)
}
let office
measure('3,000 signals, 24 conversation desks and 50 visible workers', 100, () => {
  const events = applyPresence(history, desks, [])
  const people = roster(events, {}, now, [], (id) => desks.find((d) => d.session === id))
  office = buildOffice('scale', {}, people, now)
  assert.equal(office.occupied.size, 50)
})
measure('Search 50 desks', 16, () => {
  const found = buildingDirectory({ office, local: true }, { query: 'Oak' })
  assert.ok(found.matches.length >= 24)
})
measure('Append 2,000 conversation entries', 50, () => {
  const chat = { messages: [], length: 0 }
  for (let i = 0; i < 2000; i++) append(chat, 'note', 'x'.repeat(1600))
  assert.ok(chat.trimmed && chat.length <= 256 * 1024 && chat.messages.length <= 200)
})
