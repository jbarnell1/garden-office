import { trialMarkup, trialStory } from './relay-story.js'
import { workerLink, pairControls, remoteControls } from './worker-link.js'
import { icon, esc } from './studio-ui.js'
import { releaseInfo, releaseSources } from './release-info.js'
import { validTopics } from './contracts-finding.js'
import { findingLabel, showFindingHint } from './release-brief.js'

export const releaseStates = {
  waiting: 'Waiting for next check',
  snapshot: 'Worker · Recent report',
  stale: 'Worker · Status out of date',
  stopped: 'Worker stopped',
  expired: 'Worker expired',
  checking: 'Checking the source',
  paused: 'Paused',
  overdue: 'Overdue',
  offline: 'Source unavailable',
  limited: 'Daily limit reached',
}
const messages = {
  changed: 'This watch changed. Check the current settings before trying again.',
  invalid: 'Check the watch settings and try again.',
  limited: 'Today’s checks are used up. The budget resets at local midnight.',
  invalidReport: 'Could not verify this file. Use the original signed status file.',
  wrongWorker: 'Fingerprint mismatch. Verify it on the trusted machine.',
  wrongScope: 'The worker settings changed. Check the signed file and source.',
  older: 'This report is older than the one on file.',
  unchanged: 'Already up to date.',
  ended: 'This worker stopped or expired.',
  busy: 'A check is already running.',
  unavailable: 'The local watch is unavailable. Try again later.',
}

const button = (id, label, kind = 'secondary') =>
  `<button type="button" class="${kind}" data-resident-${id}>${label}</button>`
const every = (hours) => (hours === 1 ? 'Every hour' : 'Every ' + hours + ' hours')
const clock = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })
const when = (value, fallback = 'Never') => {
  const date = new Date(value ?? NaN)
  return Number.isFinite(date.getTime()) ? clock.format(date) : fallback
}
const set = (el, text) => {
  if (el.textContent !== text) el.textContent = text
}

function markup() {
  return `<section id="resident-desk">
    <div data-resident-note role="status"></div>
    <div data-resident-setup hidden>
      <p data-resident-intro>While this project is open, Iris can watch one tool’s stable releases or look for agent research.</p>
      <p data-resident-editing hidden>Revise the schedule for this source. Saving keeps today’s check count and does not run a check.</p>
      <form autocomplete="off">
        <label>Watch
          <select name="source">${Object.entries(releaseSources)
            .map(([key, label]) => `<option value="${esc(key)}">${esc(label)}</option>`)
            .join('')}</select>
        </label>
        <label>Check
          <select name="interval">${[1, 6, 12, 24].map((n) => `<option value="${n}" ${n === 6 ? 'selected' : ''}>${every(n)}</option>`).join('')}</select>
        </label>
        <label>Checks per day<input name="budget" type="number" min="1" max="12" required value="4"></label>
        <label>Keep locally<select name="keep"><option value="1">Latest only</option><option value="5" selected>5 findings</option><option value="10">10 findings</option></select></label>
        <label class="rd-quiet"><input type="checkbox" name="quiet" checked>Skip automatic checks from 10 PM to 8 AM local time</label>
        <label class="rd-quiet"><input type="checkbox" name="quietDesk">Keep new findings at Iris’s desk and skip standup announcements</label>
        <label class="rd-quiet"><input type="checkbox" name="topics">
          <span>Suggest topics and experiments for new findings
          <small>Iris matches keywords locally. Turn this off to clear saved topics.</small></span>
        </label>
      </form>
      <small data-resident-research hidden>Iris looks for agent keywords among up to 20 papers from Hugging Face. She keeps the latest match’s arXiv ID and publication time. Enable topic suggestions to compare it with your project.</small>
      <small data-resident-privacy>Each check makes a public GitHub request without an account token or AI model. Settings, check times and release tags stay on this computer. No project files are sent.</small>
      ${button('start', 'Start release watch', 'primary')}
      ${pairControls}
      <div data-resident-removal hidden>
        <p role="alert"></p>
        <label class="rd-quiet"><input type="checkbox" data-resident-truncate>Remove these records on save</label>
      </div>
      <div class="rd-row" data-resident-revision hidden>
        ${button('discard', 'Cancel')}${button('save', 'Save schedule', 'primary')}
      </div>
    </div>
    <div data-resident-live hidden>
      <div class="rd-heading">
        <div><small data-resident-source></small><b data-resident-state></b></div>
        ${button('visit', 'Visit Iris')}
      </div>
      <small data-resident-progress></small>
      ${remoteControls}
      <article hidden>
        <div class="rd-heading">
          <strong data-resident-tag></strong>
          <div class="rd-pager">
            <button type="button" data-resident-prev aria-label="Newer finding">${icon('chevron-left')}</button>
            <span data-resident-position></span>
            <button type="button" data-resident-next aria-label="Older finding">${icon('chevron-right')}</button>
          </div>
        </div>
        <small data-resident-published></small>
        <p data-resident-hint hidden></p>
        ${button('fit', 'Why this project?', 'rd-flag')}
        <div class="rd-row">
          ${button('ask', 'Draft a question', 'primary')}
          ${button('plan', 'Draft a proposal')}
        </div>
        <div class="rd-row rd-flags">
          ${button('seen', 'Mark read', 'rd-flag')}
          <button type="button" class="rd-flag" data-resident-follow aria-describedby="rd-retention">Follow up</button>
        </div>
        <small id="rd-retention" hidden>Follow-ups expire with the saved finding.</small>
        <details>
          <summary data-resident-citation>GitHub source</summary>
          <textarea readonly spellcheck="false" rows="3" data-resident-url aria-label="Source URL"></textarea>
          ${button('copy', icon('copy') + ' Copy source')}
        </details>
      </article>
      <div class="rd-row">
        ${button('run', 'Run now')}
        ${button('pause', 'Pause')}
      </div>
      <details data-resident-history>
        <summary>Schedule and checks</summary>
        <dl>
          <dt>Last attempt</dt><dd data-resident-attempt></dd>
          <dt>Last success</dt><dd data-resident-success></dd>
          <dt>Next check</dt><dd data-resident-due></dd>
          <dt>Frequency</dt><dd data-resident-interval></dd>
          <dt>Quiet hours</dt><dd data-resident-quiet></dd>
          <dt>New findings</dt><dd data-resident-quiet-desk></dd>
          <dt>Keep locally</dt><dd data-resident-keep></dd>
          <dt>Topic hints</dt><dd data-resident-topics></dd>
        </dl>
        <small data-resident-help>Checks run while this project is open. Run now uses one of today’s checks, even during quiet hours. Only the latest stable release is checked each time.</small>
        <div class="rd-row">
          ${button('edit', 'Revise schedule')}
          ${button('retire', 'Retire watch')}
        </div>
        <div data-resident-retirement hidden>
          <p>Stop checking and remove this watch’s saved findings? Today’s check count stays until midnight.</p>
          <div class="rd-row">${button('cancel', 'Cancel')}${button('confirm', 'Retire watch', 'primary')}</div>
        </div>
      </details>
    </div>
    ${button('reload', 'Show current watch')}
  </section>`
}

function findings(watch) {
  const source = watch.config.source
  return watch.items.flatMap(({ tag, published, at, unread, topics, follow, decision }) => {
    const release = releaseInfo(source, { tag, published })
    if (!release) return []
    const item = { ...release, source, at, unread }
    if (decision) item.decision = decision
    if (follow === true) item.follow = true
    if (watch.config.topics === true && validTopics(topics)) item.topics = topics
    return [item]
  })
}

function progress(watch, latest) {
  const { config, used, state, lastAttempt, lastSuccess } = watch
  const budget = used + ' of ' + config.budget + ' checks today'
  if (watch.remote)
    return (
      'Last report · ' +
      releaseStates[watch.remote.state] +
      ' · ' +
      used +
      ' of ' +
      config.budget +
      ' checks used' +
      (watch.failed ? ' · Last check failed' : '')
    )
  if (state === 'offline' || watch.failed) return budget + ' · Last check failed'
  if (state === 'waiting' && !lastAttempt) return budget + ' · First check pending'
  if (config.source === 'papers' && lastSuccess && (!latest || latest.at < lastSuccess))
    return budget + ' · No new matching paper at last check'
  if (state === 'waiting' && lastSuccess && latest?.at < lastSuccess)
    return budget + ' · No new release at last check'
  return budget
}

function configFrom(form) {
  const { source, interval, budget, keep, quiet, quietDesk, topics } = form.elements
  return {
    source: source.value,
    interval: Number(interval.value),
    budget: budget.valueAsNumber,
    keep: Number(keep.value),
    quiet: quiet.checked,
    ...(quietDesk.checked && { quietDesk: true }),
    ...(topics.checked && { topics: true }),
  }
}

export function residentDesk({
  modal,
  sheet,
  request,
  updated,
  visit,
  ask,
  plan,
  fit,
  available = () => true,
}) {
  let refreshView
  const worker = workerLink({ available, request, updated, view: (watch) => refreshView?.(watch) })
  function open(initial) {
    sheet('Iris · Releases and research', markup() + trialMarkup)
    trialStory(modal, available)
    const root = modal.querySelector('#resident-desk')
    const active = () => modal.open && root.isConnected
    const field = (key) => root.querySelector('[data-resident-' + key + ']')
    const form = root.querySelector('form')
    const card = root.querySelector('article')
    const toggle = field('pause')
    const note = field('note')
    const renderWorker = worker.bind(root, active, act, (text) => (note.textContent = text))
    const localHelp = field('help').textContent
    const releasePrivacy = field('privacy').textContent
    function describeSource() {
      const papers = form.elements.source.value === 'papers'
      field('research').hidden = !papers
      set(
        field('privacy'),
        papers
          ? 'Each check makes one public request to Hugging Face without account tokens, project files or an AI model. Abstracts stay out of the record.'
          : releasePrivacy,
      )
      set(field('start'), papers ? 'Start research watch' : 'Start release watch')
    }
    form.elements.source.onchange = describeSource
    const retirePrompt = field('retirement').querySelector('p')
    const localPrompt = retirePrompt.textContent
    const reload = field('reload')
    const truncate = field('truncate')
    const removal = field('removal')
    const position = field('position')
    let watch,
      entries = [],
      index = 0,
      busy = false,
      stale = false,
      retiring = false,
      editing = false

    function removedCount() {
      return editing ? Math.max(0, watch.items.length - Number(form.elements.keep.value)) : 0
    }
    function removesMeasurements() {
      return editing && !form.elements.topics.checked && watch.items.some((item) => item.trial)
    }
    function updateRemoval() {
      const count = removedCount()
      const hasFollowUp = count && watch.items.slice(-count).some((item) => item.follow === true)
      removal.hidden = !count && !removesMeasurements()
      truncate.checked = false
      removal.querySelector('p').textContent = count
        ? 'Saving will permanently remove ' +
          count +
          ' older ' +
          (count === 1 ? 'finding' : 'findings') +
          ' from Iris’s local history.' +
          (hasFollowUp ? ' This includes a finding marked for follow-up.' : '')
        : ''
      if (removesMeasurements())
        removal.querySelector('p').textContent += ' Turning off topics removes your experiment results.'
    }
    function editSchedule(value) {
      editing = value
      note.textContent = ''
      if (editing) {
        for (const key of ['source', 'interval', 'budget', 'keep'])
          form.elements[key].value = watch.config[key]
        form.elements.quiet.checked = watch.config.quiet
        form.elements.quietDesk.checked = watch.config.quietDesk === true
        form.elements.topics.checked = watch.config.topics === true
      }
      updateRemoval()
      render(watch)
      if (editing) {
        modal.scrollTop = 0
        form.elements.interval.focus()
      } else field('edit').focus()
    }

    function present() {
      const item = entries[index]
      card.hidden = !item
      showFindingHint(field('hint'), item)
      set(field('follow'), item?.follow ? 'Remove follow-up' : 'Follow up')
      root.querySelector('#rd-retention').hidden = !item?.follow
      field('plan').hidden = !plan
      field('fit').hidden = !fit || !item?.topics?.length
      const url = field('url')
      if (url.value !== (item?.url || '')) url.value = item?.url || ''
      if (!item) {
        set(field('tag'), '')
        set(field('published'), '')
        return
      }
      set(field('tag'), item.tag)
      set(
        field('published'),
        findingLabel(item) + (item.unread ? 'New · ' : '') + 'Published ' + when(item.published),
      )
      set(position, index + 1 + ' of ' + entries.length)
      position.parentElement.hidden = entries.length < 2
      set(field('seen'), item.unread ? 'Mark read' : 'Read')
    }
    function controls() {
      // A paused verification may outlive this card even while the sheet stays open.
      root.dataset.finding = stale || busy || editing || retiring ? '' : (entries[index]?.tag ?? '')
      reload.hidden = !stale
      set(reload, editing ? 'Discard edits and refresh' : 'Show current watch')
      // Keep focus on the same control while a response arrives. The click
      // handler also checks aria-disabled before doing anything.
      const blocked = new Set()
      if (watch?.state === 'checking') {
        blocked.add(field('edit'))
        blocked.add(field('save'))
      }
      if ((removedCount() || removesMeasurements()) && !truncate.checked) blocked.add(field('save'))
      if (!entries[index]?.unread) blocked.add(field('seen'))
      if (index === 0) blocked.add(field('prev'))
      if (index + 1 >= entries.length) blocked.add(field('next'))
      if (
        watch &&
        (['checking', 'limited', 'paused'].includes(watch.state) || watch.used >= watch.config.budget)
      )
        blocked.add(field('run'))
      const retirement = field('retirement')
      for (const button of root.querySelectorAll('button')) {
        const disabled =
          busy ||
          blocked.has(button) ||
          (button !== reload && (stale || (retiring && !retirement.contains(button))))
        button.setAttribute('aria-disabled', String(disabled))
      }
      field('retire').parentElement.hidden = retiring
      retirement.hidden = !retiring
    }
    // Preserve the selected release, open details, text selection and focus
    // while the project feed updates. Never reset a configuration form.
    function render(next) {
      const prior = watch?.id === next?.id && entries[index]
      watch = next
      stale = false
      field('setup').hidden = !!watch && !editing
      field('live').hidden = !watch || editing
      for (const key of ['start', 'privacy', 'intro']) field(key).hidden = editing
      for (const key of ['revision', 'editing']) field(key).hidden = !editing
      form.elements.source.disabled = editing
      describeSource()
      if (!editing) removal.hidden = true
      renderWorker(watch, editing, when)
      field('run').parentElement.hidden = !!watch?.remote
      field('edit').hidden = !!watch?.remote
      set(field('retire'), watch?.remote ? 'Disconnect worker' : 'Retire watch')
      set(
        retirePrompt,
        watch?.remote
          ? 'Remove the local link and saved releases? Stop the worker separately on its host.'
          : localPrompt,
      )
      set(
        field('help'),
        watch?.remote
          ? 'Times reflect the last signed report. Scheduling and quiet hours use the worker’s clock. Stop or replace the worker on its host.'
          : localHelp,
      )
      if (watch) {
        const { config, state } = watch
        const research = config.source === 'papers'
        set(field('citation'), research ? 'arXiv source' : 'GitHub source')
        if (research)
          set(
            field('help'),
            'While this project is open, each check samples up to 20 papers and saves the newest agent match. Run now uses one check even during quiet hours.',
          )
        entries = findings(watch)
        index = Math.max(
          0,
          entries.findIndex((row) => (prior ? row.tag === prior.tag : row.unread)),
        )
        set(field('source'), releaseSources[config.source])
        set(field('state'), releaseStates[state])
        set(field('progress'), progress(watch, entries[0]))
        set(field('attempt'), when(watch.lastAttempt))
        set(field('success'), when(watch.lastSuccess))
        set(field('due'), when(watch.next, 'Not scheduled'))
        set(field('interval'), every(config.interval))
        set(field('quiet'), config.quiet ? '10 PM – 8 AM' : 'Off')
        set(field('quiet-desk'), config.quietDesk === true ? 'Iris’s desk only' : 'Desk and standup')
        set(field('topics'), config.topics === true ? 'On' : 'Off')
        set(
          field('keep'),
          config.keep === 1 ? 'Latest only' : config.keep + (research ? ' papers' : ' releases'),
        )
        const paused = state === 'paused'
        toggle.toggleAttribute('data-resident-pause', !paused)
        toggle.toggleAttribute('data-resident-resume', paused)
        set(toggle, paused ? 'Resume' : 'Pause')
      } else entries = []
      present()
      controls()
    }
    function conflict() {
      stale = true
      note.textContent = messages.changed
      controls()
    }
    refreshView = (next) => {
      if (!active() || next === undefined || stale || busy) return
      const item = entries[index]
      if (
        watch?.id !== next?.id ||
        ((retiring || editing) && watch?.version !== next?.version) ||
        (item && !next.items.some((row) => row.tag === item.tag && row.published === item.published))
      )
        return conflict()
      render(next)
    }

    async function act(action, extra = {}) {
      if (!active() || busy || (stale && action !== 'status')) return
      const body = { action, ...extra }
      if (action === 'pair') {
        if (watch) return
      } else if (action === 'start') {
        if (watch || !form.reportValidity()) return
        body.config = configFrom(form)
      } else if (action !== 'status') {
        if (!watch) return
        body.id = watch.id
        body.version = watch.version
        if (action === 'seen' || action === 'follow') {
          const item = entries[index]
          if (!item || editing) return
          body.tag = item.tag
          if (action === 'follow') body.follow = !item.follow
        }
        if (action === 'revise') {
          if (!editing || watch.state === 'checking' || !form.reportValidity()) return
          if ((removedCount() || removesMeasurements()) && !truncate.checked) return
          body.config = { ...configFrom(form), source: watch.config.source }
        }
      }
      busy = true
      root.setAttribute('aria-busy', 'true')
      note.textContent = ''
      controls()
      try {
        const result = await request(body)
        if (!active()) return
        if (result.status !== 'ok') {
          if (result.status === 'changed') conflict()
          else note.textContent = messages[result.status] || messages.unavailable
          return
        }
        retiring = editing = false
        const disconnectedWorker = action === 'retire' && watch?.remote
        if (watch && !result.watch) form.reset()
        render(result.watch)
        updated(result.watch)
        if (action === 'retire') {
          root.querySelectorAll('details').forEach((el) => (el.open = false))
          note.textContent = disconnectedWorker
            ? 'Disconnected here. The worker has separate controls.'
            : 'Watch retired.'
        }
        if (action === 'revise') {
          note.textContent = 'Schedule saved.'
          field('edit').focus()
        }
        if (['pair', 'syncWorker', 'retire', 'start', 'status'].includes(action)) modal.scrollTop = 0
      } catch {
        if (active()) note.textContent = messages.unavailable
      } finally {
        busy = false
        if (active()) {
          root.removeAttribute('aria-busy')
          controls()
        }
      }
    }

    async function copy(item) {
      try {
        await navigator.clipboard.writeText(item.url)
        if (active() && entries[index]?.url === item.url) note.textContent = 'Source copied.'
      } catch {
        if (!active() || entries[index]?.url !== item.url) return
        const url = field('url')
        url.focus()
        url.select()
        note.textContent = 'Source selected. Copy it with your keyboard.'
      }
    }
    form.onsubmit = (event) => event.preventDefault()
    form.elements.keep.onchange = form.elements.topics.onchange = () => {
      updateRemoval()
      controls()
    }
    truncate.onchange = controls
    root.onclick = (event) => {
      const button = event.target.closest('button')
      if (!active() || !button || button.disabled || button.getAttribute('aria-disabled') === 'true') return
      if (button === reload) return act('status')
      if (stale || busy) return
      if (button === field('edit') && watch && !editing) return editSchedule(true)
      if (button === field('discard') && editing) return editSchedule(false)
      if (button === field('save') && editing) return act('revise')
      for (const action of ['start', 'run', 'pause', 'resume', 'seen', 'follow'])
        if (button === field(action)) return act(action)
      if (button === field('visit')) return visit()
      if (button === field('retire') || button === field('cancel')) {
        retiring = button === field('retire')
        controls()
        field(retiring ? 'cancel' : 'retire').focus()
        return
      }
      if (button === field('confirm') && retiring) return act('retire')
      const item = entries[index]
      if (!item) return
      if (button === field('ask') || button === field('plan') || button === field('fit')) {
        const draft = button === field('fit') ? fit : button === field('ask') ? ask : plan
        return draft?.({ ...item, watchId: watch.id, watchVersion: watch.version })
      }
      if (button === field('copy')) return copy(item)
      if (button === field('prev') || button === field('next')) {
        note.textContent = ''
        index += button === field('prev') ? -1 : 1
        present()
        controls()
      }
    }
    render(initial ?? null)
    if (initial === undefined) act('status')
  }
  return {
    open,
    refresh(watch) {
      worker.sync(watch)
      refreshView?.(watch)
    },
  }
}
