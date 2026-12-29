import { closeExamples } from './workspace-shelf.js'
import { releaseReply } from './workspace-example.js'
import { conversationPanel } from './conversation.js'
import { reviewDesk } from './change-review.js'
import { esc } from './studio-ui.js'
import { showDocument } from './document-window.js'
import { sampleReport } from './document-example.js'

const before = 'a.start === b.start'
const after = 'a.start < b.end && b.start < a.end'
const prompt = {
  type: 'approval',
  title: 'Try this edit in the example?',
  detail: 'reservations.js\n− ' + before + '\n+ ' + after,
  options: ['allow', 'deny'],
}
const tip = 'Try “release”, “report”, “review”, “tests”, “show the diff” or “start over”.'
const reviewQuestion = {
  type: 'question',
  title: 'Which check should June try?',
  choices: ['Swap the bookings', 'Try every pair'],
}

// Exercise fixed, local functions only. No evaluation of chat or diff text.
function sampleCheck(all) {
  const original = (a, b) => a.start === b.start
  const fixed = (a, b) => a.start < b.end && b.start < a.end
  const intervals = []
  for (let start = 0; start < 6; start++)
    for (let end = start + 1; end <= 6; end++) intervals.push({ start, end })
  const pairs = all
    ? intervals.flatMap((a) => intervals.map((b) => [a, b]))
    : [
        [
          { start: 9, end: 10 },
          { start: 9.25, end: 9.75 },
        ],
        [
          { start: 9.25, end: 9.75 },
          { start: 9, end: 10 },
        ],
      ]
  const failures = (rule) =>
    pairs.filter(([a, b]) => rule(a, b) !== Math.max(a.start, b.start) < Math.min(a.end, b.end)).length
  return { total: pairs.length, original: failures(original), fixed: failures(fixed) }
}
const turn = (type, text) => ({ type, text })
const commands = [
  { name: 'review', about: 'Ask June for a second look at the booking rule' },
  { name: 'tests', about: 'Show the sample checks' },
  { name: 'diff', about: 'Show the change to the calendar' },
  { name: 'report', about: 'Read the write-up' },
  { name: 'clear', about: 'Start the example over' },
]

// One tiny scripted scene. No transport, account, file, history or persistence
// callbacks are supplied. Nothing typed is interpolated into generated code.
export function conversationSample({ name, show, motion = true, schedule = setTimeout }) {
  const session = {
    id: 'window-seat',
    session: 'sample-claude',
    staged: 0,
    name,
    provider: 'claude',
    model: 'Scripted demo',
    folderLabel: 'Fictional project · Nothing sent or saved',
    state: 'idle',
    turn: 0,
    prompts: [],
    messages: [],
    commands: 'example',
  }
  let timer,
    ended = false,
    applied = false
  function clearLimit() {
    delete session.providerLimit
    delete session.checkpoint
    delete session.checkpointNote
  }
  function paint() {
    if (!ended)
      show({
        ...session,
        git: !session.previousProvider && applied && session.state === 'idle',
        hasReply:
          !session.previousProvider && session.state === 'idle' && session.messages.at(-1)?.type === 'text',
        messages: [...session.messages],
      })
  }
  function review() {
    if (ended || !applied || session.state !== 'idle') return { status: 'unavailable' }
    return {
      status: 'ok',
      tree: null,
      branch: 'example/window-seat',
      head: 'abcd'.repeat(10),
      digest: 'abcd'.repeat(6),
      counts: { staged: 0, unstaged: 1, both: 0, untracked: 0, conflicts: 0 },
      staged: '',
      unstaged: [
        'diff --git a/reservations.js b/reservations.js',
        '--- a/reservations.js',
        '+++ b/reservations.js',
        '@@ -1,3 +1,3 @@',
        ' function overlaps(a, b) {',
        '-  return ' + before,
        '+  return ' + after,
        ' }',
        '',
      ].join('\n'),
      turn: session.turn,
    }
  }
  function stream(text, decision) {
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
        session.prompts = [{ ...decision, key: 'review-' + token }]
        session.state = 'waiting'
      } else session.state = 'idle'
      paint()
    }
    timer = schedule(step, motion ? 380 : 0)
  }
  function start(release = false) {
    if (ended) return
    clearLimit()
    applied = false
    session.id = 'window-seat'
    session.session = 'sample-claude'
    session.provider = 'claude'
    delete session.previousProvider
    if (release === true) {
      applied = true
      session.messages = [turn('user', 'Is the window seat booking fix ready to release?')]
      return stream(releaseReply)
    }
    session.messages = [
      turn('user', 'Marmalade booked 9–10. How did I get her window seat at 9:15?'),
      turn('tool', 'Read · reservations.js'),
    ]
    stream('Only equal start times clash. I can catch overlaps and keep 10 free.', prompt)
  }
  function respond(id, key, { decision, answer }) {
    const pending = session.prompts[0]
    if (ended || session.id !== id || !pending || pending.key !== key) return
    if (pending.type === 'question') {
      if (decision === 'deny') return stream('I skipped the extra review. ' + tip)
      if (typeof answer !== 'string' || !answer.trim()) return
      const all = /every|all|441/i.test(answer)
      const result = sampleCheck(all)
      session.messages.push(turn('note', 'June · Copilot · Scripted review'))
      const example = all
        ? 'I paired 21 possible bookings in both orders.'
        : 'I tried the 9:15 booking first, then Marmalade’s nap first.'
      return stream(
        example +
          ' The original missed ' +
          result.original +
          ' of ' +
          result.total +
          ' cases. The ' +
          (applied ? 'edited' : 'proposed') +
          ' rule passed ' +
          (result.total - result.fixed) +
          ' of ' +
          result.total +
          '.' +
          (applied ? '' : ' The sample file is still unchanged.'),
      )
    }
    if (!prompt.options.includes(decision)) return
    applied = decision === 'allow'
    if (applied) {
      session.messages.push(
        turn('tool', 'Edited · reservations.js'),
        turn('tool', 'Checked · 3 sample bookings'),
      )
      stream(
        'All three checks pass. Marmalade keeps her morning nap, and the seat is yours at 10. Open the branch icon below to review the change. [How reviews work](https://github.com/jbarnell1/garden-office/blob/main/docs/GUIDE.md#check-a-pull-request)\n\n' +
          tip,
      )
    } else {
      session.messages.push(turn('note', 'Declined · Sample left unchanged'))
      stream('I left the calendar alone. You can still inspect the proposed fix. ' + tip)
    }
  }
  function send(id, text, files, token) {
    if (session.previousProvider) return
    if (
      ended ||
      id !== session.id ||
      !['idle', 'error'].includes(session.state) ||
      files.length ||
      token !== session.turn
    )
      return
    clearLimit()
    const words = text.trim().replace(/^\/(?=[a-z])/i, '')
    if (/^(?:start over|reset|replay|clear)[.!]?$/i.test(words)) return start()
    session.messages = session.messages.slice(-6)
    session.messages.push(turn('user', text))
    if (/\brelease\b/i.test(text))
      return stream(
        applied
          ? releaseReply
          : 'The edit was declined, so there is no new release. Try “start over” to review it again.',
      )
    if (/^(?:show )?(?:me )?(?:the )?(?:report|write-?up|documents?|pages?)[.!]?$/i.test(words)) return stream(sampleReport)
    if (/^(?:review|copilot|ask june|ask copilot)[.!]?$/i.test(words)) {
      session.messages.push(turn('note', 'Scripted handoff · ' + session.name + ' → June · Copilot'))
      return stream('June can check whether the order of the bookings changes the answer.', reviewQuestion)
    }
    if (/^Propose a delivery plan/m.test(text))
      return stream(
        'First, test the edges of the nap. Then review the calendar change. This fictional project stays in your browser.',
      )
    if (/^Please make this revision/m.test(text))
      return stream(
        'I can only demonstrate the window seat correction here. Try “tests” to check the boundaries.',
      )
    if (!/^Please test the changes/m.test(text) && /\b(diff|show|code|fix|change|patch)\b/i.test(text))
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
  // A fixed checkpoint carries the sample decision, never anything typed
  // into the practice chat. The new visit begins with an empty history.
  function checkpoint(id, token) {
    if (ended || session.id !== id || session.turn !== token || session.previousProvider) return
    if (session.state === 'error') return session.checkpointNote
    if (session.state !== 'idle' || session.messages.at(-1)?.type !== 'text') return
    return applied
      ? 'I changed the window seat overlap rule. Check every pair of sample bookings without editing anything.'
      : 'I left the window seat calendar unchanged. Compare the proposed overlap rule with the original. No edits.'
  }
  function simulateLimit(id, token) {
    const note = checkpoint(id, token)
    if (!note || session.state !== 'idle') return
    session.checkpoint = token.toString(16).padStart(24, '0')
    session.checkpointNote = note
    session.providerLimit = { kind: 'usage' }
    session.turn++
    session.state = 'error'
    session.messages.push(
      turn('user', 'Check all 441 pairs of bookings.'),
      turn('error', 'Simulated usage limit. The check stopped. Review the last completed step to continue.'),
    )
    paint()
  }
  function transfer(id, token) {
    const note = checkpoint(id, token)
    if (!note) return
    clearLimit()
    session.id = 'window-seat-codex'
    session.session = 'sample-codex'
    session.previousProvider = session.provider
    session.provider = 'codex'
    session.messages = [turn('user', note)]
    const { total, fixed, original } = sampleCheck(true)
    stream(
      `I checked the window seat in both booking orders. The ${applied ? 'edited' : 'proposed'} rule passed ${total - fixed} of ${total} pairs. The original missed ${original}. I made no edits.`,
    )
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
  return { start, respond, interrupt, send, clear, review, checkpoint, simulateLimit, transfer }
}

// Keep the live panel and its listeners intact. A scripted visit never
// receives the live transport, session, file picker or persisted drafts.
export const sampleCommands = async () => commands

export function demoConversation({ root, profile, name, dismiss, motion, sheet, modal, focusBack, release }) {
  const stage = root.cloneNode(false)
  const worker = profile.dataset.session
  root.replaceWith(stage)
  const sample = conversationSample({ name, motion, show })
  function show(session) {
    stage.toggleAttribute('data-demo-passed', !!session.previousProvider)
    panel.show(session)
    if (!session.previousProvider) return
    const entry = stage.querySelector('.cv-entry')
    if (session.state !== 'idle' || stage.querySelector('[data-demo-restart]')) return
    const restart = document.createElement('button')
    restart.type = 'button'
    restart.dataset.demoRestart = ''
    restart.textContent = 'Replay the example'
    restart.onclick = () => {
      if (!restart.isConnected) return
      sample.start()
      stage.querySelector('[data-chat=back]').focus({ preventScroll: true })
    }
    entry.after(restart)
  }
  function pass(source, current) {
    const note = sample.checkpoint(source.id, source.turn)
    if (!note || !current() || modal.open) return
    sheet(
      'Pass the desk',
      `<section id="demo-pass" class="chat-setup">
      <strong>${esc(name)} · Claude Code → Codex</strong>
      <small>${source.checkpoint ? 'The sample provider hit a limit. Only the last completed step carries over.' : 'Same desk, fresh conversation. Only this fictional checkpoint carries over.'}</small>
      <p data-demo-checkpoint>${esc(note)}</p>
      <small>This rehearsal runs in your browser. Nothing is sent or saved.</small>
      ${source.checkpoint ? '' : '<button type="button" class="secondary" data-demo-limit>Simulate a limit</button>'}
      <div class="between"><button type="button" class="secondary" data-demo-back>Back</button>
      <button type="button" class="primary" data-demo-pass>Try handover</button></div>
    </section>`,
    )
    const card = modal.querySelector('#demo-pass')
    card.querySelector('[data-demo-back]').onclick = () => modal.close()
    card.querySelector('[data-demo-limit]')?.addEventListener('click', () => {
      if (!card.isConnected || !modal.open || !current()) return
      modal.close()
      sample.simulateLimit(source.id, source.turn)
      stage.querySelector('[data-chat=pass]')?.focus()
    })
    card.querySelector('[data-demo-pass]').onclick = () => {
      if (!card.isConnected || !modal.open || !current()) return
      modal.close()
      sample.transfer(source.id, source.turn)
      stage.querySelector('.cv-log')?.focus({ preventScroll: true })
    }
  }
  function review(id) {
    let turn
    return reviewDesk({
      sheet,
      modal,
      name,
      demo: true,
      folder: 'Fictional project · Window seat',
      read: async () => {
        const data = sample.review()
        turn = data.turn
        return data
      },
      send: async ({ expected, text }) => {
        const current = sample.review()
        if (current.status !== 'ok' || current.turn !== turn || current.digest !== expected)
          return { status: 'changed' }
        modal.close()
        sample.send(id, text, [], turn)
        return { status: 'ok' }
      },
    })
  }
  const pages = (_id, anchor) => showDocument(anchor, { sample: true, place: 'Fictional project' })
  const panel = conversationPanel({
    root: stage,
    ...sample,
    commands: sampleCommands,
    pass,
    review,
    pages,
    dismiss: leave,
    stop: leave,
  })
  const selection = new MutationObserver(() => {
    if (profile.hidden || profile.dataset.session !== worker) clear()
  })
  selection.observe(profile, { attributes: true, attributeFilter: ['hidden', 'data-session'] })
  function clear() {
    closeExamples()
    selection.disconnect()
    window.removeEventListener('pagehide', clear)
    window.removeEventListener('hashchange', clear)
    if (modal.open && modal.querySelector('#review-desk, #demo-pass')) modal.close()
    sample.clear()
    panel.clear()
    stage.replaceWith(root)
  }
  function leave() {
    clear()
    dismiss()
    if (focusBack) focusBack()
    else document.querySelector('#people [data-person="0"]')?.focus({ preventScroll: true })
  }
  window.addEventListener('pagehide', clear)
  window.addEventListener('hashchange', clear)
  sample.start(release)
  if (focusBack) stage.querySelector('[data-chat=back]')?.focus({ preventScroll: true })
}
