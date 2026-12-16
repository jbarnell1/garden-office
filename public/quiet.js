// A short route back to an actual request, including on a different floor.
// Reuse the same evidence as the normal attention rail. Offline requests
// never turn into fresh calls for help.
export function quietRequest({ local, disconnected, story, selectedId }) {
  if (!local) return
  if (disconnected) return { text: 'Feed unavailable' }
  const needs = story?.needs || []
  const first = needs[0]
  if (!first) return
  const count = needs.length > 1 ? ' · +' + (needs.length - 1) : ''
  const message =
    first.kind === 'permission'
      ? ' needs approval'
      : first.kind === 'question'
        ? ' has a question'
        : ' needs you'
  return {
    text: (first.name || 'Someone') + message + count,
    ...(first.level !== undefined && first.personId !== selectedId && { visit: first.personId }),
  }
}

export function updateQuietBar(button, request) {
  button.hidden = !request
  if (request?.visit) button.dataset.visit = request.visit
  else delete button.dataset.visit
  const text = request?.text ?? ''
  if (button.textContent !== text) button.textContent = text
}

export function quietShortcut(e) {
  return (
    !e.repeat &&
    !e.altKey &&
    !e.ctrlKey &&
    !e.metaKey &&
    !e.shiftKey &&
    e.key.toLowerCase() === 'z' &&
    !e.target.isContentEditable &&
    !e.target.matches?.('input, textarea, select, [role=textbox]')
  )
}
