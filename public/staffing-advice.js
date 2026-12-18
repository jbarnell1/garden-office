import { practiceReasons, practiceSignal } from './contracts-practice.js'

function recurringReason(history = [], rating) {
  const counts = Object.entries(practiceReasons[rating]).map(([id, label]) => ({
    label,
    count: history.filter((entry) => entry.rating === rating && entry.reason === id).length,
  }))
  const [first] = counts.sort((a, b) => b.count - a.count)
  return first.count > 1 ? ' You noted “' + first.label + '” ' + first.count + ' times.' : ''
}

// Only explicit private ratings count. Advice never changes a desk, a
// provider preference or a team size. Avoid interpreting missing evidence.
export function advice(person) {
  const signal = practiceSignal(person)
  if (!signal) return
  const { useful, rework, duplicate } = person
  const total = useful + rework + duplicate
  if (signal === 'retired')
    return {
      action: 'retired',
      title: 'Retire this role?',
      reason:
        duplicate +
        ' of ' +
        total +
        ' contributions repeated work.' +
        recurringReason(person.history, 'duplicate') +
        ' You can restore this role at any time.',
    }
  if (signal === 'on-call')
    return {
      action: 'on-call',
      title: 'Keep this specialist on call?',
      reason:
        duplicate +
        ' of ' +
        total +
        ' contributions repeated work.' +
        recurringReason(person.history, 'duplicate') +
        ' Call them in for a separate task when one appears.',
    }
  if (signal === 'clarify')
    return {
      action: 'clarify',
      title: 'Clarify this handoff',
      reason:
        rework +
        ' of ' +
        total +
        ' contributions needed revision.' +
        recurringReason(person.history, 'rework') +
        ' Agree on a small example and a check before the next handoff.',
    }
  if (signal === 'preferred')
    return {
      action: 'preferred',
      title: 'Invite this specialist again?',
      reason:
        useful +
        ' of ' +
        total +
        ' contributions helped.' +
        recurringReason(person.history, 'useful') +
        ' Consider this person first when the role matches.',
    }
}
export function staffingMoment(profiles = []) {
  for (const person of profiles) {
    const tip = advice(person)
    if (tip)
      return {
        kind: 'practice',
        title: tip.title,
        text: person.name + ' · ' + person.role + '. ' + tip.reason,
        action: 'Review with People',
        profile: person.id,
      }
  }
}
export function residentMoment(person) {
  if (!person?.id || !person.resident?.tag) return
  return {
    kind: 'resident',
    title:
      person.role === 'Research watcher' ? 'Iris has a paper to show you' : 'Iris has a release to show you',
    text: 'There’s a new item at the Observatory. Review the source before deciding whether it matters here.',
    action: 'Visit Iris',
    personId: person.id,
    release: person.resident.tag,
  }
}
