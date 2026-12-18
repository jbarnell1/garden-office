import { validTopics, findingHint } from './contracts-finding.js'
import { isOpaque } from './contracts-identity.js'
import { releaseInfo, releaseSources } from './release-info.js'

// A category can suggest a question. It cannot prove that a specific
// feature was used. Only boolean signals leave this local scan.
export function projectSignals(source, events = [], trees = [], now = Date.now()) {
  const seen = new Set()
  const since = now - 7 * 86400000
  const folders = new Set(trees.filter((t) => !t.missing && isOpaque(t.id)).map((t) => t.id))
  if (folders.size > 1) seen.add('worktrees')
  for (const e of events) {
    if (
      (source === 'papers' ? !['claude', 'codex', 'copilot'].includes(e.host) : e.host !== source) ||
      !isOpaque(e.session) ||
      !Number.isSafeInteger(e.at) ||
      e.at < since ||
      e.at > now
    )
      continue
    if (e.type === 'waiting' && e.request === 'permission') seen.add('approvals')
    if (isOpaque(e.agent)) seen.add('delegation')
    if (e.type === 'github' || e.type === 'teams') seen.add('tools')
    if (e.type === 'github') seen.add('review')
  }
  return seen
}

const checks = {
  evaluation: {
    test: 'Choose a representative fixture and define a pass condition. Compare three matched runs of the current and proposed approaches. Count correct answers and tool calls.',
    stop: 'Keep the current approach if accuracy drops, calls increase without a gain, or the claim cannot be reproduced.',
  },
  approvals: {
    evidence: 'A permission request appeared in this project.',
    test: 'Compare a denied sample edit before and after the change. Verify that the file stays untouched.',
    stop: 'Keep the current flow if a refusal is lost or a different desk can approve the edit.',
  },
  delegation: {
    evidence: 'I saw helper activity in this project.',
    test: 'Compare one sample handoff with the current relay. Count turns and check that the lead receives the result once.',
    stop: 'Keep the current relay if the result is lost, duplicated or costs more turns.',
  },
  worktrees: {
    evidence: 'This project has multiple connected worktrees.',
    test: 'Compare setup steps for two isolated test branches. Check which folder receives each sample change.',
    stop: 'Keep the current setup if the change lands in the wrong folder or setup takes as many steps.',
  },
  context: {
    test: 'Compare a resumed thread with a fresh one using a short sample brief. Check whether both preserve the same constraints.',
    stop: 'Keep the full brief if a constraint disappears or the shorter version needs more clarification.',
  },
  review: {
    evidence: 'This project has GitHub activity. It may be unrelated to review.',
    test: 'Compare review of a sample patch before and after a new commit. Check which revision the approval covers.',
    stop: 'Keep the current review flow if an old approval can apply to the new commit.',
  },
  tools: {
    evidence: 'This project has GitHub or Teams tool activity.',
    test: 'Compare one read-only lookup through the current integration and the proposed tool. Check the result and access needed.',
    stop: 'Keep the integration if the result differs or the tool needs broader permissions.',
  },
}

export function releaseFit(watch, tag, signals = new Set()) {
  if (watch?.config?.topics !== true) return
  const source = watch.config.source
  const item = watch.items.find((r) => r.tag === tag)
  if (!releaseInfo(source, item) || !validTopics(item.topics) || !item.topics.length) return
  // Prefer a project signal, then recurrence. Use matcher order for ties.
  const ranked = item.topics
    .map((id) => {
      const others = watch.items.filter(
        (r) => r.tag !== tag && releaseInfo(source, r) && validTopics(r.topics) && r.topics.includes(id),
      )
      return { id, others, supported: signals.has(id) }
    })
    .sort((a, b) => Number(b.supported) - Number(a.supported) || b.others.length - a.others.length)
  const { id, others, supported } = ranked[0]
  if (!Object.hasOwn(checks, id)) return
  const { test, stop, evidence } = checks[id]
  return {
    ...findingHint({ topics: [id] }),
    ...(item.decision && { decision: item.decision }),
    test,
    stop,
    ...(source === 'papers' && { research: true, trial: item.trial }),
    source: releaseSources[source],
    observation: supported ? evidence : undefined,
    recurring: others.length + 1,
    sources: [item, ...others.slice(0, 1)].map((r) => releaseInfo(source, r)),
  }
}
