import { conversationPanel } from '../public/conversation.js'

const before = 'a.start === b.start'
const after = 'a.start < b.end && b.start < a.end'
const prompt = {
  type: 'approval',
  title: 'Try this edit in the example?',
  detail: 'reservations.js\n− ' + before + '\n+ ' + after,
  options: ['allow', 'deny'],
}
const tip = 'Try “tests”, “show the diff” or “start over”.'
const turn = (type, text) => ({ type, text })

// One tiny scripted scene. No transport, account, file, history or persistence
// callbacks are supplied. Nothing typed is interpolated into generated code.
export function conversationSample({ name, show, motion = true, schedule = setTimeout }) {
  const session = {
    id: 'window-seat',
    name,
    provider: 'claude',
    model: 'Scripted demo',
    folderLabel: 'Fictional project · Nothing sent or saved',
    state: 'idle',
    turn: 0,
    prompts: [],
    messages: [],
  }
  let timer,
    ended = false,
    applied = false
  function paint() {
    if (!ended) show({ ...session, messages: [...session.messages] })
  }
  function stream(text, decision = false) {
    clearTimeout(timer)
    const token = ++session.turn
    session.prompts = []
    session.state = 'working'
    const parts = motion ? text.match(/(?:\S+\s*){1,3}/g) : [text]
    const index = session.messages.length
    let content = ''
    paint()
    function step() {
      if (ended || token !== session.turn) return
      content += parts.shift()
      session.messages[index] = turn('text', content)
      if (parts.length) timer = schedule(step, 126)
      else if (decision) {
        session.prompts = [{ ...prompt, key: 'review-' + token }]
        session.state = 'waiting'
      } else session.state = 'idle'
      paint()
    }
    timer = schedule(step, motion ? 380 : 0)
  }
  function start() {
    if (ended) return
    applied = false
    session.messages = [
      turn('user', 'Marmalade booked 9–10. How did I get her window seat at 9:15?'),
      turn('tool', 'Read · reservations.js'),
    ]
    stream('Only equal start times clash. I can catch overlaps and keep 10 free.', true)
  }
  function respond(id, key, { decision }) {
    if (ended || session.id !== id || session.prompts[0]?.key !== key || !prompt.options.includes(decision))
      return
    applied = decision === 'allow'
    if (applied) {
      session.messages.push(
        turn('tool', 'Edited · reservations.js'),
        turn('tool', 'Checked · 3 sample bookings'),
      )
      stream('All three checks pass. Marmalade keeps her morning nap, and the seat is yours at 10. ' + tip)
    } else {
      session.messages.push(turn('note', 'Declined · Sample left unchanged'))
      stream('I left the calendar alone. You can still inspect the proposed fix. ' + tip)
    }
  }
  function send(id, text, files, token) {
    if (ended || id !== session.id || session.state !== 'idle' || files.length || token !== session.turn)
      return
    if (/^(?:start over|reset|replay)[.!]?$/i.test(text.trim())) return start()
    session.messages = session.messages.slice(-6)
    session.messages.push(turn('user', text))
    if (/\b(diff|show|code|fix|change|patch)\b/i.test(text))
      return stream(
        (applied ? 'Here’s the sample change.' : 'Here’s the proposed change.') +
          '\n~~~diff\n- ' +
          before +
          '\n+ ' +
          after +
          '\n~~~',
      )
    if (/\b(test\w*|checks?|cases?|edge)\b/i.test(text))
      return stream(
        (applied ? 'Three checks passed.' : 'These are the three checks I’d run.') +
          '\n8:30–9:00 fits before the nap.\n9:15–9:45 overlaps it.\n10:00–10:30 fits right after.',
      )
    stream('This demo follows one double booking. ' + tip)
  }
  function interrupt(id, token) {
    if (ended || session.id !== id || token !== session.turn || session.state !== 'working') return
    clearTimeout(timer)
    session.turn++
    session.state = 'idle'
    session.messages.push(turn('note', 'Paused the example. ' + tip))
    paint()
  }
  function clear() {
    ended = true
    clearTimeout(timer)
    session.messages = []
    session.prompts = []
  }
  return { start, respond, interrupt, send, clear }
}

// The hosted studio has no live desk connections. Borrow the same aside
// slot for this one visit, keeping the normal panel and its listeners intact.
export function demoConversation({ root, profile, name, dismiss, motion }) {
  const stage = root.cloneNode(false)
  const worker = profile.dataset.session
  root.replaceWith(stage)
  const sample = conversationSample({ name, motion, show: (session) => panel.show(session) })
  const panel = conversationPanel({ root: stage, ...sample, dismiss: leave, stop: leave })
  const selection = new MutationObserver(() => {
    if (profile.hidden || profile.dataset.session !== worker) clear()
  })
  selection.observe(profile, { attributes: true, attributeFilter: ['hidden', 'data-session'] })
  function clear() {
    selection.disconnect()
    window.removeEventListener('pagehide', clear)
    window.removeEventListener('hashchange', clear)
    sample.clear()
    panel.clear()
    stage.replaceWith(root)
  }
  function leave() {
    clear()
    dismiss()
    document.querySelector('#people [data-person="0"]')?.focus({ preventScroll: true })
  }
  window.addEventListener('pagehide', clear)
  window.addEventListener('hashchange', clear)
  sample.start()
}
