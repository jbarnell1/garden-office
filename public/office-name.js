import { officeLimits, officeName } from './contracts-office.js'
import { esc } from './studio-ui.js'

const problems = {
  taken: 'Another office has this name. Try a different one.',
  full: 'You can keep ' + officeLimits.saved + ' named offices. Forget one to make room.',
  invalid: 'Use up to ' + officeLimits.name + ' plain characters.',
}

// One small act does the saving. A name on the door means the office, its
// folders and its people are here the next time the app opens.
export function mountOfficeName(root, { desktop, office, done, cancel }) {
  const named = !!office.name
  root.innerHTML = `<form class="office-name">
    <label>${named ? 'Name on the door' : 'What do you call this work?'}<input name="office" maxlength="${officeLimits.name}" autocomplete="off" spellcheck="false" value="${esc(office.name)}" placeholder="${esc(office.folder)}"></label>
    <small>${named ? 'Clear the name to stop keeping this office.' : 'A named office is here when you come back, with its folders and the people at its desks.'}</small>
    <div class="duo"><button type="submit" class="primary">${named ? 'Save' : 'Put it on the door'}</button>
    ${cancel ? '<button type="button" class="secondary" data-not-now>Not now</button>' : ''}</div>
    <small role="status"></small></form>`
  const form = root.querySelector('form')
  const input = form.querySelector('input')
  const status = form.querySelector('[role=status]')
  const save = form.querySelector('[type=submit]')
  if (cancel) form.querySelector('[data-not-now]').onclick = cancel
  form.onsubmit = async (event) => {
    event.preventDefault()
    if (save.disabled) return
    const text = officeName(input.value)
    if (!text && (input.value.trim() || !named)) {
      status.textContent = input.value.trim() ? problems.invalid : 'Give it a name first.'
      input.focus()
      return
    }
    save.disabled = true
    status.textContent = ''
    const result = await desktop.nameOffice(text).catch(() => undefined)
    if (!form.isConnected) return
    save.disabled = false
    if (result?.status !== 'ok') {
      status.textContent = problems[result?.status] ?? 'Couldn’t save the name. Try again.'
      input.focus()
      return
    }
    // The title changes everywhere. The page never needs the folder's path.
    window.dispatchEvent(new CustomEvent('garden-office-named', { detail: { name: result.name } }))
    done(result)
  }
  input.focus({ preventScroll: true })
  input.select()
}
