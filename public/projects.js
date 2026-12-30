import { workspaceEditor } from './workspace-links.js'
import { esc, icon } from './studio-ui.js'
import { chapterFor } from './inside.js'
import { mountOfficeName } from './office-name.js'

// Only fixed demo routes are navigable. Native project keys are ephemeral and
// are never put into a URL, browser history or storage.
const tours = [
  { key: '', name: 'Explore freely', detail: 'Arrange desks, visit a floor or change the weather.', art: 0 },
  { key: '#home', name: 'Bring your work home', detail: 'Arrange six sessions with Maya and try the practice terminal.', art: 5 },
  {
    key: '#hq',
    name: 'Headquarters',
    detail: 'Meet Maya at reception and ride up to the observatory.',
    art: 7,
  },
  {
    key: '#firstday',
    name: 'First visit',
    detail: 'Find a waiting desk and check a PR in four steps.',
    art: 3,
  },
  {
    key: '#morning',
    name: 'Morning return',
    detail: 'Find an open approval and hear a short standup.',
    art: 1,
  },
  {
    key: '#tour',
    name: 'Guided handoff',
    detail: 'Follow a review from start to finish in seven steps.',
    art: 2,
  },
  {
    key: '#conversation',
    name: 'Practice chat',
    detail: 'Review a fix or ask about the release.',
    art: 5,
  },
  {
    key: '#iris',
    name: 'Catch up with Iris',
    detail: 'Explore two sample releases and an idea.',
    art: 6,
  },
  {
    key: '#inside',
    name: 'Behind the build',
    detail: 'Replay a real Garden Office improvement with a fictional team.',
    art: 4,
  },
]
const photos = ['studio', 'dawn', 'coast', 'visit', 'inside', 'conversation', 'iris', 'headquarters']
export function demoOffices(hash) {
  if (chapterFor(hash)) hash = '#inside'
  if (hash === '#release') hash = '#conversation'
  const selected = tours.find((t) => t.key === hash) ?? tours.find((t) => !t.key)
  return tours.map((t) => ({ ...t, active: t === selected }))
}
export function projectCards(rows, hosted = false) {
  return rows
    .map(({ name, number, duplicate, art, key, detail, active, match, named, folder }) => {
      const title = duplicate ? name + ' · ' + number : name
      const subtitle = hosted
        ? detail
        : active
          ? named
            ? 'You’re here · ' + folder
            : 'You’re here'
          : named
            ? folder
            : duplicate
              ? 'Confirm location to open'
              : 'Visited today'
      const hint = match === 'live' ? 'Live desk' : match === 'recent' ? 'Saved in Recent' : ''
      const body = `<img width="114" height="84" alt="" src="assets/office-${photos[art] || photos[0]}.webp"/>
      <span><b dir="auto">${esc(title)}</b><small>${esc(hint ? hint + ' · ' + subtitle : subtitle)}</small></span>
      ${icon(active ? 'check' : 'chevron-right', 16)}`
      return `<div class="officeRow">
     ${
       active
         ? `<div aria-current="page" class="officeCard">${body}</div>`
         : `<button class="officeCard" data-office="${esc(key)}">${body}</button>`
     }
     ${active || hosted ? '' : `<button data-forget="${esc(key)}" ${named ? 'data-named' : ''} aria-label="Forget ${esc(title)}" title="${named ? 'Take the name down' : 'Forget shortcut'}">${icon('x', 15)}</button>`}
   </div>`
    })
    .join('')
}

// The office someone is in comes with its door. Naming it keeps it.
const doorPlate = (row) =>
  `<div class="door-plate"><button type="button" data-name-office>${icon('pencil-ruler', 14)}${row.named ? 'Change the name' : 'Name this office to keep it'}</button></div>`

export const readerShortcut = (platform) => (platform === 'darwin' ? '⌘⇧K' : 'Ctrl+Shift+K')

function officeSearch(root, desktop) {
  const input = root.querySelector('[data-find-office]')
  const list = root.querySelector('.officeRows')
  const status = root.querySelector('[role=status]')
  const modal = root.closest('dialog')
  const visible = () => root.isConnected && modal.open
  const choices = () => [...list.querySelectorAll('[data-office]')]
  let rows,
    hint,
    timer,
    generation = 0
  const search = async (id) => {
    if (!visible() || id !== generation) return false
    try {
      const hits = await desktop.findOffice(input.value.trim())
      if (!visible() || id !== generation) return false
      const matches = new Map(hits.map(({ key, match }) => [key, match]))
      const found = rows
        .filter((row) => matches.has(row.key))
        .map((row) => ({ ...row, match: matches.get(row.key) }))
      list.innerHTML = projectCards(found)
      status.textContent = !found.length
        ? 'No matching office. Try an office name, desk name or task label.'
        : found.some((row) => row.match !== 'project')
          ? 'Choose the office, then open Conversations to see the matching desk.'
          : found.length + (found.length === 1 ? ' matching office.' : ' matching offices.')
      return found.length === 1
    } catch {
      if (visible() && id === generation)
        status.textContent = 'Couldn’t search offices. Clear the search to see all projects.'
      return false
    }
  }
  function reset() {
    clearTimeout(timer)
    generation++
    input.value = ''
    list.innerHTML = projectCards(rows)
    status.textContent = hint
  }
  input.oninput = () => {
    clearTimeout(timer)
    if (!input.value.trim()) return reset()
    list.replaceChildren()
    status.textContent = 'Finding offices…'
    timer = setTimeout(search, 160, ++generation)
  }
  root.onkeydown = async (event) => {
    if (event.isComposing || event.defaultPrevented || root.hasAttribute('aria-busy')) return
    if (event.key === 'Escape' && input.value) {
      event.preventDefault()
      // Move focus before removing the active result, so focus never
      // falls through the dialog while the full list replaces it.
      input.focus({ preventScroll: true })
      reset()
      return
    }
    if (event.key === 'Enter' && event.target === input) {
      event.preventDefault()
      if (event.repeat || !input.value.trim()) return
      clearTimeout(timer)
      const id = ++generation
      const single = await search(id)
      if (!visible() || id !== generation || document.activeElement !== input) return
      const [first] = choices()
      if (single) first?.click()
      else first?.focus()
      return
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
    const fields = [input, ...choices()]
    const index = fields.indexOf(event.target)
    if (index < 0) return
    event.preventDefault()
    fields[index + (event.key === 'ArrowDown' ? 1 : -1)]?.focus()
  }
  modal.addEventListener(
    'close',
    () => {
      // A previous sheet can finish closing after this picker opened.
      if (visible()) return
      clearTimeout(timer)
      generation++
      input.value = ''
    },
    { once: true },
  )
  return (items) => {
    rows = items
    hint = status.textContent
    reset()
    input.hidden = !items.length
    if (visible() && items.length) input.focus()
  }
}

export function bindProjects({ project, sheet, title, beforeSwitch, showCampus, showHQ, catalog }) {
  const desktop = window.gardenDesktop
  const hosted = project.hosted
  const searchable = !hosted && !project.simulation && desktop?.findOffice
  if (!hosted && !desktop?.projects) return
  const trigger = document.createElement('button')
  trigger.id = 'projectSwitch'
  trigger.setAttribute('aria-haspopup', 'dialog')
  trigger.title = hosted ? 'Explore the demos' : 'Switch project'
  trigger.setAttribute('aria-label', trigger.title)
  trigger.innerHTML = icon(hosted ? 'building-2' : 'folder-open', 16) + icon('chevron-down', 14)
  title.replaceWith(trigger)
  trigger.firstElementChild.after(title)
  if (hosted) title.insertAdjacentHTML('afterend', '<span class="compactDemo">Demos</span>')
  if (searchable)
    window.addEventListener('garden-find-office', () => {
      if (!document.querySelector('dialog[open]')) trigger.click()
      else document.querySelector('dialog[open] [data-find-office]')?.focus()
    })

  if (hosted) {
    const route = location.hash
    window.addEventListener('hashchange', () => {
      if (location.hash !== route && tours.some((t) => t.key === location.hash)) location.reload()
    })
  }
  // An office without a name is one step from having one.
  const unnamed = () => !hosted && !!desktop.nameOffice && project.explicit && !project.title
  let naming = false
  trigger.onclick = async () => {
    const askName = naming
    naming = false
    sheet(
      hosted ? 'Explore the demos' : 'Your offices',
      `<section id="projectShelf" ${hosted ? 'data-demos' : ''}>
    ${searchable ? '<input hidden data-find-office type="search" aria-label="Find an office, desk name or task label" placeholder="Office, person or task" maxlength="160" autocomplete="off" spellcheck="false">' : ''}
    ${hosted ? '' : `<button hidden class="campus-link" data-campus>${icon('building-2')} <span>Explore campus</span>${icon('arrow-up-right')}</button>`}
    ${!hosted && !project.simulation && showCampus && desktop?.claudeCampus ? `<button class="campus-link" data-claude-campus>${icon('eye')} <span>Claude across folders…</span>${icon('arrow-up-right')}</button>` : ''}
    ${!hosted && !project.simulation && desktop?.chooseWorkspace && catalog ? `<button class="campus-link" data-workspaces>${icon('folder-open')} <span>Workspace folders</span>${icon('chevron-right')}</button>` : ''}
    <div class="officeRows"></div>
    ${
      hosted
        ? `<button class="officeCard campusCard" data-campus hidden>
      <img width="114" height="84" alt="" src="assets/office-campus.webp">
      <span><b>Project campus</b><small>Visit HQ and six regional studios.</small></span>
      ${icon('arrow-up-right', 16)}
    </button>`
        : ''
    }
    ${hosted ? '' : `<button class="primary" data-folder>${icon('folder-open')} Open a folder…</button>`}
    <p role="status"></p>
   </section>`,
    )
    const root = document.getElementById('projectShelf')
    const list = root.querySelector('.officeRows')
    const status = root.querySelector('[role=status]')
    const resetSearch = searchable && officeSearch(root, desktop)
    let busy = false
    async function refresh() {
      const items = hosted ? demoOffices(location.hash === '#hq' ? '' : location.hash) : await desktop.projects()
      root.querySelector('[data-campus]').hidden =
        !showCampus || (!hosted && !desktop.campus)
      status.textContent = hosted
        ? 'Each visit starts a fresh scene with a fictional team.'
        : project.codex
          ? 'Switching disconnects Codex. Use File → Codex reader to reconnect.'
          : items.length
            ? items.some((row) => !row.named)
              ? 'Named offices stay here. Other folders are here until you quit.'
              : 'Named offices stay here, with their folders and people.'
            : 'Open the folder you work in. Name the office to find it here next time.'
      if (resetSearch) resetSearch(items)
      else list.innerHTML = projectCards(items, hosted)
      const here = !hosted && desktop.nameOffice && items.find((row) => row.active)
      if (here) list.querySelector('[aria-current]')?.closest('.officeRow').insertAdjacentHTML('afterend', doorPlate(here))
    }
    try {
      await refresh()
    } catch {
      status.textContent = 'Couldn’t load recent projects.'
    }
    if (askName && root.isConnected) queueMicrotask(() => root.querySelector('[data-name-office]')?.click())
    root.onclick = async (event) => {
      const button = event.target.closest('button')
      if (!button || busy) return
      if (button.hasAttribute('data-workspaces')) return workspaceEditor(sheet, catalog, project.name, () => trigger.click())
      if (button.hasAttribute('data-campus')) return showCampus()
      const { office, forget } = button.dataset
      if (hosted) {
        if (office === '#hq' && showHQ) return showHQ()
        if (tours.some((t) => t.key === office)) location.hash = office
        return
      }
      if (button.closest('.office-name')) return
      if (button.hasAttribute('data-name-office')) {
        const here = (await desktop.office())
        if (!here || !button.isConnected) return
        const again = async () => {
          await refresh()
          root.querySelector('[data-name-office]')?.focus()
        }
        return mountOfficeName(button.closest('.door-plate'), { desktop, office: here, done: again, cancel: again })
      }
      if (button.hasAttribute('data-named') && !button.dataset.sure) {
        button.dataset.sure = 'true'
        button.classList.add('sure')
        button.textContent = 'Forget?'
        status.textContent = 'This takes the name down. Folders, chats and desks stay on this computer.'
        return
      }
      busy = true
      root.setAttribute('aria-busy', 'true')
      try {
        if (button.hasAttribute('data-claude-campus')) {
          status.textContent = 'Checking active Claude sessions…'
          const rows = await desktop.claudeCampus()
          if (!root.isConnected || !root.closest('dialog')?.open) {
            await desktop.leaveClaudeCampus()
            return
          }
          if (!rows) await refresh()
          else if (rows.error)
            status.textContent =
              rows.error === 'missing' ? 'Claude CLI not found.' : 'Couldn’t read Claude sessions.'
          else if (!rows.length) status.textContent = 'No active Claude sessions found in local folders.'
          else await showCampus(false, rows)
        } else if (forget) {
          const index = [...list.querySelectorAll('[data-forget]')].indexOf(button)
          await desktop.forgetProject(forget)
          await refresh()
          const remaining = list.querySelectorAll('[data-forget]')
          ;(remaining[Math.min(index, remaining.length - 1)] || root.querySelector('[data-folder]')).focus()
        } else {
          await beforeSwitch()
          if (!root.isConnected || !root.closest('dialog')?.open) return
          if (office) await desktop.visitProject(office)
          else if (button.hasAttribute('data-folder')) await desktop.chooseProject()
        }
      } catch {
        status.textContent = 'Couldn’t switch projects. Choose a folder to try again.'
      } finally {
        busy = false
        root.removeAttribute('aria-busy')
      }
    }
  }
  return {
    unnamed,
    open() {
      naming = unnamed()
      trigger.click()
    },
  }
}
