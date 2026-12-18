// The provider receives the final edited string only on explicit submission.
// Remember exact labels separately so an option containing a comma stays intact.
export function toggleAnswer(text, selected, choice) {
  const prefix = selected.join(', ')
  const tail =
    prefix && (text === prefix || text.startsWith(prefix + ', '))
      ? text.slice(prefix.length).replace(/^, /, '')
      : text
  const updated = selected.includes(choice) ? selected.filter((c) => c !== choice) : [...selected, choice]
  return { selected: updated, text: [...updated, tail].filter(Boolean).join(', ') }
}

export function answerOptions(buttons, field, record, prompt, choices) {
  const answer = record.question
  answer.selected ??= []
  const multiple = prompt.multiSelect === true
  function sync() {
    const prefix = answer.selected.join(', ')
    if (field.value !== prefix && !field.value.startsWith(prefix + ', ')) answer.selected = []
    for (const choice of buttons.children)
      choice.setAttribute(
        'aria-pressed',
        String(multiple ? answer.selected.includes(choice.textContent) : choice.textContent === field.value),
      )
  }
  for (const choice of choices) {
    const button = document.createElement('button')
    button.type = 'button'
    button.textContent = choice
    button.onclick = () => {
      if (record.question !== answer || record.pending) return
      if (multiple) {
        const result = toggleAnswer(field.value, answer.selected, choice)
        field.value = result.text
        answer.selected = result.selected
      } else field.value = choice
      field.oninput()
      if (!multiple) field.focus()
    }
    buttons.append(button)
  }
  buttons.hidden = !choices.length
  return sync
}
