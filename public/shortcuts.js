import { check, esc, icon } from './studio-ui.js'

// One definition feeds both the shortcut guide and the key handler. Keep
// actions local to the view. No shortcut may send a reply, approve or launch.
const commands = [
  ['find', 'Find a desk', 'K', 'focus'],
  ['attention', 'Visit a waiting desk', 'N', 'messages-square'],
  ['building', 'Switch between building and floor', 'B', 'layers'],
  ['prevFloor', 'Previous floor', '[', 'chevron-down'],
  ['nextFloor', 'Next floor', ']', 'chevron-up'],
  ['quiet', 'Quiet view', 'Z', 'leaf'],
  ['light', 'Light and landscape', 'L', 'sunrise'],
  ['reset', 'Reset camera', '0', 'scan'],
  ['guide', 'Keyboard shortcuts', '?', 'keyboard'],
]

export function shortcut(event) {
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
  return commands.find(([id, , key]) => id !== 'find' && key === event.key?.toUpperCase())?.[0]
}

export function waitingDesk(needs, current) {
  if (!needs?.length) return
  const eligible = needs.filter((row) => row.level !== undefined && row.personId && !row.stale)
  const index = eligible.findIndex((row) => row.personId === current)
  return eligible[(index + 1) % eligible.length]?.personId
}

export function shortcutGuide({ mac, desktop, keys, available }) {
  const modifier = mac ? '⌘' : 'Ctrl + '
  const key = (name) => '<kbd>' + esc(name) + '</kbd>'
  const rows = commands
    .filter(([id]) => id !== 'guide')
    .map(
      ([id, label, k, symbol]) =>
        `<button data-command="${id}" ${available(id) ? '' : 'disabled'}>${icon(symbol)}<span>${label}</span>${key(id === 'find' ? modifier + k : k)}</button>`,
    )
  if (desktop)
    rows.push(
      `<button data-command="companion">${icon('panels-top-left')}<span>Companion view</span>${key(mac ? '⌘⇧M' : 'Ctrl + Shift + M')}</button>`,
    )
  return `<section id="shortcuts" data-enabled="${keys}">
    <div class="shortcut-list">${rows.join('')}</div>
    <p>With the room focused, use the arrow keys to orbit and <b>+</b> or <b>−</b> to zoom. Press <b>Esc</b> to go back.</p>
    ${check('keys', 'Single-key shortcuts', keys)}
    <small>Use ? to open this guide when shortcuts are on. You can always find it in Motion and display.</small>
  </section>`
}
