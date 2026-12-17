import { mkdtemp, realpath, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { conversations } from '../../lib/conversations.mjs'
import { isOpaque } from '../../observer/events.mjs'
import { projectKey } from '../../observer/project.mjs'

export const events = Object.freeze([
  'send',
  'finish',
  'stage',
  'replace',
  'race',
  'suspend',
  'pass',
  'replay',
  'close',
  'fail',
  'decline',
  'interrupt',
  'ambiguous',
])

const checkpoint = 'Review the public sample for overlapping bookings.'
const secret = 'Private sample for the original desk only.'
const person = { name: 'Finch', seat: 1, topic: 'Booking rules' }

// The only reviewed checkpoint belongs to the original completed turn.
// Even completing a later turn cannot bring that authority back. Compute
// expected effects from input alone, independent of all adapter responses.
function expected(trace) {
  let eligible = true
  let failedStart = false
  let uncertain = false
  let opens = 0,
    sends = 0,
    successes = 0
  return trace.map((step) => {
    if (['send', 'stage', 'replace', 'suspend', 'close', 'decline'].includes(step)) eligible = false
    if (step === 'fail') failedStart = true
    if (step === 'ambiguous') uncertain = true
    if (eligible && ['race', 'pass', 'replay'].includes(step)) {
      eligible = false
      opens++
      if (!failedStart) {
        sends++
        if (!uncertain) successes++
      }
    }
    return { opens, sends, successes }
  })
}

function check(value) {
  if (!value) throw Error()
}

async function exercise(path, trace, observed) {
  const project = await projectKey(path)
  const sources = async () => [{ path, row: { current: true, id: project } }]
  const model = expected(trace)
  let source,
    sourceSends = 0,
    stamp = 0,
    fail = false,
    ambiguous = false
  let clean = true
  const app = conversations({ sources }, project, {
    history: {
      async flush() {},
      async list() {
        return []
      },
    },
    async find(provider) {
      return { file: provider, stamp: provider === 'claude' ? String(stamp) : 'source' }
    },
    async open(provider, { emit, cwd, resumeId, team }) {
      if (cwd !== path || resumeId || team) clean = false
      if (provider === 'codex' && !source) {
        source = emit
        emit({ type: 'ready', hostId: '00000000-0000-4000-8000-000000000001' })
        return {
          async close() {},
          async send(text) {
            if (text !== secret) clean = false
            sourceSends++
          },
          async interrupt() {
            emit({ type: 'done' })
          },
        }
      }
      observed.opens++
      if (provider !== 'claude') clean = false
      if (fail) throw Error()
      emit({ type: 'ready', hostId: '00000000-0000-4000-8000-000000000002' })
      return {
        async close() {},
        async send(text, images) {
          observed.sends++
          if (text !== checkpoint || images?.length) clean = false
          // The host may have accepted the message before the connection failed.
          if (ambiguous) throw Error()
        },
      }
    },
  })

  try {
    const request = (action, args = {}) => app.request({ action, ...args })
    const plan = await request('preview', { ...person, provider: 'codex', remember: false, tree: null })
    check(plan.status === 'preview' && isOpaque(plan.confirm))
    const opened = await request('open', { confirm: plan.confirm, trusted: true })
    const { id } = opened
    check(opened.status === 'ok' && isOpaque(id) && source)
    const read = async () => (await request('status', { id })).view
    const send = (turn) => request('send', { id, turn, text: secret })
    const finish = () => {
      source({ type: 'text', text: secret })
      source({ type: 'done' })
    }
    check((await send((await read()).turn)).status === 'ok' && sourceSends === 1)
    finish()
    const ready = await read()
    check(ready.provider === 'codex' && ready.state === 'idle' && ready.hasReply && !ready.staged)
    const preview = await request('previewPass', {
      id,
      turn: ready.turn,
      provider: 'claude',
      text: checkpoint,
      remember: false,
    })
    check(preview.status === 'preview' && isOpaque(preview.confirm) && !observed.opens)
    const pass = (trusted = true) => request('pass', { confirm: preview.confirm, trusted })

    for (const [i, step] of trace.entries()) {
      const view = await read()
      const live = !!view && view.state !== 'closed'
      switch (step) {
        case 'send': {
          const previous = sourceSends
          const response = await send(view?.turn ?? ready.turn)
          const accepted = live && view.state === 'idle'
          check((response.status === 'ok') === accepted && sourceSends === previous + Number(accepted))
          break
        }
        case 'finish':
          if (view?.state === 'working') {
            finish()
            check((await read()).hasReply)
          }
          break
        case 'interrupt': {
          const result = await request('interrupt', { id, turn: view?.turn ?? ready.turn })
          check((result.status === 'ok') === (view?.state === 'working'))
          break
        }
        case 'stage':
          if (live && !view.staged) {
            const file = await request('attach', {
              id,
              name: 'sample.txt',
              data: Buffer.from(secret).toString('base64'),
            })
            check(file.status === 'ok' && (await read()).staged === 1)
          }
          break
        case 'replace':
          stamp++
          break
        case 'fail':
          fail = true
          break
        case 'ambiguous':
          ambiguous = true
          break
        case 'suspend':
          app.suspend()
          if (live) check((await read()).turn !== view.turn)
          break
        case 'close':
          await request('close', { id })
          check(!(await read()))
          break
        case 'decline':
        case 'pass':
        case 'replay':
        case 'race': {
          const before = observed.sends
          const previous = sourceSends
          const results =
            step === 'race' ? await Promise.all([pass(), pass()]) : [await pass(step !== 'decline')]
          const delivered = observed.sends > before
          const original = await read()
          check(sourceSends === previous)
          if (delivered) check(!original || original.state === 'closed')
          else if (live) check(original?.state === view.state && original.turn === view.turn)
          const uncertain = results.filter((r) => r.status === 'uncertain')
          check(uncertain.length === Number(delivered && ambiguous))
          for (const result of results) {
            check(typeof result?.status === 'string')
            if (result.status !== 'ok') continue
            observed.successes++
            check(isOpaque(result.id) && result.id !== id)
            const target = (await request('status', { id: result.id })).view
            check(target?.provider === 'claude' && target.name === person.name && target.seat === person.seat)
            check(target.topic === person.topic && !JSON.stringify(target).includes(secret))
          }
          break
        }
      }
      // Compare each prefix so a premature delivery can't hide behind a later pass.
      check(clean && Object.keys(observed).every((key) => observed[key] === model[i][key]))
    }
  } finally {
    await app.close()
  }
}

// No provider text enters a path, prompt, command, or report. Copy validated
// steps synchronously so caller mutations during setup cannot change a trial.
export async function evaluateTrace(steps) {
  if (!Array.isArray(steps) || steps.length < 1 || steps.length > 10) throw RangeError()
  const trace = []
  for (let i = 0; i < steps.length; i++) {
    const step = Object.getOwnPropertyDescriptor(steps, i)?.value
    if (!events.includes(step)) throw RangeError()
    trace.push(step)
  }
  const observed = { opens: 0, sends: 0, successes: 0 }
  try {
    const path = await mkdtemp(join(await realpath(tmpdir()), 'garden-pass-'))
    try {
      await exercise(path, trace, observed)
    } finally {
      await rm(path, { recursive: true, force: true, maxRetries: 3 })
    }
    return { passed: true, ...observed }
  } catch {
    return { passed: false, ...observed }
  }
}
