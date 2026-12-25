import { answerFormats, answerLimits, readAnswer, validRule } from '../public/contracts-answers.js'
import { webAddress } from '../public/web-address.js'

// A connector (an MCP server) can stop and ask the person something. Both
// providers pass the same kinds of question along. Anything that can't be
// shown whole returns nothing, and the caller declines it out loud.
const record = (value) => !!value && typeof value === 'object' && !Array.isArray(value)
const readable = (s, max) =>
  typeof s === 'string' &&
  !!s.trim() &&
  s.length <= max &&
  !/[\p{Bidi_Control}\p{Cs}\u0000-\u0008\u000b-\u001f\u007f-\u009f]/u.test(s)
const words = (s, max) => s === undefined || s === null || s === '' || readable(s, max)
const size = (n) => n === undefined || n === null || (Number.isFinite(Number(n)) && Number(n) >= 0)
const limits = (min, max) => ({
  ...(min != null && { min: Number(min) }),
  ...(max != null && { max: Number(max) }),
})

// Every way the protocol writes a list of values, as [value, label].
function listed(field) {
  if (field.type === 'boolean')
    return [
      [true, 'Yes'],
      [false, 'No'],
    ]
  const source = field.type === 'array' ? field.items : field
  if (!record(source)) return
  const titled = source.oneOf ?? source.anyOf
  if (Array.isArray(titled)) return titled.map((o) => [o?.const, o?.title ?? o?.const])
  if (Array.isArray(source.enum))
    return source.enum.map((value, i) => [value, source.enumNames?.[i] ?? value])
}

function readField(name, field) {
  if (!record(field) || !words(field.title, 200) || !words(field.description, 4000)) return
  const { type } = field
  const values = listed(field)
  let rule, choices, initial
  if (values) {
    if (
      !['string', 'boolean', 'array'].includes(type) ||
      !values.length ||
      values.length > answerLimits.choices
    )
      return
    if (type !== 'boolean' && !values.every(([v, label]) => readable(v, 1000) && readable(label, 256))) return
    // Two values under one label would hide which one is being chosen.
    choices = values.map(([v, label]) =>
      values.filter(([, other]) => other === label).length > 1 ? label + ' (' + v + ')' : label,
    )
    if (new Set(choices).size !== choices.length) return
    if (type === 'array' && !(size(field.minItems) && size(field.maxItems))) return
    rule =
      type === 'array' ? { kind: 'choices', ...limits(field.minItems, field.maxItems) } : { kind: 'choice' }
    const chosen = type === 'array' ? field.default : [field.default]
    if (Array.isArray(chosen))
      initial = values.flatMap(([v], i) => (chosen.includes(v) ? [choices[i]] : [])).join(', ')
  } else if (type === 'string') {
    if (!(size(field.minLength) && size(field.maxLength))) return
    // The connector checks anything this doesn't know, such as a pattern.
    const format = answerFormats.includes(field.format) && field.format
    rule = {
      kind: 'text',
      ...(format && { format }),
      ...limits(field.minLength, field.maxLength),
    }
    if (readable(field.default, answerLimits.text)) initial = field.default
  } else if (type === 'number' || type === 'integer') {
    rule = {
      kind: 'number',
      ...(type === 'integer' && { whole: true }),
      ...limits(field.minimum, field.maximum),
    }
    if (Number.isFinite(field.default)) initial = String(field.default)
  } else return
  if (!validRule(rule)) return
  return {
    name,
    title: field.title || name,
    description: field.description,
    rule,
    choices,
    values,
    initial,
  }
}

/**
 * @param {{server:string, message:string, title?:string, note?:string, mode?:string, url?:string, schema?:any, order?:string[]}} asked
 * @returns {{steps:object[], content:(answers:(string|undefined)[])=>object|undefined}|undefined}
 */
export function connectorQuestion({ server, message, title, note, mode = 'form', url, schema, order }) {
  if (!readable(server, 200) || !readable(message, 16000) || !words(title, 200) || !words(note, 4000)) return
  const source = server.trim()
  const about = [message, note].filter(Boolean).join('\n\n')
  const agree = {
    type: 'approval',
    scope: 'connector',
    source,
    detail: about,
    options: ['allow', 'deny'],
  }
  if (mode === 'url') {
    const link = webAddress(url)
    if (!link) return
    return {
      steps: [
        {
          ...agree,
          title: title || 'Open a page on ' + link.host + '?',
          link: link.href,
        },
      ],
      content: () => undefined,
    }
  }
  if (!record(schema) || schema.type !== 'object' || !record(schema.properties ?? {})) return
  const properties = schema.properties ?? {}
  const names = Object.keys(properties)
  const required = schema.required ?? []
  if (
    names.length > answerLimits.fields ||
    !Array.isArray(required) ||
    !required.every((n) => names.includes(n))
  )
    return
  if (!names.length)
    return {
      steps: [{ ...agree, title: title || source + ' asks you to confirm' }],
      content: () => ({}),
    }
  if (Array.isArray(order) && order.length === names.length && names.every((n) => order.includes(n)))
    names.splice(0, names.length, ...order)
  const fields = names.map((name) => readable(name, 200) && readField(name, properties[name]))
  if (!fields.every(Boolean)) return
  const steps = fields.map(({ name, title, description, rule, choices, initial }, i) => ({
    type: 'question',
    title,
    source,
    detail: [about, description].filter(Boolean).join('\n\n'),
    rule,
    ...(choices && { choices }),
    ...(rule.kind === 'choices' && { multiSelect: true }),
    ...(initial && { initial }),
    ...(!required.includes(name) && { optional: true }),
    ...(fields.length > 1 && { step: i + 1, total: fields.length }),
  }))
  if (steps.some((s) => s.detail.length > 32000)) return
  return {
    steps,
    // Skipped answers are left out. The connector's own values go back, never
    // the labels, and in the types it asked for.
    content(answers) {
      const result = Object.create(null)
      fields.forEach(({ name, rule, choices, values }, i) => {
        if (answers[i] === undefined) {
          if (required.includes(name)) throw new RangeError('This answer is needed.')
          return
        }
        const { value, problem } = readAnswer(rule, answers[i], choices)
        if (problem) throw new RangeError(problem)
        result[name] = !values
          ? value
          : Array.isArray(value)
            ? value.map((n) => values[n][0])
            : values[value][0]
      })
      return { ...result }
    },
  }
}
