import { localVoices, localRecorder, holdToDraft, lastReply, localVoice } from './local-speech.js'
import { icon } from './studio-ui.js'

// Bound to one live desk. Visibility and lifecycle follow the existing composer.
export function voiceControls(v, limit, saveVoice) {
  const { field, entry, help } = v
  const record = localRecorder(window)
  const synth = window.speechSynthesis
  const lang = navigator.language || 'en-US'
  const owner = new AbortController()
  const { signal } = owner
  const status = document.createElement('small')
  status.setAttribute('role', 'status')
  status.className = 'cv-voice-note'
  status.hidden = true
  entry.append(status)
  function button(label, mark) {
    const el = document.createElement('button')
    el.type = 'button'
    el.className = 'cv-voice'
    el.title = label
    el.setAttribute('aria-label', label)
    el.innerHTML = mark
    help.before(el)
    return el
  }
  const mic = button(
    'Hold to dictate locally · Release to review',
    '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.8" aria-hidden="true"><rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3"/></svg>',
  )
  mic.style.touchAction = 'none'
  mic.hidden = !record
  const listen = button('Read latest reply aloud on device', icon('volume-2', 17))
  const picker = document.createElement('select')
  picker.className = 'cv-voice-picker'
  picker.setAttribute('aria-label', 'Local voice for this desk')
  v.record.voice ??= v.session.voice || ''
  picker.onchange = async () => {
    stop()
    const voice = picker.value
    v.record.voice = voice
    if (saveVoice) {
      const result = await saveVoice({ action: 'voice', id: v.session.id, voice }).catch(() => null)
      if (!signal.aborted && v.record.voice === voice && !result?.saved)
        change('off', 'Voice set for this visit. Saved desks remember it next time.')
    }
  }
  entry.append(picker)
  function loadVoices() {
    const voices = localVoices(synth)
    picker.replaceChildren(
      new Option('Voice · Device default', ''),
      ...voices.map((voice) => new Option(voice.name + ' · ' + voice.lang, voice.voiceURI)),
    )
    picker.hidden = voices.length < 2
    picker.value = v.record.voice || ''
  }
  loadVoices()
  synth?.addEventListener('voiceschanged', loadVoices, { signal })
  function preferred() {
    return (
      localVoices(synth).find((voice) => voice.voiceURI && voice.voiceURI === v.record.voice) ??
      localVoice(synth, lang)
    )
  }
  let speaking,
    watchdog,
    pointer,
    keyboard = false
  function change(kind, note = '') {
    status.textContent = note
    status.hidden = !note
    const detail = kind === 'off' ? null : { kind, id: v.session.id }
    mic.setAttribute('aria-pressed', String(!!detail && kind !== 'speaking'))
    listen.setAttribute('aria-pressed', String(kind === 'speaking'))
    listen.title = kind === 'speaking' ? 'Stop reading' : 'Read latest reply aloud on device'
    listen.setAttribute('aria-label', listen.title)
    window.dispatchEvent(new CustomEvent('garden-voice', { detail }))
  }
  function stopSpeech() {
    if (!speaking) return
    speaking = undefined
    clearTimeout(watchdog)
    change('off')
    synth.cancel()
  }
  const capture = holdToDraft({
    record,
    limit,
    notify: change,
    read: () => (entry.hidden || field.readOnly || !entry.isConnected ? undefined : field.value),
    write: (text) => {
      field.value = text
      field.dispatchEvent(new Event('input', { bubbles: true }))
      field.focus({ preventScroll: true })
      field.setSelectionRange(text.length, text.length)
    },
  })
  function stop() {
    const busy = !!speaking || capture.busy
    keyboard = false
    pointer = undefined
    capture.cancel()
    stopSpeech()
    return busy
  }
  function start() {
    stopSpeech()
    if (!record || field.readOnly || entry.hidden || v.record.pending) return
    capture.hold()
  }
  if (record) {
    mic.setAttribute('aria-keyshortcuts', 'Control+Shift+M Meta+Shift+M')
    mic.title += ' · Ctrl/⌘ Shift M'
    window.addEventListener(
      'keydown',
      (event) => {
        if (
          !(event.target instanceof Node) ||
          event.defaultPrevented ||
          document.hidden ||
          !entry.isConnected ||
          !entry.getClientRects().length ||
          document.querySelector('dialog[open], [aria-modal="true"]:not([hidden])') ||
          (!entry.contains(event.target) &&
            event.target.closest?.('input, textarea, select, [contenteditable]')) ||
          event.isComposing ||
          event.code !== 'KeyM' ||
          !event.shiftKey ||
          event.altKey ||
          event.ctrlKey === event.metaKey
        )
          return
        event.preventDefault()
        if (!event.repeat && !capture.busy) {
          if (!entry.contains(event.target)) field.focus({ preventScroll: true })
          keyboard = true
          start()
        }
      },
      { signal, capture: true },
    )
    window.addEventListener(
      'keyup',
      (event) => {
        if (keyboard && event.code === 'KeyM') {
          keyboard = false
          capture.release()
        }
      },
      { signal },
    )
  }
  mic.oncontextmenu = (e) => e.preventDefault()
  mic.onpointerdown = (e) => {
    if (e.button !== 0 || !e.isPrimary || capture.busy) return
    mic.setPointerCapture(e.pointerId)
    pointer = e.pointerId
    start()
  }
  mic.onpointerup = (e) => {
    if (e.pointerId !== pointer) return
    pointer = undefined
    capture.release()
  }
  mic.onlostpointercapture = mic.onpointercancel = (e) => {
    if (pointer === e.pointerId) stop()
  }
  mic.onkeydown = (e) => {
    if (![' ', 'Enter'].includes(e.key)) return
    e.preventDefault()
    if (!e.repeat && !capture.busy) {
      keyboard = true
      start()
    }
  }
  mic.onkeyup = (e) => {
    if (!keyboard || ![' ', 'Enter'].includes(e.key)) return
    e.preventDefault()
    keyboard = false
    capture.release()
  }
  mic.onblur = () => {
    if (keyboard || pointer !== undefined) stop()
  }
  listen.onclick = () => {
    if (speaking) return stopSpeech()
    const text = lastReply(v.session)
    const voice = preferred()
    if (!voice || !text || capture.busy || synth.speaking || synth.pending) return
    const reading = new SpeechSynthesisUtterance(text)
    reading.voice = voice
    reading.lang = voice.lang
    speaking = reading
    const done = () => {
      if (speaking === reading) {
        clearTimeout(watchdog)
        speaking = undefined
        change('off')
      }
    }
    reading.onend = reading.onerror = done
    change('speaking', 'Reading aloud · Esc to stop')
    watchdog = setTimeout(stopSpeech, 180000)
    try {
      synth.speak(reading)
    } catch {
      done()
    }
  }
  let key
  function update() {
    const { id, turn, session, provider } = v.session
    const next = JSON.stringify([id, turn, session, provider])
    if (
      entry.hidden ||
      v.record.pending ||
      key !== next ||
      (speaking && lastReply(v.session) !== speaking.text)
    )
      stop()
    key = next
    mic.disabled = !!v.record.pending || field.readOnly
    listen.hidden =
      !!v.record.pending || !lastReply(v.session) || !window.SpeechSynthesisUtterance || !preferred()
  }
  synth?.addEventListener('voiceschanged', update, { signal })
  for (const event of ['blur', 'pagehide']) window.addEventListener(event, stop, { signal })
  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.hidden) stop()
    },
    { signal },
  )
  document.addEventListener(
    'focusin',
    (e) => {
      if (!entry.contains(e.target)) stop()
    },
    { signal },
  )
  field.addEventListener(
    'input',
    () => {
      stop()
      status.hidden = true
    },
    { signal },
  )
  return {
    update,
    stop,
    dispose() {
      stop()
      owner.abort()
    },
  }
}
