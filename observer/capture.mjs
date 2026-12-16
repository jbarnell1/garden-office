// This is a host hook. Keep it silent on every path, including bad input and I/O errors.
const at = Date.now()
const [host, project, event] = process.argv.slice(2)

// Copilot can discover repository Claude settings. Its PascalCase hooks
// also use session_id but add an ISO timestamp. Prefer a matching Claude
// marker and retain support for older Claude hosts without that variable.
function claudeInput(input) {
  if (!input || input.sessionId != null) return false
  const marker = process.env.CLAUDE_CODE_SESSION_ID
  if (marker !== undefined) return marker === input.session_id
  return !(typeof input.timestamp === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d/.test(input.timestamp))
}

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
    if (host !== 'claude' || claudeInput(input)) {
      const { recordHook } = await import('./index.mjs')
      await recordHook(project, host, input, at, { interrupt: host === 'claude' && event === '--interrupt' })
    }
  }
} catch {
  // No logs, prompt context, decisions or retries. The host owns the session.
} finally {
  clearTimeout(timer)
}
