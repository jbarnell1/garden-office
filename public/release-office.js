import { residentPresence } from './contracts-presence.js'
import { request } from './api.js'
import { residentDesk, releaseStates } from './resident-desk.js'
import { releaseInfo, releaseSources } from './release-info.js'

export function releaseOffice({ available, modal, sheet, refresh, visit, discuss }) {
  let watch,
    revision = 0
  function ask(item) {
    if (
      !available() ||
      !watch ||
      watch.config.source !== item.source ||
      !watch.items.some((i) => i.tag === item.tag && i.published === item.published)
    )
      return
    const info = releaseInfo(item.source, item)
    if (!info) return
    discuss(
      `Could ${releaseSources[item.source]} ${info.tag} simplify anything in this project? Please cite the release and distinguish verified changes from suggestions. If you cannot read the release, say so. No edits or posts.\n\n${info.url}`,
    )
  }
  const desk = residentDesk({
    modal,
    sheet,
    async request(body) {
      if (!available()) throw Error()
      const response = await request('api/resident', {
        method: 'POST',
        headers: { 'X-Garden': 'resident', 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      if (!response.ok || !available()) throw Error()
      return response.json()
    },
    updated(next) {
      if (!available()) return
      ++revision
      watch = next
      refresh()
    },
    visit() {
      if (watch && available()) visit(watch.id)
    },
    ask,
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
    open(row) {
      if (!available()) return
      if (
        row?.release &&
        (row.personId !== watch?.id || row.release !== watch?.items.find((i) => i.unread)?.tag)
      ) {
        sheet('Release watch', '<p>This update has changed. Visit Iris for the latest release.</p>')
        return
      }
      desk.open(watch)
    },
    brief(id) {
      if (available() && id === watch?.id) {
        const snapshot = watch
        return {
          watch,
          ask: (item) => {
            if (snapshot.id !== watch?.id || snapshot.version !== watch.version)
              return sheet(
                'Release watch',
                '<p>The watch changed. Check the latest release before drafting.</p>',
              )
            ask(item)
          },
        }
      }
    },
    person() {
      if (!watch) return
      const source = releaseSources[watch.config.source]
      const item = watch.items.find((i) => i.unread)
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
