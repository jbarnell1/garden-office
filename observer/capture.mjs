// This is a host hook. Keep it silent on every path, including bad input and I/O errors.
const at = Date.now()
const [host, project, event] = process.argv.slice(2)
const timer = setTimeout(() => process.exit(0), 1800)
try {
  const chunks = []
  let size = 0
  const cap = 1024 * 1024
  for await (const chunk of process.stdin) {
    size += chunk.length
    if (size <= cap) chunks.push(chunk)
  }
  if (size <= cap) {
    let input = JSON.parse(Buffer.concat(chunks).toString('utf8'))
    if (host === 'copilot') {
      const { copilotSignal } = await import('./copilot.mjs')
      input = copilotSignal(event, input)
    }
    const { recordHook } = await import('./index.mjs')
    await recordHook(project, host, input, at)
  }
} catch {
  // No logs, prompt context, decisions or retries. The host owns the session.
} finally {
  clearTimeout(timer)
}
