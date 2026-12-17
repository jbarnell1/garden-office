import { findingPanel } from './finding-panel.js'
import { discussionSheet } from './resident-discussion.js'
import { residentPresence } from './contracts-presence.js'
import { request } from './api.js'
import { residentDesk, releaseStates } from './resident-desk.js'
import { experimentChoices, releaseDraft } from './release-draft.js'
import { releaseSources } from './release-info.js'

export function releaseOffice({
  available,
  modal,
  sheet,
  refresh,
  visit,
  discuss,
  conversations,
  signals = () => new Set(),
  plan,
  transport = request,
}) {
  let watch,
    revision = 0
  async function read(body) {
    if (!available()) throw Error()
    const route = ['pair', 'syncWorker'].includes(body.action) ? 'api/bulletin' : 'api/resident'
    const response = await transport(route, {
      method: 'POST',
      headers: { 'X-Garden': 'resident', 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    if (!response.ok || !available()) throw Error()
    return response.json()
  }
  const announcement = () => (watch?.config.quietDesk ? undefined : watch?.items.find((i) => i.unread))
  let pending = 0
  async function prepare(item, action, origin, previous) {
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
    const compare = action === 'fit' || previous
    const draft =
      releaseDraft(watch, item) && releaseDraft(latest, item, compare ? signals(item.source) : undefined)
    if (!draft) {
      refresh()
      return sheet(
        'Release watch',
        '<p>Could not verify this finding. Visit Iris for the latest release.</p>',
      )
    }
    if (action === 'fit' || (previous && JSON.stringify(previous) !== JSON.stringify(draft.study))) {
      return findingPanel({
        modal,
        sheet,
        study: draft.study,
        async decide(decision, root) {
          if (!available() || !root.isConnected || !modal.open) return
          const saving = ++pending
          const result = await read({
            action: 'decide',
            id: item.watchId,
            version: item.watchVersion,
            tag: item.tag,
            decision,
          })
          if (saving !== pending || !available() || !modal.open || !root.isConnected) return
          if (result.status !== 'ok') {
            root.querySelector('[data-fit-status]').textContent =
              'Couldn’t save. Reopen the finding from Iris’s desk.'
            refresh()
            return
          }
          updated(result.watch)
          modal.close()
        },
        next: (choice, root) => prepare(item, choice, root, draft.study),
      })
    }
    if (action === 'experiment' && draft.experiment) return plan(draft.experiment)
    if (action === 'plan') return plan(draft.proposal)
    discuss(draft.text, draft.topic, latest.discussion)
  }
  function updated(next) {
    if (!available()) return
    ++revision
    watch = next
    refresh()
  }
  const desk = residentDesk({
    available,
    modal,
    sheet,
    request: read,
    updated,
    visit() {
      if (watch && available()) visit(watch.id)
    },
    ask: (item) => prepare(item, 'ask', modal.querySelector('#resident-desk')),
    plan: (item) => prepare(item, 'plan', modal.querySelector('#resident-desk')),
    fit: (item) => prepare(item, 'fit', modal.querySelector('#resident-desk')),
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
    experiments() {
      if (!available() || !watch?.config.topics) return []
      const { id, version, config } = watch
      const choices = (current) => {
        if (current?.id !== id || current.version !== version || current.config.source !== config.source)
          return []
        return experimentChoices(current, signals(config.source))
      }
      return choices(watch).map(({ label, text, publications }) => ({
        label,
        async resolve() {
          const same = (choice) =>
            choice.label === label && choice.text === text && choice.publications === publications
          if (!available() || !choices(watch).some(same)) return
          const result = await read({ action: 'status' })
          if (result.status === 'ok' && choices(result.watch).some(same) && choices(watch).some(same))
            return text
        },
      }))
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
        const handoff = (item, action) =>
          prepare(
            { ...item, watchId: snapshot.id, watchVersion: snapshot.version },
            action,
            panel.querySelector('[data-brief]'),
          )
        return {
          watch,
          ask: (item) => handoff(item, 'ask'),
          plan: (item) => handoff(item, 'plan'),
          fit: (item) => handoff(item, 'fit'),
        }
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
