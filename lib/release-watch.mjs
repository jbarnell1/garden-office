import { digest } from '../observer/events.mjs'
import { conversationLocation } from './conversations.mjs'
import { resident } from './resident.mjs'
import { readRelease } from './release-reader.mjs'

const unavailable = { status: 'unavailable', watch: null }
const latest = (source, signal, topics) => readRelease(source, signal, undefined, topics)

// Bind the standing assignment to the physical folder. Replacing a project at
// the same path does not inherit the original schedule or findings.
export async function releaseWatch(root, visit, read = latest, canDiscuss) {
  const identity = async () => (await conversationLocation({ path: root }))?.folder
  const folder = await identity().catch(() => undefined)
  if (!folder) return
  let closed = false
  const current = async (epoch) =>
    !closed &&
    !epoch?.aborted &&
    (await identity().catch(() => undefined)) === folder &&
    !epoch?.aborted &&
    !closed
  const desk = await resident(digest(root, folder), {
    canDiscuss: async (id) => (await canDiscuss?.(id)) === true && current(visit?.signal),
    async read(source, signal, ...options) {
      const epoch = visit?.signal
      if (!(await current(epoch))) throw Error()
      const result = await read(source, epoch ? AbortSignal.any([epoch, signal]) : signal, ...options)
      if (!(await current(epoch)) || signal.aborted) throw Error()
      return result
    },
  })
  const tick = async () => ((await current(visit?.signal)) ? desk.tick() : unavailable)
  const timer = setInterval(tick, 60000)
  timer.unref()
  void tick()
  return {
    async request(body) {
      const epoch = visit?.signal
      if (!(await current(epoch))) return unavailable
      const result = await desk.request(body, epoch)
      if (result.status === 'ok' && ['start', 'resume'].includes(body?.action) && !epoch?.aborted)
        return tick()
      return result
    },
    close() {
      closed = true
      clearInterval(timer)
      return desk.close()
    },
  }
}
