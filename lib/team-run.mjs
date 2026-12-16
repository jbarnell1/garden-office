import { token } from './conversation-state.mjs'
import { teamBudget } from './team-budget.mjs'
import { teamInstruction, teamResponse } from './team-messages.mjs'

// A task owns the address for its return. The model can ask a named worker
// for help but cannot supply a native id, a path, a permission or a budget.
export function assignment({ plan, grants }, chats, clock) {
  const id = token()
  const { goal, context, members, turns, minutes } = plan
  const budget = teamBudget(
    { workers: members.length, launches: members.length, turns, durationMs: minutes * 60000 },
    clock,
  )
  const events = []
  const queue = []
  let scheduled = false
  const state = () => budget.snapshot().state
  function log(from, to, status, text) {
    const event = {
      from: members[from]?.name ?? 'Office',
      to: members[to]?.name ?? 'Office',
      state: status,
      text: text.slice(0, 2000),
    }
    events.push(event)
    if (events.length > 150) events.shift()
    return event
  }
  function pause() {
    if (budget.pause()) log(-1, 0, 'note', 'Paused. Existing turns may finish. Time still counts.')
  }
  function stop() {
    if (budget.stop()) log(-1, 0, 'note', 'Stopped. Check the project for changes already made.')
  }
  function block(job, text) {
    if (job?.event) job.event.state = 'failed'
    log(-1, job?.to ?? 0, 'blocked', text)
    pause()
  }
  function schedule() {
    if (scheduled) return
    scheduled = true
    // Provider adapters can emit completion before send() has released
    // its lock. Always drain on a later tick, never inside the adapter.
    setImmediate(() => {
      scheduled = false
      for (const worker of workers) {
        if (state() !== 'running') break
        if (worker.busy) continue
        const i = queue.findIndex((job) => job.to === worker.index)
        if (i < 0) continue
        const [job] = queue.splice(i, 1)
        dispatch(worker, job).catch(() =>
          block(job, 'Assignment interrupted. Check the worker before continuing.'),
        )
      }
    })
  }
  function queueTask(to, from, text, parent) {
    const event = log(from, to, 'queued', text)
    queue.push({ to, from, inbox: from === -1 ? [] : [{ from, text }], event, parent })
  }
  function accept(job, output) {
    const { text, requests } = output
    if (requests.length) {
      if (budget.snapshot().remaining.turns < requests.length + 1 || queue.length + requests.length > 100)
        return block(
          job,
          'Too few turns remain for this handoff and a return. Nothing further was dispatched.',
        )
      job.waiting = new Set(requests.map((r) => r.to))
      job.inbox = []
      for (const r of requests) queueTask(r.to, job.to, r.text, job)
      return
    }
    if (!text.trim()) return block(job, 'No result came back from this worker.')
    job.event.state = 'answered'
    const parent = job.parent
    if (!parent) {
      log(job.to, -1, 'answered', text)
      return
    }
    // Never silently clip a result supplied to another agent.
    log(job.to, parent.to, 'answered', text)
    if (!parent.waiting?.delete(job.to)) return block(job, 'Unexpected return. Inspect the team.')
    parent.inbox.push({ from: job.to, text })
    if (parent.waiting.size === 0) queue.push(parent)
  }

  function makeWorker(member, index) {
    const dispatches = new Map()
    let launch,
      chat,
      current,
      opening = false,
      ended = false
    function end() {
      ended = true
      if (current) {
        if (current.job) current.job.event.state = 'failed'
        current.claim.finish()
        current = undefined
      }
      if (['running', 'paused'].includes(state()))
        block({ to: index }, 'Session ended. Remaining work is incomplete.')
    }
    const binding = {
      id,
      // Never display or forward a request footer as part of a worker's reply.
      visibleText(text) {
        const candidate = text.trimEnd()
        const line = candidate.slice(candidate.lastIndexOf('\n') + 1)
        if (!line.startsWith('{') || !line.includes('"gardenOffice"')) return text
        const nonce = line.match(/"gardenOffice"\s*:\s*"([a-f0-9]{24})"/)?.[1]
        if (!nonce || (!dispatches.has(nonce) && nonce !== current?.nonce)) return text
        return (
          candidate.slice(0, -line.length).trimEnd() +
          (dispatches.has(nonce) ? '\n\n' + dispatches.get(nonce) : '')
        )
      },
      manual() {
        if (opening || current || ended) return false
        const claim = budget.reserveTurn(token(), String(index))
        if (!claim.ok) return false
        current = { claim, manual: true }
        log(-1, index, 'delivered', 'Direct message from you')
        return true
      },
      authorized(job) {
        return current?.job === job && !current.claim.signal.aborted && state() === 'running'
      },
      interrupt() {
        if (current) current.interrupted = true
        pause()
      },
      receive(event) {
        if (!current) return
        if (event.type === 'text' && !current.manual) {
          if (current.text.length <= 65536) current.text += event.text
          return
        }
        if (!['done', 'error'].includes(event.type)) return
        const task = current
        current = undefined
        task.claim.finish()
        if (!task.manual) {
          if (task.interrupted || event.type === 'error' || task.text.length > 65536)
            return block(task.job, 'This turn did not produce a complete result. Inspect the desk.')
          try {
            const output = teamResponse(task.text, { worker: index, members, nonce: task.nonce })
            accept(task.job, output)
            if (output.requests.length)
              dispatches.set(
                task.nonce,
                'Team request · ' + output.requests.map((r) => members[r.to].name).join(', '),
              )
          } catch {
            dispatches.set(task.nonce, 'Team paused · Review the request in Team planner.')
            block(
              task.job,
              'The reply included an invalid or unauthorized team request. No handoff was sent.',
            )
          }
        }
        schedule()
      },
      end,
      closed(confirmed) {
        if (confirmed) launch?.finish()
        else launch?.fail()
      },
    }
    return {
      index,
      get busy() {
        return opening || !!current
      },
      get chat() {
        return chat
      },
      get ended() {
        return ended
      },
      async connect() {
        if (chat || ended) return !!chat && !ended
        launch = budget.reserveLaunch('open-' + index, String(index))
        if (!launch.ok) return false
        opening = true
        try {
          chat = await chats.openMember(grants[index], binding, launch.signal)
          if (!chat) {
            if (!ended) launch.finish()
            ended = true
            return false
          }
          const close = () => chats.endMember(chat)
          if (launch.signal.aborted) close()
          else launch.signal.addEventListener('abort', close, { once: true })
          return launch.ready()
        } finally {
          opening = false
        }
      },
      async send(job) {
        const nonce = token()
        const text = teamInstruction({ goal, context, members, worker: index, nonce, inbox: job.inbox })
        const claim = budget.reserveTurn(nonce, String(index))
        if (!claim.ok) return block(job, 'The approved turn budget is unavailable.')
        current = { claim, job, text: '', nonce }
        const label = job.inbox.length
          ? job.inbox.map(({ from, text }) => members[from].name + ' · ' + text).join('\n\n')
          : goal
        const senders = job.inbox.map((item) => workers[item.from].chat).filter(Boolean)
        const returning = !!job.waiting
        const result = await chats.sendMember(chat, text, job, label, claim.signal)
        if (result.status === 'ok') {
          if (job.event.state === 'queued') job.event.state = 'delivered'
          chats.receipt(
            chat,
            senders,
            returning ? 'visit' : index === members.length - 1 ? 'review' : 'brief',
          )
        }
        if (result.status !== 'ok') {
          if (current?.job === job) {
            current = undefined
            claim.finish()
          }
          block(job, 'Could not confirm delivery. This task will not retry automatically.')
        }
      },
      view() {
        return {
          ...member,
          ...(chat && { id: chat.id }),
          state: ended ? 'closed' : (chat?.state ?? (opening ? 'starting' : 'planned')),
        }
      },
    }
  }
  const workers = members.map(makeWorker)
  async function dispatch(worker, job) {
    if (worker.ended || !(await worker.connect()))
      return block(job, 'Worker unavailable. Verify the approved folder and provider.')
    if (state() === 'paused') {
      queue.unshift(job)
      return
    }
    if (state() !== 'running') return
    await worker.send(job)
  }
  function snapshot() {
    const report = budget.snapshot()
    const ended = !['running', 'paused'].includes(report.state)
    if (ended) for (const job of queue) job.event.state = 'failed'
    return {
      id,
      goal,
      context,
      members: workers.map((w) => w.view()),
      events,
      budget: report,
      finished: ended && !report.unconfirmed,
    }
  }
  queueTask(0, -1, goal)
  schedule()
  return {
    id,
    snapshot,
    pause,
    stop,
    resume() {
      if (budget.resume()) schedule()
    },
  }
}
