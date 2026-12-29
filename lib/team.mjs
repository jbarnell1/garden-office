import { createHash } from 'node:crypto'
import { isOpaque } from '../observer/events.mjs'
import { token } from './conversation-state.mjs'
import { conversationLimits } from '../public/contracts-conversation.js'
import { teamProblem } from '../public/contracts-team.js'
import { teamInstruction } from './team-messages.mjs'
import { experimentBrief, experimentProblem } from '../public/contracts-experiment.js'
import { teamExperiment } from './team-experiment.mjs'
import { assignment } from './team-run.mjs'
import { teamRecovery } from './team-recovery.mjs'

const actions = {
  preview: ['goal', 'context', 'members', 'turns', 'minutes', 'briefHash', 'experiment'],
  start: ['confirm', 'trusted', 'goal', 'context'],
  status: [],
  pause: ['id'],
  resume: ['id'],
  stop: ['id'],
  dismiss: ['id'],
  inspect: ['id'],
  measure: ['id', 'check', 'result'],
  forget: ['version'],
}
const changed = { status: 'changed' }
const busy = { status: 'busy' }
const exact = (object, keys) =>
  object &&
  typeof object === 'object' &&
  !Array.isArray(object) &&
  Object.keys(object).every((k) => keys.includes(k))

export function teamPlan({ goal, context = '', members, turns, minutes }) {
  if (teamProblem({ goal, context, members, turns, minutes })) throw RangeError()
  const people = members.map((item) => {
    if (
      !exact(item, [
        'name',
        'role',
        'tree',
        'provider',
        'seat',
        'autoTree',
        'autoHead',
        'autoBranch',
        'workspace',
      ])
    )
      throw RangeError()
    const { name, role, tree, provider, seat, autoTree, autoHead, autoBranch, workspace } = item
    if (Object.hasOwn(item, 'workspace') && (workspace !== true || !tree || autoTree)) throw RangeError()
    if (
      ['autoTree', 'autoHead', 'autoBranch'].some((k) => Object.hasOwn(item, k)) &&
      (autoTree !== true ||
        !tree ||
        members.filter((m) => m?.tree === tree).length !== 1 ||
        typeof autoHead !== 'string' ||
        !/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(autoHead) ||
        typeof autoBranch !== 'string' ||
        !/^[A-Za-z0-9_][A-Za-z0-9_.\/-]{0,159}$/.test(autoBranch))
    )
      throw RangeError()
    if (tree !== null && !isOpaque(tree)) throw RangeError()
    return {
      name,
      role,
      tree,
      provider,
      seat,
      ...(workspace && { workspace }),
      ...(autoTree && { autoTree, autoHead, autoBranch }),
    }
  })
  teamInstruction({ goal, context, members: people, nonce: token(), worker: 0, inbox: [] })
  return { goal, context, members: people, turns, minutes }
}

// One private project, one reviewed assignment at a time. Drafts and
// executable identities are never persisted or accepted from the client.
export function teams(chats, clock, storage, checkout) {
  const history = storage && teamRecovery(storage)
  let draft,
    active,
    trial,
    journal,
    starting,
    reserved,
    closed = false,
    generation = 0
  const summary = () => {
    const team = active?.snapshot()
    if (team && trial) team.experiment = trial.view(team)
    return { status: 'ok', ...(team && { team }) }
  }
  const invalidate = () => {
    generation++
    draft = undefined
  }
  async function preview(body, signal) {
    if (active || starting) return busy
    invalidate()
    const ticket = generation
    // A quick review needs verified applications and locations before
    // the user has agreed to share the brief with the local service.
    const { briefHash } = body
    if (
      'briefHash' in body &&
      (typeof briefHash !== 'string' ||
        !/^[a-f0-9]{64}$/.test(briefHash) ||
        'goal' in body ||
        'context' in body)
    )
      throw RangeError()
    const { experiment, ...rest } = body
    let plan = teamPlan(briefHash ? { ...rest, goal: 'Awaiting approval' } : rest)
    let terms
    if (experiment !== undefined) {
      if (!checkout || briefHash || experimentProblem(experiment, plan.members)) throw RangeError()
      if (chats.count(experiment.tree)) return { status: 'trialUnready' }
      const ready = await checkout.prepare(experiment.tree)
      if (signal.aborted || generation !== ticket) return changed
      if (!ready) return { status: 'trialUnready' }
      terms = { terms: { ...experiment }, ...ready }
      // Agents receive the same agreement the person approves.
      const agreed = experimentBrief(experiment, ready)
      plan = teamPlan({ ...rest, context: [plan.context, agreed].filter(Boolean).join('\n\n') })
    }
    if (chats.count() + plan.members.length > conversationLimits.active) return busy
    const grants = [],
      locations = []
    for (const person of plan.members) {
      const result = await chats.prepareMember(person, signal)
      if (signal.aborted || generation !== ticket) return changed
      if (!result.grant) return result
      grants.push(result.grant)
      locations.push(result.location)
    }
    const previous = history && (await history.read().catch(() => null))
    if (previous === null || signal.aborted || generation !== ticket) return changed
    draft = {
      briefHash,
      confirm: token(),
      expires: Date.now() + 120000,
      plan,
      grants,
      experiment: terms,
      version: previous?.version,
    }
    return {
      status: 'ok',
      confirm: draft.confirm,
      locations,
      ...(terms && { experiment: { baseline: terms.baseline, branch: terms.branch }, context: plan.context }),
    }
  }
  async function request(body, signal = new AbortController().signal) {
    if (
      !body ||
      typeof body.action !== 'string' ||
      !Object.hasOwn(actions, body.action) ||
      !exact(body, ['action', ...actions[body.action]])
    )
      throw RangeError()
    if (signal.aborted || closed) return changed
    const { action } = body
    if (action === 'preview') return preview(body, signal)
    if (action === 'status') {
      if (active || !history) return summary()
      if (starting) return busy
      const prior = await history.read().catch(() => null)
      if (active || starting || closed || signal.aborted) return changed
      if (!prior) return { status: 'ok', recoveryUnavailable: true }
      return { status: 'ok', ...(prior.recovery && { recovery: prior.recovery }) }
    }
    if (action === 'forget') {
      if (!history || !isOpaque(body.version) || active || starting) return changed
      invalidate()
      return history.forget(body.version).then(
        () => ({ status: 'ok' }),
        () => changed,
      )
    }
    if (action === 'start') {
      if (active || starting) return busy
      const approved = draft
      invalidate()
      if (
        !approved ||
        approved.expires < Date.now() ||
        approved.confirm !== body.confirm ||
        body.trusted !== true
      )
        return { status: 'expired' }
      if (approved.briefHash) {
        const { goal, context } = body
        if (
          typeof goal !== 'string' ||
          typeof context !== 'string' ||
          createHash('sha256')
            .update(JSON.stringify([goal, context]))
            .digest('hex') !== approved.briefHash
        )
          return changed
        approved.plan = teamPlan({ ...approved.plan, goal, context })
      } else if ('goal' in body || 'context' in body) throw RangeError()
      if (chats.count() + approved.plan.members.length > conversationLimits.active) return busy
      if (approved.grants.some((g) => g.autoTree || g.workspace)) {
        const ticket = generation
        reserved = approved.grants
        try {
          starting = chats.checkFolders(approved.grants)
          if (!(await starting)) return { status: 'folderChanged' }
        } finally {
          starting = reserved = undefined
        }
        if (generation !== ticket || active || signal.aborted || approved.expires < Date.now()) return changed
        if (chats.count() + approved.plan.members.length > conversationLimits.active) return busy
      }
      if (approved.experiment) {
        const ticket = generation
        const { terms, baseline, branch } = approved.experiment
        if (chats.count(terms.tree)) return { status: 'trialUnready' }
        reserved = approved.grants
        starting = checkout.prepare(terms.tree).catch(() => undefined)
        const now = await starting
        starting = reserved = undefined
        if (generation !== ticket || active || signal.aborted || approved.expires < Date.now()) return changed
        if (now?.baseline !== baseline || now.branch !== branch) return { status: 'trialUnready' }
      }
      // Establish an uncertain checkpoint before any provider action.
      // Approval and destination grants remain private to this process.
      if (history) {
        const ticket = generation
        reserved = approved.grants
        starting = history.begin(approved.plan, approved.version, !!approved.experiment).catch(() => null)
        journal = await starting
        starting = reserved = undefined
        if (!journal || ticket !== generation || signal.aborted || approved.expires < Date.now())
          return changed
        if (chats.count() + approved.plan.members.length > conversationLimits.active) return busy
      }
      trial = approved.experiment && teamExperiment(approved.experiment, checkout, journal)
      active = assignment(approved, chats, clock, trial?.journal ?? journal)
      return summary()
    }
    if (!active || body.id !== active.id) return changed
    if (action === 'inspect' || action === 'measure') {
      if (!trial) return changed
      const current = active
      await (action === 'inspect'
        ? trial.inspect(current.snapshot())
        : trial.measure(current.snapshot(), body.check, body.result))
      return active === current && !closed ? summary() : changed
    }
    if (action === 'dismiss') {
      if (!active.snapshot().finished) return busy
      if (journal) {
        const current = active
        try {
          await journal.clear()
        } catch {
          return changed
        }
        if (active !== current) return changed
        journal = undefined
      }
      active = trial = undefined
    } else active[action]()
    return summary()
  }
  return {
    request,
    pendingIn(tree) {
      if (reserved?.some((g) => g.workspace && g.tree === tree)) return 1
      const team = active?.snapshot()
      if (!team || team.finished) return 0
      return team.members.filter((m) => m.tree === tree && !m.id && m.state !== 'closed').length
    },
    running() {
      const team = active?.snapshot()
      return !!reserved?.length || (!!team && !team.finished)
    },
    suspend() {
      invalidate()
      active?.pause()
    },
    close() {
      closed = true
      invalidate()
      active?.stop()
      active = trial = undefined
      return starting ?? journal?.finish()
    },
  }
}
