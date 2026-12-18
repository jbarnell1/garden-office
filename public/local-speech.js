// The hosted demo never mounts this adapter. A desktop build must explicitly
// offer its own local recognizer. Never fall back to vendor cloud dictation.
export function localRecorder(host) {
  if (host.gardenDesktop) {
    const api = host.gardenDesktop.dictation
    if (api?.local !== true || !['start', 'finish', 'cancel'].every((k) => typeof api[k] === 'function'))
      return
    return (signal) => {
      const token = host.crypto.randomUUID()
      const cancel = () =>
        Promise.resolve()
          .then(() => api.cancel(token))
          .catch(() => {})
      signal.addEventListener('abort', cancel, { once: true })
      const started = Promise.resolve(api.start(token)).then((ok) => {
        if (signal.aborted) {
          cancel()
          throw Error()
        }
        if (ok !== true) throw Error()
      })
      return { started, finish: () => api.finish(token) }
    }
  }
  if (!host.isSecureContext || !['127.0.0.1', 'localhost', '[::1]'].includes(host.location.hostname)) return
  const Recognition = host.SpeechRecognition ?? host.webkitSpeechRecognition
  if (
    !Recognition?.prototype ||
    !('processLocally' in Recognition.prototype) ||
    typeof Recognition.available !== 'function'
  )
    return
  return (signal, ended) => {
    const lang = host.navigator.language || 'en-US'
    let recog,
      final = '',
      closed = false
    let resolve
    const result = new Promise((done) => {
      resolve = done
    })
    function complete() {
      if (closed) return
      closed = true
      resolve(final)
      ended()
    }
    signal.addEventListener(
      'abort',
      () => {
        if (closed) return
        closed = true
        resolve('')
        try {
          recog?.abort()
        } catch {}
      },
      { once: true },
    )
    async function begin() {
      if (
        (await Recognition.available({ langs: [lang], processLocally: true })) !== 'available' ||
        signal.aborted
      )
        throw Error()
      recog = new Recognition()
      recog.lang = lang
      recog.processLocally = true
      if (recog.processLocally !== true) throw Error()
      recog.continuous = true
      recog.interimResults = false
      recog.onresult = (e) => {
        if (signal.aborted || closed) return
        final = Array.from(e.results)
          .filter((r) => r.isFinal)
          .map((r) => r[0].transcript.trim())
          .join(' ')
      }
      recog.onerror = () => {
        final = ''
        complete()
      }
      recog.onend = complete
      recog.start()
    }
    return {
      started: begin(),
      finish() {
        if (!closed) recog.stop()
        return result
      },
    }
  }
}

// One recording, owned by the composer that initiated it. Never overwrite
// typing during recognition or send on a provider's behalf.
export function holdToDraft({ record, read, write, notify, limit }) {
  let current
  function cancel(note = '') {
    const op = current
    if (!op) return
    current = undefined
    clearTimeout(op.timer)
    op.control.abort()
    notify('off', note)
  }
  function fail(op) {
    if (op === current)
      cancel('Dictation unavailable. Check microphone access and on-device language support.')
  }
  async function release() {
    const op = current
    if (!op || op.pending) return
    if (!op.ready) return cancel('Hold until listening starts.')
    op.pending = true
    clearTimeout(op.timer)
    op.timer = setTimeout(() => fail(op), 8000)
    notify('finishing', 'Finishing on device…')
    try {
      const result = await op.source.finish()
      if (current !== op) return
      if (read() !== op.before) return cancel()
      if (typeof result !== 'string' || !result.trim())
        return cancel('No speech captured. Try again or type.')
      const text = op.before + (/\S$/.test(op.before) ? ' ' : '') + result.trim()
      if (text.length > limit) return cancel('That draft was too long. Try a shorter recording.')
      current = undefined
      clearTimeout(op.timer)
      notify('off', '')
      write(text)
    } catch {
      fail(op)
    }
  }
  async function hold() {
    if (current) return
    const op = { control: new AbortController(), before: read() }
    current = op
    op.timer = setTimeout(() => cancel('Recording timed out.'), 60000)
    notify('starting', 'Starting local dictation…')
    try {
      op.source = record(op.control.signal, () => {
        if (op === current) release()
      })
      await op.source.started
      if (op !== current) return
      op.ready = true
      notify('listening', 'Listening · Release to draft · Esc to cancel')
    } catch {
      fail(op)
    }
  }
  return {
    hold,
    release,
    cancel,
    get busy() {
      return !!current
    },
  }
}

export function lastReply(session) {
  if (session.state !== 'idle' || session.prompts?.length) return ''
  const last = session.messages?.at(-1)
  if (last?.type !== 'text' || typeof last.text !== 'string' || last.streaming) return ''
  return last.text
    .replace(/```[\s\S]*?(```|$)/g, ' ')
    .replace(/\[([^\]]*)\]\([^)]+\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 1800)
}

export function localVoices(synth) {
  try {
    return synth?.getVoices().filter((v) => v.localService === true) ?? []
  } catch {
    return []
  }
}
export function localVoice(synth, language) {
  try {
    const voices = localVoices(synth)
    return (
      voices?.find((v) => v.lang === language) ??
      voices?.find((v) => v.lang.split('-')[0] === language.split('-')[0])
    )
  } catch {
    return undefined
  }
}
