import { localVoice } from './local-speech.js'
import { icon } from './studio-ui.js'

// Only a visible, requested summary. Never speak attachments or raw requests.
export function briefVoice(story, summary, next, continuing = false) {
  const synth = window.speechSynthesis
  if (!window.SpeechSynthesisUtterance || !localVoice(synth, navigator.language)) return
  const control = document.createElement('button')
  control.type = 'button'
  control.className = 'secondary'
  const title = () => (control.innerHTML = icon('volume-2', 15) + ' Read this update')
  title()
  story.querySelector('p')?.after(control)
  let current, round
  if (next) {
    round = document.createElement('button')
    round.type = 'button'
    round.className = 'secondary'
    round.textContent = 'Read the round'
    control.after(round)
    round.onclick = () => play(true)
  }
  control.onclick = () => play(false)
  function play(all) {
    if (current) return current()
    const voice = localVoice(synth, navigator.language)
    if (!voice || synth.speaking || synth.pending || !control.isConnected || !document.hasFocus()) return
    const line = new SpeechSynthesisUtterance(summary.slice(0, 900))
    line.voice = voice
    line.lang = voice.lang
    const lifecycle = new AbortController()
    const { signal } = lifecycle
    const leave = new MutationObserver(() => {
      if (!control.isConnected) stop()
    })
    leave.observe(document.body, { childList: true, subtree: true })
    const timer = setTimeout(() => stop(), 90000)
    function stop(cancel = true) {
      if (signal.aborted) return
      lifecycle.abort()
      clearTimeout(timer)
      leave.disconnect()
      current = undefined
      title()
      if (round) round.hidden = false
      window.dispatchEvent(new CustomEvent('garden-voice', { detail: null }))
      if (cancel) synth.cancel()
    }
    current = stop
    if (round) round.hidden = true
    window.addEventListener('garden-voice', (e) => {
      if (e.detail && e.detail.kind !== 'briefing') stop()
    }, {signal})
    control.textContent = 'Stop reading'
    window.addEventListener('blur', () => stop(), { signal })
    window.addEventListener('pagehide', () => stop(), { signal })
    control.closest('dialog')?.addEventListener('close', () => stop(), { signal })
    window.addEventListener(
      'keydown',
      (e) => {
        if (e.key === 'Escape') {
          e.preventDefault()
          e.stopPropagation()
          stop()
        }
      },
      { signal, capture: true },
    )
    line.onerror = () => stop(false)
    line.onend = () => {
      if (signal.aborted) return
      stop(false)
      if (all && next && control.isConnected && !document.hidden && document.hasFocus()) next()
    }
    window.dispatchEvent(new CustomEvent('garden-voice', { detail: { kind: 'briefing' } }))
    try {
      synth.speak(line)
    } catch {
      stop(false)
    }
  }
  if (continuing) play(true)
}
