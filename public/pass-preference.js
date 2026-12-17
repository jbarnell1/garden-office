import { hosts, validProvider } from './contracts-conversation.js'

// A stored choice can only preselect an option in the live catalog.
// An unavailable preference must never fall through to the first option.
export function preferredProvider(saved, choices) {
  return validProvider(saved) && choices.includes(saved) ? saved : ''
}

async function preference(request, { id, turn }, provider) {
  const response = await request('api/pass-preference', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Garden': 'pass-preference' },
    body: JSON.stringify({ id, turn, provider }),
  })
  if (!response.ok) throw Error()
  const value = (await response.json()).provider
  if (value !== null && !validProvider(value)) throw Error()
  if (provider !== undefined && value !== provider) throw Error()
  return value
}

export function passChoice({ source, field, fresh, refresh, request }) {
  const panel = field('fallback')
  const provider = field('provider')
  const prefer = field('prefer')
  const forget = field('forget')
  const label = field('preference')
  let saved, choices
  let saving = false
  function sync(locked = false) {
    panel.hidden = !choices || locked
    if (panel.hidden) return
    const value = preferredProvider(provider.value, choices)
    prefer.hidden = !value || value === saved
    prefer.textContent = value ? 'Prefer ' + hosts[value] + ' for ' + source.name : ''
    forget.hidden = !saved
    prefer.disabled = forget.disabled = saving
    let message = ''
    if (saved === undefined) {
      prefer.hidden = forget.hidden = true
      message = 'Preference unavailable. Choose a provider for this handover.'
    } else if (saving) message = 'Saving…'
    else if (saved) {
      const suffix = saved === source.provider ? ' · In use' : choices.includes(saved) ? '' : ' · Unavailable'
      message = 'Preferred · ' + hosts[saved] + suffix
    }
    if (label.textContent !== message) label.textContent = message
    panel.hidden = prefer.hidden && forget.hidden && !label.textContent
  }
  async function change(value) {
    if (saving || saved === undefined || panel.hidden || !fresh()) return
    if (value !== null && !preferredProvider(value, choices)) return
    saving = true
    refresh()
    try {
      saved = await preference(request, source, value)
    } catch {
      saved = undefined
    } finally {
      saving = false
    }
    if (panel.hidden || !fresh()) return
    if (value === null && saved === null) provider.value = ''
    refresh()
    if (!provider.disabled) provider.focus({ preventScroll: true })
  }
  prefer.onclick = () => change(provider.value)
  forget.onclick = () => change(null)
  return {
    get saving() {
      return saving
    },
    sync,
    async load(available) {
      saved = await preference(request, source).catch(() => undefined)
      choices = available
      return preferredProvider(saved, choices)
    },
  }
}
