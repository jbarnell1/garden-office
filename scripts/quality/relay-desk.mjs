import { randomUUID } from 'node:crypto'
import { projectKey } from '../../observer/project.mjs'
import { conversations } from '../../lib/conversations.mjs'
import { claudeContinuation } from './claude-continuation.mjs'

// Import a prepared checkpoint from the external Codex host. The source is a
// fixture, never a second live inference or a handle to the desktop session.
export async function relayDesk({ cwd, binary, text, signal }, answer = claudeContinuation) {
  const project = await projectKey(cwd)
  const sources = async () => [{ path: cwd, row: { current: true, id: project } }]
  let submitted = false,
    result
  const app = conversations({ sources }, project, {
    history: { async flush() {} },
    async find(provider) {
      return { file: provider === 'claude' ? binary : 'checkpoint', stamp: provider }
    },
    async open(provider, options) {
      const { emit } = options
      emit({ type: 'ready', hostId: randomUUID() })
      return {
        async close() {},
        async send(message) {
          if (provider === 'codex') {
            emit({ type: 'text', text: 'Reviewed checkpoint ready.' })
          } else {
            if (provider !== 'claude' || message !== text || options.cwd !== cwd || submitted) throw Error()
            submitted = true
            result = await answer({ cwd, binary, text: message, signal })
            emit({ type: 'text', text: result })
          }
          emit({ type: 'done' })
        },
      }
    },
  })
  async function request(action, body) {
    signal.throwIfAborted()
    const response = await app.request({ action, ...body }, signal)
    if (!['ok', 'preview'].includes(response.status)) throw Error('Desk did not confirm ' + action)
    return response
  }
  try {
    const preview = await request('preview', {
      provider: 'codex',
      name: 'Iris',
      seat: 1,
      tree: null,
      remember: false,
    })
    const { id } = await request('open', { confirm: preview.confirm, trusted: true })
    const read = async (id) => (await request('status', { id })).view
    await request('send', { id, turn: (await read(id)).turn, text: 'Prepare the isolated trial.' })
    const pass = await request('previewPass', {
      id,
      turn: (await read(id)).turn,
      provider: 'claude',
      text,
      remember: false,
    })
    if (pass.folder !== cwd || pass.binary !== binary) throw Error()
    const moved = await request('pass', { confirm: pass.confirm, trusted: true })
    const target = await read(moved.id)
    if (
      target.name !== 'Iris' ||
      target.seat !== 1 ||
      target.previousProvider !== 'codex' ||
      target.provider !== 'claude' ||
      !target.hasReply ||
      moved.id === id
    )
      throw Error()
    return result
  } finally {
    await app.close()
  }
}
