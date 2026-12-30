// Fictional only. The example never imports the desktop bridge or writes
// to the user's real office directory. A fresh visit starts the story again.
const offices = [
  { id: 'studio', name: 'Concierge', active: true },
  { id: 'design', name: 'Garden Office' },
]
const people = [
  ['workerOne', 'claude', 'Backend · A', 'Builder'],
  ['workerTwo', 'codex', 'Frontend', 'Builder'],
  ['workerThree', 'copilot', 'Deployment', 'Builder'],
  ['Orca Cleaning', 'claude', 'Backend · B', 'Coordinator'],
  ['PR reviewer', 'codex', 'Backend', 'Review'],
  ['Iris', 'claude', 'Garden Office', 'Design'],
]
// Keep the existing Canopy stage and costumes. Reviewed guests occupy
// matching sample seats only while this example is open.
export function dressRehearsal(office, guests) {
  const positions = [3, 6, 7, 4, 1, 2]
  for (const floor of office.floors) {
    floor.people.forEach((person, i) => {
      const guest = guests.find((r) => r.id === 'desk' + positions.indexOf(floor.base + i))
      if (person && guest) person.name = guest.name
    })
  }
}
export function rehearsal() {
  let revision = 0,
    prior,
    receipt,
    saved = [],
    paused = false
  const scan = () => {
    const candidates = people.map(([name, provider, folder, role], i) => {
      const id = 'desk' + i,
        origin = i === 5 ? 'design' : 'studio'
      const kept = saved.find((p) => p.id === id)
      return {
        id,
        provider,
        name,
        role,
        folder,
        origin,
        office: origin,
        status: i === 3 ? 'active' : 'observed',
        offices: [origin],
        placed: !!kept,
        ...kept,
      }
    })
    return {
      status: 'ok',
      revision,
      offices,
      candidates,
      receipt,
      skipped: 2,
      paused,
      rules: candidates.filter((c) => c.remember && c.remember !== 'once'),
    }
  }
  return async (req) => {
    if (req.action === 'discover') return scan()
    if (req.action === 'apply' && req.revision === revision) {
      prior = saved
      const before = new Map(saved.map((r) => [r.id, r]))
      saved = req.placements.map((r) => ({ ...before.get(r.id), ...r }))
      receipt = String(++revision)
      return { status: 'ok', receipt, applied: saved.map((p) => p.id), stale: [] }
    }
    if (req.action === 'undo' && receipt && req.receipt === receipt) {
      const undone = saved.length
      saved = prior
      receipt = undefined
      revision++
      return { status: 'ok', undone, conflicts: 0 }
    }
    if (req.action === 'forget') {
      saved = saved.map((p) => (p.id === req.id ? { ...p, remember: 'once' } : p))
      receipt = undefined
      revision++
      return { status: 'ok' }
    }
    if (req.action === 'pause') {
      paused = req.paused
      return { status: 'ok' }
    }
    return { status: 'stale' }
  }
}
