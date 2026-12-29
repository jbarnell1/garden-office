import { validProvider } from './contracts-conversation.js'

// Slash commands belong to the agent at the desk. Each provider reports its
// own. The office adds the few it has to carry out itself, because they change
// which conversation or model this desk is on.
/** @typedef {{name:string, about?:string, hint?:string, aliases?:string[]}} Command */
const word = /^[a-z0-9][\w:.-]{0,63}$/i
const hidden = new Set(['workflow-launch-exec'])

/** @param {unknown} name @returns {name is string} */
const validCommand = (name) => typeof name === 'string' && word.test(name) && !hidden.has(name)

/** @param {unknown} value @param {number} size */
function line(value, size) {
  if (typeof value !== 'string') return
  const text = value
    .slice(0, 2000)
    .replace(/[\p{Cc}\p{Cf}\p{Cs}\s]+/gu, ' ')
    .trim()
  return text.length > size ? text.slice(0, size - 1).trimEnd() + '…' : text || undefined
}

// Descriptions come from the provider or from a project's own skills. They are
// shown as plain text and never choose what a command does.
/** @param {unknown} values @returns {Command[]} */
export function reportedCommands(values) {
  if (!Array.isArray(values)) return []
  const found = new Map()
  for (const entry of values.slice(0, 512)) {
    const name = entry?.name
    if (!validCommand(name) || found.has(name) || /^\(removed\)/i.test(entry.description)) continue
    const about = line(entry.description, 160)
    const hint = line(entry.argumentHint ?? entry.input?.hint, 60)
    const aliases = Array.isArray(entry.aliases) ? entry.aliases.filter(validCommand).slice(0, 6) : []
    found.set(name, {
      name,
      ...(about && { about }),
      ...(hint && { hint }),
      ...(aliases.length && { aliases }),
    })
    if (found.size === 256) break
  }
  return [...found.values()]
}

/** @param {string} name @param {string} about @param {string} [hint] @param {string[]} [aliases] @returns {Command} */
const own = (name, about, hint, aliases) =>
  Object.freeze({ name, about, ...(hint && { hint }), ...(aliases && { aliases }) })
const everyone = Object.freeze([
  own('model', 'Change this agent’s model', '[model]'),
  own('clear', 'Start over at this desk. The conversation so far stays in Recent', '[name]', ['new', 'reset']),
  own('rename', 'Name this conversation', '[name]'),
])
// Codex runs these as separate requests. Typed as text they would only be read
// by the model.
const codex = Object.freeze([
  own('compact', 'Free up context by summarizing the conversation so far'),
  own('review', 'Review your uncommitted changes', '[what to look for]'),
])
/** Commands that always go through the office, whatever the provider reports. */
const always = new Set(['model', 'clear'])

/** @param {unknown} provider @param {Command[]} [reported] @returns {Command[]} */
export function deskCommands(provider, reported = []) {
  if (!validProvider(provider)) return []
  const mine = [...everyone, ...(provider === 'codex' ? codex : [])]
  const taken = new Set(mine.filter((c) => always.has(c.name)).flatMap((c) => [c.name, ...(c.aliases ?? [])]))
  const list = reported.flatMap((command) => {
    const swap = mine.find((c) => c.name === command.name && always.has(c.name))
    if (swap) return [swap]
    return taken.has(command.name) ? [] : [command]
  })
  return [...list, ...mine.filter((c) => !list.some((other) => other.name === c.name))]
}

// A path such as /usr/bin isn't a command, and neither is a slash mid-sentence.
/** @param {unknown} text @returns {{name:string, args:string, end:number} | undefined} */
export function slash(text) {
  if (typeof text !== 'string' || text[0] !== '/') return
  const match = /^\/([a-z0-9][\w:.-]{0,63})(?=\s|$)/i.exec(text)
  if (match) return { name: match[1], args: text.slice(match[0].length).trim(), end: match[0].length }
}

/** @param {Command[]} list @param {string} name */
export const findCommand = (list, name) =>
  list.find((c) => c.name === name) ?? list.find((c) => c.aliases?.includes(name))

/** The command a message runs, if this agent has it.
 * @param {Command[]} list @param {unknown} text */
export function recognized(list, text) {
  const typed = slash(text)
  const command = typed && findCommand(list, typed.name)
  return command && { ...typed, command }
}

// While only the command itself is being typed. Names that start with it come
// first, then other names, then parts of a longer one such as team:deploy.
/** @param {Command[]} list @param {string} text @returns {Command[]} */
export function suggestions(list, text) {
  const match = /^\/([\w:.-]{0,64})$/.exec(text)
  if (!match) return []
  const typed = match[1].toLowerCase()
  if (!typed) return list
  /** @param {Command} c */
  const rank = (c) => {
    const name = c.name.toLowerCase()
    if (name === typed) return 0
    if (name.startsWith(typed)) return 1
    if (c.aliases?.some((a) => a.toLowerCase().startsWith(typed))) return 2
    if (name.split(/[:.-]/).some((part) => part.startsWith(typed))) return 3
    return typed.length > 1 && name.includes(typed) ? 4 : 9
  }
  return list
    .map((command, i) => ({ command, i, rank: rank(command) }))
    .filter((row) => row.rank < 9)
    .sort((a, b) => a.rank - b.rank || a.i - b.i)
    .map((row) => row.command)
}
