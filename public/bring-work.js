import { hosts, names } from './core.js'
import { deskRoom, seatChosen } from './contracts-bring.js'
import { esc, icon } from './studio-ui.js'
import { mountOfficeName } from './office-name.js'

const shown = 5
const when = (at) =>
  at ? new Date(at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : ''
const count = (n, one, many) => n + ' ' + (n === 1 ? one : many)
// Maya and Iris have their own work at the office. Never lend out their names.
const people = names.filter((name) => name !== 'Maya' && name !== 'Iris')

export function workFolders(context, catalog) {
  const main = context.trees.length
    ? context.trees.map((t) => ({ id: t.current ? null : t.id, label: t.label, missing: !!t.missing }))
    : [{ id: null, label: context.folder, missing: false }]
  const links = (catalog.workspaces ?? []).map((l) => ({
    id: l.id,
    label: l.label,
    path: l.path,
    missing: l.missing,
    remembered: l.remembered,
  }))
  const rows = [...main, ...links]
  return rows.map((row) => ({
    ...row,
    // Two repositories can share a name. Show where the added one lives.
    title: row.path && rows.some((r) => r !== row && r.label === row.label) ? row.path : row.label,
  }))
}

function gatherNote(result) {
  const { status, added = 0, failed = 0, skipped = 0 } = result ?? {}
  if (status === 'cancelled') return ''
  if (status === 'unreadable') return 'That file has no readable folder list. Choose a .code-workspace file.'
  if (status === 'full') return 'An office holds up to 32 added folders. Unlink one, or choose fewer.'
  if (status !== 'ok') return 'Couldn’t add folders. Check the list and try again.'
  return [
    added ? count(added, 'folder is', 'folders are') + ' part of this office.' : 'No new folders to add.',
    failed && count(failed, 'folder', 'folders') + ' couldn’t be checked.',
    skipped && count(skipped, 'remote or unsupported entry was', 'remote or unsupported entries were') + ' skipped.',
  ]
    .filter(Boolean)
    .join(' ')
}

// Bring in the work someone already has. Looking happens only on request, in
// the ticked folders. Each result is a title, date and branch. Giving someone a
// desk saves a private link. Every chat keeps its own review before it resumes.
export function bringWork({ sheet, modal, context, call, launch, list, cloud }) {
  return async function open() {
    if (!context().available) return
    sheet(
      'Bring in your work',
      `<section class="chat-setup" id="bring-work">
        <p>Tick the folders you work in, then look for conversations you’ve already started. Nothing opens and nothing is sent.</p>
        <div data-places role="group" aria-label="Folders">Checking folders…</div>
        <div data-add></div>
        <div data-from role="group" aria-label="Look in" class="bring-from"></div>
        <button type="button" class="primary" data-look disabled>${icon('search', 16)} Look for conversations</button>
        <small role="status" data-note></small>
        <div data-reviews></div>
        <input type="search" data-filter aria-label="Find in these conversations" placeholder="Find by title, branch or folder" hidden>
        <div data-found></div>
        <button type="button" class="quiet-link" data-cloud>${icon('wind', 15)} Working in the cloud? Add a Claude cloud session</button>
        <div data-finish hidden><small data-room></small><button type="button" class="primary" data-seat disabled></button></div>
      </section>`,
    )
    const root = modal.querySelector('#bring-work')
    const get = (name) => root.querySelector('[data-' + name + ']')
    get('cloud').onclick = () => cloud()
    const job = new AbortController()
    const { signal } = job
    modal.addEventListener('close', () => { if (!modal.open || !root.isConnected) job.abort() }, { signal })
    const active = () => !signal.aborted && modal.open && root.isConnected && context().available
    const note = (text) => {
      get('note').textContent = text
    }
    const desktop = globalThis.gardenDesktop
    const found = new Map()
    const picked = new Set()
    const expanded = new Set()
    const skippedFolders = new Set()
    let catalog,
      folders = [],
      looking = false

    const chosenFolders = () => folders.filter((f) => !f.missing && !skippedFolders.has(f.id))
    const chosenHosts = () => [...get('from').querySelectorAll('input:checked')].map((i) => i.value)

    function paintFolders() {
      const holder = get('places')
      holder.replaceChildren(
        ...folders.map((f) => {
          const label = document.createElement('label')
          label.className = 'bring-row'
          label.innerHTML = `<input type="checkbox" ${f.missing ? 'disabled' : ''}><span><b dir="auto">${esc(f.title)}</b>${
            f.missing
              ? '<small>Unavailable · Choose the folder again</small>'
              : f.path && !f.remembered
                ? '<small>This visit only</small>'
                : ''
          }</span>`
          const box = label.querySelector('input')
          box.checked = !f.missing && !skippedFolders.has(f.id)
          box.onchange = () => {
            if (box.checked) skippedFolders.delete(f.id)
            else skippedFolders.add(f.id)
            ready()
          }
          return label
        }),
      )
    }
    function ready() {
      get('look').disabled = looking || !chosenFolders().length || !chosenHosts().length
      for (const button of get('add').querySelectorAll('button')) button.disabled = looking
    }
    async function reload() {
      catalog = await call({ action: 'catalog' }, signal)
      if (!active()) return
      folders = workFolders(context(), catalog)
      paintFolders()
    }

    function paintFound() {
      const holder = get('found')
      const filter = get('filter')
      const term = filter.value.trim().toLowerCase()
      const focused = document.activeElement?.dataset?.key
      const room = deskRoom(catalog, context().occupied)
      const rows = [...found.values()]
      filter.hidden = rows.length <= shown && !term
      holder.replaceChildren()
      for (const folder of folders) {
        const all = rows
          .filter((r) => r.tree === folder.id)
          .filter((r) => !term || [r.title, r.branch, folder.title, hosts[r.provider]].join(' ').toLowerCase().includes(term))
          .sort((a, b) => (b.at || 0) - (a.at || 0))
        if (!all.length) continue
        const group = document.createElement('fieldset')
        group.className = 'bring-group'
        group.innerHTML = `<legend dir="auto">${esc(folder.title)} · ${all.length}</legend>`
        const visible = term || expanded.has(folder.id) ? all : all.filter((r, i) => i < shown || picked.has(r.key))
        for (const row of visible) {
          const label = document.createElement('label')
          label.className = 'bring-row'
          const details = [
            hosts[row.provider],
            row.branch,
            when(row.at),
            row.readOnly && 'May still be open elsewhere',
          ].filter(Boolean)
          label.innerHTML = `<input type="checkbox"><span><b dir="auto">${esc(row.title || 'Untitled conversation')}</b><small dir="auto">${esc(details.join(' · '))}</small></span>`
          const box = label.querySelector('input')
          box.dataset.key = row.key
          box.checked = picked.has(row.key)
          box.disabled = looking || (!box.checked && picked.size >= room)
          box.onchange = () => {
            if (box.checked) picked.add(row.key)
            else picked.delete(row.key)
            paintFound()
          }
          group.append(label)
        }
        if (visible.length < all.length) {
          const more = document.createElement('button')
          more.type = 'button'
          more.textContent = 'Show ' + (all.length - visible.length) + ' more'
          more.onclick = () => {
            expanded.add(folder.id)
            paintFound()
            holder.querySelectorAll('[data-key]')[0]?.focus({ preventScroll: true })
          }
          group.append(more)
        }
        holder.append(group)
      }
      if (rows.length && !holder.childElementCount) holder.textContent = 'No matches.'
      get('finish').hidden = !picked.size && (!rows.length || room > 0)
      const seat = get('seat')
      seat.disabled = looking || !picked.size
      seat.hidden = !picked.size
      seat.textContent = 'Bring in ' + count(picked.size, 'conversation', 'conversations')
      get('room').textContent = !room
        ? 'Every saved place is in use. Forget one in Conversations to make room.'
        : picked.size >= room
          ? 'That fills every free place. Forget one in Conversations to make room for more.'
          : ''
      if (focused) [...holder.querySelectorAll('[data-key]')].find((b) => b.dataset.key === focused)?.focus({ preventScroll: true })
    }
    get('filter').oninput = paintFound

    function add(provider, folder, rows) {
      for (const [key, row] of found)
        if (row.provider === provider && row.tree === folder.id) found.delete(key)
      for (const row of rows) {
        const key = [provider, folder.id ?? '', row.id].join(':')
        found.set(key, { ...row, key, provider, tree: folder.id })
      }
      for (const key of picked) if (!found.has(key)) picked.delete(key)
    }

    async function each(items, visit) {
      const failed = []
      for (const [i, folder] of items.entries()) {
        if (!active()) return
        try {
          await visit(folder, i)
        } catch {
          failed.push(folder.title)
        }
        if (!active()) return
        paintFound()
      }
      return failed
    }
    function settle(failed = [], label = '') {
      looking = false
      ready()
      paintFound()
      note(
        [
          found.size
            ? count(found.size, 'conversation', 'conversations') + ' you haven’t brought in yet.'
            : get('reviews').childElementCount
              ? ''
              : 'No other conversations found in these folders.',
          failed.length && 'Couldn’t check ' + label + ' in ' + new Intl.ListFormat('en').format(failed) + '.',
        ]
          .filter(Boolean)
          .join(' '),
      )
    }

    // Listing these conversations starts the provider's own program. Name the
    // program and every folder first. One confirmation covers only that list.
    async function review(provider, items) {
      const plans = []
      const failed = await each(items, async (folder) => {
        note('Checking ' + hosts[provider] + '…')
        const { confirm, binary, cwd } = await call({ action: 'previewHistory', provider, tree: folder.id }, signal)
        plans.push({ folder, confirm, binary, cwd })
      })
      if (!failed || !plans.length) return failed
      const block = document.createElement('div')
      block.className = 'bring-review'
      const programs = [...new Set(plans.map((p) => p.binary))]
      block.innerHTML = `<b>${hosts[provider]}</b>${programs
        .map((binary) => `<small>To list titles, the office starts <code>${esc(binary)}</code> in:</small><ul>${plans.filter((p) => p.binary === binary).map((p) => `<li>${esc(p.cwd)}</li>`).join('')}</ul>`)
        .join('')}<small>Project settings and hooks may run. No chat will open.</small>
        <button type="button" class="secondary">Trust and list ${hosts[provider]} chats</button>`
      block.querySelector('button').onclick = async () => {
        if (looking || !active()) return
        looking = true
        block.remove()
        ready()
        const missed = await each(plans.map((p) => p.folder), async (folder, i) => {
          const { confirm } = plans[i]
          note('Checking ' + hosts[provider] + ' in ' + folder.title + '…')
          const { rows } = await call({ action: 'nativeHistory', provider, tree: folder.id, confirm, trusted: true }, signal)
          add(provider, folder, rows)
        })
        if (missed) settle(missed, hosts[provider])
      }
      get('reviews').append(block)
      return failed
    }

    get('look').onclick = async () => {
      if (looking || !active()) return
      const items = chosenFolders()
      const providers = chosenHosts()
      looking = true
      found.clear()
      get('reviews').replaceChildren()
      ready()
      paintFound()
      const failed = new Set()
      if (providers.includes('claude')) {
        const missed = await each(items, async (folder, i) => {
          note('Checking ' + folder.title + (items.length > 1 ? ' · ' + (i + 1) + ' of ' + items.length : '') + '…')
          const { rows } = await call({ action: 'claudeHistory', tree: folder.id }, signal)
          add('claude', folder, rows)
        })
        if (!missed) return
        for (const title of missed) failed.add(title)
      }
      for (const provider of providers.filter((p) => p !== 'claude')) {
        const missed = await review(provider, items)
        if (!missed) return
        for (const title of missed) failed.add(title)
      }
      settle([...failed], 'everything')
    }

    get('seat').onclick = async () => {
      if (looking || !active() || !picked.size) return
      looking = true
      ready()
      paintFound()
      note('Saving private links…')
      const saved = []
      let missed = 0
      try {
        catalog = await call({ action: 'catalog' }, signal)
        if (!active()) return
        const picks = [...picked].map((key) => found.get(key)).filter(Boolean)
        const plan = seatChosen({ picks, catalog, occupied: context().occupied, names: people })
        missed = picks.length - plan.length
        for (const { pick, seat, name, topic } of plan) {
          const native = pick.provider !== 'claude'
          try {
            const { id } = await call(
              {
                action: native ? 'rememberNative' : 'rememberClaude',
                ...(native && { provider: pick.provider }),
                tree: pick.tree,
                id: pick.id,
                name,
                seat,
                topic,
              },
              signal,
            )
            saved.push({ id, readOnly: pick.readOnly })
            found.delete(pick.key)
            picked.delete(pick.key)
          } catch {
            missed++
          }
          if (!active()) return
        }
        await reload()
      } catch (error) {
        if (!active()) return
        looking = false
        ready()
        paintFound()
        note(error.message)
        return
      }
      if (!active()) return
      looking = false
      if (saved.length) return arrived(saved, missed)
      settle()
      note('Those conversations changed. Look again before choosing them.')
    }

    function arrived(saved, missed) {
      const rows = saved
        .map((s) => ({ ...s, card: catalog.recent.find((r) => r.id === s.id) }))
        .filter((s) => s.card)
      const titles = new Map(folders.map((f) => [f.id, f.title]))
      root.innerHTML = `<h3 tabindex="-1">${count(rows.length, 'person is', 'people are')} ready</h3>
        <p>Open a conversation and they’ll take their desk. Close the original chat first.</p>
        <div data-people></div>
        <div data-door></div>
        ${missed ? `<small role="status">${count(missed, 'conversation', 'conversations')} changed or didn’t fit. Look again to add ${missed === 1 ? 'it' : 'them'}.</small>` : ''}
        <button type="button" class="secondary" data-more>Bring in more</button>
        <button type="button" data-all>See all conversations</button>`
      root.querySelector('[data-people]').replaceChildren(
        ...rows.map(({ card, readOnly }) => {
          const line = document.createElement('div')
          line.className = 'chat-card'
          const details = [hosts[card.provider], titles.get(card.tree), 'Desk ' + card.seat, readOnly && 'May still be open elsewhere']
          line.innerHTML = `<button type="button"><b dir="auto">${esc(card.name)}${card.topic ? ' · ' + esc(card.topic) : ''}</b><small dir="auto">${esc(details.filter(Boolean).join(' · '))}</small></button>${icon('chevron-right', 15)}`
          line.querySelector('button').onclick = () => active() && launch({ card })
          return line
        }),
      )
      root.querySelector('[data-more]').onclick = open
      nameOffer(root.querySelector('[data-door]'))
      root.querySelector('[data-all]').onclick = () => list()
      root.querySelector('h3').focus({ preventScroll: true })
      modal.scrollTop = 0
    }

    // With people at their desks, the office is worth coming back to.
    async function nameOffer(door) {
      const office = desktop?.nameOffice && (await desktop.office?.().catch(() => undefined))
      if (!office || office.name || !door.isConnected) return
      mountOfficeName(door, {
        desktop,
        office,
        done: ({ name }) => {
          door.textContent = name + ' will be here when you come back.'
        },
      })
      root.querySelector('h3').focus({ preventScroll: true })
    }

    try {
      await reload()
      if (!active()) return
      const installed = Object.keys(hosts).filter((id) => catalog.installed.includes(id))
      get('from').innerHTML = installed
        .map((id) => `<label><input type="checkbox" value="${id}" ${id === 'claude' || installed.length === 1 ? 'checked' : ''}>${hosts[id]}</label>`)
        .join('')
      get('from').onchange = ready
      if (!installed.length) note('Set up Claude Code, Codex or GitHub Copilot CLI on this computer, then open this again.')
      if (desktop?.gatherFolders && catalog.workspaces) {
        get('add').innerHTML = `<button type="button" data-kind="folders">${icon('folder-open', 15)} Add folders…</button><button type="button" data-kind="file">${icon('layers', 15)} Use a VS Code workspace…</button>`
        for (const button of get('add').querySelectorAll('button'))
          button.onclick = async () => {
            if (looking || !active()) return
            looking = true
            ready()
            try {
              const result = await desktop.gatherFolders(button.dataset.kind)
              if (!active()) return
              await reload()
              if (active()) note(gatherNote(result))
            } catch {
              if (active()) note(gatherNote())
            } finally {
              looking = false
              if (active()) {
                ready()
                button.focus()
              }
            }
          }
      }
      if (catalog.historyUnavailable) note('Saved links are unavailable, so nobody can be given a desk yet.')
      ready()
    } catch (error) {
      if (active()) note(error.message)
    }
  }
}
