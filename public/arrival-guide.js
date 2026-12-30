import { esc, icon, validPortrait } from './studio-ui.js'
import { workspaceEditor } from './workspace-links.js'
import { hosts } from './core.js'

export function arrivalSummary(catalog) {
  const providers = (catalog?.installed ?? []).filter((id) => Object.hasOwn(hosts, id)).map((id) => hosts[id])
  const links = catalog?.workspaces ?? []
  const connected = links.filter((r) => !r.missing).length
  const available =
    (catalog?.rows ?? []).some((r) => r.state !== 'closed') ||
    (catalog?.recent ?? []).some((r) => !r.open && !r.missing)
  return { providers, connected, missing: links.length - connected, available }
}

// The first thing someone sees with no project open. Choosing a folder is the
// native picker's job. The example is somewhere to look around, not a default.
function frontDoor({ invite, face, desktop, beforeSwitch, visitExample }) {
  invite.classList.add('front-door')
  invite.innerHTML = `<div>${face}<h2>Where are you working today?</h2></div>
    <p>Open the folder you work in. The chats you’ve already started can take a desk there, and nothing begins until you say so.</p>
    <div class="front-offices" role="group" aria-label="Your offices" hidden></div>
    ${desktop.intake ? '<button type="button" class="secondary" data-command="home">' + icon('sprout',16) + 'Bring in my work</button>' : ''}
    <button type="button" class="primary" data-arrival="folder">${icon('folder-open', 16)}Open a folder…</button>
    <small role="status"></small>
    <button type="button" data-arrival="example">Look around the example office${icon('chevron-right', 14)}</button>`
  const choose = invite.querySelector('[data-arrival=folder]')
  const status = invite.querySelector('[role=status]')
  async function open() {
    if (choose.disabled) return
    choose.disabled = true
    status.textContent = ''
    try {
      await beforeSwitch()
      await desktop.chooseProject()
    } catch {
      status.textContent = 'Couldn’t open that folder. Try again.'
    } finally {
      choose.disabled = false
    }
  }
  // Offices with a name on the door come before a folder picker.
  const shelf = async () => {
    // The first window can finish drawing before the app has settled on it.
    await desktop.office?.()
    return (await desktop.projects?.()) ?? []
  }
  shelf()
    .then((rows) => {
      const named = rows.filter((row) => row.named)
      if (!named.length) return
      const list = invite.querySelector('.front-offices')
      list.replaceChildren(
        ...named.map((row) => {
          const button = document.createElement('button')
          button.type = 'button'
          button.dataset.office = row.key
          button.innerHTML = `<span><b dir="auto">${esc(row.name)}</b><small dir="auto">${esc(row.folder)}</small></span>${icon('chevron-right', 15)}`
          button.onclick = async () => {
            button.disabled = true
            await beforeSwitch()
            await desktop.visitProject(row.key).catch(() => {
              status.textContent = 'Couldn’t open that office. Try again.'
            })
            button.disabled = false
          }
          return button
        }),
      )
      list.hidden = false
      choose.classList.replace('primary', 'secondary')
      choose.lastChild.textContent = 'Open another folder…'
      invite.querySelector('p').textContent = 'Your people and folders are where you left them.'
    })
    .catch(() => {})
  choose.onclick = open
  invite.querySelector('[data-arrival=example]').onclick = visitExample
  return {
    open,
    show(empty, atHome) {
      invite.hidden = !atHome
    },
  }
}

// This introduction is local copy. It never submits a turn, changes trust
// settings or looks up provider histories. Every exit uses a normal office action.
export function arrivalGuide({
  invite,
  project,
  portrait,
  sheet,
  modal,
  desktop,
  chats,
  practice,
  beforeSwitch,
  visitExample,
  finished,
  remember,
  available,
  canPractice,
}) {
  const face = validPortrait(portrait) ? '<img alt="" src="' + portrait + '">' : ''
  // Without a project the office is empty and asks where the work is.
  const welcome = !project.explicit && !!desktop?.chooseProject
  if (welcome) return frontDoor({ invite, face, desktop, beforeSwitch, visitExample })
  function complete() {
    invite.hidden = true
    if (!finished()) remember()
  }
  const item = (name, label, symbol, primary = false) =>
    `<button type="button" data-arrival="${name}" class="${primary ? 'primary' : 'secondary'}">${icon(symbol, 16)}${label}</button>`
  invite.innerHTML = `<button type="button" data-intro>${face}<span>A first visit with Maya</span>${icon('chevron-right', 15)}</button>
    <button type="button" data-skip aria-label="Skip introduction" title="Skip introduction">${icon('x', 15)}</button>`
  invite.querySelector('[data-intro]').onclick = open
  invite.querySelector('[data-skip]').onclick = complete

  function open() {
    if (!available()) return
    sheet(
      'A first visit',
      `<section id="arriving">
      <div class="guide-host">${face}<div><b>Maya</b><small>Local guide · No account needed</small></div></div>
      <div data-lesson-body tabindex="-1"></div>
      <button type="button" data-end-intro>Skip introduction</button></section>`,
    )
    const root = modal.querySelector('#arriving')
    const body = root.querySelector('[data-lesson-body]')
    const here = () => modal.open && root.isConnected && available()
    root.querySelector('[data-end-intro]').onclick = () => {
      complete()
      modal.close()
    }
    const folder = desktop?.chooseProject ? item('folder', 'Open a different project…', 'folder-open') : ''
    const sample = canPractice() ? item('sample', 'Try a fictional conversation', 'sprout') : ''
    function paint(html) {
      body.innerHTML = html
      body.focus({ preventScroll: true })
      modal.scrollTop = 0
    }
    async function check() {
      paint('<p role="status">Checking this office…</p>')
      const catalog = await chats.discussion.catalog().catch(() => null)
      if (!here()) return
      const { providers, connected, missing, available: hasChats } = arrivalSummary(catalog)
      const linked = connected
        ? ' and ' + connected + ' linked ' + (connected === 1 ? 'folder' : 'folders')
        : ''
      const providerList = new Intl.ListFormat('en').format(providers)
      const manage =
        desktop?.chooseWorkspace && catalog?.workspaces
          ? item(
              'link',
              connected || missing ? 'Review workspace folders' : 'Link related folders…',
              'layers',
            )
          : ''
      // Most people arrive with work under way. Offer it before a blank desk.
      paint(`<h3>Where do you work?</h3>
        <p>You’re in <b dir="auto">${esc(project.name)}</b>${linked}. ${manage ? (project.git ? 'You can keep related repositories in this office.' : 'Git history isn’t available here. Link the repositories you want to include in planning.') : 'Each desk starts in the folder you choose.'}</p>
        ${missing ? '<small role="status">Some linked folders are unavailable. Review your workspace before continuing.</small>' : ''}
        ${providers.length ? item('bring', 'Bring in work I’ve started', 'messages-square', true) : ''}${item('next', 'Use this office', 'arrow-right', !providers.length)}${manage}${folder}${sample}
        <small>${!catalog ? 'Couldn’t check providers. You can try again at the next step.' : providers.length ? 'Found ' + esc(providerList) + ' on this computer. Sign-in is checked by each provider.' : 'No supported command-line apps found.'}</small>`)
      body.querySelector('[data-arrival=next]').onclick = () => {
        if (!here()) return
        if (!catalog) return check()
        paint(`<h3>Who shall we start with?</h3><p>Each person has a conversation. Pick their name to return to it. A request for you turns amber.</p>
          ${providers.length ? item('maya', 'Plan with Maya', 'sprout', true) : '<p>Set up Claude Code, Codex or GitHub Copilot CLI on this computer. Reopen this guide to check again.</p>'}
          ${hasChats ? item('return', 'Find a conversation', 'messages-square') : ''}
          ${providers.length ? item('chat', 'Start or resume with +', 'plus') : ''}
          ${sample}
          <small>${providers.length ? 'Review the folder and app before connecting.' : 'Practice uses a fictional project and needs no account.'}</small>
          ${item('back', 'Back to folders', 'arrow-left')}`)
      }
    }
    body.addEventListener('click', async (event) => {
      const control = event.target.closest('[data-arrival]')
      if (!control || !here() || control.disabled) return
      const action = control.dataset.arrival
      if (action === 'next') return
      if (action === 'back') return check()
      if (action === 'folder') {
        control.disabled = true
        try {
          await beforeSwitch()
          if (here()) await desktop.chooseProject()
        } catch {
          if (here()) control.textContent = 'Couldn’t open a folder. Try again'
        } finally {
          control.disabled = false
        }
        return
      }
      if (action === 'link') {
        workspaceEditor(sheet, chats.discussion.catalog, project.name, open, 'Back to Maya')
        return
      }
      if (action === 'sample' && !canPractice()) return check()
      complete()
      modal.close()
      if (action === 'sample') practice()
      if (action === 'maya') chats.askMaya()
      if (action === 'return') chats.list()
      if (action === 'bring') chats.bring()
      if (action === 'chat') chats.launch()
    })
    check()
  }
  return {
    open,
    show(empty) {
      invite.hidden = finished() || !(available() && empty)
    },
  }
}
