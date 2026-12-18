import { residentMoment, staffingMoment } from './staffing-advice.js'
import { briefVoice } from './brief-voice.js'
import { intakeRequest } from './intake-prompt.js'
import { esc } from './studio-ui.js'
import { decisionLabel } from './contracts-turn.js'
import { conversationLimits } from './contracts-conversation.js'
import { dependencyLabel, teamLimits, validTeamText } from './contracts-team.js'
import { morningRounds } from './morning-rounds.js'
import { receptionMail } from './reception-mail.js'
import { projectDutyDesk } from './project-duty.js'

export function firstUpdate({ waiting = [], recoveries = [], replies = [], team, duty }) {
  const decision =
    waiting.find((row) => decisionLabel(row) && row.attention === 'approval') ??
    waiting.find((row) => decisionLabel(row))
  if (decision)
    return {
      kind: 'moment',
      row: decision,
      title: decisionLabel(decision),
      text: decision.name + ' needs your decision. Read the original request at their desk.',
      action: 'Visit this desk',
    }
  if (recoveries.length)
    return {
      kind: 'moment',
      row: recoveries[0],
      title: 'An interrupted conversation',
      text: recoveries[0].name + ' has a checkpoint. Check what landed before resuming.',
      action: 'Review checkpoint',
    }
  if (team && !team.finished) {
    const held = team.members.find((row) => dependencyLabel(row))
    if (held)
      return {
        kind: 'team',
        title: 'A handoff in progress',
        text: held.name + ' · ' + dependencyLabel(held) + '. No decision needed from you.',
        action: 'See the team',
      }
    if (team.evidence?.leadReplied || team.evidence?.incomplete)
      return {
        kind: 'team',
        title: team.evidence.incomplete ? 'An incomplete assignment' : 'The lead replied',
        text: 'Check the actual contributions and review before closing this assignment.',
        action: 'See the team',
      }
  }
  if (duty?.finding)
    return {
      kind: 'rowan',
      title: 'Rowan has a question',
      text:
        'A local comparison flagged a possible ' +
        { docs: 'documentation gap', tests: 'test gap', architecture: 'architecture change' }[duty.focus] +
        '. Review the commits before deciding.',
      action: 'See the evidence',
    }
  if (replies.length) {
    const latest = replies.slice().sort((a, b) => b.at - a.at)[0]
    return {
      kind: 'moment',
      row: latest,
      title: 'A desk to revisit',
      text: latest.name + ' has a reply you can read.',
      action: 'Read the reply',
    }
  }
}

export async function localIntake(ctx, resume) {
  const { active, story, request, chats, page, open, git, sheet, project } = ctx
  let entry = resume?.entry || ''
  let reference = resume?.reference || ''
  const resumePlan = ({ goal, context }) => open({ entry: goal, reference: context })
  function plan() {
    page(
      `<h3>What’s on your mind?</h3><label>Ticket, question or goal<textarea maxlength="${teamLimits.brief}" placeholder="Look into INV-4821 and compare the latest nightly run."></textarea></label>
   <details ${reference ? 'open' : ''}><summary>${reference ? 'Shared context' : 'Add a reference'}</summary>
     <label>Source, date and excerpt<textarea data-reference placeholder="Include ticket IDs, failed checks or a note you have permission to share."></textarea></label>
     <small>Check the sources and remove private details. Only share what the selected provider may see.</small>
   </details>
   <button class="primary" data-discuss>Discuss with Maya</button>
   <button class="secondary" data-brief>Review a team plan</button>
   <small role="status"></small>`,
      { discuss: () => review(false), brief: () => review(true) },
    )
    const input = story.querySelector('textarea')
    const notes = story.querySelector('[data-reference]')
    notes.value = reference
    const status = story.querySelector('[role=status]')
    input.oninput = notes.oninput = () => {
      status.textContent = ''
    }
    input.value = entry
    input.focus({ preventScroll: true })
    function review(team) {
      entry = input.value
      reference = notes.value
      const goal = entry.trim()
      const context = reference.trim()
      const draft = intakeRequest(goal, context)
      const over = team ? context.length - teamLimits.brief : draft.length - conversationLimits.message
      if (over > 0) {
        notes.closest('details').open = true
        status.textContent =
          'Shorten the references by ' +
          over +
          ' characters for ' +
          (team ? 'a direct team plan.' : 'this message.')
        notes.focus()
        return
      }
      if (!validTeamText(goal) || (context && !validTeamText(context))) {
        status.textContent = goal
          ? 'Remove hidden control characters before continuing.'
          : 'Enter a goal to get started.'
        input.focus()
        return
      }
      if (team) return chats.team.atReception(ctx.panel, { goal, context }, resumePlan)
      discuss(draft)
    }
  }
  function discuss(draft) {
    const field = story.querySelector('textarea')
    chats.askMaya({
      draft,
      goal: entry,
      here: () =>
        active() &&
        field.isConnected &&
        intakeRequest(field.value, story.querySelector('[data-reference]')?.value ?? '') === draft,
      backToDraft: () => open({ entry, reference }),
    })
  }
  if (resume?.entry !== undefined) return plan()
  page('<p>Checking this office…</p>', {}, true)
  const [team, duty, inbox, practice] = await Promise.all([
    request({ action: 'status' }, undefined, 'team').catch(() => null),
    git ? request({ action: 'status' }, undefined, 'project-duty').catch(() => null) : null,
    request({ action: 'status' }, undefined, 'inbox').catch(() => null),
    request({ action: 'status' }, undefined, 'practice').catch(() => null),
  ])
  if (!active()) return
  const cards = localRound({
    waiting: chats.waiting(),
    recoveries: chats.recoveries(),
    replies: chats.replies(),
    team: team?.team,
    recovery: team?.recovery,
    duty: duty?.duty,
    mail: inbox?.count,
    resident: ctx.resident?.(),
    profiles: practice?.profiles,
  })
  const item = cards[0]
  const mail = () => receptionMail(ctx)
  async function visit(update) {
    if (update.kind === 'practice') return ctx.people(update.profile)
    if (update.kind === 'resident') return ctx.visitResident(update)
    if (update.kind === 'mail') return mail()
    if (update.kind === 'rowan') return projectDutyDesk({ sheet, team: chats.team, back: open })
    if (update.kind === 'team') return chats.team.atReception(ctx.panel)
    const button = story.querySelector('[data-visit]')
    const here = () => active() && button.isConnected
    const ok = await chats.visitMoment(update.row, here).catch(() => false)
    if (ok && here()) ctx.modal.close()
    else if (here())
      story.querySelector('[role=status]').textContent = 'That desk changed. Return to reception to refresh.'
  }
  page(
    `<h3>${esc(item?.title ?? 'Where shall we start?')}</h3>
    <p>${esc(item?.text ?? 'We can look into a ticket together or plan the day from a goal.')}</p>
    <small>${esc(project)} · Local office summary${!team || !inbox || (git && !duty) ? ' · Some signals unavailable' : ''}</small>
    ${item ? `<button class="primary" data-visit>${esc(item.action)}</button>` : ''}
    <button class="${item ? 'secondary' : 'primary'}" data-talk>Talk to Maya</button>
    <button class="secondary" data-plan>Draft a team plan</button>
    ${ctx.desktop || cards.length > 1 ? '<button class="secondary" data-rounds>Morning rounds</button>' : ''}
    ${ctx.findOffice ? '<button class="secondary" data-find>Find another office</button>' : ''}
    ${item?.kind !== 'mail' ? `<button class="secondary" data-mail>Project mail${inbox?.count ? ' · ' + inbox.count : ''}</button>` : ''}
    <small role="status"></small>`,
    {
      plan,
      talk: () => {
        const button = story.querySelector('[data-talk]')
        chats.askMaya({ here: () => active() && button.isConnected })
      },
      mail,
      find: ctx.findOffice,
      visit: () => visit(item),
      rounds: () => morningRounds(ctx, cards, visit),
    },
  )
  if (item) briefVoice(story, item.title + '. ' + item.text)
  if (item?.row) ctx.present(item.row, open)
}

export function localRound({ waiting, recoveries, replies, team, recovery, duty, mail, resident, profiles }) {
  const cards = []
  const add = (rank, item) => {
    if (item) cards.push({ ...item, rank })
  }
  const seen = new Set()
  for (const row of waiting) {
    if (!decisionLabel(row)) continue
    seen.add(row.id)
    add(row.attention === 'approval' ? 0 : 1, firstUpdate({ waiting: [row] }))
  }
  for (const row of recoveries) {
    if (seen.has(row.id)) continue
    seen.add(row.id)
    add(2, firstUpdate({ recoveries: [row] }))
  }
  if (!team && recovery)
    add(2, {
      kind: 'team',
      title: 'Before the office closed',
      text: 'A previous team left a record. Check what returned before planning another assignment.',
      action: 'Review assignment',
    })
  add(4, firstUpdate({ team }))
  add(5, firstUpdate({ duty }))
  if (mail)
    add(6, {
      kind: 'mail',
      title: 'At the front desk',
      text: mail === 1 ? 'One reference is in project mail.' : mail + ' references are in project mail.',
      action: 'Review project mail',
    })
  for (const row of [...replies].sort((a, b) => b.at - a.at)) {
    if (!seen.has(row.id)) add(7, firstUpdate({ replies: [row] }))
  }
  add(8, residentMoment(resident))
  add(9, staffingMoment(profiles))
  return cards.sort((a, b) => a.rank - b.rank)
}
