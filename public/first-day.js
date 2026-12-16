import { icon } from './studio-ui.js'

// Only the hosted, fictional morning opts in. Every stop describes the
// current view, so leaving the route or opening another desk never traps
// someone behind an overlay. No progress is written to storage.
export function lesson({ name, atDesk, view, matched }) {
  if (matched)
    return { step: 5, text: 'You found a pending check. The approval is separate and stays in Codex.' }
  if (view === 'github')
    return { step: 4, text: 'Choose Try example for PR #42. Have all seven checks passed?' }
  if (view === 'local')
    return {
      step: 3,
      text: 'These changes include the whole worktree. Open GitHub to check the pull request.',
    }
  if (atDesk)
    return {
      step: 2,
      text: 'At ' + name + '’s desk, open Changes.',
    }
  return { step: 1, text: 'Choose the amber request to visit ' + name + ', or press N.' }
}
export function firstDay(panel, onExit) {
  let done = false,
    target,
    matched = false
  const clear = () => {
    for (const el of document.querySelectorAll('[data-lesson]')) el.removeAttribute('data-lesson')
  }
  function paint(el, view) {
    const { step, text } = lesson({ name: target.name, ...view, matched })
    if (el.dataset.step === String(step) && el.querySelector('p')?.textContent === text) return
    el.dataset.step = step
    const complete = step > 4
    el.innerHTML = `<div class="lesson-line"><b>${icon(complete ? 'check' : 'leaf', 15)} ${complete ? 'First visit complete' : 'First visit · ' + step + ' of 4'}</b><button type="button">${complete ? 'Finish' : 'Skip'}</button></div><p></p>`
    el.querySelector('p').textContent = text
    el.querySelector('button').onclick = () => {
      done = true
      clear()
      el.hidden = panel.hidden = true
      onExit()
      if (el !== panel) el.closest('dialog')?.close()
    }
  }
  function display({ need, atDesk, active }) {
    panel.hidden = done || !active || !need?.personId
    if (panel.hidden) {
      clear()
      return false
    }
    target = need
    paint(panel, { atDesk })
    if (atDesk && panel.dataset.lesson !== 'changes' && !matched) {
      // On short phones the scene sticks above a scrolling roster. Keep
      // the highlighted action visible without moving the office camera.
      requestAnimationFrame(() => {
        if (panel.dataset.lesson !== 'changes') return
        const button = document.querySelector('#profile .change-link')
        if (!button) return
        const offset = button.getBoundingClientRect().bottom + 16 - window.innerHeight
        if (offset > 0) panel.closest('main').scrollBy(0, offset)
      })
    }
    panel.dataset.lesson = matched ? 'complete' : atDesk ? 'changes' : 'request'
    return true
  }
  function mount(root, person) {
    if (done || panel.hidden || target?.personId !== person.id || matched) return
    const guide = document.createElement('div')
    guide.className = 'first-day'
    guide.setAttribute('role', 'status')
    root.prepend(guide)
    return (view, result) => {
      if (done || !guide.isConnected) return
      if (result?.status === 'matched' && result.number === 42 && result.checks?.pending) matched = true
      guide.dataset.lesson = matched ? 'complete' : view
      paint(guide, { view })
      if (matched) {
        paint(panel, {})
        panel.dataset.lesson = 'complete'
      }
    }
  }
  return { display, mount }
}
