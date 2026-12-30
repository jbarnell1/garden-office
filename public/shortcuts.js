import { check, esc, icon } from './studio-ui.js'

// One definition feeds both the shortcut guide and the key handler. Keep
// actions local to the view. No shortcut may send a reply, approve or launch.
const commands = [
  ['find', 'Find a desk', 'K', 'focus'],
  ['askMaya', 'Talk to Maya', 'A', 'sprout'],
  ['attention', 'Visit a waiting desk', 'N', 'messages-square'],
  ['nextDesk', 'Next occupied desk', 'J', 'chevron-right'],
  ['prevDesk', 'Previous occupied desk', 'K', 'chevron-left'],
  ['building', 'Building or floor', 'B', 'layers'],
  ['inside', 'Step inside', 'I', 'person-standing'],
  ['prevFloor', 'Previous floor', '[', 'chevron-down'],
  ['nextFloor', 'Next floor', ']', 'chevron-up'],
  ['worktreeOverview', 'Worktrees and Git status', 'W', 'git-branch'],
  ['board', 'Planning board', 'P', 'layers'],
  ['hq', 'Headquarters · Maya', 'Q', 'sprout'],
  ['signals', 'Activity history', 'H', 'history'],
  ['gather', 'Start or resume standup', 'G', 'messages-square'],
  ['quiet', 'Quiet view', 'Z', 'leaf'],
  ['light', 'Light and landscape', 'L', 'sunrise'],
  ['records', 'Visit the turntable', 'R', 'music'],
  ['library', 'Read the project’s pages', 'D', 'book-open'],
  ['cloud', 'Claude cloud sessions', 'U', 'wind'],
  ['garden', 'Visit the corner garden', 'V', 'leaf'],
  ['seat', 'Take a seat on the terrace', 'S', 'sun'],
  ['tend', 'Tend the fire or touch the water', 'F', 'sprout'],
  ['windowSeat', 'Visit the window seat', 'C', 'heart'],
  ['mute', 'Mute music and landscape', 'M', 'volume-x'],
  ['reset', 'Reset camera', '0', 'scan'],
  ['guide', 'Keyboard shortcuts', '?', 'keyboard'],
]

const tourCommands = [
  ['nextCaption', 'Next caption', 'J', 'chevron-right'],
  ['prevCaption', 'Previous caption', 'K', 'chevron-left'],
  ['pauseTour', 'Pause or play', 'P', 'pause'],
  ...commands.filter(([id]) => ['attention', 'quiet', 'light', 'records', 'mute', 'guide'].includes(id)),
]
const commandsFor = (tour) => (tour ? tourCommands : commands)

const conversationCommands = [
  ['invite', 'New conversation', 'O', 'plus'],
  ['conversations', 'Conversations', 'Y', 'messages-square'],
  ['focusDecision', 'Focus current request', 'Space', 'hand'],
]

export function conversationShortcut(event, composer) {
  if (
    event.defaultPrevented ||
    event.repeat ||
    event.isComposing ||
    event.keyCode === 229 ||
    event.altKey ||
    !event.shiftKey ||
    !!event.ctrlKey === !!event.metaKey ||
    event.target?.isContentEditable ||
    (event.target !== composer &&
      event.target?.matches?.('input,textarea,select,[role=textbox],[role=combobox],[role=slider]'))
  )
    return
  if (event.key === ' ' && composer && event.target === composer) return
  const pressed = event.key === ' ' ? 'Space' : event.key?.toUpperCase()
  return conversationCommands.find(([, , key]) => key === pressed)?.[0]
}

export function captionTarget(tour, action) {
  if (!tour || !['nextCaption', 'prevCaption'].includes(action)) return
  const index = tour.index + (action === 'nextCaption' ? 1 : -1)
  if (index >= 0 && index < tour.rows.length) return index
}

// Seat numbers stay in floor order regardless of session timestamps or the
// directory filter. Starting from an empty floor looks in the same direction.
export function nearbyDesk(floors, level, current, direction) {
  const people = floors.flatMap((f) => f.people)
  const i = people.findIndex((p) => p && p.id === current)
  const start =
    i >= 0
      ? i
      : floors.slice(0, level + (direction < 0 ? 1 : 0)).reduce((count, f) => count + f.people.length, 0) -
        (direction > 0 ? 1 : 0)
  for (let offset = 1; offset <= people.length; offset++) {
    const p = people[(start + direction * offset + people.length) % people.length]
    if (p && p.id !== current) return p.id
  }
}

export function shortcut(event, tour) {
  if (
    event.repeat ||
    event.defaultPrevented ||
    event.isComposing ||
    event.metaKey ||
    event.ctrlKey ||
    event.altKey ||
    (event.shiftKey && event.key !== '?') ||
    event.target?.isContentEditable ||
    event.target?.matches?.('input,textarea,select,[role=textbox],[role=combobox],[role=slider]')
  )
    return
  return commandsFor(tour).find(([id, , key]) => id !== 'find' && key === event.key?.toUpperCase())?.[0]
}

export function waitingDesk(needs, current) {
  if (!needs?.length) return
  const eligible = needs.filter((row) => row.level !== undefined && row.personId && !row.stale)
  const index = eligible.findIndex((row) => row.personId === current)
  return eligible[(index + 1) % eligible.length]?.personId
}

export function shortcutGuide({ mac, desktop, keys, available, tour, conversations, terminalKey }) {
  const modifier = mac ? '⌘' : 'Ctrl + '
  const key = (name) => '<kbd>' + esc(name) + '</kbd>'
  const rows = commandsFor(tour)
    .filter(([id]) => id !== 'guide' && (id !== 'tend' || available(id)))
    .map(
      ([id, label, k, symbol]) =>
        `<button data-command="${id}" ${available(id) ? '' : 'disabled'}>${icon(symbol)}<span>${label}</span>${key(id === 'find' ? modifier + k : k)}</button>`,
    )
  if (available('home') && !tour)
    rows.push('<button data-command="home">' + icon('sprout') + '<span>Bring in my work</span></button>')
  if (terminalKey && !tour)
    rows.push('<button data-command="terminal">' + icon('code-2') + '<span>Show or hide terminal</span>' + key(terminalKey) + '</button>',
      '<button data-command="terminalHere">' + icon('monitor') + '<span>Terminal at this desk</span></button>')
  if (conversations && !tour)
    rows.splice(
      1,
      0,
      ...conversationCommands.map(
        ([id, label, k, symbol]) =>
          `<button data-command="${id}" ${available(id) ? '' : 'disabled'}>${icon(symbol)}<span>${label}</span>${key((mac ? '⌘⇧' : 'Ctrl+Shift+') + k)}</button>`,
      ),
    )
  if (desktop && !tour && available('findOffice'))
    rows.push(
      `<button data-command="findOffice">${icon('building-2')}<span>Find project office</span>${key(mac ? '⌘⇧P' : 'Ctrl+Shift+P')}</button>`,
    )
  if (desktop)
    rows.push(
      `<button data-command="companion">${icon('panels-top-left')}<span>Companion view</span>${key(mac ? '⌘⇧M' : 'Ctrl + Shift + M')}</button>`,
    )
  return `<section id="shortcuts" data-enabled="${keys}">
    <div class="action-search">${icon('search')}<input type="search" autocomplete="off" spellcheck="false" placeholder="Find an action" aria-label="Find an action" aria-controls="shortcut-list"></div>
    <div class="shortcut-list" id="shortcut-list"><div role="status" hidden></div>${rows.join('')}</div>
    <p>${tour ? 'Moving by caption pauses the tour. Use <b>Esc</b> to leave it.' : 'Focus the room to orbit with the arrows or zoom with <b>+</b> and <b>−</b>. Use <b>Esc</b> to go back.'}</p>
    ${check('keys', 'Single-key shortcuts', keys)}
    <small>Reopen this guide in Motion and display.</small>
  </section>`
}

const synonyms = {
  hq: 'chief of staff intake morning personnel people practice specialist review',
  invite: 'start chat agent worker same folder',
  conversations: 'switch chat agent list recent resume history',
  findOffice: 'switch search project folder desk person task offices campus',
  focusDecision: 'approval permission question answer review decision chat conversation',
  prevCaption: 'back previous standup speaker story',
  nextCaption: 'forward advance standup speaker story',
  pauseTour: 'pause play resume standup replay story',
  attention: 'approval question waiting permission',
  worktreeOverview: 'checkout branch changes shared conflicts',
  building: 'outside exterior',
  gather: 'stand-up recap updates',
  board: 'check-in remote moved behind fetch Git progress team Rowan project review staffing',
  find: 'worker agent search',
  light: 'landscape region weather season clock time rain surf sound',
  library: 'documents markdown html artifacts reports notes files bookcase shelf',
  cloud: 'claude web remote teleport background session kite',
  records: 'music vinyl radio record player album listen audio soundtrack mix volume',
  mute: 'silence stop player sound audio',
  garden: 'terrace courtyard veranda hearth pond porch',
  seat: 'sit stand chair bench outside terrace view fire pond porch lookout',
  tend: 'flame fireplace fish pond',
  windowSeat: 'cat marmalade couch sofa bowls food water perch',
  quiet: 'hide controls',
  inside: 'walk around first person enter room explore',
}

export function matchesAction(id, text, query) {
  const normalized = (text + ' ' + (synonyms[id] || '')).toLowerCase()
  return query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .every((word) => normalized.includes(word))
}

export function bindShortcuts(root) {
  const field = root.querySelector('input[type=search]')
  const list = root.querySelector('.shortcut-list')
  const status = root.querySelector('[role=status]')
  const buttons = [...list.querySelectorAll('button')]
  const enabled = () => buttons.filter((b) => !b.hidden && !b.disabled)
  function filter() {
    for (const b of buttons) b.hidden = !matchesAction(b.dataset.command, b.textContent, field.value)
    status.hidden = !field.value.trim() || enabled().length > 0
    status.textContent = buttons.every((b) => b.hidden) ? 'No matching actions.' : 'Unavailable in this view.'
    list.scrollTop = 0
  }
  field.oninput = filter
  root.addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.isComposing || e.metaKey || e.altKey || e.ctrlKey || e.shiftKey) return
    if (e.key === 'Escape' && field.value) {
      e.preventDefault()
      field.value = ''
      filter()
      field.focus()
      return
    }
    if (e.target !== field && !list.contains(e.target)) return
    const rows = enabled()
    if (e.key === 'Enter' && e.target === field) {
      e.preventDefault()
      if (field.value.trim() && !e.repeat) rows[0]?.click()
      return
    }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
    e.preventDefault()
    const targets = [field, ...rows]
    const index = targets.indexOf(e.target)
    targets[(index + (e.key === 'ArrowDown' ? 1 : -1) + targets.length) % targets.length].focus()
  })
  if (!window.matchMedia('(pointer: coarse)').matches) field.focus()
}
