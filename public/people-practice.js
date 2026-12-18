import { advice } from './staffing-advice.js'
import { request } from './api.js'
import { practiceReasons, practiceSuggestion, validPracticeReason } from './contracts-practice.js'
import { readSpecialistCard, specialistCard } from './contracts-specialist.js'
import { providerName } from './desk-choice.js'
import { esc, icon, validPortrait } from './studio-ui.js'

const ratings = { useful: 'Useful', rework: 'Needed rework', duplicate: 'Repeated work' }
const preferences = { preferred: 'Preferred', 'on-call': 'On call', retired: 'Retired', normal: 'Available' }
const counts = (row) =>
  Object.entries(ratings)
    .filter(([key]) => row[key])
    .map(([key, label]) => row[key] + ' ' + label.toLowerCase())
    .join(' · ') || 'No ratings yet.'
const empty = () => ({ useful: 0, rework: 0, duplicate: 0 })

// The sample timeline is fixed for this visit, including when it is reset.
const exampleEpoch = Date.now()

// The example lives only in this page. No actual worker, plan or message enters it.
export function practiceExample() {
  const team = 'example'
  const eligible = [
    { team, member: 0, id: 'ivy', name: 'Ivy', role: 'Lead', provider: 'codex' },
    { team, member: 1, id: 'theo', name: 'Theo', role: 'Independent reviewer', provider: 'claude' },
  ]
  let version = 1
  let profiles = [
    { ...empty(), id: 'ivy', role: 'Lead', provider: 'codex', preference: 'normal', useful: 5, rework: 1 },
    {
      ...empty(),
      id: 'theo',
      name: 'Theo',
      role: 'Independent reviewer',
      provider: 'claude',
      preference: 'normal',
      useful: 3,
      history: ['defect', 'clear', 'accepted'].map((reason, i) => ({
        rating: 'useful',
        reason,
        at: exampleEpoch - (i + 1) * 86400000,
      })),
    },
    {
      ...empty(),
      id: 'lena',
      name: 'Lena',
      role: 'Technical writer',
      provider: 'copilot',
      preference: 'on-call',
      useful: 1,
      duplicate: 2,
    },
  ]
  let week = { ...empty(), useful: 3, rework: 1 }
  let comparison = { solo: { total: 3, useful: 2 }, team: { total: 3, useful: 3 } }
  return (body) => {
    if (body.action !== 'status') {
      if (body.version !== version) return { status: 'changed' }
      if (body.action === 'clear') {
        profiles = []
        week = empty()
        comparison = undefined
        for (const row of eligible) delete row.rating
      } else if (body.action === 'rate') {
        const row = eligible.find((r) => r.team === body.team && r.member === body.member)
        if (
          !row ||
          row.rating ||
          !Object.hasOwn(ratings, body.rating) ||
          !validPracticeReason(body.rating, body.reason)
        )
          return { status: 'invalid' }
        const { id, name, provider, role } = row
        let profile = profiles.find((p) => p.id === id)
        if (!profile) {
          profile = { ...empty(), id, provider, role, preference: 'normal' }
          profiles.push(profile)
        }
        if (body.rememberName) profile.name = name
        row.rating = body.rating
        week[row.rating]++
        profile[row.rating]++
        ;(profile.history ??= []).unshift({ at: Date.now(), rating: row.rating, reason: body.reason })
      } else if (body.action === 'bring') {
        const card = readSpecialistCard(body.card)
        if (!card) return { status: 'invalid' }
        if (profiles.some((p) => samePerson(p, card))) return { status: 'duplicate' }
        profiles.push({ ...empty(), ...card, id: 'demo-' + version, preference: 'on-call' })
      } else if (body.action === 'set') {
        const profile = profiles.find((p) => p.id === body.id)
        if (!profile?.name || !Object.hasOwn(preferences, body.preference)) return { status: 'invalid' }
        profile.preference = body.preference
      } else return { status: 'invalid' }
      version++
    }
    return structuredClone({
      status: 'ok',
      version,
      eligible,
      profiles,
      week,
      comparison,
      suggestion: practiceSuggestion(profiles),
    })
  }
}

let exampleRequest
async function send(body, signal) {
  try {
    const response = await request('api/practice', {
      method: 'POST',
      cache: 'no-store',
      signal,
      headers: { 'Content-Type': 'application/json', 'X-Garden': 'practice' },
      body: JSON.stringify(body),
    })
    if (response.ok) return await response.json()
  } catch {}
  return { status: 'unavailable' }
}

export function retrospective(comparison) {
  const { solo, team } = comparison ?? {}
  if (!solo || !team || solo.total < 3 || team.total < 3)
    return 'Too few comparable ratings. A comparison needs three solo and three team outcomes with the same lead, goal and context.'
  return `You marked ${solo.useful} of ${solo.total} solo outcomes and ${team.useful} of ${team.total} team outcomes useful. Same lead, goal and context. These ratings alone can’t tell us whether adding people helped.`
}

function portrait(person, portraits) {
  const src = person.name && portraits?.[{ ivy: 0, theo: 1, lena: 3 }[person.id]]
  return validPortrait(src) ? `<img alt="" src="${src}">` : icon('sprout', 22)
}

function badge(person, portraits) {
  return `<span class="pp-face">${portrait(person, portraits)}</span>
    <span><b>${esc(person.name || person.role)}</b>
    <small>${person.name ? esc(person.role) + ' · ' : ''}${esc(providerName(person.provider))}</small></span>`
}

function summary(data, portraits) {
  const { profiles, suggestion, week } = data
  const index = profiles.findIndex((p) => p.name && p.id === suggestion?.id)
  const person = profiles[index]
  if (!person)
    return `<button class="pp-card" data-practice-week>${icon('flower-2', 24)}
      <span><b>Last seven days</b><small>${esc(counts(week))}</small></span>${icon('chevron-right')}</button>`
  const prefer = suggestion.preference === 'preferred'
  const total = person.useful + person.rework + person.duplicate
  const reason = prefer
    ? `${person.useful} of ${total} useful`
    : `${person.duplicate} of ${total} repeated work`
  return `<button class="pp-card" data-practice-suggestion="${index}">
    <span class="pp-face">${portrait(person, portraits)}</span>
    <span><b>${prefer ? 'Prefer ' : 'Keep '}${esc(person.name)}${prefer ? '' : ' on call'}?</b>
    <small>${esc(person.role)} · ${esc(reason)}</small></span>${icon('chevron-right')}</button>`
}

function list(data, tab, portraits) {
  const work = tab === 'work'
  const rows = work ? data.eligible : data.profiles
  const person = data.profiles.some((p) => p.name && p.id === data.suggestion?.id)
  return `${summary(data, portraits)}
    <div class="pp-tabs">
      <button data-practice-tab="work" aria-pressed="${work}">Returned work</button>
      <button data-practice-tab="people" aria-pressed="${!work}">Specialists</button>
    </div>
    <small>${work ? 'Only returned work appears here. You decide what helped.' : 'Your private feedback guides future suggestions in this project.'}</small>
    ${
      rows.length
        ? `<div class="pp-list">${rows
            .map(
              (row, index) =>
                `<button data-practice-${work ? 'member' : 'person'}="${index}">${badge(row, portraits)}
        <span class="pp-state">${work ? ratings[row.rating] || 'Review' : preferences[row.preference]}</span>${icon('chevron-right', 15)}</button>`,
            )
            .join('')}</div>`
        : `<p>${work ? 'No team members have returned work yet.' : 'Rate a contribution to see its history here.'}</p>`
    }
    ${work ? '' : '<button class="secondary" data-bring-specialist>Bring a specialist from another project</button>'}
    ${person ? `<button class="secondary" data-practice-week>${icon('notebook-pen')} Week in review</button>` : ''}
    <details><summary>Privacy and history</summary>
      <small>This project keeps ratings, reasons, times, roles, providers and fingerprints for matching people and briefs locally. Saving names and transferring a card with a summary are optional. Messages stay out of this record.</small>
      ${data.profiles.length ? '<button data-practice-clear>Clear practice history…</button>' : ''}
    </details>`
}

function feedback(row, known, portraits) {
  return `<div class="pp-card">${badge(row, portraits)}</div>
    ${
      row.rating
        ? `<b>You marked this work “${ratings[row.rating]}”.</b>`
        : `<form><fieldset><legend>How did this work turn out?</legend>
       ${Object.entries(ratings)
         .map(
           ([key, text]) =>
             `<label><input required type="radio" name="rating" value="${key}">${text}</label>`,
         )
         .join('')}
       </fieldset>
       <label hidden data-reason>What stood out?
         <select name="reason" aria-label="What stood out?"></select>
       </label>
       ${row.member === 0 ? '<small>This lead rating can count toward a comparison of solo and team results.</small>' : ''}
       ${known ? '' : '<label><input type="checkbox" name="rememberName">Remember this name for suggestions</label>'}
       <small>One rating per contribution. Saved locally with the time and matching identifiers. Clear all feedback in Privacy and history.</small>
       <button class="primary" type="submit" data-practice-save>Save feedback</button></form>`
    }`
}

function samePerson(a, b) {
  return a.name?.toLowerCase() === b.name.toLowerCase() && a.role === b.role && a.provider === b.provider
}

function bringCard(example) {
  return `<b>Keep someone on call</b>
    <small>Open a named specialist in another project and copy their card. Previous ratings stay separate from local advice. No conversation or access moves with them.</small>
    <form data-bring-card>
      <textarea required maxlength="200" aria-label="Specialist card" placeholder="Paste a specialist card" ${example ? 'readonly' : ''}>${example ? 'Ren · Architect · claude · 3 useful · 1 rework · 0 repeated' : ''}</textarea>
      <div data-preview aria-live="polite"></div>
      <button disabled class="primary" type="submit">Keep on call</button>
    </form>`
}

function history(person) {
  const rows = person.history ?? []
  if (!rows.length) return ''
  const date = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })
  return `<details><summary>Review evidence · ${rows.length} local ratings</summary>
    <div class="pp-history">${rows
      .map(
        ({ at, rating, reason }) =>
          `<small>${esc(date.format(at))} · ${esc(ratings[rating])}${reason ? ' · ' + esc(practiceReasons[rating][reason]) : ''}</small>`,
      )
      .join('')}</div>
    <small>These are your assessments of returned work. The original messages remain with the provider.</small>
    </details>`
}

function specialist(person, portraits) {
  const insight = advice(person)
  return `<div class="pp-card">${badge(person, portraits)}</div>
    ${insight ? '<b>' + esc(insight.title) + '</b><small>' + esc(insight.reason) + '</small>' : ''}
    <b>Your feedback · This project</b><small>${esc(counts(person))}</small>
    ${history(person)}
    ${person.prior ? `<small>From your card · ${esc(counts(person.prior))} · Excluded from local advice</small>` : ''}
    ${
      person.name
        ? `<b>For future suggestions</b>
      <small>Prefer this name and provider for matching roles. On call and retired both leave the choice to you. Current conversations stay as they are.</small>
      <div class="pp-options">${Object.entries(preferences)
        .map(
          ([key, label]) =>
            `<button data-preference="${key}" aria-pressed="${person.preference === key}">${key === 'normal' && person.preference !== key ? 'Restore' : label}</button>`,
        )
        .join('')}</div>
        <details><summary>Take a card to another project</summary>
        <small>Only the name, responsibility, provider and this project’s rating totals travel. In the other office, open Specialists and choose Bring a specialist.</small>
        <textarea readonly aria-label="Specialist card">${esc(specialistCard(person))}</textarea>
        <button class="secondary" data-copy-card>Copy card</button></details>`
        : '<small>No name saved. These ratings stay out of staffing suggestions.</small>'
    }`
}

export function peoplePractice({ sheet, back, example, portraits, profile }) {
  sheet(
    'People & practice',
    `<section id="people-practice" class="drive-sheet">
    ${example ? '<small>Fictional office · Resets on reload</small>' : ''}
    <small role="status"></small><div class="pp-body" tabindex="-1"></div>
    <button class="secondary" data-practice-back>${icon('arrow-left')} Back to HQ</button>
  </section>`,
  )
  const root = document.getElementById('people-practice')
  const modal = root.closest('dialog')
  const body = root.querySelector('.pp-body')
  const note = root.querySelector('[role=status]')
  const previous = root.querySelector('[data-practice-back]')
  const controller = new AbortController()
  const active = () => root.isConnected && modal.open && !controller.signal.aborted
  modal.addEventListener('close', () => controller.abort(), { once: true, signal: controller.signal })
  const call = example ? (exampleRequest ??= practiceExample()) : send
  const faces = example ? portraits : undefined
  let data, member, person, tab
  const leave = () => {
    controller.abort()
    back()
  }
  previous.onclick = leave
  function render(html, nested = false, focus) {
    body.innerHTML = html
    previous.innerHTML = icon('arrow-left') + (nested ? 'People & practice' : 'Back to HQ')
    previous.onclick = nested ? () => home() : leave
    const scroller = root.closest('.hq-panel') ?? modal
    scroller.scrollTop = 0
    const target = focus ? body.querySelector(focus) : body
    target.focus({ preventScroll: true })
  }
  function home(focus) {
    member = person = undefined
    tab ??= data.eligible.length ? 'work' : 'people'
    render(list(data, tab, faces), false, focus)
  }
  async function run(payload, saved = '') {
    if (!active() || body.inert) return
    body.inert = true
    previous.disabled = payload.action !== 'status'
    note.textContent = payload.action === 'status' ? 'Checking this project…' : 'Saving…'
    const result = await call(payload, controller.signal)
    if (!active()) return
    body.inert = false
    previous.disabled = false
    if (result.status !== 'ok') {
      note.textContent =
        result.status === 'changed'
          ? 'This work changed. Refresh to check again.'
          : result.status === 'full'
            ? 'History is full. See Privacy and history after refreshing.'
            : 'Couldn’t confirm the update. Refresh to see what was saved.'
      return render('<button data-practice-refresh class="secondary">Refresh</button>')
    }
    data = result
    note.textContent = ''
    if (profile) {
      person = data.profiles.find((p) => p.id === profile)
      profile = undefined
      if (person) return render(specialist(person, faces), true)
      saved = 'This specialist changed. Review the current list.'
    }
    note.textContent = saved
    home()
  }
  body.onsubmit = (event) => {
    event.preventDefault()
    if (event.target.matches('[data-bring-card]') && active()) {
      const card = event.target.querySelector('textarea').value
      if (readSpecialistCard(card))
        run({ action: 'bring', card, version: data.version }, 'Specialist kept on call.')
      return
    }
    if (!member || !active()) return
    const { rating, rememberName, reason } = event.target.elements
    run(
      {
        action: 'rate',
        version: data.version,
        team: member.team,
        member: member.member,
        rating: rating.value,
        ...(reason.value && { reason: reason.value }),
        rememberName: !!rememberName?.checked,
      },
      'Feedback saved.',
    )
  }
  body.onchange = ({ target }) => {
    if (target.name !== 'rating') return
    const group = body.querySelector('[data-reason]')
    group.hidden = false
    group
      .querySelector('select')
      .replaceChildren(
        new Option('Optional', ''),
        ...Object.entries(practiceReasons[target.value]).map(([key, label]) => new Option(label, key)),
      )
  }
  function previewCard() {
    const form = body.querySelector('[data-bring-card]')
    if (!form) return
    const value = form.querySelector('textarea').value
    const card = readSpecialistCard(value)
    const duplicate = card && data.profiles.some((p) => samePerson(p, card))
    form.querySelector('button').disabled = !card || duplicate
    form.querySelector('[data-preview]').innerHTML = !value
      ? ''
      : !card
        ? '<small>Check the complete card and try again.</small>'
        : duplicate
          ? '<small>This specialist is already here.</small>'
          : `<div class="pp-card">${badge(card)}</div><small>From this card · ${esc(counts(card.prior))}</small>`
  }
  body.oninput = previewCard
  body.onclick = (event) => {
    const button = event.target.closest('button')
    if (!button || !active() || body.inert) return
    const key = button.dataset
    note.textContent = ''
    if ('practiceRefresh' in key) return run({ action: 'status' })
    if ('bringSpecialist' in key) {
      render(bringCard(example), true, 'textarea')
      return previewCard()
    }
    if ('copyCard' in key && person) {
      const field = body.querySelector('textarea')
      field.select()
      Promise.resolve()
        .then(() => navigator.clipboard.writeText(field.value))
        .then(
          () => {
            if (field.isConnected) note.textContent = 'Specialist card copied.'
          },
          () => {
            if (field.isConnected) note.textContent = 'Use Copy on the selected card.'
          },
        )
      return
    }
    if (key.practiceTab) {
      tab = key.practiceTab
      return home(`[data-practice-tab="${tab}"]`)
    }
    if ('practiceWeek' in key)
      return render(
        `<div class="pp-card">${icon('flower-2', 24)}<span><b>Last seven days</b><small>${esc(counts(data.week))}</small></span></div>
        <b>One owner or a team?</b><p>${esc(retrospective(data.comparison))}</p>
        <small>Based on lead ratings across this project’s history. No work is rerun.</small>`,
        true,
      )
    if ('practiceMember' in key) {
      member = data.eligible[key.practiceMember]
      const known = data.profiles.some((p) => p.id === member.id && p.name)
      return render(feedback(member, known, faces), true)
    }
    if ('practicePerson' in key || 'practiceSuggestion' in key) {
      person = data.profiles[key.practicePerson ?? key.practiceSuggestion]
      return render(specialist(person, faces), true)
    }
    if (key.preference && person) {
      tab = 'people'
      return run(
        { action: 'set', version: data.version, id: person.id, preference: key.preference },
        'Staffing preference saved.',
      )
    }
    if ('practiceClear' in key)
      return render(
        `<b>Clear this project’s practice history?</b><p>This permanently removes ratings, saved names and staffing preferences.</p>
        <button class="secondary" data-practice-cancel>Cancel</button>
        <button class="primary" data-practice-confirm>Clear history</button>`,
        true,
      )
    if ('practiceCancel' in key) return home()
    if ('practiceConfirm' in key) return run({ action: 'clear', version: data.version }, 'History cleared.')
  }
  run({ action: 'status' })
}
