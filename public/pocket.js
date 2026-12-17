import { phoneLink } from './pocket-link.js'

const byId = (id) => document.getElementById(id)
const invite = byId('invite')
const answer = byId('answer')
const phrase = byId('phrase')
const join = byId('join')
const status = byId('status')
const title = byId('title')
const fields = [...document.querySelectorAll('[data-count]')]
const standalone = window.top === window.self
let current

if (!standalone) {
  byId('start').hidden = true
  invite.disabled = true
  status.textContent = 'Open this page in its own browser tab to pair your phone.'
}

// Only one step at a time can display private data. Moving on wipes the
// previous step, including any highlighted text selected for manual copy.
function show(step, heading, message = '') {
  for (const id of ['start', 'reply', 'check', 'counts']) byId(id).hidden = step !== id
  invite.value = answer.value = phrase.textContent = ''
  join.disabled = true
  for (const field of fields) {
    field.textContent = ''
    field.parentElement.classList.remove('active')
  }
  byId('disconnect').hidden = step === 'start'
  byId('privacy').hidden = step === 'counts'
  title.textContent = heading
  status.textContent = message
  title.focus()
}

function finish(message) {
  const link = current
  current = undefined
  show('start', 'Pair your phone', message)
  link?.close()
}

invite.oninput = () => {
  join.disabled = !standalone || !invite.value.trim()
  status.textContent = ''
}

join.onclick = async () => {
  if (!standalone || current || join.disabled) return
  const code = invite.value.trim()
  show('joining', 'Preparing your answer…')
  // Reject late events from an earlier attempt, even after a quick retry.
  let link,
    preparing = true
  try {
    link = phoneLink({
      answer(code) {
        if (current !== link) return
        preparing = false
        show('reply', 'Send the answer back')
        answer.value = code
      },
      compare(words) {
        if (current !== link) return
        show('check', 'Check the phrase')
        phrase.textContent = words
      },
      update(counts) {
        if (current !== link) return
        if (byId('counts').hidden) show('counts', 'Office activity')
        for (const field of fields) {
          const value = counts[field.dataset.count]
          if (field.textContent !== String(value)) field.textContent = value
          field.parentElement.classList.toggle('active', value > 0)
        }
      },
      ended() {
        if (current === link)
          finish(
            preparing
              ? 'Couldn’t connect. Check the invite and try again on the same trusted network.'
              : 'The connection ended. Create a new invite on your computer to try again.',
          )
      },
    })
    current = link
    await link.join(code)
  } catch {
    if (current === link)
      finish('Pairing is unavailable in this browser. Check the invite or try a different browser.')
  }
}

byId('copy').onclick = async () => {
  const link = current
  if (!link || !answer.value) return
  try {
    await navigator.clipboard.writeText(answer.value)
    if (current === link && answer.value) status.textContent = 'Answer copied.'
  } catch {
    if (current !== link || !answer.value) return
    answer.focus()
    answer.select()
    answer.setSelectionRange(0, answer.value.length)
    status.textContent = 'Answer selected. Use your phone’s Copy command.'
  }
}

byId('disconnect').onclick = () => finish('Disconnected. Use a new invite to pair again.')
if (standalone) window.addEventListener('pagehide', () => finish(''))
