import { request } from './api.js'
import { historyNote } from './contracts-history.js'
import { zoneNames } from './architect.js'

// Choose the smallest footprint that keeps the minimum number of floors.
// Ranges in the layout editor snap to increments of 0.2 m.
const footprints = {
  2: [10.4, 8.2],
  3: [11.6, 10.2],
  4: [13.2, 10.6],
  5: [15, 11.8],
  6: [17, 12],
}
// Explicit seat assignments let a reviewer come and go without giving the
// next automatic arrival the reviewer's chair.
export function ticketTeam(workers) {
  if (!Number.isInteger(workers) || workers < 1 || workers > 48) throw new RangeError('Choose 1–48 workers.')
  const roles = [
    { room: 'planning', title: 'Lead', reason: 'Coordinate the work and collect decisions.' },
    ...Array.from({ length: workers }, (_, i) => ({
      room: 'studio',
      title: 'Worker ' + (i + 1),
      reason: 'One ticket per worker.',
    })),
    { room: 'review', title: 'Independent reviewer', reason: 'Read the pull request with fresh context.' },
  ]
  return {
    roles,
    count: roles.length,
    reviewSeat: roles.length,
    reason:
      'One lead, ' +
      workers +
      (workers === 1 ? ' worker' : ' workers') +
      ' and a separate reviewer. Roles only affect this office.',
    coordination: [
      'Use GARDEN_SEAT=1 for the lead. Select a numbered desk for each worker.',
      'Desk ' +
        roles.length +
        ' stays open for review. Pin a reviewer or use GARDEN_SEAT=' +
        roles.length +
        '.',
    ],
  }
}

export function proposeFloors({ roles }) {
  const levels = Math.ceil(roles.length / 6)
  const capacity = Math.max(2, Math.ceil(roles.length / levels))
  const [width, depth] = footprints[capacity]
  const zones = roles.map(({ room }) => (room === 'front' ? 'intake' : room))
  const floors = Array.from({ length: levels }, (_, i) => zones.slice(i * capacity, (i + 1) * capacity))
  return { capacity, floors, width, depth }
}

function append(parent, tag, text, className) {
  const node = document.createElement(tag)
  if (text) node.textContent = text
  if (className) node.className = className
  parent.append(node)
  return node
}

function trendSetting(root, enabled) {
  const group = append(root, 'div', '', 'trendSetting')
  const current = append(group, 'strong')
  append(
    group,
    'small',
    'Keep daily peaks and activity categories on this device for 14 days. Includes recent signals and refreshes while the viewer runs. No names or IDs.',
  )
  const control = append(group, 'button')
  control.type = 'button'
  const state = append(group, 'small')
  state.setAttribute('role', 'status')
  const label = () => {
    current.textContent = enabled ? 'Daily trends on' : 'Daily trends off'
    control.textContent = enabled ? 'Turn off and erase trends' : 'Remember daily trends'
  }
  label()
  control.onclick = async () => {
    control.disabled = true
    try {
      const res = await request('api/memory?enable=' + (enabled ? '0' : '1'), {
        method: 'POST',
        headers: { 'x-garden': 'memory' },
      })
      if (!res.ok) throw Error()
      enabled = (await res.json()).enabled
      label()
      state.textContent = enabled
        ? 'Enabled for this project.'
        : 'Trends erased. Suggest again to refresh this preview.'
    } catch {
      state.textContent = 'Could not change the setting. Try again.'
    } finally {
      control.disabled = false
    }
  }
}

export function showPlan(root, rec, local) {
  root.replaceChildren()
  const { capacity, floors, width, depth } = proposeFloors(rec)
  const card = append(root, 'section', '', 'floorProposal')
  append(card, 'strong', 'Suggested footprint')
  append(card, 'small', capacity + ' desks per floor · ' + width + ' × ' + depth + ' m')
  const stack = append(card, 'div', '', 'floorStack')
  for (const [i, zones] of floors.entries()) {
    const level = append(stack, 'div', '', 'floorLine')
    append(level, 'b', 'F' + (i + 1))
    const cells = append(level, 'div')
    for (const zone of zones) {
      const cell = append(cells, 'span', zoneNames[zone])
      cell.dataset.room = zone
    }
  }
  const fit = append(card, 'button', 'Use these dimensions', 'secondary')
  fit.type = 'button'
  fit.onclick = () => {
    for (const [key, n] of Object.entries({ width, depth })) {
      const input = document.getElementById(key)
      input.valueAsNumber = n
      input.dispatchEvent(new Event('input', { bubbles: true }))
    }
    fit.textContent = 'Dimensions copied'
  }
  append(
    card,
    'small',
    'Preview for the suggested roles. Live desks may add floors. Apply layout to save your changes.',
  )
  const steps = append(root, 'ul', '', 'coordination')
  for (const step of rec.coordination) append(steps, 'li', step)
  if (!rec.summary) return
  const { commits, days } = rec.summary
  const context = historyNote(rec.summary)
  if (local && context && !rec.reason?.includes(context)) append(root, 'small', context)
  if (rec.summary.status !== 'unavailable')
    append(
      root,
      'small',
      (local ? 'Git' : 'Example') +
        ' · ' +
        commits +
        ' commits across ' +
        days +
        (days === 1 ? ' day' : ' days') +
        ' · Auto suggests ' +
        rec.suggested,
    )
  const w = rec.workflow
  if (local && w) {
    const line = w.days
      ? 'Activity on ' + w.days + (w.days === 1 ? ' day' : ' days') + ' · Peak overlap ' + w.peak
      : 'No recent activity signals'
    append(root, 'small', line)
    if (w.days) {
      const detail = append(root, 'details')
      append(detail, 'summary', 'How activity shapes this plan')
      append(
        detail,
        'small',
        'Overlap estimates workers active within 90 seconds. A second day at the same peak or higher can raise the desk count. Git history still sets the minimum.',
      )
      const names = {
        handoff: 'Subagent handoffs',
        plan: 'Planning',
        teams: 'Teams',
        github: 'GitHub',
        test: 'Tests',
        waiting: 'Requests',
        read: 'Reading',
        write: 'Editing',
      }
      for (const [key, value] of Object.entries(w.signals)) {
        if (value && names[key])
          append(detail, 'small', names[key] + ' · ' + value + (value === 1 ? ' day' : ' days'))
      }
    }
    trendSetting(root, w.enabled)
  }
}
