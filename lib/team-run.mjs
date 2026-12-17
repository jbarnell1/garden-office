import { token } from './conversation-state.mjs'
import { teamBudget } from './team-budget.mjs'
import { teamInstruction, teamResponse } from './team-messages.mjs'
import { teamLimits } from '../public/contracts-team.js'

// A task owns the address for its return. The model can ask a named worker
// for help but cannot supply a native id, a path, a permission or a budget.
export function assignment({ plan, grants }, chats, clock, journal) {
  const id = token()
  const { goal, context, members, turns, minutes } = plan
  const budget = teamBudget(
    { workers: members.length, launches: members.length, turns, durationMs: minutes * 60000 },
    clock,
  )
  const events = []
  const queue = []
  // Record routing facts only, never a verdict inferred from the reply.
  const reviewer = members.length > 1 ? members.length - 1 : undefined
  const contributors = new Set()
  const returned = new Set()
  const dependencies = new Set()
  // Follow unresolved jobs, never message text or the historical event log.
  // One worker can be waiting on several branches of a routed assignment.
  function waitingFor(index) {
    if (!dependencies.size || !['running', 'paused'].includes(state())) return
    const targets = new Set()
    for (const job of dependencies) if (job.to === index) for (const to of job.waiting) targets.add(to)
    if (targets.size) return members.filter((_, i) => targets.has(i)).map((member) => member.name)
  }
  function abandon(job) {
    const previous = dependencies.size
    for (let task = job; task; task = task.parent) dependencies.delete(task)
    // An interrupt or failed launch can change an idle parent's display
    // without producing another provider event on that conversation.
    if (dependencies.size !== previous) chats.memberChanged?.()
  }
  let leadReplied = false,
    review = 'none',
    incomplete = false
  const record = () => journal?.record({ leadReplied, review, incomplete, returned })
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
    abandon(job)
    incomplete = true
    if (job?.to === reviewer && review === 'requested') review = 'incomplete'
    if (job?.receipt?.state === 'queued') job.receipt.state = 'failed'
    if (job?.event) job.event.state = 'failed'
    log(-1, job?.to ?? 0, 'blocked', text)
    record()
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
    // A desk can outlive the short event log. Retain no message text in its receipt.
    const receipt = { to: event.to, state: 'queued' }
    const parallel = parent?.waiting.size > 1
    queue.push({ to, from, inbox: from === -1 ? [] : [{ from, text }], event, parent, receipt, parallel })
    return receipt
  }
  function accept(job, output) {
    const { text, requests } = output
    if (requests.length) {
      if (
        budget.snapshot().remaining.turns < requests.length + 1 ||
        queue.length + requests.length > teamLimits.turns
      )
        return block(
          job,
          'Too few turns remain for this handoff and a return. Nothing further was dispatched.',
        )
      job.waiting = new Set(requests.map((r) => r.to))
      dependencies.add(job)
      job.inbox = []
      if (job.waiting.has(reviewer)) review = 'requested'
      else if (job.to === 0 && ['returned', 'parallel'].includes(review)) review = 'earlier'
      record()
      return requests.map((r) => queueTask(r.to, job.to, r.text, job))
    }
    if (!text.trim()) return block(job, 'No result came back from this worker.')
    job.event.state = 'answered'
    const parent = job.parent
    if (!parent) {
      leadReplied = true
      returned.add(0)
      log(job.to, -1, 'answered', text)
      record()
      return
    }
    // Never silently clip a result supplied to another agent.
    if (!parent.waiting?.delete(job.to)) return block(job, 'Unexpected return. Inspect the team.')
    returned.add(job.to)
    if (job.to === reviewer) review = job.parallel ? 'parallel' : 'returned'
    else contributors.add(job.to)
    record()
    log(job.to, parent.to, 'answered', text)
    parent.inbox.push({ from: job.to, text })
    if (parent.waiting.size === 0) {
      dependencies.delete(parent)
      queue.push(parent)
    }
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
      for (const job of dependencies) if (job.to === index || job.waiting.has(index)) abandon(job)
      if (current) {
        if (current.job) current.job.event.state = 'failed'
        current.claim.finish()
        current = undefined
      }
      if (!['running', 'paused'].includes(state())) return
      if (!leadReplied) return block({ to: index }, 'Session ended. Remaining work is incomplete.')
      // Closing a desk after the final routed reply cannot undo that delivery.
      log(index, -1, 'note', 'Session ended after the lead replied.')
      pause()
    }
    const binding = {
      id,
      waitingFor: () => waitingFor(index),
      // Never display or forward a request footer as part of a worker's reply.
      visibleText(text) {
        if (!text.includes('"gardenOffice"')) return text
        const lines = text.trimEnd().split('\n')
        const known = (line) => {
          if (!line.trimStart().startsWith('{')) return
          const key = line.match(/"gardenOffice"\s*:\s*"([a-f0-9]{24})"/)?.[1]
          if (key && (dispatches.has(key) || key === current?.nonce)) return key
        }
        // Progress can include an abandoned footer before the actual answer.
        // Only the last line can stand for a delivery.
        const nonce = known(lines.at(-1))
        const prose = lines
          .filter((line) => !known(line))
          .join('\n')
          .trimEnd()
        if (!nonce) return prose
        const batch = dispatches.get(nonce)
        if (!batch) return prose
        if (typeof batch === 'string') return prose + '\n\n' + batch
        if (batch.some((r) => r.state === 'failed'))
          return prose + '\n\nTeam delivery incomplete. Check Team planner.'
        const label = batch.some((r) => r.state === 'queued') ? 'Queued' : 'Team request'
        return prose + '\n\n' + label + ' · ' + batch.map((r) => r.to).join(', ')
      },
      manual() {
        if (opening || current || ended) return false
        const claim = budget.reserveDirect(String(index))
        if (!claim.ok) return false
        current = { claim, manual: true }
        log(-1, index, 'delivered', 'Direct message from you')
        return true
      },
      authorized(job) {
        return current?.job === job && !current.claim.signal.aborted && state() === 'running'
      },
      interrupt() {
        if (current) {
          abandon(current.job)
          current.interrupted = true
        }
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
        // Finishing rechecks the deadline and may synchronously end the team.
        if (!task.claim.finish() || task.claim.signal.aborted) {
          if (task.job) task.job.event.state = 'failed'
          return
        }
        if (!task.manual) {
          // Streamed text can include progress updates. Prefer the provider's
          // actual final response even if empty, and never route a partial turn.
          const final = Object.hasOwn(event, 'teamText') ? event.teamText : task.text
          dispatches.set(task.nonce, '')
          if (event.type === 'error' && event.reason === 'copilotPolicy')
            return block(
              task.job,
              'GitHub blocked Copilot access. Check the account policy before starting another team.',
            )
          if (task.interrupted || event.type === 'error' || typeof final !== 'string' || !final.trim())
            return block(task.job, 'This turn did not produce a complete result. Inspect the desk.')
          if (final.length > 65536)
            return block(
              task.job,
              'The reply exceeded the team size limit. Read it at the desk. Nothing was forwarded.',
            )
          try {
            const output = teamResponse(final, { worker: index, members, nonce: task.nonce })
            const batch = accept(task.job, output)
            if (output.requests.length)
              dispatches.set(task.nonce, batch ?? 'Handoff blocked. Check Team planner.')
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
        let text
        try {
          text = teamInstruction({ goal, context, members, worker: index, nonce, inbox: job.inbox })
        } catch (error) {
          if (job.waiting && error instanceof RangeError)
            return block(
              job,
              'The replies did not fit in the return message. Read them at the desks. No partial return was sent.',
            )
          throw error
        }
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
          if (job.receipt.state === 'queued') job.receipt.state = 'delivered'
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
        const pending = waitingFor(index)
        return {
          ...member,
          ...(grants[index].workspace && { workspaceLabel: grants[index].workspace }),
          ...(pending && { waitingFor: pending }),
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
    const result = {
      id,
      ...(journal?.failed && { recoveryUnavailable: true }),
      goal,
      context,
      members: workers.map((w) => w.view()),
      evidence: {
        leadReplied,
        contributors: contributors.size,
        review: ended && review === 'requested' ? 'incomplete' : review,
        incomplete: incomplete || (ended && !leadReplied),
      },
      events,
      budget: report,
      finished: ended && !report.unconfirmed,
    }
    // Local practice can count actual returns. This is not renderer state.
    return Object.defineProperty(result, 'returned', { value: [...returned] })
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
