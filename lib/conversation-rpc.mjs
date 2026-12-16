export function localRpc(child, receive, onExit, signal, { name, jsonRpc = false }) {
  const pending = new Map()
  let buffer = '',
    sequence = 0,
    ended = false,
    closed = false
  const completion = new Promise((resolve) => {
    child.once('close', () => {
      closed = true
      stop(name + ' disconnected.')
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
      reject(Error(message || name + ' closed.'))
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
  const failed = () => stop('Lost the local ' + name + ' connection.')
  function write(frame) {
    if (ended) throw Error(name + ' closed.')
    child.stdin.write(JSON.stringify(jsonRpc ? { ...frame, jsonrpc: '2.0' } : frame) + '\n')
  }
  function call(method, params, timeout = 30000) {
    return new Promise((resolve, reject) => {
      const id = ++sequence
      write({ method, params, id })
      const timer = timeout ? setTimeout(() => stop(name + ' stopped responding.'), timeout) : undefined
      pending.set(id, { resolve, reject, timer })
    })
  }
  function processLine(line) {
    const frame = JSON.parse(line)
    if (!frame || typeof frame !== 'object' || Array.isArray(frame)) return failed()
    if (jsonRpc && frame.jsonrpc !== '2.0') return failed()
    if (typeof frame.method === 'string') return receive(frame)
    const task = pending.get(frame.id)
    if (!task) return
    clearTimeout(task.timer)
    pending.delete(frame.id)
    if (frame.error || (jsonRpc ? !Object.hasOwn(frame, 'result') : !frame.result))
      task.reject(Error(name + ' declined the request. Check your sign-in and model.'))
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
