import { esc, icon } from './studio-ui.js'
import { excerpt, pastePolicy, plain, quote } from './terminal-text.js'
import { practiceSurface } from './terminal-example.js'
import { loadTerminal, terminalSurface } from './terminal-surface.js'

const button = (action, label, symbol = '', words = true) =>
  '<button type="button" data-td="' +
  action +
  '" title="' +
  esc(label) +
  '" aria-label="' +
  esc(label) +
  '">' +
  (symbol ? icon(symbol) : '') +
  (words ? esc(label) : '') +
  '</button>'
const glyph = (action, label, symbol) => button(action, label, symbol, false)
const defaultPrefs = { size: 14, opaque: false, reader: false, binding: 'Backquote' }
const settingsKey = 'garden.terminal.preferences'
function preferences() {
  try {
    const p = JSON.parse(localStorage.getItem(settingsKey))
    if (
      p &&
      Number.isInteger(p.size) &&
      p.size >= 11 &&
      p.size <= 24 &&
      /^(Backquote|Key[JY]|Digit0)$/.test(p.binding)
    )
      return { size: p.size, binding: p.binding, reader: p.reader === true, opaque: p.opaque === true }
  } catch {}
  return { ...defaultPrefs }
}
const shortcut = (key) => (key === 'Backquote' ? 'Ctrl + `' : 'Ctrl + Shift + ' + key.at(-1))
const option = (id, name) => '<option value="' + esc(id) + '">' + esc(name) + '</option>'
const narrow = () => window.innerWidth < 700

export function terminalDrawer({
  demo = false,
  context,
  draft,
  seat,
  busy = () => false,
  onChange = () => {},
}) {
  const api = demo ? undefined : window.gardenDesktop?.terminal
  if (!demo && !api)
    return { available: false, open: false, expanded: false, toggle() {}, hide() {}, newHere() {}, view() {} }
  const prefs = preferences()
  const drawer = document.createElement('section')
  drawer.id = 'terminal-drawer'
  drawer.setAttribute('aria-label', demo ? 'Practice terminal' : 'Terminal')
  drawer.hidden = true
  drawer.innerHTML = `
    <div class="td-handle" role="separator" tabindex="0" aria-label="Terminal height" aria-orientation="horizontal"></div>
    <div class="td-bar">
      <strong>${icon('code-2', 19)}<span>${demo ? 'Practice' : 'Terminal'}</span></strong>
      <div class="td-tabs" role="group" aria-label="Terminal tabs"></div>
      ${glyph('new', 'New terminal', 'plus')}${glyph('more', 'Terminal menu', 'ellipsis')}
      ${glyph('expand', 'Expand', 'maximize')}${glyph('hide', 'Hide terminal', 'chevron-down')}
    </div>
    <div class="td-tools" hidden></div>
    <div class="td-viewport"></div>
    <div class="td-welcome"></div>
    <div class="td-foot" hidden>
      <small class="td-folder"></small>
      <button type="button" data-td="seat" hidden>Give them a desk</button>
      <span class="td-selection" hidden>${glyph('copy', 'Copy selection', 'copy')}${button('share', 'Ask about this', 'message-circle')}</span>
      <span class="td-siblings" hidden></span>
    </div>
    <div role="status" class="td-note"></div>
    <div class="td-overlay" hidden><div class="td-card" role="dialog" aria-labelledby="td-title"></div></div>`
  document.body.append(drawer)
  const get = (s) => drawer.querySelector(s)
  const controls = (act) => get('[data-td="' + act + '"]')
  const handle = get('.td-handle'),
    tabs = get('.td-tabs'),
    view = get('.td-viewport'),
    foot = get('.td-foot'),
    welcome = get('.td-welcome')
  const overlay = get('.td-overlay'),
    card = get('.td-card'),
    note = get('.td-note'),
    tools = get('.td-tools')
  const panes = new Map()
  const groups = []
  let expanded = false,
    height = 0,
    previous,
    chosen,
    loaded,
    loading,
    serial = 0,
    confirm,
    notice,
    trigger,
    pending = false,
    service
  const active = () => chosen?.current
  // HQ and Campus borrow the scene inside a native dialog. Put the
  // drawer inside that focus boundary only while the map/floor is alone.
  const sceneSheet = () =>
    document.querySelector(
      '#sheet[open]:has(#contents > #campus, #contents > #hq-visit:not(.in-conversation))',
    )
  const blocked = () =>
    busy() ||
    !!document.querySelector('dialog[open]:not(#sheet)') ||
    (!!document.querySelector('#sheet[open]') && !sceneSheet())
  function leaveScene() {
    const sheet = sceneSheet()
    hide()
    sheet?.close()
  }
  const state = () => onChange({ open: !drawer.hidden, expanded: !drawer.hidden && expanded })
  const message = (text) => {
    clearTimeout(notice)
    note.textContent = text
    notice = setTimeout(() => {
      note.textContent = ''
    }, 3500)
  }
  function fit() {
    const min = Math.min(240, innerHeight - 22)
    const h = expanded
      ? innerHeight - 22
      : Math.round(Math.min(innerHeight - 32, Math.max(min, height || Math.max(292, innerHeight * 0.37))))
    drawer.style.height = h + 'px'
    drawer.classList.toggle('td-large', expanded)
    drawer.classList.toggle('td-opaque', prefs.opaque)
    handle.setAttribute('aria-valuemin', min)
    handle.setAttribute('aria-valuemax', innerHeight - 22)
    handle.setAttribute('aria-valuenow', h)
    const label = expanded ? 'Restore' : 'Expand'
    const b = controls('expand')
    b.title = label
    b.setAttribute('aria-label', label)
    b.innerHTML = icon(expanded ? 'minimize' : 'maximize')
  }
  function focus() {
    if (drawer.hidden || !overlay.hidden) return
    if (active()) active().surface.focus()
    else (controls('create') || controls('new')).focus()
  }
  function refreshFoot() {
    const p = active()
    foot.hidden = !p
    if (!p) return
    const c = context()
    const location = [c.office, p.path].filter(Boolean).join(' · ')
    const path = get('.td-folder')
    path.textContent = location
    path.title = 'Starting folder · ' + location
    get('.td-selection').hidden = !p.selection
    controls('share').hidden = !c.recipients?.length && !demo
    const siblings = get('.td-siblings')
    siblings.hidden = !narrow() || chosen.panes.length === 1
    siblings.innerHTML = chosen.panes.map((row, i) => button('pane-' + i, 'Pane ' + (i + 1))).join('')
    const arrival = demo ? p.agent : c.arrivals?.find((row) => row.pane === p.id)
    const give = controls('seat')
    give.hidden = !arrival || p.exitCode !== undefined || !seat
    if (arrival) give.textContent = 'Seat ' + arrival.name
  }
  function render() {
    tabs.innerHTML = groups
      .map(
        (group, i) =>
          '<button data-td="tab-' +
          i +
          '" aria-pressed="' +
          (chosen === group) +
          '" title="' +
          esc(group.current.path) +
          '">' +
          esc(group.name) +
          (group.panes.length === 2 ? ' · 2' : '') +
          '</button>',
      )
      .join('')
    tabs.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    view.hidden = !chosen
    welcome.hidden = !!chosen
    if (!chosen) {
      welcome.innerHTML = loaded
        ? `<strong>${demo ? 'Try the terminal' : 'Open a terminal'}</strong>
        <p>${demo ? 'Explore sample commands in a fictional checkout. Nothing runs on your device.' : 'Start in a project folder. Hide this drawer at any time to leave your work running.'}</p>
        ${button('create', demo ? 'Start practice' : 'New terminal', 'plus')}`
        : 'Opening terminal…'
    }
    view.classList.toggle('td-stack', chosen?.split === 'stack')
    for (const p of panes.values()) {
      p.box.hidden = p.group !== chosen || (narrow() && active() !== p)
      p.box.classList.toggle('td-chosen', p === active())
      if (!p.box.hidden) p.surface.fit()
    }
    refreshFoot()
  }
  function select(p, moveFocus = true) {
    if (!p) return
    if (active() !== p) clearTools()
    chosen = p.group
    chosen.current = p
    render()
    if (moveFocus) focus()
  }
  function closeSheet(restore = true) {
    overlay.hidden = true
    card.replaceChildren()
    confirm = undefined
    drawer.querySelectorAll(':scope > :not(.td-overlay)').forEach((node) => {
      node.inert = false
    })
    if (restore) {
      if (trigger?.isConnected && drawer.contains(trigger) && trigger.offsetWidth) trigger.focus()
      else focus()
    }
    trigger = undefined
  }
  function sheet(title, body, commit, enter = false) {
    if (overlay.hidden) trigger = document.activeElement
    clearTools()
    confirm = commit
    drawer.querySelectorAll(':scope > :not(.td-overlay)').forEach((node) => {
      node.inert = true
    })
    overlay.hidden = false
    card.innerHTML =
      '<div class="td-heading"><strong id="td-title">' +
      esc(title) +
      '</strong>' +
      glyph('cancel', 'Cancel', 'x') +
      '</div>' +
      body
    card.dataset.enter = String(enter)
    ;(card.querySelector('[data-initial]') || controls('cancel')).focus()
  }
  const accept = (title) => '<div class="td-actions">' + button('accept', title) + '</div>'
  function review(p, value) {
    if (active() !== p || !overlay.hidden || !value) return
    const policy = pastePolicy(value)
    if (policy === 'too long') return message('Paste up to 16,000 characters at a time.')
    if (policy === 'paste') return p.surface.paste(value)
    const clean = plain(value)
    sheet(
      'Review paste',
      '<p>Control characters are removed. Line breaks may run several commands. Only paste text you trust.</p><textarea aria-label="Text to paste" rows="4" maxlength="16000">' +
        esc(clean) +
        '</textarea>' +
        accept('Paste into this pane'),
      () => {
        const text = plain(card.querySelector('textarea').value)
        closeSheet(false)
        focus()
        if (active() === p) p.surface.paste(text)
      },
    )
  }
  function connect(raw, split) {
    const box = document.createElement('div')
    box.className = 'td-box'
    const host = document.createElement('div')
    host.className = 'td-host'
    host.dataset.pane = raw.id
    const status = document.createElement('div')
    status.className = 'td-exit'
    box.append(host, status)
    view.append(box)
    const group =
      split && chosen?.panes.length === 1
        ? chosen
        : { name: raw.path.split(/[\\/]/).filter(Boolean).at(-1) || 'Shell', panes: [] }
    if (!groups.includes(group)) groups.push(group)
    const p = { ...raw, group, box, status, selection: '' }
    group.panes.push(p)
    if (split) group.split = split
    group.current = p
    panes.set(p.id, p)
    const surface = demo ? practiceSurface : terminalSurface
    p.surface = surface({
      api,
      pane: p,
      host,
      size: prefs.size,
      screenReader: prefs.reader,
      selected: (value) => {
        p.selection = value
        if (p === active()) refreshFoot()
      },
      review: (value) => review(p, value),
      meet: () => {
        p.agent = { name: 'Iris', session: 'iris' }
        refreshFoot()
      },
      active: () =>
        active() === p && !drawer.hidden && overlay.hidden && host.contains(document.activeElement),
      failed: () => message('Input was not confirmed. Check this pane before trying again.'),
    })
    for (const event of ['pointerdown', 'focusin'])
      box.addEventListener(event, () => {
        if (active() !== p) select(p, false)
      })
    if (p.exitCode !== undefined) ended(p, p.exitCode)
    return p
  }
  function ended(p, code) {
    p.exitCode = code
    p.status.textContent = 'Exited · ' + code + ' · Open a new terminal to start again'
    if (active() === p) refreshFoot()
  }
  function receive({ id, data, exitCode }) {
    const p = panes.get(id)
    if (!p) return
    if (typeof data === 'string') p.surface.write(data, () => api.ack(id, data.length))
    else if (exitCode !== undefined) ended(p, exitCode)
  }
  async function init() {
    if (demo) {
      service = { available: true, folders: [{ id: '', path: '/examples/canopy' }] }
      loaded = true
      return
    }
    await loadTerminal(api)
    service = await api.list()
    if (!service?.available) throw Error('Unavailable')
    api.subscribe(receive)
    for (const raw of service.panes) {
      const p = connect(raw)
      chosen ??= p.group
      if (!(await api.attach(raw.id))) p.status.textContent = 'Could not reconnect this terminal.'
    }
    loaded = true
  }
  async function open() {
    if (blocked()) return false
    if (drawer.hidden) {
      previous = document.activeElement
      sceneSheet()?.append(drawer)
      document.exitPointerLock?.()
      drawer.dataset.region = context().region || ''
      drawer.hidden = false
      fit()
      render()
      state()
    }
    if (!loaded) {
      loading ??= init()
      try {
        await loading
      } catch {
        loading = undefined
        welcome.innerHTML =
          '<strong>Terminal unavailable</strong><p>Use your original terminal for now. Your conversations still work.</p>'
        controls('hide').focus()
        return false
      }
    }
    if (drawer.hidden) return false
    render()
    focus()
    return true
  }
  function hide() {
    if (drawer.hidden) return
    drawer.hidden = true
    if (drawer.parentElement !== document.body) document.body.append(drawer)
    clearTools()
    closeSheet(false)
    note.textContent = ''
    state()
    if (!blocked() && previous?.isConnected) previous.focus({ preventScroll: true })
    previous = undefined
  }
  function toggle() {
    if (drawer.hidden) return open()
    hide()
  }
  async function viewPane(id) {
    if (!(await open())) return false
    if (panes.has(id)) {
      select(panes.get(id))
      return true
    }
    message('That terminal is no longer connected.')
    return false
  }
  async function newHere(folder, split) {
    if (pending || !(await open())) return
    const c = context()
    const expected = folder ?? c.folder ?? ''
    const options = demo ? service : await api.list().catch(() => null)
    if (drawer.hidden || !options?.folders?.length) return message('No verified folders available.')
    if (!options.folders.some((item) => item.id === expected))
      return message('That folder is no longer connected.')
    const choices = options.folders.map((f) => option(f.id, f.path)).join('')
    const start = demo ? 'Start practice' : 'Start shell'
    sheet(
      split ? 'Split terminal' : 'New terminal',
      '<label>Starting folder · ' +
        esc(c.office || 'This office') +
        '<select data-initial>' +
        choices +
        '</select></label><p>' +
        (demo
          ? 'Only scripted examples are available.'
          : 'This shell runs as you and can go outside this folder. It has your usual access.') +
        '</p>' +
        accept(start),
      async () => {
        if (pending || blocked()) return
        const id = card.querySelector('select').value
        pending = true
        controls('accept').disabled = true
        const raw = demo
          ? { pane: { id: 'example-' + ++serial, folder: id, path: '/examples/canopy' } }
          : await api.create({ folder: id, cols: 90, rows: 20 }).catch(() => null)
        pending = false
        closeSheet(false)
        if (!raw?.pane) return message('Terminal did not start. Check the folder and try again.')
        const p = connect(raw.pane, split)
        select(p)
        if (!demo && !(await api.attach(p.id))) p.status.textContent = 'Could not connect this terminal.'
      },
    )
    card.querySelector('select').value = expected
  }

  function clearTools() {
    tools.hidden = true
    tools.replaceChildren()
  }
  function search() {
    if (!active()) return
    tools.hidden = false
    tools.innerHTML =
      '<input type="search" aria-label="Find in terminal" placeholder="Find in this pane">' +
      glyph('previous', 'Previous match', 'chevron-up') +
      glyph('next', 'Next match', 'chevron-down') +
      glyph('done', 'Close search', 'x')
    tools.firstChild.focus()
    tools.firstChild.oninput = () => find(false)
  }
  function find(back) {
    const field = tools.firstChild
    const ok = active()?.surface.find(field.value, back)
    field.setAttribute('aria-invalid', String(!ok))
    field.focus()
  }
  function menu() {
    const p = active(),
      split = p && p.group.panes.length === 1
    const items = [
      ...(split
        ? [
            ['side', 'Split side by side', 'panel-right'],
            ['stack', 'Split top and bottom', 'layers'],
          ]
        : []),
      ...(p
        ? [
            ['search', 'Find in pane', 'search'],
            ['rename', 'Rename tab', 'pen-line'],
            ['paste', 'Paste', 'clipboard-check'],
            ['close', 'Close pane', 'x'],
          ]
        : []),
      ['settings', 'Appearance and keys', 'settings-2'],
    ]
    sheet(
      'Terminal menu',
      '<div class="td-menu">' +
        items.map((row) => button(...row)).join('') +
        '</div><p>' +
        shortcut(prefs.binding) +
        ' to toggle · Ctrl + Shift + F to find · Ctrl + Page Up or Down to switch panes</p>',
    )
    card.querySelector('.td-menu button').focus()
  }
  function settings() {
    sheet(
      'Appearance and keys',
      '<label>Text size<input type="range" data-initial min="11" max="24" value="' +
        prefs.size +
        '"></label><label>Show or hide<select>' +
        ['Backquote', 'KeyJ', 'KeyY', 'Digit0'].map((code) => option(code, shortcut(code))).join('') +
        '</select></label><label><input type="checkbox" name="opaque"> Solid surround</label><label><input type="checkbox" name="reader"> Screen reader support</label>' +
        accept('Save'),
      () => {
        prefs.size = Number(card.querySelector('input').value)
        prefs.opaque = get('[name=opaque]').checked
        prefs.reader = get('[name=reader]').checked
        prefs.binding = card.querySelector('select').value
        try {
          localStorage.setItem(settingsKey, JSON.stringify(prefs))
        } catch {}
        for (const p of panes.values()) p.surface.resize(prefs.size, prefs.reader)
        fit()
        closeSheet(false)
        focus()
        state()
      },
    )
    get('[name=opaque]').checked = prefs.opaque
    get('[name=reader]').checked = prefs.reader
    card.querySelector('select').value = prefs.binding
  }
  function rename() {
    const g = chosen
    sheet(
      'Rename tab',
      '<input aria-label="Tab name" maxlength="40" data-initial value="' +
        esc(g.name) +
        '">' +
        accept('Rename'),
      () => {
        g.name = plain(card.querySelector('input').value).trim() || g.name
        closeSheet(false)
        render()
        focus()
      },
      true,
    )
    card.querySelector('input').select()
  }
  function share() {
    const p = active()
    if (!p?.selection) return
    const { text, clipped, sensitive } = excerpt(p.selection)
    const c = context()
    const people = demo
      ? [
          { name: 'Maya', id: 'maya' },
          { name: 'Iris', id: 'iris' },
        ]
      : c.recipients || []
    const hint =
      (clipped ? 'First 4,000 characters only. ' : '') +
      (sensitive ? 'Possible secret. Remove it before sharing. ' : '') +
      (demo
        ? 'Practice only. No message will leave this page.'
        : 'Saved conversations may keep drafts locally. Review the destination and remove private details. Nothing is sent yet.')
    sheet(
      'Ask about this',
      '<label>Draft for<select data-initial>' +
        people.map((person) => option(person.id, person.name)).join('') +
        '</select></label><textarea aria-label="Selected lines" maxlength="4000" rows="4">' +
        esc(text) +
        '</textarea><p>' +
        hint +
        '</p>' +
        accept('Prepare draft'),
      async () => {
        const id = card.querySelector('select').value
        const selected = plain(card.querySelector('textarea').value).trim()
        if (!selected || !id || pending) return
        const target = people.find((row) => row.id === id)
        if (!target) return
        if (demo) {
          sheet(
            'Practice draft for ' + target.name,
            '<p>The selection would be quoted in an unsent draft. You could add your question here.</p><textarea data-initial aria-label="Practice draft" rows="5">' +
              esc(quote(selected)) +
              '</textarea>' +
              accept('Back to terminal'),
            () => {
              closeSheet(false)
              focus()
            },
          )
          return
        }
        if (!(context().recipients || []).some((row) => row.id === id && row.name === target.name))
          return message('That desk changed. Choose the person again.')
        leaveScene()
        if (!(await draft?.({ id, text: quote(selected) }))) {
          if (await open()) message('Could not prepare a draft. No message was sent.')
        }
      },
    )
  }
  async function close(p) {
    if (!p || pending) return
    if (!demo && !(await api.close(p.id).catch(() => false))) return focus()
    panes.delete(p.id)
    p.surface.dispose()
    p.box.remove()
    const g = p.group
    g.panes.splice(g.panes.indexOf(p), 1)
    if (g.panes.length) g.current = g.panes[0]
    else {
      groups.splice(groups.indexOf(g), 1)
      if (chosen === g) chosen = groups.at(-1)
    }
    render()
    focus()
  }
  async function act(action) {
    const p = active()
    if (action === 'accept') return confirm?.()
    if (action === 'cancel') return closeSheet()
    if (!overlay.hidden) closeSheet(false)
    if (action === 'more') return menu()
    if (action === 'settings') return settings()
    if (action === 'new' || action === 'create') return newHere()
    if (action === 'hide') return hide()
    if (action === 'expand') {
      expanded = !expanded
      fit()
      state()
      return focus()
    }
    if (!p) return
    if (action.startsWith('tab-')) return select(groups[Number(action.slice(4))].current)
    if (action.startsWith('pane-')) return select(chosen.panes[Number(action.slice(5))])
    if (action === 'side' || action === 'stack') return newHere(p.folder, action)
    if (action === 'rename') return rename()
    if (action === 'search') return search()
    if (action === 'done') {
      clearTools()
      focus()
      return
    }
    if (action === 'next' || action === 'previous') return find(action === 'previous')
    if (action === 'close') return close(p)
    if (action === 'copy') {
      try {
        await navigator.clipboard.writeText(plain(p.selection))
        message('Copied')
      } catch {
        message('Use your system copy shortcut.')
      }
    }
    if (action === 'paste') {
      focus()
      try {
        review(p, await navigator.clipboard.readText())
      } catch {
        message('Use your system paste shortcut.')
      }
    }
    if (action === 'share') return share()
    if (action === 'seat') {
      const arrival = demo ? p.agent : context().arrivals?.find((row) => row.pane === p.id)
      if (!arrival) return refreshFoot()
      leaveScene()
      await seat?.({ pane: p.id, session: arrival.session })
    }
  }
  drawer.addEventListener('click', (event) => {
    event.stopPropagation()
    if (event.target === overlay) return closeSheet()
    const control = event.target.closest('button[data-td]')
    if (control) act(control.dataset.td)
  })
  drawer.addEventListener('keydown', (e) => e.stopPropagation())
  for (const type of ['keyup', 'keypress', 'wheel', 'pointerdown', 'input', 'change'])
    drawer.addEventListener(type, (e) => e.stopPropagation())
  window.addEventListener(
    'keydown',
    (e) => {
      if (e.isComposing || e.defaultPrevented || blocked()) return
      if (
        e.code === prefs.binding &&
        e.ctrlKey &&
        !e.altKey &&
        !e.metaKey &&
        e.shiftKey === (prefs.binding !== 'Backquote')
      ) {
        e.preventDefault()
        e.stopImmediatePropagation()
        if (!e.repeat) toggle()
        return
      }
      if (drawer.hidden || !drawer.contains(e.target)) return
      const done = () => {
        e.preventDefault()
        e.stopImmediatePropagation()
      }
      if (!overlay.hidden) {
        if (e.key === 'Escape') {
          done()
          closeSheet()
        }
        if (e.key === 'Enter' && card.dataset.enter === 'true' && e.target.tagName === 'INPUT') {
          done()
          confirm?.()
        }
        if (e.key === 'Tab') {
          const items = [...card.querySelectorAll('input, button:enabled, select, textarea')]
          const edge = e.shiftKey ? items[0] : items.at(-1)
          if (edge === e.target) {
            done()
            items[e.shiftKey ? items.length - 1 : 0].focus()
          }
        }
        return
      }
      if (e.ctrlKey && e.shiftKey && e.code === 'KeyF') {
        done()
        search()
        return
      }
      if (e.ctrlKey && e.shiftKey && e.code === 'KeyC' && active()?.selection) {
        done()
        act('copy')
        return
      }
      if (e.ctrlKey && ['PageUp', 'PageDown'].includes(e.key) && active()) {
        done()
        const list = groups.flatMap((g) => g.panes)
        return select(
          list[(list.indexOf(active()) + (e.key === 'PageUp' ? -1 : 1) + list.length) % list.length],
        )
      }
      if (tools.contains(e.target) && e.key === 'Enter') {
        done()
        find(e.shiftKey)
        return
      }
      if (e.key === 'Escape' && !e.target.closest('[data-pane]')) {
        done()
        if (!tools.hidden) {
          clearTools()
          focus()
        } else hide()
      }
    },
    true,
  )
  handle.onkeydown = (e) => {
    if (expanded || !['ArrowUp', 'ArrowDown'].includes(e.key)) return
    e.preventDefault()
    height = Math.min(innerHeight - 32, Math.max(240, drawer.offsetHeight + (e.key === 'ArrowUp' ? 32 : -32)))
    fit()
  }
  handle.onpointerdown = (e) => {
    if (expanded) return
    handle.setPointerCapture(e.pointerId)
  }
  handle.onpointermove = (e) => {
    if (!handle.hasPointerCapture(e.pointerId)) return
    height = Math.max(240, innerHeight - e.clientY)
    fit()
  }
  window.addEventListener('resize', () => {
    if (!drawer.hidden) {
      fit()
      render()
    }
  })
  const guard = new MutationObserver(() => {
    if (!drawer.hidden && (blocked() || drawer.parentElement !== (sceneSheet() ?? document.body))) hide()
  })
  guard.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['open'] })
  const contents = document.querySelector('#contents')
  if (contents) guard.observe(contents, { childList: true })
  document.querySelector('#sheet')?.addEventListener(
    'cancel',
    (event) => {
      if (!drawer.hidden) {
        event.preventDefault()
        if (!overlay.hidden) closeSheet()
        else hide()
      }
    },
    true,
  )
  return {
    available: true,
    get open() {
      return !drawer.hidden
    },
    get expanded() {
      return !drawer.hidden && expanded
    },
    get shortcut() {
      return shortcut(prefs.binding)
    },
    hide,
    toggle,
    newHere,
    view: viewPane,
    refresh() {
      if (!drawer.hidden) {
        if (blocked()) hide()
        else refreshFoot()
      }
    },
  }
}
