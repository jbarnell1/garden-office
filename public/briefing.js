import { icon, esc } from './studio-ui.js'
import { timeText } from './profile.js'
import { copyBriefing } from './return-story.js'

const groups = [
  ['needs', 'Needs you', 'hand'],
  ['decisions', 'Desk questions', 'messages-square'],
  ['ready', 'Ready for review', 'git-pull-request'],
  ['blocked', 'Blocked', 'hourglass'],
  ['check', 'Check in host', 'history'],
]
const subject = (row) => [row.name || 'Desk ' + row.seat, row.ticket].filter(Boolean).join(' · ')
const label = (count, noun) => count + ' ' + noun + (count === 1 ? '' : 's')

export function invitation(story, offline, morning) {
  const { needs, ready, blocked, check, partial, moments, decisions = [] } = story
  const reports = ready.length + blocked.length + decisions.length
  const urgent = needs[0]
  const visible = !!(
    urgent ||
    reports ||
    check.length ||
    offline ||
    morning ||
    (story.invited && moments.length)
  )
  const heading = offline
    ? 'Last known activity'
    : urgent
      ? urgent.name +
        (urgent.kind === 'permission'
          ? ' needs approval'
          : urgent.kind === 'question'
            ? ' has a question'
            : ' needs you') +
        (urgent.ticket ? ' · ' + urgent.ticket : '')
      : morning
        ? 'Morning check'
        : reports
          ? [
              decisions.length && label(decisions.length, 'desk question'),
              ready.length && ready.length + ' ready',
              blocked.length && blocked.length + ' blocked',
            ]
              .filter(Boolean)
              .join(' · ')
          : check.length
            ? 'Check in host'
            : 'Since your last visit'
  const detail = offline
    ? 'Offline'
    : needs.length > 1
      ? '+' + (needs.length - 1) + ' more'
      : partial && morning
        ? 'Partial history'
        : urgent
          ? 'Visit'
          : 'View'
  return { visible, heading, detail, urgent }
}

export function attentionRail(story, disconnected, morning, selectedId) {
  const $ = (s) => document.querySelector(s)
  const card = invitation(story, disconnected, morning)
  const rail = $('#returnRail'),
    badge = $('#catchup'),
    more = $('#moreNeeds')
  rail.hidden = !card.visible
  const visit = card.urgent?.personId
  const direct = visit && selectedId !== visit && !disconnected
  badge.classList.toggle('urgent', !!card.urgent)
  if (direct) {
    delete badge.dataset.act
    badge.dataset.visit = visit
  } else {
    delete badge.dataset.visit
    badge.dataset.act = 'briefing'
  }
  const content =
    icon(card.urgent ? 'hand' : morning ? 'sunrise' : 'book-open', 17) +
    `<span>${esc(card.heading)}</span>` +
    (direct ? icon('chevron-right', 15) : `<b>${esc(card.detail === 'Visit' ? 'Details' : card.detail)}</b>`)
  if (badge.innerHTML !== content) badge.innerHTML = content
  more.hidden = !direct
  more.title = 'Open recent activity'
  more.setAttribute('aria-label', 'Open recent activity · ' + story.needs.length + ' waiting')
  more.innerHTML = story.needs.length > 1 ? '+' + (story.needs.length - 1) + ' more' : icon('history', 16)
}

// No private note text in the folded rows or clipboard default.
// The source timestamp stays visible even after a worker leaves.
export function briefingMarkup(
  story,
  { office, offline, now, canTour, savedTour, returnable, windows, morning, round = '' },
) {
  const rowMarkup = (row, group) => {
    const id = row.personId
    const assigned = id && office.assigned[id]
    const target = row.parentId || id
    const visit = assigned && !offline
    const go = target && !offline && returnable.has(target)
    const name = esc(subject(row))
    const who = esc(
      [subject(row), row.worktreeLabel, assigned && 'Desk ' + assigned].filter(Boolean).join(' · '),
    )
    const visitAttrs =
      visit && `data-visit="${esc(id)}" data-brief-id="${esc(row.id)}" aria-label="Visit ${who}"`
    // An owner question stays on the local board. Omit it from copy controls
    // and session-return actions, even if that worker has a live terminal.
    if (group === 'decisions') {
      const meta = [row.worktreeLabel, row.label, timeText(row.at, now)].filter(Boolean).join(' · ')
      return `<li class="brief-line"><div>
        ${visit ? `<button class="brief-desk" ${visitAttrs}><strong>${name}</strong>${icon('chevron-right', 13)}</button>` : `<strong>${name}</strong>`}
        <small>${esc(meta)}</small></div>
        ${!offline && !row.linked ? `<button data-decision="${esc(row.id)}" aria-haspopup="dialog" aria-label="Answer ${who}">Answer</button>` : ''}
      </li>`
    }
    const title =
      group === 'needs' && !row.stale && go && visit
        ? `<button class="brief-desk" ${visitAttrs}><strong>${name}</strong>${icon('chevron-right', 13)}</button>`
        : `<strong>${name}</strong>`
    const native = windows ? 'Terminal' : 'Pane'
    const meta = [row.worktreeLabel, row.source, timeText(row.at, now)].filter(Boolean).join(' · ')
    return `<li class="brief-line">
      <label><input type="checkbox" value="${esc(row.id)}" aria-label="Include ${who} in copy" ${row.stale ? '' : 'checked'}></label>
      <div>${title}
        <span>${esc(row.label)}</span><small>${esc(meta)}</small></div>
      ${
        go
          ? `<button data-return="${esc(returnable.get(target))}" data-brief-id="${esc(row.id)}" aria-label="${native} for ${who}" title="Return to the original session">${native} ${icon('arrow-up-right', 14)}</button>`
          : visit
            ? `<button ${visitAttrs}>Visit ${icon('chevron-right', 14)}</button>`
            : ''
      }
      </li>`
  }
  const sections = groups.filter(([key]) => story[key]?.length)
  const hint = offline
    ? 'Connection lost. Check each host for current requests.'
    : [
        (morning || story.coverage !== 'Recent activity') && story.coverage,
        story.partial && story.oldest && 'Oldest saved item ' + timeText(story.oldest, now),
      ]
        .filter(Boolean)
        .join(' · ')
  return `<section id="briefing">
    ${hint && !(round && !story.oldest) ? `<small class="brief-hint">${esc(hint)}</small>` : ''}
    ${
      sections
        .map(
          ([
            key,
            title,
            image,
          ]) => `<details data-group="${key}" ${key === 'needs' || (key === 'decisions' && !story.needs.length) ? 'open' : ''}>
      <summary>${icon(image)}<strong>${title}</strong><b>${story[key].length}</b>${icon('chevron-down', 15)}</summary>
      <ol>${story[key].map((row) => rowMarkup(row, key)).join('')}</ol>
    </details>`,
        )
        .join('') ||
      (round
        ? ''
        : `<p>${story.oldest ? 'No recent requests or review reports.' : 'No recent history available.'}</p>`)
    }
    ${round}
    <small role="status" id="journalStatus"></small>
    ${canTour ? `<button data-act="story" class="primary">${icon('messages-square', 16)} ${savedTour ? 'Resume standup' : 'Standup · ' + label(story.moments.length, 'update')}</button>` : ''}
    <div class="duo">
      <button class="secondary" data-act="journal">${icon('history', 16)} History</button>
      ${sections.some(([key]) => key !== 'decisions') ? `<button class="secondary" data-preview>${icon('copy', 16)} Copy as text</button>` : ''}
    </div>
    <div class="brief-copy" hidden>
      <small>Review selected items. Names and note text stay private.</small>
      <label class="with-ticket"><input type="checkbox" data-include-tickets> Include ticket keys</label>
      <textarea aria-label="Copy preview" rows="6" readonly></textarea>
      <button class="secondary" data-copy>Copy selection</button>
    </div>
    </section>`
}

// Several helpers can share one parent terminal. Keep focus on the same
// request, falling back to its desk if the original grant has expired.
export function briefingFocus(controls, focused) {
  if (!focused) return
  const match = controls.find(
    (el) =>
      el.tagName === focused.tagName &&
      (el.tagName === 'SUMMARY'
        ? el.parentNode.dataset.group === focused.parentNode?.dataset?.group
        : el.tagName === 'INPUT'
          ? el.value === focused.value
          : JSON.stringify(el.dataset) === JSON.stringify(focused.dataset)),
  )
  const request = focused.dataset.briefId
  if (match || !request || !focused.dataset.return) return match
  return controls.find((el) => el.dataset.visit && el.dataset.briefId === request)
}

export function showBriefing(sheet, story, options, refresh = false) {
  const previous = document.getElementById('briefing')
  if (refresh && !previous) return
  const open = new Set([...(previous?.querySelectorAll('details[open]') || [])].map((d) => d.dataset.group))
  const selected = new Map(
    [...(previous?.querySelectorAll('.brief-line input') || [])].map((i) => [i.value, i.checked]),
  )
  const previewing = refresh && !previous.querySelector('.brief-copy').hidden
  const withTickets = refresh && previous.querySelector('[data-include-tickets]').checked
  const focused = document.activeElement
  const scroll = previous?.closest('dialog')?.scrollTop || 0
  sheet(options.morning ? 'Morning check' : 'Recent activity', briefingMarkup(story, options))
  const panel = document.getElementById('briefing')
  const box = panel.querySelector('.brief-copy')
  const preview = panel.querySelector('[data-preview]')
  const area = panel.querySelector('textarea')
  const copy = panel.querySelector('[data-copy]')
  const includeTickets = panel.querySelector('[data-include-tickets]')
  includeTickets.checked = withTickets
  const rows = groups.flatMap(([key]) => (key === 'decisions' ? [] : story[key]))
  const sync = () => {
    if (!preview) return
    const marked = new Set([...panel.querySelectorAll('.brief-line input:checked')].map((i) => i.value))
    const picked = rows.filter((r) => marked.has(r.id))
    area.value = picked.length
      ? copyBriefing(picked, story, Date.now(), includeTickets.checked)
      : 'Select rows to include.'
    copy.disabled = !picked.length
    copy.textContent = 'Copy selection'
  }
  if (refresh) {
    for (const d of panel.querySelectorAll('details')) d.open = open.has(d.dataset.group)
    for (const i of panel.querySelectorAll('.brief-line input')) i.checked = selected.get(i.value) ?? false
    box.hidden = !previewing || !preview
    const match = briefingFocus([...panel.querySelectorAll('input, button, summary, textarea')], focused)
    match?.focus({ preventScroll: true })
    panel.closest('dialog').scrollTop = scroll
  }
  if (!preview) return
  sync()
  panel.onchange = sync
  preview.onclick = () => {
    box.hidden = !box.hidden
    if (!box.hidden) area.focus()
  }
  copy.onclick = async () => {
    try {
      await navigator.clipboard.writeText(area.value)
      copy.textContent = 'Copied'
    } catch {
      area.focus()
      area.select()
      copy.textContent = 'Selected · Copy manually'
    }
  }
}
