export const sections = [
  ['goal', 'Goal', 'What should change?'],
  ['evidence', 'Evidence', 'Revision, test and actual result'],
  ['questions', 'Open questions', 'What still needs checking?'],
  ['next', 'Next step', 'One action and where to stop'],
]

export function checkpointText(values) {
  const parts = values.note.trim() ? [values.note] : []
  for (const [key, title] of sections) {
    const value = values[key]
    if (value?.trim()) parts.push(title + '\n' + value)
  }
  return parts.join('\n\n')
}

// One in-memory draft per open desk. Never retain an entire session object,
// a provider selection, a preview receipt or a trust decision.
export function checkpointDraft() {
  const identity = ['id', 'session', 'turn', 'character', 'seat', 'tree', 'provider']
  let saved
  function reconcile(source) {
    if (saved && identity.some((key, i) => source[key] !== saved.keys[i])) saved = undefined
  }
  return {
    reconcile,
    save(source, values) {
      const fields = { note: values.note }
      for (const [key] of sections) fields[key] = values[key] ?? ''
      saved = { fields, keys: identity.map((key) => source[key]) }
    },
    read(source) {
      reconcile(source)
      if (saved) return { ...saved.fields }
    },
    clear() {
      saved = undefined
    },
  }
}
