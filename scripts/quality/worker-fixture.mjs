import { generateKeyPairSync } from 'node:crypto'
import { signBulletin, verifyBulletin } from '../../lib/bulletin.mjs'

export function workerFixture(at = Date.now()) {
  const { privateKey } = generateKeyPairSync('ed25519')
  const config = { source: 'codex', interval: 1, budget: 6, quiet: false, keep: 5, topics: true }
  const item = { tag: 'v1.0.0', published: at - 60000, at, unread: true, topics: ['worktrees'] }
  function issue(sequence, changes = {}, stopped = false, time = at) {
    return signBulletin(privateKey, {
      sequence,
      at: time,
      expires: at + 3600000,
      stopped,
      watch: {
        config,
        used: 1,
        state: stopped ? 'paused' : 'waiting',
        items: [item],
        lastAttempt: at,
        lastSuccess: at,
        ...changes,
      },
    })
  }
  const raw = issue(1)
  const { fingerprint } = verifyBulletin(raw, at)
  return {
    issue,
    item,
    config,
    fingerprint,
    raw,
    pair: { action: 'pair', raw, fingerprint, source: 'codex', keep: 5, topics: true, quietDesk: false },
  }
}
