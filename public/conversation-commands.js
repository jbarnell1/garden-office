import { findCommand, recognized, slash, suggestions } from './contracts-commands.js'

// Slash commands in the message box. The list belongs to the agent at this
// desk. It opens after a slash, Tab takes the highlighted one, and a finished
// command is marked so it is clear that it will run and not just be read.
const node = (tag, className, text) => {
  const el = document.createElement(tag)
  el.className = className
  if (text) el.textContent = text
  return el
}

/** @param {{field:HTMLTextAreaElement, list:HTMLElement, marks:HTMLElement, load?:(id:string)=>Promise<any[]>, changed:()=>void, name:()=>string}} ports */
export function commandLine({ field, list, marks, load, changed, name }) {
  let commands,
    key,
    asked,
    shown = [],
    at = 0,
    moved = false,
    dismissed = false,
    drawn = ''
  const open = () => !list.hidden
  const exact = () => recognized(commands ?? [], field.value)

  // Ask once for each version of the list, and only when a slash is typed.
  function fetchList(session) {
    if (!load || !session.commands || asked === session.commands) return
    const want = (asked = session.commands)
    load(session.id).then(
      (found) => {
        if (asked !== want) return
        commands = found
        key = want
        changed()
      },
      () => {
        if (asked === want) asked = undefined
      },
    )
  }
  function close() {
    if (!open()) return
    list.hidden = true
    list.replaceChildren()
    drawn = ''
    for (const attribute of ['role', 'aria-autocomplete', 'aria-controls', 'aria-expanded', 'aria-activedescendant'])
      field.removeAttribute(attribute)
  }
  function point() {
    for (const [i, row] of [...list.children].entries()) row.setAttribute('aria-selected', String(i === at))
    field.setAttribute('aria-activedescendant', 'cv-command-' + at)
    list.children[at]?.scrollIntoView({ block: 'nearest' })
  }
  function draw() {
    const names = JSON.stringify([key, shown.map((c) => c.name)])
    if (open() && names === drawn) return
    drawn = names
    at = 0
    moved = false
    list.replaceChildren(
      ...shown.map((command, i) => {
        const row = node('li', '')
        row.id = 'cv-command-' + i
        row.setAttribute('role', 'option')
        const title = node('b', '', '/' + command.name)
        if (command.hint) title.append(node('i', '', ' ' + command.hint))
        row.append(title)
        if (command.about) row.append(node('span', '', command.about))
        row.onpointerdown = (event) => event.preventDefault()
        row.onclick = () => take(command)
        return row
      }),
    )
    list.hidden = false
    field.setAttribute('role', 'combobox')
    field.setAttribute('aria-autocomplete', 'list')
    field.setAttribute('aria-controls', list.id)
    field.setAttribute('aria-expanded', 'true')
    point()
  }
  function take(command) {
    field.value = '/' + command.name + ' '
    field.setSelectionRange(field.value.length, field.value.length)
    field.oninput()
    field.focus({ preventScroll: true })
  }
  function mark() {
    const found = exact()
    const text = found ? field.value : ''
    if (marks.dataset.text !== text) {
      marks.dataset.text = text
      marks.replaceChildren()
      if (found) marks.append(node('mark', '', text.slice(0, found.end)), text.slice(found.end))
    }
    marks.scrollTop = field.scrollTop
  }
  field.addEventListener('scroll', () => (marks.scrollTop = field.scrollTop))
  field.addEventListener('blur', close)

  return {
    /** Follow the text. Returns a line of help, if there is something to say. */
    update(session, editable) {
      const slashed = field.value[0] === '/' && !!session.commands && editable
      if (!field.value) dismissed = false
      if (slashed) fetchList(session)
      // Another version is on its way. Until then the last one still helps.
      const known = slashed ? (commands ?? []) : []
      shown = dismissed || document.activeElement !== field ? [] : suggestions(known, field.value)
      if (shown.length === 1 && shown[0].name === field.value.slice(1)) shown = []
      if (shown.length) draw()
      else close()
      if (!slashed) {
        marks.replaceChildren()
        marks.dataset.text = ''
        return ''
      }
      mark()
      const found = exact()
      if (found) return [found.command.about, !found.args && found.command.hint].filter(Boolean).join(' · ')
      return key && slash(field.value) && !suggestions(known, field.value).length
        ? 'Not one of ' + name() + '’s commands. It goes as a message.'
        : ''
    },
    /** @returns {boolean} whether the key was used here */
    key(event) {
      if (!open() || event.isComposing || event.keyCode === 229 || event.ctrlKey || event.metaKey || event.altKey)
        return false
      const step = { ArrowDown: 1, ArrowUp: -1 }[event.key]
      if (step) {
        at = (at + step + shown.length) % shown.length
        moved = true
        point()
      } else if (event.key === 'Escape') {
        dismissed = true
        close()
      } else if ((event.key === 'Tab' || event.key === 'Enter') && !event.shiftKey) {
        // A finished name runs. A part of one is completed first.
        const typed = findCommand(commands ?? [], field.value.slice(1))
        if (event.key === 'Enter' && typed && (!moved || typed === shown[at])) return false
        if (!event.repeat) take(shown[at])
      } else return false
      event.preventDefault()
      event.stopPropagation()
      return true
    },
    recognized: exact,
    close,
  }
}
