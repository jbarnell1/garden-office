import { briefFingerprint } from './team-preview.js'
import { intakeGoal, proposedJobs } from './intake-prompt.js'
import { chooseSeat, nextName, providerChoices, providerName } from './desk-choice.js'
import { conversationLimits, validProvider } from './contracts-conversation.js'
import {
  briefProblem,
  dependencyLabel,
  minimumTurns,
  teamLimits,
  teamProblem,
  validTeamSize,
} from './contracts-team.js'
import { esc, icon } from './studio-ui.js'
import { folderChoices, folderPanel, withTeamFolder } from './team-folders.js'
import {
  agreement,
  experimentChoice,
  experimentEntry,
  experimentForm,
  experimentPanel,
  recoveredExperiment,
  trialFolders,
} from './team-experiment.js'

import { workShape, suggestedTurns } from './work-shape.js'
import { advice } from './staffing-advice.js'
import { practiceRole } from './contracts-practice.js'

const rank = (i, n) => (!i ? 'Lead' : i === n - 1 ? 'Independent reviewer' : 'Specialist')
const assignment = (role, index, count) => {
  const position = rank(index, count)
  return role.startsWith(position) ? role : position + ' · ' + role
}
const number = (n, word) => n + ' ' + word + (n === 1 ? '' : word === 'launch' ? 'es' : 's')
export { minimumTurns }

function projectFolders(ctx, catalog) {
  const folders = ctx.trees.length
    ? ctx.trees.filter((t) => !t.missing).map((t) => ({ id: t.current ? null : t.id, label: t.label }))
    : [{ id: null, label: ctx.folder }]
  for (const link of catalog?.workspaces ?? []) {
    if (!link.missing) folders.push({ id: link.id, label: link.label + ' · ' + link.path, workspace: true })
  }
  return folders
}

export function suggestTeam({ goal, size, jobs }, project, ctx, catalog, profiles = []) {
  const provider =
    catalog.installed.find((id) => validProvider(id) && id !== 'copilot') ??
    catalog.installed.find(validProvider)
  if (!provider) throw Error('Connect Claude Code, Codex or Copilot on this computer first.')
  if (!projectFolders(ctx).some((t) => t.id === null))
    throw Error('Reconnect the current folder before planning a team.')
  const live = catalog.rows.filter((r) => r.state !== 'closed')
  const occupied = new Map(ctx.occupied)
  const seats = []
  while (seats.length < Math.min(teamLimits.members, conversationLimits.active - live.length)) {
    const seat = chooseSeat(occupied, live)
    if (!seat) break
    seats.push(seat)
    occupied.set(seat, true)
  }
  const available = seats.length
  const { count: automatic, roles: goalRoles, reason } = workShape(goal)
  const count = size === 'auto' ? Math.min(automatic, available) : size
  if (!validTeamSize(count) || count > available)
    throw Error('Choose a smaller team or end a conversation to make room.')
  if (size === 'auto' && automatic > 1 && count === 1)
    throw Error('An independent review needs a second desk. Free a desk or explicitly choose one person.')
  const titles = [...new Set([...goalRoles, ...(project?.roles ?? []).map((r) => r.title)])].filter(
    (t) => t && !/^(?:Project lead|Reviewer|Reserve \d+)$/.test(t),
  )
  const leadSkill = goalRoles.length ? titles.shift() : ''
  const lead = leadSkill ? 'Lead · ' + leadSkill : 'Lead'
  const names = new Map(ctx.occupied)
  live.forEach((r) => names.set(r.id, r))
  const assigned = new Set([...names.values()].map((row) => row.name?.toLowerCase()))
  // Hold named specialists out of the generic rotation. A preference only
  // fills a matching job, never a new seat or a provider that isn't installed.
  for (const p of profiles) {
    if (p.name && p.preference !== 'normal') names.set('reserved-' + p.id, { name: p.name })
  }
  let preferred = 0,
    caution
  const members = []
  for (let i = 0; i < count; i++) {
    const seat = seats[i]
    const role =
      jobs?.length === count
        ? rank(i, count) + ' · ' + jobs[i]
        : i === 0
          ? count === 1
            ? lead + ' · Complete the work and verify the result'
            : lead + ' · Own the first task, integrate results and request review'
          : i === count - 1
            ? 'Independent reviewer · Check the result against the goal and report gaps'
            : titles[i - 1] || 'Contributor ' + i
    const family = practiceRole({ role }, i, count)
    const pick = profiles.find(
      (p) =>
        p.preference === 'preferred' &&
        p.name &&
        p.role === family &&
        !assigned.has(p.name.toLowerCase()) &&
        catalog.installed.includes(p.provider),
    )
    const name = pick?.name ?? nextName(names, seat)
    assigned.add(name.toLowerCase())
    if (pick) {
      preferred++
      const hint = advice(pick)
      if (hint && !caution) caution = pick.name + ' · ' + hint.reason
    }
    const member = { seat, name, role, provider: pick?.provider ?? provider, tree: null }
    names.set(seat, member)
    members.push(member)
  }
  const turns = suggestedTurns(count)
  const explanation =
    jobs?.length === count
      ? 'Roles proposed in conversation. Each person starts at a fresh desk.'
      : size !== 'auto'
        ? 'You chose the team size.'
        : automatic > count
          ? 'Fewer desks are free. The lead covers remaining tasks.'
          : reason
  return {
    members,
    explanation:
      explanation +
      (preferred ? ' Preferred specialists matched by role. Check their providers.' : '') +
      (caution ? ' ' + caution : ''),
    minutes: 30,
    turns,
  }
}

const briefMessages = {
  brief:
    'Enter a goal and keep each part of the brief within ' +
    teamLimits.brief.toLocaleString('en-US') +
    ' characters.',
  controls: 'Remove hidden control characters from the brief.',
}
const seatProblem = 'A desk filled up. Return to the brief and suggest a new team.'
const providerProblem = 'Select an installed provider.'

export function planProblem(data, ctx, catalog) {
  const { members } = data
  const issue = teamProblem(data)
  if (issue) {
    if (issue === 'turns')
      return 'Choose ' + minimumTurns(members.length) + ' to ' + teamLimits.turns + ' turns across the team.'
    return {
      ...briefMessages,
      size: 'Choose 1 to ' + teamLimits.members + ' people.',
      minutes: 'Choose 1 to ' + teamLimits.minutes + ' minutes.',
      name: 'Use a letter or number first in each name. Spaces, periods, hyphens and underscores are allowed.',
      duplicate: 'Use a different name for each person.',
      role: 'Give each person a single-line role of up to ' + teamLimits.role + ' characters.',
      provider: providerProblem,
      seat: seatProblem,
    }[issue]
  }
  const folders = projectFolders(ctx, catalog)
  for (const m of members) {
    if (!catalog.installed.includes(m.provider)) return providerProblem
    if ((m.workspace && m.autoTree) || !folders.some((t) => t.id === m.tree && t.workspace === m.workspace))
      return 'A folder is unavailable. Review the team again.'
    if (chooseSeat(ctx.occupied, catalog.rows, m.seat) !== m.seat) return seatProblem
  }
}

function briefSummary(data) {
  return `<div class="tp-brief"><b>Goal</b><p>${esc(data.goal)}</p>
    ${data.context ? `<b>Shared context</b><p>${esc(data.context)}</p>` : ''}</div>`
}

export function reviewTeam(data, locations, warnings = [], quick = false, origin = '') {
  const { members, turns, minutes } = data
  if (
    !Array.isArray(locations) ||
    locations.length !== members.length ||
    locations.some((l) => !l?.folder || !l?.binary)
  )
    throw Error('Could not verify every application and folder.')
  const groups = new Map()
  const folders = new Map()
  locations.forEach(({ folder, binary }, i) => {
    const key = JSON.stringify([folder, binary, members[i].provider])
    if (!groups.has(key)) groups.set(key, { folder, binary, rows: [] })
    groups.get(key).rows.push({ ...members[i], role: assignment(members[i].role, i, members.length) })
    if (!folders.has(folder)) folders.set(folder, [])
    folders.get(folder).push(members[i].name)
  })
  const shared = [...folders.values()]
    .filter((names) => names.length > 1)
    .map((names) => esc(new Intl.ListFormat('en').format(names)) + ' share a folder.')
  const count = members.length
  const workspaceNotice = members.some((m) => m.workspace)
    ? '<small class="tp-caution">Each desk starts in its chosen folder. Goals, messages and results can cross linked projects. Check each folder and its provider settings.</small>'
    : ''
  if (quick) {
    const people = [...groups.values()]
      .map(
        ({ folder, binary, rows }) =>
          `<div class="tp-location"><strong>${esc(providerName(rows[0].provider))}</strong>
       ${rows.map((m) => `<div><b>${esc(m.name)}</b> · ${esc(m.role)}${m.autoTree ? `<small> · ${esc(m.autoBranch)} · ${esc(m.autoHead.slice(0, 12))}</small>` : ''}</div>`).join('')}
       <code>${esc(folder)}</code><code>${esc(binary)}</code></div>`,
      )
      .join('')
    return `<h2 tabindex="-1">${count === 1 ? 'One owner' : 'A team of ' + count}</h2>
      ${origin ? '<small>' + esc(origin) + ' · Fresh desks</small>' : ''}
      <p class="tp-request">${esc(data.goal)}</p>
      ${data.context ? '<details><summary>Shared context · ' + data.context.length + ' characters</summary><p class="tp-request">' + esc(data.context) + '</p></details>' : ''}
      ${people}
      ${workspaceNotice}
      ${shared.length ? '<small class="tp-caution">' + shared.join(' ') + '</small>' : ''}
      ${warnings.length ? '<small class="tp-caution">' + esc(warnings.join(' · ')) + '</small>' : ''}
      <small>${count > 1 ? 'The lead can start teammates and share the goal, context and results across providers.' : 'The lead will receive the goal and any shared context.'} Attachments stay in the original chat. Up to ${number(turns, 'automatic turn')} in ${number(minutes, 'minute')}. You can pause or stop.</small>
      <small>Starting confirms you trust these folders and apps. Provider permissions and hooks apply. Work can edit files, run commands and use your plan.${members.some((m) => m.provider === 'claude') ? ' Claude skips its folder trust dialog.' : ''}</small>
      <small role="status"></small>
      <div class="tp-controls"><button type="button" class="secondary" data-back>Edit plan</button>
      <button type="button" class="primary" data-start>Approve and start</button></div>`
  }
  return `<h2 tabindex="-1">Review before starting</h2>
    ${briefSummary(data)}
    ${data.experiment ? agreement(data.experiment) : ''}
    <div class="tp-limits"><strong>Automatic work · ${number(turns, 'turn')} total · ${number(minutes, 'minute')}</strong>
    <small>Up to ${number(count, 'launch')} and ${number(count, 'worker')} at once. Your direct messages stay outside this count. These limits do not cap spending. Check each provider’s plan and usage controls before approving.</small></div>
    ${[...groups.values()]
      .map(
        ({ folder, binary, rows }) => `<div class="tp-location">
      <strong>${providerName(rows[0].provider)}</strong>
      ${rows.map((m) => `<div>Desk ${m.seat} · <b>${esc(m.name)}</b> · ${esc(m.role)}${m.autoTree ? `<small>Auto · ${esc(m.autoBranch)} · ${esc(m.autoHead.slice(0, 12))}</small>` : ''}</div>`).join('')}
      <small>Working folder</small><code>${esc(folder)}</code>
      <small>Application</small><code>${esc(binary)}</code></div>`,
      )
      .join('')}
    ${shared.length ? '<p class="tp-caution">' + shared.join(' ') + ' Coordinate edits to the same files.</p>' : ''}
    ${warnings.length ? '<small class="tp-caution">' + esc(warnings.join(' · ')) + '</small>' : ''}
    ${workspaceNotice || (folders.size > 1 ? '<small>Worktrees keep edits separate. Plan how to combine and review them. The office does not merge changes.</small>' : '')}
    <p>The lead starts first. ${count > 1 ? 'Other workers can start automatically. The goal and context are shared. Team messages and results can pass automatically between providers. ' : ''}Work may continue until the limits are reached or you stop it. Switching projects automatically pauses new sends. Active turns can finish.</p>
    <p>Each application uses your account and its own permissions. Project settings and hooks may run commands, change files and use your plan.</p>
    <small>Starting replaces this project’s local team summary. It keeps the time, desk numbers, role categories, providers and reply status. No names or messages are saved in the summary.</small>
    ${members.some((m) => m.provider === 'copilot') ? '<small>GitHub Copilot CLI uses the ACP preview. Check your CLI sign-in and project trust before starting.</small>' : ''}
    ${members.some((m) => m.provider === 'claude') ? '<small>Claude Code skips its usual folder trust dialog in this mode. Check the paths above.</small>' : ''}
    <label class="chat-save"><input type="checkbox" data-trust>I trust these folders and applications and approve this plan.</label>
    <small role="status"></small><div class="tp-controls"><button class="secondary" data-back>Back</button>
    <button class="primary" data-start disabled>Start lead</button></div>`
}

const briefForm = (source, trials) => `<form autocomplete="off" class="tp-goal">
    <h2 class="tp-heading" tabindex="-1">${icon('sprout', 21)} <span>${source ? 'Review a suggestion from ' + source : 'Start with a shared goal'}</span></h2>
    <label>What should the team accomplish?
      <textarea name="goal" rows="4" maxlength="${teamLimits.brief}" required spellcheck="false" placeholder="Find why bookings overlap, fix the issue and add a regression test."></textarea>
    </label>
    <details><summary>Shared context · optional</summary>
      <label>Constraints, references or handoff notes<textarea name="context" maxlength="${teamLimits.brief}" rows="3" spellcheck="false"></textarea></label>
    </details>
    <label>Team size<select name="size"><option value="auto">Recommend a size</option>
      ${Array.from({ length: teamLimits.members }, (_, i) => `<option value="${i + 1}">${i ? i + 1 + ' people' : '1 person'}</option>`).join('')}
    </select></label>
    <small>Start with one owner. Ask for independent review or name distinct tasks to do in parallel. Nothing starts until you approve.</small>
    <details><summary>Compare staffing · optional</summary>
      <label class="chat-save"><input name="baseline" type="checkbox">Run one lead as a comparison</label>
      <small>Overrides the suggested size for this trial. Uses a timed assignment with no helpers. For ordinary work leave this off. No repeat runs are scheduled.</small>
    </details>
    ${experimentEntry(trials)}
    <small role="status"></small>
    <button class="primary" type="submit">Review suggestion ${icon('arrow-right')}</button>
  </form>`

function rosterForm(draft, ctx, catalog, experiment) {
  const { members, minutes, turns, explanation } = draft
  const n = members.length
  const folders = projectFolders(ctx, catalog)
  return `<form autocomplete="off" class="tp-roster">
    <h2 tabindex="-1">Meet the team</h2><small>${esc(explanation)} Open a desk to make changes.</small>
    ${folders.some((f) => f.workspace) ? '<small>Choose a linked folder at a desk to include it. Each worker starts a new conversation.</small>' : ''}
    ${experiment ? experimentForm(trialFolders(ctx)) : folderPanel(members, ctx)}
    ${members
      .map(
        ({ name, role, seat, provider, tree }, i) => `<details class="tp-person">
      <summary><span class="tp-seat">${seat}</span><span><strong>${esc(name)}</strong><small></small></span>${folders.length > 1 ? '<span class="tp-tree"></span>' : ''}${icon('chevron-down')}</summary>
      <fieldset><legend>${rank(i, n)} · Desk ${seat}</legend>
        <label>Name<input name="nickname" value="${esc(name)}" maxlength="${conversationLimits.name}" required></label>
        <label>Provider<select name="provider">${providerChoices(catalog.installed)
          .map(
            (p) =>
              `<option value="${p}" ${p === provider ? 'selected' : ''} ${catalog.installed.includes(p) ? '' : 'disabled'}>${providerName(p)}</option>`,
          )
          .join('')}</select></label>
        <label>Role<textarea name="role" rows="2" maxlength="${teamLimits.role}" required>${esc(role)}</textarea></label>
        <label>Folder<select name="tree">${folders
          .map(
            (t) =>
              `<option value="${esc(t.id ?? '')}" ${!t.workspace && t.id === tree ? 'selected' : ''}>${esc(t.label)}</option>`,
          )
          .join('')}</select></label>
      </fieldset></details>`,
      )
      .join('')}
    <details class="tp-advanced"><summary>Advanced · Automatic delegation</summary>
    <div class="tp-budget">
      <label>Minutes<input name="minutes" type="number" step="1" min="1" max="${teamLimits.minutes}" value="${minutes}" required></label>
      <label>Automatic turns<input name="turns" type="number" step="1" min="${minimumTurns(n)}" max="${teamLimits.turns}" value="${turns}" required></label>
    </div>
    <small>${n > 1 ? `At least ${minimumTurns(n)} turns for the lead, helpers and final summary. ` : ''}The clock keeps running while paused. These limits do not cap spending.</small></details>
    <small role="status"></small><div class="tp-controls"><button type="button" class="secondary" data-back>Back</button>
    <button class="primary" type="submit">Review plan</button></div>
  </form>`
}

function rewindPlanner(root, modal) {
  const surface = root.closest?.('.hq-panel') ?? modal
  surface.scrollTop = 0
}

function teamDraft({ root, ctx, active, call, catalog, plan, watch, solo, profiles }, suggestion, route) {
  root.innerHTML = briefForm(suggestion?.source, trialFolders(ctx()))
  const brief = root.querySelector('form')
  if (suggestion) {
    // Suggestions can fill a brief and propose a size, never approve it.
    brief.elements.goal.value = suggestion.goal
    brief.elements.context.value = suggestion.context
    if (suggestion.size) brief.elements.size.value = String(suggestion.size)
    brief.querySelector('details').open = !!suggestion.context
    brief.querySelector('.tp-heading').focus({ preventScroll: true })
  }
  const change = (section) => {
    for (const page of root.children) page.hidden = page !== section
    rewindPlanner(root, root.closest('dialog'))
    section.querySelector('h2,textarea')?.focus({ preventScroll: true })
  }
  function lock(form, busy) {
    for (const el of form.elements) el.disabled = busy
    form.setAttribute('aria-busy', String(busy))
  }
  let current
  let quick = !!route?.suggest
  brief.onsubmit = async (e) => {
    e.preventDefault()
    if (!active() || brief.hidden || brief.getAttribute('aria-busy') === 'true') return
    const note = brief.querySelector('[role=status]')
    const { goal, context, size } = brief.elements
    const baseline = brief.elements.baseline.checked
    const experiment = brief.elements.experiment.checked
    const request = {
      goal: goal.value.trim(),
      context: context.value.trim(),
      size: baseline ? 1 : size.value === 'auto' ? 'auto' : Number(size.value),
    }
    const issue = briefProblem(request.goal, request.context)
    if (issue) {
      note.textContent = request.goal ? briefMessages[issue] : 'Enter a shared goal.'
      goal.focus()
      return
    }
    if (experiment) {
      if (baseline || request.size === 1) {
        note.textContent = 'An experiment needs an independent reviewer. Choose at least two people.'
        return
      }
      quick = false
      if (request.size === 'auto') request.size = Math.max(2, workShape(request.goal).count)
    } else if (!suggestion && !baseline && request.size === 'auto' && workShape(request.goal).count > 1)
      quick = true
    lock(brief, true)
    note.textContent = 'Checking available desks and project activity…'
    try {
      if (
        !baseline &&
        !quick &&
        !experiment &&
        (request.size === 1 || (request.size === 'auto' && workShape(request.goal).count === 1))
      ) {
        return solo(request)
      }
      const [hosts, project, people] = await Promise.all([
        catalog(),
        plan(request.size).catch(() => null),
        profiles?.().catch(() => []),
      ])
      if (!active()) return
      const installed = hosts.installed
      const preferred = quick && route?.provider
      const choices =
        preferred && installed.includes(preferred)
          ? { ...hosts, installed: [preferred, ...installed.filter((p) => p !== preferred)] }
          : hosts
      if (quick && route?.jobs && !baseline && request.size === route.jobs.length) request.jobs = route.jobs
      const draft = suggestTeam(request, project, ctx(), choices, people)
      if (preferred && installed.includes(preferred)) draft.members[0].provider = preferred
      if (baseline)
        draft.explanation = 'One lead for comparison. Rate the outcome in HQ before dismissing the team.'
      if (experiment)
        draft.explanation = 'Someone does the work and someone else checks it, in one trial folder.'
      current?.remove()
      root.insertAdjacentHTML('beforeend', rosterForm(draft, ctx(), hosts, experiment))
      const form = (current = root.lastElementChild)
      const rows = [...form.querySelectorAll('.tp-person fieldset')]
      rows.forEach((row, i) => {
        row.oninput = () => {
          const { nickname, provider, role, tree } = row.elements
          const summary = row.previousElementSibling
          summary.querySelector('strong').textContent =
            (nickname.value.trim() || 'Name') + ' · ' + providerName(provider.value)
          const label = role.value.trim()
          const badge = summary.querySelector('.tp-tree')
          const folder = tree.selectedOptions[0].textContent
          if (badge && !badge.hasAttribute('data-auto')) badge.textContent = folder
          summary.querySelector('small').textContent =
            assignment(label, i, rows.length) + (badge ? '' : ' · ' + folder)
        }
        row.oninput()
      })
      form.addEventListener(
        'invalid',
        (event) => {
          const details = event.target.closest('details')
          if (details) details.open = true
        },
        true,
      )
      const members = () =>
        rows.map(({ elements: f }, i) =>
          withTeamFolder(
            {
              seat: draft.members[i].seat,
              name: f.nickname.value.trim(),
              role: f.role.value.trim(),
              provider: f.provider.value,
            },
            f.tree.value || null,
            hosts,
          ),
        )
      change(form)
      const folders = folderChoices({
        form,
        ctx,
        active,
        catalog,
        hosts,
        members,
        update(i, pick) {
          const row = rows[i]
          const badge = row.previousElementSibling.querySelector('.tp-tree')
          badge.toggleAttribute('data-auto', !!pick)
          if (pick)
            badge.textContent =
              'Auto · ' + row.elements.tree.selectedOptions[0].textContent + ' · ' + pick.autoBranch
          row.oninput()
        },
      })
      const trial = experiment && experimentChoice(form)
      form.querySelector('[data-back]').onclick = () => {
        quick = false
        folders.clear()
        note.textContent = 'Suggesting again replaces your roster edits.'
        change(brief)
      }
      form.onsubmit = async (event) => {
        event.preventDefault()
        if (!active() || form.hidden || form.getAttribute('aria-busy') === 'true') return
        const message = form.querySelector('[role=status]')
        const data = {
          goal: request.goal,
          context: request.context,
          minutes: form.elements.minutes.valueAsNumber,
          turns: form.elements.turns.valueAsNumber,
          members: folders.selection(),
        }
        if (!data.members) {
          form.classList.remove('tp-checking')
          return
        }
        const problem = planProblem(data, ctx(), hosts)
        if (problem) {
          form.classList.remove('tp-checking')
          message.textContent = problem
          return
        }
        if (trial) {
          const { terms, issue } = trial.read(data)
          if (issue) {
            message.textContent = issue
            return
          }
          data.experiment = terms
        }
        message.textContent = 'Checking folders and applications…'
        lock(form, true)
        try {
          const { goal, context, ...scope } = data
          const previewData = quick ? { ...scope, briefHash: await briefFingerprint(goal, context) } : data
          if (!active() || !form.isConnected) return
          const preview = await call({ action: 'preview', ...previewData })
          if (!active() || !form.isConnected) return
          if (!preview.confirm) throw Error('The plan could not be verified.')
          message.textContent = ''
          const warnings = folders.warnings()
          folders.clear()
          if (preview.experiment) {
            // Show the exact context and revisions that approval will share.
            data.context = preview.context
            data.experiment = { ...data.experiment, ...preview.experiment }
          }
          approve(form, data, preview, warnings, quick)
        } catch (err) {
          message.textContent = err.message
        } finally {
          form.classList.remove('tp-checking')
          lock(form, false)
        }
      }
      if (quick) {
        form.classList.add('tp-checking')
        form.querySelector('[role=status]').textContent = 'Checking folders and applications…'
        await folders.ready
        if (active() && form.isConnected && !form.hidden) form.requestSubmit()
      }
    } catch (err) {
      note.textContent = err.message
    } finally {
      lock(brief, false)
    }
  }
  // Only a human-authored goal can skip the brief. A provider reply
  // remains separate reference material through preview and dispatch.
  if (quick) brief.requestSubmit()

  function approve(form, data, preview, warnings, direct) {
    const page = document.createElement('section')
    page.className = 'tp-review'
    const origin = route?.jobs
      ? 'Roles proposed in chat'
      : route?.provider
        ? 'Office suggestion from your message'
        : ''
    page.innerHTML = reviewTeam(data, preview.locations, warnings, direct, origin)
    root.append(page)
    const trust = page.querySelector('[data-trust]')
    const start = page.querySelector('[data-start]')
    const back = page.querySelector('[data-back]')
    const note = page.querySelector('[role=status]')
    change(page)
    back.onclick = () => {
      quick = false
      page.remove()
      change(form)
    }
    if (direct && route?.back) {
      const cancel = document.createElement('button')
      cancel.type = 'button'
      cancel.dataset.cancelReview = ''
      cancel.textContent = route.label
      cancel.onclick = () =>
        active() && !start.disabled && route.back({ goal: data.goal, context: data.context })
      page.append(cancel)
    }
    if (trust)
      trust.onchange = () => {
        start.disabled = !trust.checked
      }
    start.onclick = async () => {
      if (
        !active() ||
        !page.isConnected ||
        start.disabled ||
        (!direct && (!trust?.checked || trust.disabled))
      )
        return
      start.disabled = back.disabled = true
      if (trust) trust.disabled = true
      note.textContent = 'Starting the lead…'
      try {
        const result = await call({
          action: 'start',
          confirm: preview.confirm,
          trusted: true,
          ...(direct && { goal: data.goal, context: data.context }),
        })
        if (active()) watch(result.team)
      } catch (error) {
        note.textContent = error.message + ' Reopen the team view to check its status before trying again.'
        back.disabled = false
        start.hidden = true
      }
    }
  }
}

// Read only while the status sheet is visible. An explicit user operation
// supersedes any slower status request. Never retry an operation on a timer.
export function teamUpdates({
  team,
  call,
  active,
  render,
  warn,
  schedule = setTimeout,
  cancel = clearTimeout,
}) {
  const id = team.id
  let timer,
    version = 0,
    busy = false,
    stale = false,
    closed = false
  const live = () => !closed && active()
  function clear() {
    cancel(timer)
    closed = true
    version++
  }
  function later() {
    if (live() && (stale || !team.finished)) timer = schedule(() => run('status'), 2000)
  }
  async function run(action) {
    if (!live() || busy || (stale && action !== 'status' && action !== 'stop')) return
    if (action !== 'status') {
      if (
        (action === 'pause' && team.budget.state !== 'running') ||
        (action === 'resume' && team.budget.state !== 'paused') ||
        (action === 'stop' && !['running', 'paused'].includes(team.budget.state)) ||
        (action === 'dismiss' && !team.finished) ||
        !['pause', 'resume', 'stop', 'dismiss'].includes(action)
      )
        return
      busy = true
    }
    cancel(timer)
    const request = ++version
    try {
      const response = await call(action === 'status' ? { action } : { action, id })
      if (!live() || request !== version) return
      if (response.team?.id !== id) {
        clear()
        render(null, action)
        return
      }
      team = response.team
      stale = false
      render(team)
    } catch (err) {
      if (live() && request === version) {
        stale = true
        warn(err.message, action)
      }
    } finally {
      if (request === version) {
        busy = false
        later()
      }
    }
  }
  render(team)
  later()
  return {
    run,
    clear,
    get stale() {
      return stale
    },
  }
}

const setText = (node, value) => {
  if (node.textContent !== value) node.textContent = value
}
// Use confirmed returns, not worker prose or the bounded activity list.
export function teamEvidence({ members, evidence }) {
  if (members.length < 2 || !evidence?.leadReplied) return ''
  const { contributors, review } = evidence
  if (!contributors && review === 'none') return 'No teammate replies recorded.'
  const specialistCount = members.length - 2
  if (specialistCount === 1 && contributors === 1 && review === 'returned')
    return 'The specialist and reviewer both replied.'
  let specialist = ''
  if (specialistCount === 1)
    specialist = contributors ? 'Specialist replied. ' : 'No specialist reply recorded. '
  if (specialistCount > 1) specialist = contributors + ' of ' + specialistCount + ' specialists replied. '
  const label = {
    none: 'No reviewer reply recorded.',
    requested: 'Review requested. No reply recorded yet.',
    returned: 'Reviewer replied.',
    earlier: 'More work was assigned after the reviewer replied.',
    parallel: 'The reviewer was asked alongside other workers. Check the combined result.',
    incomplete: 'Review incomplete.',
  }[review]
  return specialist + (label || 'Review status unknown.')
}

export function teamBlock({ budget, events, evidence }) {
  if (!['running', 'paused'].includes(budget.state))
    return evidence?.leadReplied === false
      ? 'No final lead reply recorded. Check team activity before dismissing.'
      : ''
  const blocked = events.findLast((e) => e.state === 'blocked')
  if (!(evidence?.incomplete ?? blocked)) return ''
  const reason = blocked ? blocked.to + ' · ' + blocked.text : 'An assignment did not finish.'
  const recovery = !budget.remaining.turns
    ? 'Save your results before stopping.'
    : budget.state === 'paused'
      ? 'Resume continues queued work only. Check team activity before starting over.'
      : 'This step won’t retry. Check team activity before starting over.'
  return reason + ' ' + recovery
}

function teamAdvice({ budget, finished, recoveryUnavailable }, blocked) {
  const { state, remaining, unconfirmed } = budget
  if (unconfirmed) return number(unconfirmed, 'session') + ' still awaiting confirmation of closure.'
  if (recoveryUnavailable) return 'The local team summary stopped updating. Check each desk before leaving.'
  if (blocked && ['paused', 'running'].includes(state)) return 'Active turns and the clock continue.'
  if (state === 'paused') return 'New messages are paused. Active work and the clock continue.'
  if (state === 'running')
    return remaining.turns
      ? 'Visit a desk to read results or answer requests. Switching projects pauses new sends.'
      : 'Automatic delegation has ended. You can still talk to an open desk.'
  return finished ? 'All team sessions have ended.' : 'Waiting for team sessions to close.'
}

export function teamHeading({ budget, members, events, evidence }) {
  if (budget.state !== 'running')
    return (
      { paused: 'Team paused', stopped: 'Team stopped', expired: 'Time is up', failed: 'Team interrupted' }[
        budget.state
      ] || 'Team status'
    )
  if (members.some((m) => m.state === 'waiting')) return 'Waiting for you'
  if (members.some((m) => m.state === 'starting')) return 'Opening a desk'
  if (budget.active.turns) return 'Team at work'
  if (evidence?.incomplete) return 'Assignment incomplete'
  const last = events.at(-1)
  if (
    evidence?.leadReplied ??
    (last?.state === 'answered' && last.from === members[0].name && last.to === 'Office')
  )
    return 'Lead replied'
  if (!budget.remaining.turns) return 'Available for follow-up'
  return 'Team ready'
}
function showEvents(root, events) {
  const rows = root.querySelector('.tp-events')
  const count = root.querySelector('[data-count]')
  setText(count, events.length ? 'Team activity · ' + events.length : 'Waiting for the first update')
  // Keep expanded details and keyboard focus when a new handoff arrives.
  // Update existing rows in place if their delivery state changes.
  while (rows.children.length > events.length) rows.lastElementChild.remove()
  events.forEach(({ from, to, state, text }, i) => {
    let row = rows.children[i]
    if (!row) {
      row = document.createElement('details')
      row.innerHTML = '<summary><b></b><small></small></summary><p></p>'
      rows.append(row)
    }
    const route = [from, to].filter(Boolean).join(' → ') || 'Office'
    const body = row.lastElementChild
    if (body.textContent !== text || row.dataset.route !== route) row.open = false
    row.dataset.route = route
    row.dataset.delivery = state
    setText(row.querySelector('b'), route)
    setText(row.querySelector('small'), state)
    setText(body, text)
  })
}

function teamStatus({ root, modal, team, active, call, visit, context }) {
  root.innerHTML = `<section class="tp-live">
    <div class="tp-limits">
      <h2 tabindex="-1" data-state></h2><details class="tp-usage"><summary>Delegation details</summary><b data-counts></b><small data-active></small></details>
    </div>
    <small data-feedback aria-live="polite"></small><small data-advice></small><small role="status" data-offline></small>
    <div class="tp-controls">
      <button class="secondary" data-control="pause">Pause</button><button class="secondary" data-control="resume">Resume</button>
      <button class="secondary" data-stop>Stop team</button>
      <button class="secondary" data-control="dismiss">Dismiss team</button>
    </div>
    <div class="tp-confirm" hidden>
      <b>Stop the team?</b>
      <p>Only these team sessions will close. Save any results first. Changes already made may remain.</p>
      <div class="tp-controls"><button class="secondary" data-cancel>Cancel</button>
       <button class="primary" data-control="stop">Stop team</button></div>
    </div>
    ${team.experiment ? '<div class="tp-trial"></div>' : ''}
    <details><summary>Goal and context</summary>${briefSummary(team)}</details>
    <div class="tp-members"></div>
    <b data-count></b><div class="tp-events"></div>
  </section>`
  rewindPlanner(root, modal)
  const get = (s) => root.querySelector(s)
  const buttons = [...root.querySelectorAll('[data-control]')]
  const note = get('[data-offline]')
  const panel = get('.tp-confirm')
  const controls = get('.tp-controls')
  const links = team.members.map((member, i) => {
    const link = document.createElement('button')
    const role = assignment(member.role, i, team.members.length)
    link.innerHTML = `<span class="tp-seat">${esc(member.seat)}</span><span><b>${esc(member.name)} · ${providerName(member.provider)}</b><small>${esc(role)}</small></span><span></span>${icon('chevron-right', 15)}`
    link.title = role
    link.onclick = () => {
      const worker = team.members[i]
      if (!active() || !worker.id || link.disabled) return
      modal.close()
      visit(worker.id)
    }
    get('.tp-members').append(link)
    return link
  })
  const stop = get('[data-stop]')
  const back = get('[data-cancel]')
  function availability(stale) {
    for (const button of buttons) button.disabled = stale && button.dataset.control !== 'stop'
    team.members.forEach((worker, i) => {
      links[i].disabled = stale || !worker.id || worker.state === 'closed' || team.finished
    })
  }
  const trial =
    team.experiment &&
    experimentPanel({
      root: get('.tp-trial'),
      active,
      call: (body) => call({ ...body, id: team.id }),
      update: (next) => next?.id === team.id && render(next),
    })
  function confirm(show) {
    panel.hidden = !show
    controls.hidden = show
  }
  stop.onclick = () => {
    confirm(true)
    back.focus()
  }
  back.onclick = () => {
    confirm(false)
    stop.focus()
  }
  function render(next, action) {
    if (!next) {
      if (action === 'dismiss') return modal.close()
      root.innerHTML = '<p>This team is no longer active.</p>'
      return
    }
    team = next
    const { state, remaining, limits, active: work } = team.budget
    const running = state === 'running',
      paused = state === 'paused'
    const time =
      remaining.durationMs < 60000
        ? number(Math.ceil(remaining.durationMs / 1000), 'second')
        : number(Math.ceil(remaining.durationMs / 60000), 'minute')
    setText(get('[data-state]'), teamHeading(team))
    const blocked = teamBlock(team)
    const feedback = get('[data-feedback]')
    feedback.toggleAttribute('data-blocked', !!blocked)
    setText(feedback, blocked || teamEvidence(team))
    setText(
      get('[data-counts]'),
      running || paused
        ? remaining.turns + ' of ' + number(limits.turns, 'turn') + ' left · ' + time + ' left'
        : number(limits.turns - remaining.turns, 'turn') + ' used',
    )
    setText(
      get('[data-active]'),
      running || paused
        ? number(work.workers, 'session') +
            (team.members.some((m) => m.state === 'starting') ? ' reserved · ' : ' open · ') +
            number(work.turns, 'turn') +
            ' active · ' +
            number(remaining.launches, 'launch') +
            ' left'
        : '',
    )
    setText(get('[data-advice]'), teamAdvice(team, blocked))
    setText(note, '')
    const focused = document.activeElement
    for (const button of buttons)
      button.hidden = !{
        pause: running,
        resume: paused,
        dismiss: team.finished,
        stop: running || paused,
      }[button.dataset.control]
    stop.hidden = !running && !paused
    if (stop.hidden) confirm(false)
    team.members.forEach((worker, i) => {
      const button = links[i]
      const label = worker.state || 'planned'
      if (worker.tree) {
        const folder = worker.workspaceLabel || context().folderLabel(worker.tree)
        setText(
          button.querySelector('small'),
          folder + ' · ' + assignment(worker.role, i, team.members.length),
        )
      }
      setText(button.children[2], dependencyLabel(worker) ?? label)
      button.dataset.member = label
    })
    availability(false)
    trial?.render(team)
    showEvents(root, team.events)
    if (root.contains(focused) && focused.closest('[hidden]'))
      get('[data-state]').focus({ preventScroll: true })
  }
  const updates = teamUpdates({
    team,
    call,
    active,
    render,
    warn(_message, action) {
      availability(true)
      setText(get('[data-state]'), 'Last known status · ' + teamHeading(team))
      setText(get('[data-advice]'), '')
      const name = { pause: 'Pause', resume: 'Resume', stop: 'Stop', dismiss: 'Dismissal' }[action]
      setText(note, (name ? name + ' wasn’t confirmed. ' : '') + 'Checking for a status update…')
    },
  })
  for (const button of buttons)
    button.onclick = async () => {
      if (!active() || button.disabled || button.closest('[hidden]')) return
      const action = button.dataset.control
      controls.setAttribute('aria-busy', 'true')
      for (const el of [...buttons, stop, back]) el.disabled = true
      await updates.run(action)
      if (!active() || !controls.isConnected) return
      stop.disabled = back.disabled = false
      availability(updates.stale)
      controls.setAttribute('aria-busy', 'false')
      if (document.activeElement === document.body) get('[data-state]').focus({ preventScroll: true })
    }
  modal.addEventListener('close', updates.clear, { once: true })
  get('[data-state]').focus({ preventScroll: true })
}

export function recoveryPanel(recovery) {
  const { members, leadReplied, incomplete, review, at, experiment } = recovery
  const date = new Date(at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
  const evidence =
    review === 'requested'
      ? 'A reviewer was asked. The return is unconfirmed.'
      : teamEvidence({
          members,
          evidence: {
            leadReplied,
            review,
            contributors: members.slice(1, -1).filter((m) => m.returned).length,
          },
        })
  return `<div class="tp-limits">
    <h2 tabindex="-1">${leadReplied ? 'The lead replied' : 'No final reply recorded'}</h2>
    <small>Last saved · ${esc(date)}</small>
    ${evidence ? `<p>${esc(evidence)}</p>` : ''}
    ${experiment ? `<p data-recovered-trial>${esc(recoveredExperiment(experiment))}</p>` : ''}
    <p>${incomplete ? 'The outcome is uncertain.' : 'A reply alone doesn’t verify the result.'} Check provider history and the project for changes before assigning more work.</p>
    </div>
    <details class="tp-recovery"><summary>Last known desks · ${members.length}</summary>
      ${members
        .map(
          ({ seat, role, provider, returned }) =>
            `<div><span class="tp-seat">${esc(seat)}</span><span>${esc(role)} · ${esc(providerName(provider))}
          <small>${returned ? 'Reply recorded' : 'No reply recorded'}</small></span></div>`,
        )
        .join('')}
    </details>
    <small>The office hasn’t resumed any sessions or resent any messages. Start with a blank brief and review the new team before sending.</small>
    <button class="primary" data-new-plan>Draft a fresh plan</button>
    <details><summary>Remove this summary</summary>
      <small>This clears the local record. Provider history and files stay as they are.</small>
      <button class="secondary" data-forget-summary>Forget summary</button>
    </details><small role="status"></small>`
}

export function teamPlanner({ sheet, modal, context, call, catalog, plan, visit, conversation, profiles }) {
  async function show(suggestion, route) {
    if (!context().available) return false
    const present = route?.panel ?? sheet
    present(
      'Team planner',
      '<section id="team-planner" class="chat-setup"><small role="status">Checking team status…</small></section>',
    )
    const root = modal.querySelector('#team-planner')
    let closed = false
    const active = () => !closed && root.isConnected && modal.open && context().available
    modal.addEventListener(
      'close',
      () => {
        closed = true
        root.replaceChildren()
      },
      { once: true },
    )
    const returnLink = (form) => {
      if (!route?.back) return
      const link = document.createElement('button')
      link.type = 'button'
      link.className = 'secondary'
      link.dataset.backDraft = ''
      link.textContent = route.label
      link.onclick = () => {
        if (!active()) return
        route.back(
          form ? { goal: form.elements.goal.value, context: form.elements.context.value } : suggestion,
        )
      }
      const parent = form ?? root
      parent.append(link)
    }
    const watch = (team) => {
      if (team) teamStatus({ root, modal, team, active, call, visit, context })
      else root.textContent = 'Reopen the team planner to check the current status.'
    }
    try {
      const result = await call({ action: 'status' })
      if (!active()) return false
      if (result.team) {
        if (!suggestion) return watch(result.team)
        root.innerHTML = `<p>This project already has a team. Return to ${suggestion.source || 'the planner'} after dismissing the team to draft a new plan.</p>
          <button type="button" class="secondary" data-current-team>View current team</button>`
        const current = root.querySelector('[data-current-team]')
        current.onclick = () => active() && show(undefined, { panel: route?.panel })
        returnLink()
        current.focus()
        return false
      }
      const solo = (request) =>
        conversation({
          draft: [request.goal, request.context].filter(Boolean).join('\n\n'),
          backToDraft: () => show({ ...request, source: suggestion?.source }, { ...route, suggest: false }),
        })
      const draft = () => {
        if (!active()) return
        teamDraft(
          { root, ctx: context, active, call, catalog, plan, watch, solo, profiles },
          suggestion,
          route,
        )
        const brief = root.querySelector('.tp-goal')
        if (result.recoveryUnavailable)
          brief.insertAdjacentHTML(
            'afterbegin',
            '<small class="tp-caution">Couldn’t verify this project’s saved team. Check the original folder and local settings before starting a new assignment.</small>',
          )
        returnLink(brief)
        rewindPlanner(root, modal)
      }
      if (!suggestion && result.recovery) {
        root.innerHTML = recoveryPanel(result.recovery)
        const fresh = root.querySelector('[data-new-plan]')
        const forget = root.querySelector('[data-forget-summary]')
        fresh.onclick = () => {
          if (!active() || fresh.disabled) return
          draft()
          root.querySelector('.tp-heading').focus({ preventScroll: true })
        }
        forget.onclick = async () => {
          if (!active() || forget.disabled) return
          fresh.disabled = forget.disabled = true
          try {
            await call({ action: 'forget', version: result.recovery.version })
            draft()
            if (active()) root.querySelector('.tp-heading').focus({ preventScroll: true })
          } catch {
            if (active())
              root.querySelector('[role=status]').textContent =
                'Removal wasn’t confirmed. Reopen the planner to check the latest record.'
          }
        }
        returnLink()
        rewindPlanner(root, modal)
        root.querySelector('h2').focus({ preventScroll: true })
      } else draft()
      return true
    } catch (error) {
      if (active()) {
        root.textContent = error.message
        returnLink()
      }
      return false
    }
  }
  // The regular opener is also a click handler. Only this explicit path
  // accepts text, and it cannot replace an existing planner or another editor.
  const open = () => show()
  // A coworker's suggestion is reference material. A person must supply
  // the goal explicitly before automatic sizing or any approval can occur.
  open.fromReply = (text, back) => {
    if (!modal.open || !modal.querySelector('#chat-forward') || !text || briefProblem('Plan', text))
      return false
    return show({ goal: '', context: text, source: 'a conversation' }, { back, label: 'Back to reply' })
  }
  open.fromIntake = (text, prompt, provider) => {
    if (modal.open || !text || briefProblem('Plan', text)) return false
    const original = intakeGoal(prompt)
    const goal = briefProblem(original, text) ? '' : original
    const jobs = goal ? proposedJobs(text) : undefined
    return show(
      { goal, context: text, size: jobs?.length, source: 'an intake conversation' },
      { back: () => modal.close(), label: 'Back to conversation', suggest: !!goal, provider, jobs },
    )
  }
  open.atReception = (panel, draft, back) => {
    if (!modal.open || !modal.querySelector('#headquarters')) return false
    if (!draft) return show(undefined, { panel })
    const { goal, context = '' } = draft
    if (briefProblem(goal, context)) return false
    return show({ goal, context, source: 'Maya' }, { panel, back, label: 'Back to Maya', suggest: true })
  }
  open.draft = async (input) => {
    const { goal, context = '' } = input ?? {}
    const source = modal.querySelector('#project-duty')
      ? 'Rowan'
      : modal.querySelector('#base-office')
        ? 'the planning board'
        : 'Iris'
    if (
      briefProblem(goal, context) ||
      (modal.open &&
        source === 'Iris' &&
        !modal.querySelector('#resident-desk') &&
        !modal.querySelector('#resident-fit'))
    )
      return false
    return show({ goal, context, source }, { suggest: source === 'the planning board' })
  }
  return open
}
