import { lstat } from 'node:fs/promises'
import { dirname, isAbsolute, join, resolve } from 'node:path'
import { openClaude } from '../../lib/conversation-claude.mjs'

const failure = 'Claude did not complete one isolated text turn.'
const valid = (text) =>
  typeof text === 'string' &&
  !!text.trim() &&
  Buffer.byteLength(text) <= 32768 &&
  !/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f\p{Cs}\p{Bidi_Control}]/u.test(text)

// An empty directory under a checkout could still carry repository context.
async function separate(cwd) {
  if (!isAbsolute(cwd)) throw Error(failure)
  for (let dir = resolve(cwd); ; dir = dirname(dir)) {
    const marker = await lstat(join(dir, '.git')).catch((error) => {
      if (error.code !== 'ENOENT') throw error
    })
    if (marker) throw Error(failure)
    if (dirname(dir) === dir) return
  }
}

// The caller reviews the text for public use. The adapter never forwards
// model, credentials, filenames or other options from the caller as flags.
export async function claudeContinuation({ cwd, binary, text, signal }, adapter) {
  let session
  try {
    if (!valid(text) || /(?:^|\s)@\S/u.test(text)) throw Error(failure)
    const bounded = AbortSignal.any([AbortSignal.timeout(120000), ...(signal ? [signal] : [])])
    bounded.throwIfAborted()
    await separate(cwd)
    let finish,
      failed = false
    const completion = new Promise((resolve) => {
      finish = resolve
    })
    const emit = (event) => {
      if (event.type === 'ready') return
      if (event.type !== 'done') failed = true
      finish(event.type === 'done' ? event.text : undefined)
    }
    session = await openClaude({ binary, cwd, textOnly: true, signal: bounded, emit }, adapter)
    await session.send(text)
    const answer = await completion
    if (failed || bounded.aborted || !valid(answer)) throw Error(failure)
    return answer
  } catch {
    throw Error(failure)
  } finally {
    await session?.close()
  }
}
