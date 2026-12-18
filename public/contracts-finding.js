// A release is evidence, never an instruction. Only these identifiers may
// survive local matching. The questions are authored by Garden Office.
const topics = [
  {
    id: 'approvals',
    test: /\b(approvals?|permissions?|sandbox(?:ing|es)?)\b/i,
    label: 'Permissions',
    question: 'Would a blocked action in this project still ask the right person for approval?',
  },
  {
    id: 'delegation',
    test: /\b(sub[- ]?agents?|agent teams?|multi[- ]agent|delegat(?:e|ion|ing))\b/i,
    label: 'Delegation',
    question: 'Could a native handoff replace a relay in this project while keeping the same limits?',
  },
  {
    id: 'worktrees',
    test: /\bworktrees?\b/i,
    label: 'Worktrees',
    question: 'Could two desks in this repository work on separate branches with less setup?',
  },
  {
    id: 'context',
    test: /\b(compaction|compact(?:ing)? context|context (?:windows?|limits?)|resume|resuming)\b/i,
    label: 'Conversation history',
    question: 'Could a long conversation here resume with a shorter project brief?',
  },
  {
    id: 'review',
    test: /\b(code reviews?|pull requests?|diffs?|patches)\b/i,
    label: 'Review',
    question: 'Could we simplify review here while still checking the exact revision?',
  },
  {
    id: 'tools',
    test: /\b(mcp|tool calls?|plugins?|hooks?)\b/i,
    label: 'Tools',
    question: 'Does a native tool cover a step this project currently automates?',
  },
  {
    id: 'evaluation',
    test: /\b(agent evaluations?|agent benchmarks?)\b/i,
    label: 'Agent evaluation',
    question: 'Can we reproduce one useful result on an example from this project?',
  },
]

/** @param {unknown} body */
export function matchTopics(body) {
  if (typeof body !== 'string') return []
  const prose = body.slice(0, 64000).replace(/```[\s\S]*?(?:```|$)|`[^`\n]*`|https?:\/\/\S+/gi, ' ')
  return topics
    .filter((t) => t.test.test(prose))
    .slice(0, 3)
    .map((t) => t.id)
}

/** @param {unknown} value @returns {value is string[]} */
export function validTopics(value) {
  return (
    Array.isArray(value) &&
    value.length <= 3 &&
    new Set(value).size === value.length &&
    Array.from(value).every((id) => topics.some((t) => t.id === id))
  )
}

/** @param {{topics?: unknown}} item */
export function findingHint(item) {
  const ids = item.topics
  if (!validTopics(ids)) return
  const topic = topics.find((t) => t.id === ids[0])
  if (topic) return { label: topic.label, question: topic.question }
}
