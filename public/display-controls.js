import { esc, icon, check } from './studio-ui.js'
import { officeCats, officeCat } from './contracts-cat.js'

export function displayControls(options, { mac, simulation, companion }) {
  const time = (field) => `<input type="time" id="${field}" value="${esc(options[field] ?? '')}">`
  const sounds = simulation
    ? ''
    : `<details class="sounds">
    <summary>Local session sounds</summary>
    ${check('requests', 'Chime for new requests', options.requests)}
    ${check('stops', 'Chime when a turn stops', options.stops)}
    <div class="between"><b>Quiet hours</b><button data-clear="hours">Clear hours</button></div>
    <div class="quietTimes">
      <label>From ${time('quietStart')}</label>
      <label>Until ${time('quietEnd')}</label>
    </div>
    <small>Chimes play only while the office is visible.</small>
  </details>`
  return `<section id="displayOptions">
    ${companion ? `<button class="secondary" data-act="companion">${icon('leaf')} Open companion <kbd>${mac ? '⌘⇧M' : 'Ctrl+Shift+M'}</kbd></button>` : ''}
    ${check('motion', 'Ambient motion and camera easing', options.motion)}
    <small id="motionReason" hidden>Off while your system reduces motion.</small>
    ${mac ? check('edges', 'Translucent edges', false) + '<small id="edgeReason" hidden>Off while macOS reduces transparency.</small>' : ''}
    ${check('weather', 'Seasonal particles and birds', options.weather)}
    ${check('illustrate', 'Illustrate local events and breaks', options.illustrate)}
    ${check('tags', 'Name tags', options.tags)}
    ${check('loop', 'Loop example scenes', options.loop)}
    <label class="formrow" for="cat">Office cat
      <select id="cat">${officeCats.map(({ id, name, coat }) => `<option value="${id}" ${officeCat(options.cat).id === id ? 'selected' : ''}>${name} · ${coat}</option>`).join('')}</select>
    </label>
    <button class="secondary" data-command="guide">Keyboard shortcuts</button>
    ${sounds}
    <div class="dailyTime">
      <label class="formrow" for="daily">Daily standup</label>
      ${time('daily')}
      <button title="Clear daily standup" aria-label="Clear daily standup" data-clear="daily">${icon('x', 16)}</button>
    </div>
    <small>Uses local time. Plays once while the office is visible and no request is waiting.</small>
    <div data-schedule ${options.daily ? '' : 'hidden'}>
      ${check('weekdays', 'Weekdays only', options.weekdays)}
      ${check('deferStandup', 'Wait up to 30 minutes for a quiet moment', options.deferStandup)}
      <small>Without a wait, a busy office skips that day. The schedule ends at midnight.</small>
    </div>
  </section>`
}

export function syncDisplayControls(reduced) {
  const root = document.getElementById('displayOptions')
  if (!root) return
  const find = (selector) => root.querySelector(selector)
  find('#motion').disabled = reduced
  find('#motionReason').hidden = !reduced
  if (find('#edges')) {
    const material = document.documentElement.dataset
    find('#edges').checked = material.glass === 'true'
    find('#edges').disabled = material.reducedTransparency === 'true'
    find('#edgeReason').hidden = !find('#edges').disabled
  }
  function update() {
    find('[data-schedule]').hidden = !find('#daily').value
    find('[data-clear=daily]').disabled = !find('#daily').value
    const hours = find('[data-clear=hours]')
    if (hours) hours.disabled = !find('#quietStart').value && !find('#quietEnd').value
  }
  root.onclick = (event) => {
    const target = event.target.closest('button')?.dataset.clear
    if (!target) return
    const fields = target === 'daily' ? ['daily'] : ['quietStart', 'quietEnd']
    for (const field of fields) {
      const input = find('#' + field)
      input.value = ''
      input.dispatchEvent(new Event('input', { bubbles: true }))
    }
    find('#' + fields[0]).focus()
  }
  root.oninput = update
  update()
}
