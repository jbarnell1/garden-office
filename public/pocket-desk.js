import { officeLink } from './pocket-link.js'
import { icon } from './studio-ui.js'

const phonePage = 'https://jbarnell1.github.io/garden-office/pocket.html'
const countsOnly =
  'Your phone sees four totals for this project — working, waiting, idle and errors. Names, messages and controls stay here.'
const privateCodes =
  'Keep both codes private. They may contain local network addresses, and your clipboard may sync across devices.'
const phone = `<label>Open this page on your phone
  <textarea data-pocket-url readonly rows="2" spellcheck="false">${phonePage}</textarea></label>`
const intro = `<div class="pk-badge">${icon('eye')} Read-only · One phone</div>
  <p>${countsOnly}</p>
  <p>Use your own devices on the same trusted network. Pair within five minutes. Sharing ends after one hour.</p>
  ${phone}
  <small>${privateCodes}</small>
  <button type="button" class="primary" data-pocket-start>Make a pairing code</button>`
const cancel = '<button type="button" class="secondary" data-pocket-stop>Cancel pairing</button>'
const exchange = `${phone}
  <label>1. Paste this invite on your phone and choose <b>Create answer</b>
    <textarea data-pocket-invite readonly rows="2" spellcheck="false"></textarea>
  </label>
  <button type="button" class="secondary" data-pocket-copy>${icon('copy')} Copy pairing code</button>
  <small>${privateCodes}</small>
  <label>2. Paste your phone’s private answer here
    <textarea data-pocket-answer rows="2" maxlength="32768" autocomplete="off" spellcheck="false" autocorrect="off" autocapitalize="off"></textarea>
  </label>
  <button type="button" class="primary" data-pocket-accept disabled>Compare phrases</button>
  ${cancel}`
const compare = `<p>Compare every group with the phrase on your phone. If any differ, cancel pairing.</p>
  <strong tabindex="-1" data-pocket-phrase></strong>
  <p>${countsOnly}</p>
  <small>Closing this window after approval keeps sharing on. Open Pocket view again to stop.</small>
  <button type="button" class="primary" data-pocket-approve>Phrases match · Share counts</button>
  ${cancel}`
const sharing = `<div class="pk-badge">${icon('radio')} Sharing with one phone</div>
  <p>${countsOnly}</p>
  <p>Close this window to keep sharing. Return here to stop early. Sharing ends automatically one hour after approval.</p>
  <button type="button" class="secondary" data-pocket-stop>Stop sharing</button>`
const unavailable = 'Could not pair here. Use a browser with WebRTC on a trusted local network.'
const badAnswer = 'Could not use that answer. Start again and paste the full answer from your phone.'

export function pocketDesk({ modal, sheet, changed }) {
  let current, root, observer
  const visible = () => modal.open && root?.isConnected && modal.contains(root)
  const field = (key) => root.querySelector('[data-pocket-' + key + ']')
  function display(phase, markup, message = '') {
    if (!visible()) return
    root.dataset.phase = phase
    root.innerHTML = '<div role="status" data-pocket-note></div>' + markup
    field('note').textContent = message
    modal.scrollTop = 0
    if (!['intro', 'active', 'ended'].includes(phase)) changed()
  }
  function end(session, message) {
    if (!session || current !== session) return
    current = undefined
    session.link?.close()
    display('ended', intro, message)
    changed()
  }
  function stopSharing() {
    end(current, current?.approved ? 'Sharing stopped.' : 'Pairing canceled.')
  }
  // A different tool can replace the sheet without closing its dialog.
  // Never leave an unapproved exchange running behind another panel.
  function release() {
    if (visible()) return
    observer?.disconnect()
    root?.replaceChildren()
    root = undefined
    if (!current?.approved) stopSharing()
  }
  modal.addEventListener('close', release)

  function showing(session, phase) {
    return current === session && visible() && root.dataset.phase === phase
  }
  async function start() {
    if (current) return
    const session = { approved: false }
    current = session
    display('starting', cancel, 'Preparing a private code…')
    try {
      session.link = officeLink({
        invite(code) {
          if (!showing(session, 'starting')) return
          display('exchange', exchange)
          field('invite').value = code
          field('answer').oninput = () => {
            field('accept').disabled = !field('answer').value.trim()
          }
        },
        compare(phrase) {
          if (!showing(session, 'checking')) return
          display('compare', compare)
          field('phrase').textContent = phrase
          field('phrase').focus({ preventScroll: true })
        },
        ended() {
          const message = showing(session, 'starting')
            ? unavailable
            : showing(session, 'checking')
              ? badAnswer
              : 'Pairing ended. Start again with a new code.'
          end(session, session.approved ? 'Sharing ended.' : message)
        },
      })
      await session.link.start()
    } catch {
      end(session, unavailable)
    }
  }
  async function copy(session) {
    const input = field('invite')
    try {
      await navigator.clipboard.writeText(input.value)
      if (showing(session, 'exchange')) field('note').textContent = 'Pairing code copied.'
    } catch {
      if (!showing(session, 'exchange')) return
      input.focus()
      input.select()
      field('note').textContent = 'Code selected. Copy it with your keyboard.'
    }
  }
  async function accept(session) {
    const code = field('answer').value.trim()
    if (!code) return
    display('checking', cancel, 'Connecting to your phone…')
    try {
      await session.link.accept(code)
    } catch {
      end(session, badAnswer)
    }
  }
  function approve(session) {
    if (!session.link.approve()) return end(session, 'Pairing expired. Make a new code.')
    if (session !== current) return
    session.approved = true
    display('active', sharing)
    changed()
  }
  function open() {
    if (visible()) return
    release()
    sheet('Pocket view', '<section id="pocket-desk"></section>')
    root = modal.querySelector('#pocket-desk')
    observer = new MutationObserver(release)
    observer.observe(modal, { childList: true, subtree: true })
    root.onclick = (event) => {
      if (!visible()) return
      const target = event.target.closest('button')
      if (!target || target.disabled) return
      if (target === field('start')) return start()
      if (!current) return
      if (target === field('stop')) return stopSharing()
      if (target === field('copy')) return copy(current)
      if (target === field('accept')) return accept(current)
      if (target === field('approve') && showing(current, 'compare')) approve(current)
    }
    if (current?.approved) display('active', sharing)
    else display('intro', intro)
  }
  return {
    open,
    // A project change also invalidates a setup that hasn't opened a link.
    // Close only our own sheet, never a replacement from a different tool.
    stop() {
      if (visible()) modal.close()
      release()
      stopSharing()
    },
    get active() {
      return !!current?.approved
    },
    update(counts) {
      if (current?.approved) current.link.update(counts)
    },
  }
}
