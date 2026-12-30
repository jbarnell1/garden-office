import { esc, icon, validPortrait } from './studio-ui.js'
import { hosts } from './core.js'
import {
  organize,
  adjustLocally,
  placements,
  nameOk,
  roleOk,
  aliasProposal,
  fromAdvice,
} from './contracts-home.js'

const btn = (act, label, main = false) =>
  `<button type="button" class="${main ? 'primary' : 'secondary'}" data-home="${act}">${label}</button>`
const options = (list, selected) =>
  list
    .map(
      ([id, name]) => `<option value="${esc(id)}" ${id === selected ? 'selected' : ''}>${esc(name)}</option>`,
    )
    .join('')
const habits = [
  ['once', 'This time'],
  ['person', 'Remember this person'],
  ['suggest', 'Suggest this folder next time'],
  ['auto', 'Show matching arrivals automatically'],
]
const status = { observed: 'At original host', active: 'At desk', recent: 'Saved link' }
const label = (r) => hosts[r.provider] ?? 'Session'
const count = (n, one, many = one + 's') => n + ' ' + (n === 1 ? one : many)
const editor = (r, offices) => `<form class="hr-editor">
  <label>Desk name<input name="person" value="${esc(r.name)}" required maxlength="32"></label>
  <label>Role<input name="role" value="${esc(r.role)}" maxlength="72" placeholder="Optional"></label>
  <label>Office<select name="office" required>${options([['', 'Choose an office'], ...offices.map((o) => [o.id, o.name])], r.office)}</select></label>
  <label>Next time<select name="remember">${options(r.activity === false ? habits.slice(0, 2) : habits, r.remember)}</select></label>
  <label class="hr-check"><input type="checkbox" name="hq" ${r.hq ? 'checked' : ''}>Keep a shortcut at Headquarters</label>
  <small>${esc(label(r))} · ${esc(r.folder)} · ${esc(status[r.status] ?? 'Unverified')}. A shortcut keeps the original folder and permissions. Automatic display only uses activity you’ve already allowed.</small>
  <div class="hr-buttons"><button class="primary">Save adjustment</button>${btn('dismiss', 'Cancel')}${btn('exclude', 'Leave out')}</div></form>`

export function homeReview({
  sheet,
  modal,
  request,
  manual,
  visit,
  terminal,
  portrait,
  demo,
  changed,
  advice,
}) {
  let generation = 0
  return async function open(pins = false) {
    const seq = ++generation
    sheet(
      pins ? 'At Headquarters' : 'Bring in my work',
      '<section id="home-review" class="chat-setup"><p role="status">Checking the offices you’ve connected…</p></section>',
    )
    const root = modal.querySelector('#home-review')
    const current = () => seq === generation && root.isConnected && modal.open
    const face = portrait()
    let data,
      rows,
      editing,
      adjusting,
      busy = false,
      message = '',
      outcome,
      expanded = false,
      habitsOpen = false,
      wise = false
    const officeName = (id) => data.offices.find((o) => o.id === id)?.name ?? 'Choose an office'
    const intro = (
      words,
    ) => `<div class="hr-maya">${validPortrait(face) ? '<img alt="" src="' + face + '">' : icon('sprout', 30)}<div>
      <strong>Maya · Reception${demo ? ' · Fictional example' : ''}</strong><p>${esc(words)}</p></div></div>`
    function say(text) {
      const el = root.querySelector('[role=status]')
      if (el) el.textContent = text
    }
    async function send(body) {
      if (busy) return
      busy = true
      root.setAttribute('aria-busy', 'true')
      try {
        return await request(body)
      } catch {
        return null
      } finally {
        busy = false
        root.removeAttribute('aria-busy')
      }
    }
    async function refresh(text = '') {
      const result = await send({ action: 'discover' })
      if (!current()) return
      if (result?.status !== 'ok') {
        root.innerHTML =
          intro('I couldn’t check your offices. Your work is still where you left it.') +
          btn('refresh', 'Try again')
        return
      }
      data = result
      rows = organize(data)
      message = text
      outcome = editing = adjusting = wise = undefined
      render()
    }
    function group(o, entries, i) {
      const image = ['studio', 'dawn', 'coast'][i % 3]
      return `<section class="hr-building"><div class="hr-roof">
        <img src="assets/office-${image}.webp" alt=""><div><h3 dir="auto">${esc(o.name)}</h3>
        <small>${count(entries.length, 'person', 'people')}</small></div></div>
        ${entries.map(entry).join('')}</section>`
    }
    function entry(r) {
      const shortcut = r.origin && r.office && r.origin !== r.office
      return `<button type="button" class="hr-row" data-home="${pins || outcome ? 'visit' : 'edit'}" data-row="${rows.indexOf(r)}">
        <i>${esc(Array.from(r.name || '?')[0])}</i><span><b dir="auto">${esc(r.name)} ${r.hq ? icon('sprout', 14) : ''}</b>
        <small dir="auto">${esc([label(r), r.role || r.folder].filter(Boolean).join(' · '))}</small>
        ${expanded || shortcut || pins ? `<small>${esc(r.folder)} · ${esc(status[r.status])}</small><small>${esc(shortcut ? 'Shortcut to ' + officeName(r.origin) : r.reason)}</small>` : ''}</span>
        ${icon('chevron-right', 14)}</button>`
    }
    function render(focus) {
      if (!current()) return
      const people = rows.filter((r) =>
        pins ? r.placed && r.hq : outcome ? outcome.applied.includes(r.id) : r.included,
      )
      const aside = rows.filter((r) => !r.included)
      const groups = data.offices
        .map((o) => ({ o, entries: people.filter((p) => p.office === o.id) }))
        .filter((g) => g.entries.length)
      const skipped = Number(data.skipped) || 0
      const text = pins
        ? people.length
          ? 'Here’s who you wanted close by. Pick a person to visit their original office.'
          : 'Keep a shortcut here when you arrange your people.'
        : outcome
          ? count(people.length, 'placement') +
            ' saved' +
            (outcome.stale.length
              ? '. ' +
                outcome.stale.length +
                ' changed while we were looking. Check again before placing them.'
              : '. Everyone’s conversation stays with its original host.')
          : !rows.length
            ? 'I couldn’t verify any sessions here yet. Open a folder or connect a host to get started.'
            : !people.length
              ? 'Choose who to bring in. I’ve kept recent conversations separate.'
              : 'I’d group ' +
                count(people.length, 'person', 'people') +
                ' in ' +
                count(groups.length, 'office') +
                '. Choose a name to adjust the plan.'
      root.innerHTML = intro(text) + `<div role="status" class="hr-notice">${esc(message)}</div>`
      if (editing) {
        root.insertAdjacentHTML('beforeend', editor(editing, data.offices))
      } else if (wise) {
        root.insertAdjacentHTML(
          'beforeend',
          `<form class="hr-advice"><h3>Ask Maya to sort these</h3>
          <p>One optional Claude Code turn with tools off. Only these aliases, folder relationships and any hints you type will be shared. Names stay here.</p>
          ${rows.map((r, i) => `<label>p${i} · ${esc(r.name)}<input name="p${i}" maxlength="72" placeholder="Optional role hint"></label>`).join('')}
          <details><summary>What Claude Code will see</summary><pre></pre></details>
          <small>Codex and Copilot sessions can be organized locally. They don’t have a verified isolated intake turn here.</small>
          <div class="hr-buttons"><button class="primary">Review one turn</button>${btn('dismiss', 'Stay local')}</div></form>`,
        )
        const preview = () => {
          root.querySelector('pre').textContent = JSON.stringify(payload(), null, 2)
        }
        root.querySelector('form').oninput = preview
        preview()
      } else {
        const hasReview = !pins && !outcome
        const rules = data.rules ?? []
        root.insertAdjacentHTML(
          'beforeend',
          `${
            adjusting
              ? `<form class="hr-adjust">
            <input aria-label="Tell Maya what to change" maxlength="400" placeholder="Keep the reviewer at HQ" required>
            <button class="primary">Update plan</button></form>
            <small>Try “Move Iris to Concierge”, “workerThree handles deployments” or “Leave out Orca Cleaning”. Local suggestions only.</small>`
              : ''
          }
          <div class="hr-groups" data-count="${groups.length}">${groups.map(({ o, entries }, i) => group(o, entries, i)).join('')}</div>
          ${hasReview && aside.length ? `<details class="hr-more"><summary>Recent, unassigned or left out (${aside.length})</summary>${aside.map(entry).join('')}</details>` : ''}
          ${hasReview ? `<p class="hr-foot">${demo ? 'Two unmatched shell windows stay out.' : skipped ? count(skipped, 'source') + ' unavailable. ' : ''} Only verified connections are shown. No messages or terminal contents are read.</p>` : ''}
          <div class="hr-buttons">${hasReview && people.length ? btn('apply', 'Looks good', true) : ''}
          ${hasReview && rows.length ? btn('adjust', adjusting ? 'Done adjusting' : 'Let’s adjust') : ''}
          ${outcome && terminal ? btn('terminal', 'Open terminal', true) : ''}
          ${pins ? btn('all', 'Arrange people', true) : ''}
          ${!pins && data.receipt ? btn('undo', outcome ? 'Undo' : 'Undo last review') : ''}
          ${outcome || !people.length ? btn('refresh', 'Check again') : ''}
          ${hasReview && manual ? btn('manual', data.offices.length ? 'Choose folders myself' : 'Open a folder…') : ''}
          ${outcome ? btn('close', 'Done') : ''}</div>
          ${hasReview && (rows.length || rules.length) ? `<div class="hr-links">${rows.some((r) => r.placed) ? btn('directory', 'Visit saved desks') : ''}${btn('detail', expanded ? 'Fewer details' : 'See what I found')}${advice ? btn('advice', 'Ask Maya to sort') : ''}${btn('habits', 'Arrival rules')}${people.length ? btn('refresh', 'Refresh') : ''}</div>` : ''}
          ${
            hasReview && habitsOpen
              ? `<section class="hr-habits"><p>Matching arrivals use only connected folders. Choose a name to remember a placement.</p>
          ${btn('pause', data.paused ? 'Resume suggestions' : 'Pause suggestions')}
          ${rules.map((r, i) => `<p>${esc(r.name || label(r))} · ${esc(r.folder)} · ${esc(habits.find(([id]) => id === r.remember)?.[1] || '')} → ${esc(officeName(r.office))} <button data-home="forget" data-rule="${i}">Forget</button></p>`).join('')}</section>`
              : ''
          }`,
        )
      }
      root
        .querySelector(focus ?? (editing || adjusting || wise ? 'input' : '.primary'))
        ?.focus({ preventScroll: true })
    }
    const payload = () =>
      aliasProposal(
        { offices: data.offices, candidates: rows },
        Object.fromEntries(new FormData(root.querySelector('form'))),
      )
    root.onsubmit = async (event) => {
      event.preventDefault()
      if (busy) return
      if (editing) {
        const { person, role, office, hq, remember } = Object.fromEntries(new FormData(event.target))
        if (!nameOk(person) || !roleOk(role))
          return say('Use a short name with letters, spaces, numbers, dots or dashes.')
        Object.assign(editing, {
          name: person.trim(),
          role: role.trim(),
          office,
          hq: !!hq,
          remember,
          included: true,
          reason: 'Your adjustment',
        })
        editing = null
        message = 'Updated the proposal. Nothing applied yet.'
      } else if (wise) {
        busy = true
        say('Waiting for the reviewed turn…')
        const reply = await advice(payload()).catch(() => null)
        busy = false
        if (!current()) return
        const next = fromAdvice(rows, data.offices, reply)
        if (!next?.length || !reply?.length)
          return say('No verified changes. Your local proposal is still here.')
        rows = next
        wise = false
        message = 'Review Maya’s suggestions before applying.'
      } else {
        const result = adjustLocally(rows, data.offices, event.target.querySelector('input').value)
        rows = result.rows
        message = result.missed.length
          ? 'I couldn’t place every change. Choose a person to adjust them directly.'
          : 'Updated the proposal. No work launched.'
      }
      render()
    }
    root.onclick = async (event) => {
      const b = event.target.closest('[data-home]')
      if (!b || busy) return
      const { home, row, rule } = b.dataset
      message = ''
      if (home === 'directory') {
        outcome = { applied: rows.filter((r) => r.placed).map((r) => r.id), stale: [] }
        adjusting = false
      }
      if (home === 'refresh') return refresh()
      if (home === 'close') return modal.close()
      if (['manual', 'terminal', 'visit'].includes(home)) {
        modal.close()
        return home === 'visit' ? visit(rows[row]) : home === 'manual' ? manual() : terminal()
      }
      if (home === 'all') return open()
      if (home === 'edit') editing = rows[row]
      if (home === 'advice') wise = true
      if (home === 'exclude') {
        editing.included = false
        editing = undefined
      }
      if (home === 'dismiss') editing = wise = undefined
      if (home === 'adjust') adjusting = !adjusting
      if (home === 'detail') expanded = !expanded
      if (home === 'habits') habitsOpen = !habitsOpen
      if (['apply', 'undo', 'pause', 'forget'].includes(home)) {
        const action =
          home === 'apply'
            ? {
                action: 'apply',
                revision: data.revision,
                requestId: crypto.randomUUID(),
                placements: placements(rows),
              }
            : home === 'undo'
              ? { action: 'undo', receipt: data.receipt }
              : home === 'pause'
                ? { action: 'pause', paused: !data.paused }
                : { action: 'forget', id: data.rules[rule]?.id }
        const result = await send(action)
        if (result?.status === 'ok') changed?.()
        if (!current()) return
        if (result?.status === 'full')
          return say(
            'The directory is full. Forget an older placement under Arrival rules, then check again.',
          )
        if (result?.status !== 'ok')
          return say('I couldn’t confirm those changes. Check again before retrying.')
        if (home === 'apply') {
          outcome = result
          data.receipt = result.receipt
          adjusting = false
        } else if (home === 'pause') data.paused = !data.paused
        else
          return refresh(
            home === 'forget'
              ? 'Rule forgotten.'
              : result.conflicts
                ? 'Kept later edits. Other placements were undone.'
                : 'Review undone. All conversations are intact.',
          )
      }
      render()
    }
    await refresh()
  }
}
