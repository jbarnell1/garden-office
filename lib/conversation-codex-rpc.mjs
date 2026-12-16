// One local JSONL connection per desk. Never send protocol frames, history,
// stderr, provider errors or arbitrary fields back to the browser.
export async function initialize(rpc) {
  const result = await rpc.call('initialize', {
    clientInfo: { name: 'garden_office', title: 'Garden Office', version: '0.1.0' },
    capabilities: {
      // Include additional command permissions and the exact allowed decisions.
      experimentalApi: true,
      requiredHumanApproval: true,
      optOutNotificationMethods: [
        'item/reasoning/summaryTextDelta',
        'item/reasoning/summaryPartAdded',
        'item/reasoning/textDelta',
        'item/commandExecution/outputDelta',
        'item/fileChange/outputDelta',
        'turn/diff/updated',
      ],
    },
  })
  rpc.write({ method: 'initialized', params: {} })
  return result
}

export function codexRpc(child, receive, onExit, signal) {
  const pending = new Map()
  let buffer = '',
    sequence = 0,
    ended = false,
    closed = false
  const completion = new Promise((resolve) => {
    child.once('close', () => {
      closed = true
      stop('Codex disconnected.')
      resolve()
    })
  })
  const abort = () => stop()
  function stop(message) {
    if (ended) return completion
    ended = true
    signal?.removeEventListener('abort', abort)
    for (const { reject, timer } of pending.values()) {
      clearTimeout(timer)
      reject(Error(message || 'Codex closed.'))
    }
    pending.clear()
    buffer = ''
    if (!closed) {
      // EOF permits normal app-server cleanup, with a bounded fallback if stuck.
      child.stdin.end()
      const timer = setTimeout(() => child.kill('SIGKILL'), 1500)
      timer.unref()
      completion.then(() => clearTimeout(timer))
    }
    onExit(message)
    return completion
  }
  const failed = () => stop('Lost the local Codex connection.')
  function write(frame) {
    if (ended) throw Error('Codex closed.')
    child.stdin.write(JSON.stringify(frame) + '\n')
  }
  function call(method, params) {
    return new Promise((resolve, reject) => {
      const id = ++sequence
      write({ method, params, id })
      const timer = setTimeout(() => stop('Codex stopped responding.'), 30000)
      pending.set(id, { resolve, reject, timer })
    })
  }
  function processLine(line) {
    const frame = JSON.parse(line)
    if (!frame || typeof frame !== 'object' || Array.isArray(frame)) return failed()
    if (typeof frame.method === 'string') return receive(frame)
    const task = pending.get(frame.id)
    if (!task) return
    clearTimeout(task.timer)
    pending.delete(frame.id)
    if (frame.error || !frame.result)
      task.reject(Error('Codex declined the request. Check your sign-in and model.'))
    else task.resolve(frame.result)
  }
  child.once('error', failed)
  child.stdin.on('error', failed)
  child.stdout.on('error', failed)
  child.stdout.once('end', failed)
  child.stdout.setEncoding('utf8')
  child.stdout.on('data', (chunk) => {
    if (ended) return
    buffer += chunk
    // A user-message echo can include four 4 MiB encoded images.
    if (buffer.length > 20 * 1024 * 1024) return failed()
    let end
    while (!ended && (end = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, end)
      buffer = buffer.slice(end + 1)
      try {
        if (line.trim()) processLine(line)
      } catch {
        return failed()
      }
    }
  })
  signal?.addEventListener('abort', abort, { once: true })
  if (signal?.aborted) abort()
  return {
    call,
    write,
    stop,
    get ended() {
      return ended
    },
  }
}
