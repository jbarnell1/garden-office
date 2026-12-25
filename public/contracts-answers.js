// What a connector will take as an answer. The desk uses this to explain a
// mistake while someone types, and the server uses it again before replying.
export const answerLimits = Object.freeze({
  fields: 12,
  choices: 64,
  text: 16000,
})
/** @typedef {{kind:'text'|'number'|'choice'|'choices', format?:string, whole?:boolean, min?:number, max?:number}} Rule */
const kinds = ['text', 'number', 'choice', 'choices']
export const answerFormats = Object.freeze(['email', 'uri', 'date', 'date-time'])
const only = ['kind', 'format', 'whole', 'min', 'max']

/** @param {any} rule @returns {rule is Rule} */
export function validRule(rule) {
  return (
    !!rule &&
    typeof rule === 'object' &&
    Object.keys(rule).every((key) => only.includes(key)) &&
    kinds.includes(rule.kind) &&
    (rule.format === undefined || (rule.kind === 'text' && answerFormats.includes(rule.format))) &&
    (rule.whole === undefined || (rule.kind === 'number' && rule.whole === true)) &&
    [rule.min, rule.max].every((n) => n === undefined || Number.isFinite(n)) &&
    !(rule.min > rule.max)
  )
}

// A label can contain a comma, so match whole labels, longest first.
/** @param {string} text @param {string[]} choices */
function several(text, choices) {
  const found = new Set()
  const byLength = choices.map((label, i) => ({ label, i })).sort((a, b) => b.label.length - a.label.length)
  let rest = text.trim()
  while (rest) {
    const next = byLength.find(({ label }) => rest === label || rest.startsWith(label + ','))
    if (!next || found.has(next.i)) return
    found.add(next.i)
    rest = rest.slice(next.label.length).replace(/^,\s*/, '')
  }
  return [...found].sort((a, b) => a - b)
}

/** @param {number} n */
const items = (n) => n + (n === 1 ? ' choice' : ' choices')

/**
 * @param {Rule} rule @param {unknown} answer @param {string[]} [choices]
 * @returns {{value:string|number|number[], problem?:undefined}|{problem:string, value?:undefined}}
 */
export function readAnswer(rule, answer, choices = []) {
  if (typeof answer !== 'string' || !answer.trim()) return { problem: 'Enter an answer.' }
  if (answer.length > answerLimits.text) return { problem: 'That answer is too long.' }
  const { kind, format, min = -Infinity, max = Infinity } = rule
  const text = answer.trim()
  if (kind === 'choice') {
    const index = choices.indexOf(answer)
    return index < 0 ? { problem: 'Choose one of the answers.' } : { value: index }
  }
  if (kind === 'choices') {
    const found = several(text, choices)
    if (!found) return { problem: 'Choose from the answers.' }
    if (found.length < min) return { problem: 'Choose at least ' + items(min) + '.' }
    return found.length > max ? { problem: 'Choose up to ' + items(max) + '.' } : { value: found }
  }
  if (kind === 'number') {
    const value = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(text) ? Number(text) : NaN
    if (!Number.isFinite(value)) return { problem: 'Enter a number.' }
    if (rule.whole && !Number.isSafeInteger(value)) return { problem: 'Enter a whole number.' }
    if (value < min) return { problem: 'Enter ' + min + ' or more.' }
    return value > max ? { problem: 'Enter ' + max + ' or less.' } : { value }
  }
  const value = format ? text : answer
  const length = [...value].length
  if (length < min) return { problem: 'Enter at least ' + min + ' characters.' }
  if (length > max) return { problem: 'Enter up to ' + max + ' characters.' }
  if (format === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value))
    return { problem: 'Enter an email address.' }
  if (format === 'uri' && !/^[a-z][a-z0-9+.-]*:\S+$/i.test(value))
    return { problem: 'Enter a full address, such as https://example.org.' }
  if (format === 'date' && !day(value)) return { problem: 'Enter a date like 2026-12-28.' }
  if (
    format === 'date-time' &&
    !(
      day(value.slice(0, 10)) &&
      /^.{10}T([01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(value)
    )
  )
    return { problem: 'Enter a date and time like 2026-12-28T09:30:00Z.' }
  return { value }
}
/** @param {string} text */
function day(text) {
  if (!/^\d{4}-\d\d-\d\d$/.test(text)) return false
  const date = new Date(text + 'T00:00:00Z')
  return Number.isFinite(date.getTime()) && date.toISOString().startsWith(text)
}
