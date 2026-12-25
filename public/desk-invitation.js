import { hosts, names } from './core.js'
import { awayDesks, deskRoom, seatChosen, withoutDesk } from './contracts-bring.js'
import { workFolders } from './bring-work.js'
import { esc, icon } from './studio-ui.js'

const brief = 3
const people = names.filter((name) => name !== 'Maya' && name !== 'Iris')
const stale = 60000

export function lately(at, now = Date.now()) {
  if (!at) return ''
  const date = new Date(at)
  const days = (new Date(now).setHours(0, 0, 0, 0) - new Date(at).setHours(0, 0, 0, 0)) / 864e5
  if (days < 1) return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
  if (days < 2) return 'Yesterday'
  if (days < 7) return date.toLocaleDateString([], { weekday: 'long' })
  return date.toLocaleDateString([], { month: 'short', day: 'numeric' })
}

// An empty desk is the invitation. Resting on one shows only what this office
// already knows. Opening the list is the request to read Claude Code's local
// titles in the office's own folders. Choosing a chat saves a private link at
// that desk. Its folder and program still get their usual review.
export function deskInvitations({ call, context, launch, bring, changed, openFolder }) {
  let catalog,
    signature,
    loading,
    again = false,
    // Titles stay in memory for this visit and are read again when they age.
    found = [],
    lookedAt = 0,
    looking = false,
    generation = 0

  const away = () => (catalog ? awayDesks(catalog, context().occupied) : new Map())

  // A saved list costs no provider request. Coalesce the many reasons to check.
  async function load() {
    if (loading) {
      again = true
      return loading
    }
    const job = generation
    loading = (async () => {
      do {
        again = false
        const next = await call({ action: 'catalog' }).catch(() => undefined)
        if (job !== generation || !next) return
        catalog = next
        const seen = JSON.stringify([next.recent, next.workspaces, next.installed])
        if (seen === signature) continue
        signature = seen
        changed()
      } while (again)
    })()
    try {
      await loading
    } finally {
      loading = undefined
    }
  }
  // A visit to the example puts the titles away. The saved desks are still
  // this project's own, so coming back needs no new request.
  function forget() {
    generation++
    found = []
    lookedAt = 0
    looking = busy = false
  }

  const content = document.createElement('div')
  content.className = 'peek-content seat-card'
  content.innerHTML = `<div class="peek-head"><div><strong id="seat-name"></strong><small id="seat-note" dir="auto"></small></div>
    <button type="button" class="peek-dismiss" aria-label="Close">×</button></div>
    <div class="seat-guests"></div>
    <button type="button" class="seat-more" aria-expanded="false" aria-controls="seat-list"></button>
    <div id="seat-list" hidden>
      <input type="search" aria-label="Find a chat" placeholder="Find by title, branch or folder" autocomplete="off" hidden>
      <div class="seat-folders"></div>
      <button type="button" class="seat-several">Codex, Copilot or several at once…</button>
    </div>
    <small role="status" class="seat-status"></small>
    <div class="peek-buttons"><button type="button" class="peek-visit"></button><button type="button" class="seat-swap">Someone else</button></div>`
  const get = (selector) => content.querySelector(selector)
  const search = get('input')
  const more = get('.seat-more')
  const list = get('#seat-list')
  const main = get('.peek-visit')
  const swap = get('.seat-swap')
  let seat,
    painted,
    note = '',
    busy = false,
    offered = false,
    full = new Set()

  const folders = () => (catalog ? workFolders(context(), catalog) : [])
  const usable = (card) => !card.missing && !card.elsewhere
  const view = {
    content,
    label: 'seat-name',
    description: 'seat-note',
    resized() {},
    edges: () => [
      get('.peek-dismiss'),
      [...content.querySelectorAll('button, input')].filter((b) => !b.disabled && b.checkVisibility()).at(-1),
    ],
    first: () =>
      content.querySelector('.seat-guests button') ??
      (main.checkVisibility() && !main.disabled ? main : more),
    // Each desk starts with its own short offer.
    reset() {
      search.value = note = ''
      offered = false
      full = new Set()
      painted = undefined
      expand(false)
      load()
    },
    render(input) {
      seat = input.desk
      const card = seat.door || offered ? undefined : away().get(seat.number)
      const key = JSON.stringify([
        seat,
        card,
        note,
        busy,
        looking,
        offered,
        found.length,
        lookedAt,
        signature?.length,
      ])
      if (key === painted) return
      painted = key
      paint(card)
    },
  }

  function paint(card) {
    const title = get('strong')
    const line = get('#seat-note')
    get('.seat-status').textContent = note
    main.disabled = busy
    swap.hidden = !card
    more.hidden = !!card || seat.door
    if (card || seat.door) list.hidden = true
    if (seat.door) {
      title.textContent = 'A desk for your work'
      line.textContent = 'Open the folder you work in, and your chats can take a seat here.'
      main.textContent = 'Open a folder…'
      get('.seat-guests').replaceChildren()
      return
    }
    if (card) {
      title.textContent = context().name(card) + ' is away'
      line.textContent = [card.topic, place(card), hosts[card.provider], lately(card.at)]
        .filter(Boolean)
        .join(' · ')
      main.textContent = 'Welcome back'
      main.disabled = busy || !usable(card)
      get('.seat-guests').replaceChildren()
      if (!note)
        get('.seat-status').textContent = card.missing
          ? 'Their folder is unavailable. Reconnect it in Workspace folders.'
          : card.elsewhere
            ? 'This chat is open in another office.'
            : ''
      return
    }
    title.textContent = 'This desk is free'
    line.textContent = 'Desk ' + seat.number + ' · Who would you like here?'
    main.textContent = 'Start something new'
    const rows = guests()
    const focused = content.contains(document.activeElement) && document.activeElement.dataset.guest
    get('.seat-guests').replaceChildren(...(list.hidden ? rows.slice(0, brief).map(invite) : []))
    more.textContent = looking
      ? 'Looking in this office’s folders…'
      : list.hidden
        ? lookedAt
          ? rows.length > brief
            ? 'See all ' + rows.length + ' chats'
            : 'Look for more chats'
          : 'Bring a chat you’ve started'
        : 'Show fewer'
    if (list.hidden) get('.seat-folders').replaceChildren()
    else paintList(rows)
    if (focused)
      [...content.querySelectorAll('[data-guest]')]
        .find((b) => b.dataset.guest === focused)
        ?.focus({ preventScroll: true })
    view.resized()
  }

  const place = (row) => folders().find((f) => f.id === (row.tree ?? null))?.title ?? ''

  // Saved people without a desk come before chats the office has never met.
  function guests() {
    const saved = withoutDesk(catalog, away())
      .filter(usable)
      .map((card) => ({
        key: card.id,
        card,
        at: card.at,
        tree: card.tree ?? null,
        title: context().name(card) + (card.topic ? ' · ' + card.topic : ''),
      }))
    return [...saved, ...found]
  }
  function invite(row) {
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'seat-guest'
    button.dataset.guest = row.key
    button.disabled = busy
    const detail = [
      list.hidden && place(row),
      row.branch,
      lately(row.at),
      row.readOnly && 'May still be open',
    ].filter(Boolean)
    button.innerHTML = `<span><b dir="auto">${esc(row.title || 'Untitled chat')}</b><small dir="auto">${esc(detail.join(' · '))}</small></span>${icon('chevron-right', 14)}`
    button.onclick = () => (row.card ? launch({ card: row.card, seat: seat.number }) : seatChat(row))
    return button
  }
  function paintList(rows) {
    const term = search.value.trim().toLowerCase()
    search.hidden = rows.length <= 6 && !term
    const groups = []
    for (const folder of folders()) {
      const all = rows
        .filter((r) => r.tree === folder.id)
        .filter((r) => !term || [r.title, r.branch, folder.title].join(' ').toLowerCase().includes(term))
      if (!all.length) continue
      const group = document.createElement('section')
      const shown = term || full.has(folder.id) ? all : all.slice(0, brief + 1)
      group.innerHTML = `<h4 dir="auto">${esc(folder.title)}</h4>`
      group.append(...shown.map(invite))
      if (shown.length < all.length) {
        const rest = document.createElement('button')
        rest.type = 'button'
        rest.className = 'seat-rest'
        rest.textContent = all.length - shown.length + ' more here'
        rest.onclick = () => {
          full.add(folder.id)
          repaint()
          content.querySelectorAll('[data-guest]')[0]?.focus({ preventScroll: true })
        }
        group.append(rest)
      }
      groups.push(group)
    }
    const holder = get('.seat-folders')
    holder.replaceChildren(...groups)
    if (!groups.length)
      holder.textContent = looking
        ? ''
        : term
          ? 'No matches.'
          : catalog && !catalog.installed.includes('claude')
            ? 'Claude Code isn’t set up on this computer. Look in the other apps below.'
            : 'No other chats in this office’s folders.'
  }
  function repaint() {
    painted = undefined
    if (content.isConnected) view.render({ desk: seat })
  }
  function expand(value) {
    list.hidden = !value
    more.setAttribute('aria-expanded', String(value))
  }

  // Read one folder at a time, and only the folders this office holds.
  async function look() {
    if (looking) return
    const job = generation
    looking = true
    note = ''
    repaint()
    const missed = []
    const next = []
    await load()
    for (const folder of catalog?.installed.includes('claude') ? folders().filter((f) => !f.missing) : []) {
      if (job !== generation) return
      try {
        const { rows } = await call({ action: 'claudeHistory', tree: folder.id })
        for (const row of rows)
          next.push({
            ...row,
            key: 'claude:' + (folder.id ?? '') + ':' + row.id,
            provider: 'claude',
            tree: folder.id,
          })
      } catch {
        missed.push(folder.title)
      }
    }
    if (job !== generation) return
    found = next.sort((a, b) => (b.at || 0) - (a.at || 0))
    lookedAt = Date.now()
    looking = false
    if (missed.length) note = 'Couldn’t check ' + new Intl.ListFormat('en').format(missed) + '.'
    repaint()
  }

  // Save the link at this exact desk, then hand over to the ordinary review.
  async function seatChat(pick) {
    if (busy) return
    const job = generation
    const { number } = seat
    busy = true
    note = 'Setting out a chair…'
    repaint()
    try {
      await load()
      const { occupied } = context()
      if (occupied.has(number)) throw Error('Someone just took this desk. Choose another.')
      if (catalog?.historyUnavailable)
        throw Error('Saved links are unavailable, so a chat can’t take a desk yet.')
      if (!deskRoom(catalog, occupied))
        throw Error('Every saved place is in use. Forget one in Conversations to make room.')
      const [{ name, topic }] = seatChosen({ picks: [pick], catalog, occupied, names: people, at: number })
      const { id } = await call({
        action: 'rememberClaude',
        tree: pick.tree,
        id: pick.id,
        name,
        seat: number,
        topic,
      })
      if (job !== generation) return
      found = found.filter((row) => row !== pick)
      offered = false
      await load()
      const card = catalog?.recent.find((row) => row.id === id)
      if (!card) throw Error('Check Conversations for this chat.')
      note = pick.readOnly
        ? name + ' has this desk now. Close the chat in Claude Code, then welcome them back.'
        : ''
      busy = false
      repaint()
      if (!pick.readOnly && content.isConnected) launch({ card, seat: number })
    } catch (error) {
      if (job !== generation) return
      busy = false
      note = error.message
      repaint()
    }
  }

  more.onclick = () => {
    const opening = list.hidden
    expand(opening)
    if (opening && Date.now() - lookedAt > stale) look()
    else repaint()
  }
  search.oninput = repaint
  get('.seat-several').onclick = () => bring()
  swap.onclick = () => {
    offered = true
    note = ''
    repaint()
    view.first()?.focus({ preventScroll: true })
  }
  main.onclick = () => {
    if (seat.door) return openFolder()
    const card = !offered && away().get(seat.number)
    launch(card ? { card, seat: seat.number } : { seat: seat.number })
  }

  return {
    load,
    forget,
    away,
    view,
    folders,
    saved: () => (catalog?.recent ?? []).filter((card) => !card.open),
    allows: (tree, kind) => !!catalog?.workspaces?.some((l) => l.id === tree && !l.missing && l[kind]),
    get loaded() {
      return !!catalog
    },
  }
}
