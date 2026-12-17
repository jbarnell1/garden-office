import { releaseSources, validReleaseConfig } from './release-info.js'
import { isOpaque } from './contracts-identity.js'

const fileField =
  '<label>Signed status file<input type="file" accept=".json,application/json" data-worker-file></label>'
export const pairControls = `<details data-worker-pair>
  <summary>Connect a release worker</summary>
  <p>Use a worker you started on a trusted machine. Only a signed release summary comes back. This replaces local scheduling for this watch.</p>
  ${fileField}
  <small data-worker-summary></small>
  <label>Fingerprint from the worker console<input type="text" data-worker-key maxlength="24" autocomplete="off" spellcheck="false" placeholder="24 hexadecimal characters"></label>
  <label class="rd-quiet"><input type="checkbox" data-worker-quiet>Keep updates at Iris’s desk</label>
  <button class="secondary" type="button" data-worker-connect>Verify and connect</button>
</details>`
export const remoteControls = `<div data-worker-linked hidden>
  <p data-worker-health></p>
  <details>
    <summary>Refresh from worker</summary>
    <small data-worker-id></small>
    ${fileField}
    <button class="secondary" type="button" data-worker-import>Verify and refresh</button>
    <button class="secondary" type="button" data-worker-follow hidden>Follow a synced file</button>
    <small data-worker-status role="status"></small>
  </details>
</div>`

// The browser uses these fields only for a preview. The server verifies the
// signature and pins the key and configuration before accepting any status.
export async function previewBulletin(file) {
  if (!file || file.size > 32768 || !file.size) throw Error()
  const raw = await file.text()
  const { format, body } = JSON.parse(raw)
  const config = body?.watch?.config
  if (format !== 'garden-office/iris-release/v1' || !validReleaseConfig(config)) throw Error()
  return { raw, config }
}

export function workerLink({ request, updated, available, view }) {
  let following,
    timer,
    latest,
    status = '',
    repaint
  function stop(message = '') {
    clearTimeout(timer)
    following = undefined
    status = message
    repaint?.()
  }
  function sync(watch) {
    latest = watch
    if (following && (watch?.id !== following.id || ['stopped', 'expired'].includes(watch.state))) stop()
  }
  async function poll(job) {
    if (following !== job) return
    if (!available() || latest?.id !== job.id) return stop('File follow stopped.')
    try {
      const { raw } = await previewBulletin(await job.handle.getFile())
      if (following !== job) return
      if (!available() || latest?.id !== job.id) return stop('File follow stopped.')
      const result = await request({ action: 'syncWorker', id: job.id, version: latest.version, raw })
      if (following !== job) return
      if (!['ok', 'unchanged'].includes(result.status))
        return stop('Follow stopped. Verify a current status file.')
      if (result.status === 'ok') {
        sync(result.watch)
        updated(result.watch)
        view(result.watch)
      }
      if (following !== job) return
      status = 'Following this file once a minute while this office is open.'
      repaint?.()
      timer = setTimeout(() => poll(job), 60000)
    } catch {
      if (following === job) stop('File unavailable. Select a current status file to reconnect.')
    }
  }

  function bind(root, active, submit, notice) {
    const get = (key) => root.querySelector('[data-worker-' + key + ']')
    const pair = get('pair'),
      linked = get('linked')
    const pick = (container) => container.querySelector('[data-worker-file]')
    let sample,
      generation = 0
    const key = get('key')
    const followingButton = get('follow')
    function reset() {
      generation++
      key.value = ''
      sample = undefined
      pick(pair).value = pick(linked).value = get('summary').textContent = ''
      get('quiet').checked = false
      pair.open = false
    }
    pick(pair).onchange = async () => {
      const current = ++generation
      sample = undefined
      const summary = get('summary')
      summary.textContent = ''
      try {
        const next = await previewBulletin(pick(pair).files[0])
        if (!active() || current !== generation) return
        sample = next
        const c = next.config
        summary.textContent = `Unverified · ${releaseSources[c.source]} · every ${c.interval} h · up to ${c.budget}/day · retain ${c.keep} · topics ${c.topics ? 'on' : 'off'}`
      } catch {
        if (current === generation) summary.textContent = 'Choose a Garden Office worker status file.'
      }
    }
    const ready = (el) => active() && el.getAttribute('aria-disabled') !== 'true'
    get('connect').onclick = () => {
      if (!ready(get('connect'))) return
      const fingerprint = key.value.trim().toLowerCase()
      if (!isOpaque(fingerprint) || !sample)
        return notice('Choose the status file and enter the fingerprint from the trusted worker.')
      const { source, topics, keep } = sample.config
      submit('pair', {
        fingerprint,
        source,
        topics: !!topics,
        keep,
        quietDesk: get('quiet').checked,
        raw: sample.raw,
      })
    }
    get('import').onclick = async () => {
      if (!ready(get('import'))) return
      const before = latest
      try {
        const { raw } = await previewBulletin(pick(linked).files[0])
        if (ready(get('import')) && before?.id === latest?.id && before?.version === latest?.version)
          submit('syncWorker', { raw })
      } catch {
        if (active()) notice('Choose a current signed status file.')
      }
    }
    followingButton.onclick = async () => {
      if (!ready(followingButton)) return
      if (following) return stop('File follow stopped.')
      const id = latest?.id
      try {
        const [handle] = await window.showOpenFilePicker({
          types: [{ description: 'Worker status', accept: { 'application/json': ['.json'] } }],
        })
        if (!ready(followingButton) || !id || latest?.id !== id) return
        following = { id, handle }
        repaint()
        await poll(following)
      } catch (e) {
        if (active() && e.name !== 'AbortError') notice('Use a signed status file to refresh manually.')
      }
    }
    repaint = () => {
      if (!active()) return
      followingButton.textContent = following ? 'Stop following file' : 'Follow a synced file'
      followingButton.hidden = typeof window.showOpenFilePicker !== 'function'
      get('status').textContent = status
    }
    return (watch, editing, when) => {
      if (watch?.id !== latest?.id) reset()
      sync(watch)
      pair.hidden = !!watch || editing
      const r = watch?.remote
      linked.hidden = !r
      if (!r) return
      get('health').textContent = 'Last signed update · ' + when(r.at) + ' · Expires ' + when(r.expires)
      get('id').textContent =
        'Worker ' +
        r.fingerprint +
        ' · Update ' +
        r.sequence +
        '. Use your approved file transfer. Only share the status file.'
      linked.querySelector('details').hidden = ['expired', 'stopped'].includes(watch.state)
      repaint()
    }
  }
  return { bind, sync }
}
