import { esc, icon } from './studio-ui.js'
import { cloudAddress, cloudId, cloudLimits, continueCommand } from './contracts-cloud.js'

const answers = {
  sent: 'Sent. The reply appears on the session’s page.',
  uncertain: 'Couldn’t confirm that it was sent. Open the session and look before you send it again.',
  missing: 'Claude couldn’t find that session on this account. Check its link.',
  archived: 'That session is archived and takes no more messages.',
  refused: 'Claude Code didn’t send it. Check that you’re signed in to claude.ai in Claude Code.',
  absent: 'Install Claude Code on this computer to send messages.',
  old: 'Update Claude Code to send messages.',
  busy: 'The last message is still being sent.',
  changed: 'That session is no longer saved here.',
}

/** What the kite outside says, if one is flying. */
export const kiteTitle = (rows) =>
  !rows.length ? undefined : rows.length === 1 ? rows[0].name + ' · In the cloud' : rows.length + ' cloud sessions'

// Sessions running on Anthropic's computers. The office can open one, pass it
// a message, or show how to carry on with it here. It never reads one.
export function cloudVisits({ sheet, modal, call, bring, changed }) {
  let rows = []
  const keep = (next) => {
    rows = next
    changed(rows)
  }
  const request = async (body) => {
    const result = await call(body)
    if (result.rows) keep(result.rows)
    return result
  }

  function card(row, { say, repaint }) {
    const el = document.createElement('article')
    el.className = 'cloud-row'
    el.innerHTML = `<div class="cloud-head"><b dir="auto">${esc(row.name)}</b><button type="button" class="ws-link" data-web-link="${cloudAddress(row.id)}">Open</button></div>
      <div class="cloud-actions"><button type="button" data-write aria-expanded="false">${icon('messages-square', 15)} Send a message</button><button type="button" data-here aria-expanded="false">${icon('git-branch', 15)} Continue here</button><button type="button" data-remove aria-label="Remove ${esc(row.name)}">Remove</button></div>
      <form hidden><label>Message<textarea rows="3" maxlength="${cloudLimits.text}" dir="auto"></textarea></label><button type="submit" class="primary" disabled>Send to the cloud</button></form>
      <section data-steps hidden>
        <ol><li>Commit or stash your changes. The folder moves to the session’s branch.</li>
        <li>In a terminal in that folder, run <code>${continueCommand(row.id)}</code> <button type="button" data-copy>Copy</button></li>
        <li>Close it there, then <button type="button" data-bring>bring it to a desk</button></li></ol>
        <small>You get a separate copy. Work done here doesn’t go back to the cloud session.</small>
      </section>`
    const get = (selector) => el.querySelector(selector)
    const form = get('form')
    const field = get('textarea')
    const send = get('[type=submit]')
    const fold = (button, part) => {
      part.hidden = !part.hidden
      button.setAttribute('aria-expanded', String(!part.hidden))
    }
    get('[data-write]').onclick = (e) => {
      fold(e.currentTarget, form)
      if (!form.hidden) field.focus()
    }
    get('[data-here]').onclick = (e) => fold(e.currentTarget, get('[data-steps]'))
    get('[data-copy]').onclick = async () => {
      try {
        await navigator.clipboard.writeText(continueCommand(row.id))
        say('Copied.')
      } catch {
        say('Couldn’t copy it. Select the command instead.')
      }
    }
    get('[data-bring]').onclick = bring
    field.oninput = () => (send.disabled = !field.value.trim())
    form.onsubmit = async (e) => {
      e.preventDefault()
      if (send.disabled) return
      send.disabled = field.disabled = true
      say('Sending…')
      let status = 'uncertain'
      try {
        ;({ status } = await request({ action: 'send', id: row.id, text: field.value }))
      } catch {}
      field.disabled = false
      if (status === 'sent') field.value = ''
      send.disabled = !field.value.trim()
      say(answers[status] ?? answers.uncertain)
    }
    get('[data-remove]').onclick = async () => {
      try {
        await request({ action: 'remove', id: row.id })
        repaint()
        say('Removed from this office. The session itself is untouched.')
      } catch {
        say('Couldn’t remove it. Try again.')
      }
    }
    return el
  }

  async function open() {
    sheet(
      'Cloud sessions',
      `<section class="chat-setup" id="cloud-sessions">
        <p>Claude sessions that run on Anthropic’s computers. The office keeps their links, not their messages.</p>
        <div data-rows></div>
        <form data-new><label>Session link<input name="link" autocomplete="off" spellcheck="false" placeholder="claude.ai/code/session_…" required></label>
        <label>Name <small>Optional</small><input name="name" maxlength="${cloudLimits.name}" autocomplete="off" dir="auto"></label>
        <button type="submit" class="primary">Add session</button></form>
        <small role="status" data-say></small>
      </section>`,
    )
    const root = modal.querySelector('#cloud-sessions')
    const say = (text) => (root.querySelector('[data-say]').textContent = text)
    const add = root.querySelector('[data-new]')
    const repaint = () => {
      const kept = root.querySelector('[data-rows]')
      kept.replaceChildren(...rows.map((row) => card(row, { say, repaint })))
    }
    add.onsubmit = async (e) => {
      e.preventDefault()
      const link = add.elements.link.value
      if (!cloudId(link)) return say('Paste a link like claude.ai/code/session_… or its session ID.')
      try {
        const { status } = await request({ action: 'add', link, name: add.elements.name.value })
        if (status === 'full') return say('An office holds up to ' + cloudLimits.saved + '. Remove one first.')
        add.reset()
        repaint()
        say('Added. A kite flies in the garden while you have one.')
      } catch {
        say('Couldn’t save it. Try again.')
      }
    }
    repaint()
    try {
      await request({ action: 'list' })
      if (root.isConnected) repaint()
    } catch {
      say('Couldn’t read the saved sessions.')
    }
  }
  return { open, refresh: () => request({ action: 'list' }).catch(() => {}), get rows() { return rows } }
}
