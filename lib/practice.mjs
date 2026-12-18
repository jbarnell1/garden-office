import { digest, isOpaque } from '../observer/events.mjs'
import { validProvider } from '../public/contracts-conversation.js'
import { practiceRole, practiceSuggestion, validPracticeReason } from '../public/contracts-practice.js'
import { readSpecialistCard } from '../public/contracts-specialist.js'
import {
  briefProblem,
  teamLimits,
  validRole,
  validTeamName,
  validTeamSize,
} from '../public/contracts-team.js'
import { token } from './conversation-state.mjs'
import { conversationLocation } from './conversations.mjs'
import { limits, practiceStore, preferences, profileId, ratings } from './practice-store.mjs'
import { residentFields as only, residentTime } from './resident-store.mjs'

const changed = { status: 'changed' }
const full = { status: 'full' }
const counts = () => ({ useful: 0, rework: 0, duplicate: 0 })
const weekLength = 7 * 86400000
const score = () => ({ total: 0, useful: 0 })

function valid(body) {
  if (body?.action === 'status') return only(body, ['action'])
  if (!isOpaque(body?.version)) return false
  const fields = ['action', 'version']
  if (body.action === 'clear') return only(body, fields)
  if (body.action === 'bring') return only(body, [...fields, 'card']) && !!readSpecialistCard(body.card)
  if (body.action === 'set')
    return (
      only(body, [...fields, 'id', 'preference']) &&
      isOpaque(body.id) &&
      preferences.includes(body.preference)
    )
  return (
    body.action === 'rate' &&
    only(body, [...fields, 'team', 'member', 'rating', 'rememberName', 'reason']) &&
    validPracticeReason(body.rating, body.reason) &&
    isOpaque(body.team) &&
    Number.isInteger(body.member) &&
    body.member >= 0 &&
    body.member < teamLimits.members &&
    ratings.includes(body.rating) &&
    typeof body.rememberName === 'boolean'
  )
}

// The private router records actual returns. Roster membership, launches,
// activity and a sender's prose are not evidence of a contribution.
function contributions(state, team) {
  if (
    !isOpaque(team?.id) ||
    !Array.isArray(team.members) ||
    !validTeamSize(team.members.length) ||
    !Array.isArray(team.returned)
  )
    return []
  return team.members.flatMap((person, member) => {
    if (
      !team.returned.includes(member) ||
      !validTeamName(person?.name) ||
      !validProvider(person.provider) ||
      !validRole(person.role)
    )
      return []
    const { name, provider } = person
    const role = practiceRole(person, member, team.members.length)
    const id = profileId(state.folder, { name, role, provider })
    const key = digest('return', state.folder, team.id, member)
    const vote = state.votes.find((v) => v.key === key)
    return [{ team: team.id, member, id, name, provider, role, key, ...(vote && { rating: vote.rating }) }]
  })
}

function rate(state, body, team, at) {
  const people = contributions(state, team)
  const person = people.find((p) => p.team === body.team && p.member === body.member)
  if (!person || person.rating) return changed
  if (state.votes.length >= limits.votes) return full
  const { id, role, provider, key } = person
  let profile = state.profiles.find((p) => p.id === id)
  if (!profile) {
    if (state.profiles.length >= limits.profiles) return full
    profile = { id, role, provider, preference: 'normal' }
    state.profiles.push(profile)
  }
  if (body.rememberName) profile.name = person.name
  const vote = { id, key, rating: body.rating, at }
  if (body.reason) vote.reason = body.reason
  // Only an explicitly rated lead result can enter a comparison. Never
  // classify an unused roster as teamwork, or a failed delivery as solo.
  if (
    person.member === 0 &&
    team.evidence?.leadReplied &&
    !team.evidence.incomplete &&
    !briefProblem(team.goal, team.context) &&
    (team.members.length === 1 || people.length > 1)
  ) {
    vote.brief = digest('brief', id, team.goal, team.context ?? '')
    vote.shape = team.members.length === 1 ? 'solo' : 'team'
  }
  state.votes.push(vote)
}

function report(state, team, now) {
  const profiles = state.profiles.map((p) => ({ ...p, ...counts(), history: [] }))
  const byId = new Map(profiles.map((p) => [p.id, p]))
  const week = counts()
  const groups = new Map()
  for (const v of state.votes) {
    const person = byId.get(v.id)
    person[v.rating]++
    person.history.unshift({ at: v.at, rating: v.rating, ...(v.reason && { reason: v.reason }) })
    if (v.at <= now && v.at > now - weekLength) week[v.rating]++
    if (!v.brief) continue
    const group = groups.get(v.brief) ?? { solo: score(), team: score() }
    group[v.shape].total++
    if (v.rating === 'useful') group[v.shape].useful++
    groups.set(v.brief, group)
  }
  const comparison = [...groups.values()].find((g) => g.solo.total >= 3 && g.team.total >= 3)
  const suggestion = practiceSuggestion(profiles)
  const eligible = contributions(state, team).map(({ key, ...person }) => person)
  return {
    status: 'ok',
    version: state.version,
    eligible,
    profiles,
    week,
    ...(comparison && { comparison }),
    ...(suggestion && { suggestion }),
  }
}

export function practice(root, project, { home, now = Date.now } = {}) {
  const { transaction } = practiceStore(project, home)
  const identity = async () => (await conversationLocation({ path: root }))?.folder
  const original = identity().catch(() => undefined)
  async function request(body, { team, signal } = {}) {
    if (!valid(body)) return { status: 'invalid' }
    try {
      return await transaction(async (previous, save) => {
        signal?.throwIfAborted()
        const folder = await original
        if (!folder || folder !== (await identity()) || (previous && previous.folder !== folder))
          return changed
        const at = now()
        if (!residentTime(at)) throw RangeError()
        const state = previous ?? {
          project,
          folder,
          version: digest('empty', folder),
          profiles: [],
          votes: [],
        }
        if (body.action !== 'status') {
          if (body.version !== state.version) return changed
          if (body.action === 'rate') {
            const error = rate(state, body, team, at)
            if (error) return error
          } else if (body.action === 'bring') {
            const card = readSpecialistCard(body.card)
            const id = profileId(folder, card)
            if (state.profiles.some((p) => p.id === id)) return { status: 'duplicate' }
            if (state.profiles.length >= limits.profiles) return full
            state.profiles.push({ id, ...card, preference: 'on-call' })
          } else if (body.action === 'set') {
            const profile = state.profiles.find((p) => p.id === body.id)
            if (!profile?.name) return changed
            profile.preference = body.preference
          } else {
            state.profiles = []
            state.votes = []
          }
          state.version = token()
          if (folder !== (await identity())) return changed
          signal?.throwIfAborted()
          await save(state)
        }
        signal?.throwIfAborted()
        return report(state, team, at)
      })
    } catch {
      return { status: 'unavailable' }
    }
  }
  return { request }
}
