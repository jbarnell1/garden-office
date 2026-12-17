import { discussionSheet } from './resident-discussion.js'
import { residentPresence } from './contracts-presence.js'
import { request } from './api.js'
import { residentDesk, releaseStates } from './resident-desk.js'
import { releaseDraft } from './release-draft.js'
import { releaseSources } from './release-info.js'

export function releaseOffice({
  available,
  modal,
  sheet,
  refresh,
  visit,
  discuss,
  conversations,
  plan,
  transport = request,
}) {
  let watch,
    revision = 0
  async function read(body) {
    if (!available()) throw Error()
    const response = await transport('api/resident', {
      method: 'POST',
      headers: { 'X-Garden': 'resident', 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    if (!response.ok || !available()) throw Error()
    return response.json()
  }
  const announcement = () => (watch?.config.quietDesk ? undefined : watch?.items.find((i) => i.unread))
  let pending = 0
  async function prepare(item, proposal, origin) {
    const job = ++pending
    const here = () =>
      pending === job &&
      available() &&
      origin?.isConnected &&
      origin.dataset.finding === item.tag &&
      (modal.contains(origin) ? modal.open : !modal.open)
    if (!here()) return
    let latest
    try {
      const result = await read({ action: 'status' })
      if (result.status === 'ok') latest = result.watch
    } catch {
      // An unavailable project cannot vouch for this finding.
    }
    if (!here()) return
    const draft = releaseDraft(watch, item) && releaseDraft(latest, item)
    if (!draft) {
      refresh()
      return sheet(
        'Release watch',
        '<p>Could not verify this finding. Visit Iris for the latest release.</p>',
      )
    }
    if (proposal) return plan(draft.proposal)
    discuss(draft.text, draft.topic, latest.discussion)
  }
  function updated(next) {
    if (!available()) return
    ++revision
    watch = next
    refresh()
  }
  const desk = residentDesk({
    modal,
    sheet,
    request: read,
    updated,
    visit() {
      if (watch && available()) visit(watch.id)
    },
    ask: (item) => prepare(item, false, modal.querySelector('#resident-desk')),
    plan: (item) => prepare(item, true, modal.querySelector('#resident-desk')),
  })
  return {
    // An activity request started before a local change must not roll back
    // the form or bring a retired desk back to the room.
    get revision() {
      return revision
    },
    sync(next, expected) {
      if (expected !== revision) return
      watch = next
      desk.refresh(next)
    },
    talk(id) {
      if (!available() || !watch || id !== watch.id) return
      return discussionSheet({ modal, sheet, available, read, updated, chats: conversations(), watchId: id })
    },
    open(row) {
      if (!available()) return
      if (row?.release && (row.personId !== watch?.id || row.release !== announcement()?.tag)) {
        sheet('Release watch', '<p>This update has changed. Visit Iris for the latest release.</p>')
        return
      }
      desk.open(watch)
    },
    brief(id, panel) {
      if (available() && id === watch?.id) {
        const snapshot = watch
        const handoff = (item, proposal) =>
          prepare(
            { ...item, watchId: snapshot.id, watchVersion: snapshot.version },
            proposal,
            panel.querySelector('[data-brief]'),
          )
        return { watch, ask: (item) => handoff(item, false), plan: (item) => handoff(item, true) }
      }
    },
    person() {
      if (!watch) return
      const source = releaseSources[watch.config.source]
      const item = announcement()
      const state = releaseStates[watch.state]
      return {
        id: watch.id,
        presence: residentPresence(watch.id),
        name: 'Iris',
        role: 'Release watcher',
        sprite: 2,
        invited: true,
        history: [],
        type: watch.state === 'checking' ? 'working' : 'idle',
        at: watch.lastAttempt ?? 0,
        resident: { source, state, version: watch.version, tag: item?.tag, at: item?.at },
      }
    },
  }
}
