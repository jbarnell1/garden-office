import { digest, isOpaque } from '../observer/events.mjs'
import { validProvider } from '../public/contracts-conversation.js'
import { practiceRoles, validPracticeReason } from '../public/contracts-practice.js'
import { validPrior } from '../public/contracts-specialist.js'
import { validTeamName } from '../public/contracts-team.js'
import { residentFields as only, residentRecord, residentTime } from './resident-store.mjs'

export const ratings = ['useful', 'rework', 'duplicate']
export const preferences = ['normal', 'preferred', 'on-call', 'retired']
export const limits = { profiles: 64, votes: 500 }

export function profileId(folder, { name, role, provider }) {
  return digest('practice', folder, name.toLowerCase(), role, provider)
}

function stored(state, project) {
  if (
    !only(state, ['project', 'folder', 'version', 'profiles', 'votes']) ||
    state.project !== project ||
    !isOpaque(state.folder) ||
    !isOpaque(state.version) ||
    !Array.isArray(state.profiles) ||
    state.profiles.length > limits.profiles ||
    !Array.isArray(state.votes) ||
    state.votes.length > limits.votes
  )
    return false
  const profiles = new Map()
  for (const p of state.profiles) {
    if (
      !only(p, ['id', 'name', 'role', 'provider', 'preference', 'prior']) ||
      (p.prior !== undefined && (!p.name || !validPrior(p.prior))) ||
      !isOpaque(p.id) ||
      profiles.has(p.id) ||
      !practiceRoles.includes(p.role) ||
      !validProvider(p.provider) ||
      !preferences.includes(p.preference) ||
      (p.name === undefined
        ? p.preference !== 'normal'
        : !validTeamName(p.name) || p.id !== profileId(state.folder, p))
    )
      return false
    profiles.set(p.id, p)
  }
  const seen = new Set()
  for (const vote of state.votes) {
    if (
      !only(vote, ['key', 'id', 'at', 'rating', 'brief', 'shape', 'reason']) ||
      !validPracticeReason(vote.rating, vote.reason) ||
      !isOpaque(vote.key) ||
      seen.has(vote.key) ||
      !profiles.has(vote.id) ||
      !residentTime(vote.at) ||
      !ratings.includes(vote.rating)
    )
      return false
    if (vote.brief !== undefined || vote.shape !== undefined) {
      if (
        !isOpaque(vote.brief) ||
        !['solo', 'team'].includes(vote.shape) ||
        profiles.get(vote.id).role !== 'Lead'
      )
        return false
    }
    seen.add(vote.key)
  }
  const attributed = new Set(state.votes.map((v) => v.id))
  return state.profiles.every((p) => p.prior || attributed.has(p.id))
}

export function practiceStore(project, home) {
  return residentRecord(project, home, 'practice.json', stored)
}
