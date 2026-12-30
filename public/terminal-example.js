import { exampleReply } from './terminal-text.js'

// This view has no broker. It only knows the examples in terminal-text.
export function practiceSurface({ host, selected, review, meet, size }) {
  const rows = document.createElement('pre')
  rows.setAttribute('aria-live', 'polite')
  const output = document.createElement('div')
  output.className = 'td-practice'
  const label = document.createElement('label')
  label.textContent = '❯ '
  const field = document.createElement('input')
  field.autocomplete = 'off'
  field.spellcheck = false
  field.setAttribute('aria-label', 'Practice command')
  label.append(field)
  host.append(output)
  output.append(rows, label)
  rows.textContent = 'Practice terminal · Only the examples below will run.\n' + exampleReply('help') + '\n\n'
  const history = []
  let cursor = 0
  host.style.fontSize = size + 'px'
  field.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault()
      cursor = Math.min(history.length, Math.max(0, cursor + (e.key === 'ArrowUp' ? -1 : 1)))
      field.value = history[cursor] ?? ''
    } else if (e.key === 'Enter' && !e.isComposing) {
      e.preventDefault()
      const command = field.value.trim()
      history.push(command)
      if (history.length > 50) history.shift()
      cursor = history.length
      rows.textContent = (rows.textContent + '❯ ' + command + '\n' + exampleReply(command) + '\n\n').slice(
        -32000,
      )
      if (command === 'claude') meet()
      field.value = ''
      output.scrollTop = output.scrollHeight
    }
  })
  field.maxLength = 500
  field.addEventListener('paste', (e) => {
    e.preventDefault()
    review(e.clipboardData?.getData('text/plain') || '')
  })
  const check = () => {
    const value = window.getSelection()
    if (rows.contains(value?.anchorNode)) selected(value.toString())
  }
  document.addEventListener('selectionchange', check)
  return {
    focus: () => field.focus(),
    fit() {},
    write() {},
    resize(v) {
      host.style.fontSize = v + 'px'
    },
    find(value) {
      if (!value) return true
      const where = rows.textContent.toLowerCase().indexOf(value.toLowerCase())
      if (where < 0) return false
      const range = new Range()
      range.setStart(rows.firstChild, where)
      range.setEnd(rows.firstChild, where + value.length)
      output.scrollTop += range.getBoundingClientRect().top - output.getBoundingClientRect().top
      const s = getSelection()
      s.removeAllRanges()
      s.addRange(range)
      return true
    },
    paste(value) {
      field.setRangeText(value.replace(/\n/g, ' ').slice(0, 500), 'end')
    },
    dispose() {
      document.removeEventListener('selectionchange', check)
    },
  }
}
