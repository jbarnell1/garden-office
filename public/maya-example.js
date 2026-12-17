import { esc } from './studio-ui.js'

const evidence = [
  [
    'Nightly evaluations · 06:10',
    'Inventory lookups passed 37 of 40 checks. The three failures share a missing correlation ID. Yesterday all 40 passed.',
  ],
  [
    'Jira · INV-4821',
    'Restore correlation IDs on retried inventory requests. Keep the response format unchanged. Reporting reads the same events.',
  ],
  [
    'Teams · Engineering · 07:15',
    'The new logging standard calls for structured fields, including a correlation ID. Migration ticket LOG-4798 is scheduled separately.',
  ],
  [
    'Slack · Alex · Yesterday',
    'Iris checked the shared middleware package yesterday. Version 2.4 restores the ID, but it renames the field consumed by reporting.',
  ],
]
function citation(i) {
  const [title, detail] = evidence[i]
  return `<details><summary>${esc(title)}</summary><small>${esc(detail)}</small></details>`
}

export function morningExample({ page, people, open, portraits, present }) {
  let reuse = false
  function notes() {
    page(
      `<h3>One fix, two services.</h3><p>Alex pointed me to Iris’s check. The new package changes a field Reporting still reads. We can reuse her investigation.</p>
   ${citation(3)}
   <button class="primary" data-reuse>Use Iris’s notes</button>
   <button class="secondary" data-recheck>Ask Iris to check again</button>`,
      {
        reuse: () => {
          reuse = true
          plan()
        },
        recheck: () => {
          reuse = false
          plan()
        },
      },
    )
  }
  function why() {
    page(
      `<h3>These might be connected.</h3><p>Three failures share a missing ID. Engineering just announced a new logging standard. I’d check the shared middleware before changing the service.</p>
   ${[0, 1, 2].map(citation).join('')}
   <button class="primary" data-alex>Did Alex mention this?</button>
   <button class="secondary" data-plan>Plan the investigation</button>`,
      { alex: notes, plan },
    )
  }
  function roster(running) {
    const roles = [
      [1, 'Theo', 'Reproduce the retry failure', 'Reproduced all three failures'],
      [4, 'June', 'Check Reporting in parallel', 'Checking the reporting contract'],
      ...(reuse ? [] : [[0, 'Iris', 'Recheck the package', 'Confirmed the field name changed']]),
      [2, 'Elias', 'Review once both services are checked', 'Waiting for June’s result'],
    ]
    return `<div class="hq-roster">${roles.map(([i, name, role, status]) => `<div><img src="${portraits[i]}" alt=""><span><b>${name}</b><small>${running ? status : role}</small></span></div>`).join('')}</div>`
  }
  function plan() {
    page(
      `<h3>Today’s team</h3><p>${reuse ? 'We’ll use Iris’s notes and save a handoff.' : 'Iris will check the package again.'} I’ll bring the findings back to you.</p>
    ${roster(false)}
    <button class="primary" data-run>Rehearse this plan</button>
    <button class="secondary" data-iris>${reuse ? 'Revisit the evidence' : 'Has Iris already checked?'}</button>`,
      { run, iris: notes },
    )
  }
  function run() {
    page(
      `<h3>At the planning table</h3>
   ${roster(true)}
   <small>INV-4821 · Scripted handoffs · No services contacted</small>
   <button data-advance class="primary">Hear the review</button>
   <button data-plan class="secondary">Revisit the plan</button>`,
      { advance: review, plan },
    )
    present(undefined, report)
  }
  function report() {
    page(
      `<h3>Theo’s notebook</h3>
       <p>The first request kept its ID. On every retry the middleware issued a new one. I reproduced it three times and passed the failing cases to June.</p>
       ${citation(0)}
       <small>Fictional investigation · INV-4821</small>
       <button class="primary" data-table>Back to the table</button>`,
      { table: run },
    )
    present(undefined, run)
  }
  function review() {
    page(
      `<h3>A decision for you.</h3><p>June confirmed the package would break Reporting. Elias checked a smaller fix that preserves both field names. All 40 sample checks passed.</p>
   <button class="primary" data-scope>Keep the migration separate</button>
   <button class="secondary" data-together>Plan a joint migration</button>`,
      {
        scope: () => end(true),
        together: () => end(false),
      },
    )
  }
  function end(separate) {
    page(
      `<h3>${separate ? 'Inventory first.' : 'Both services together.'}</h3><p>${separate ? 'The fix is ready for a final diff review. I’ll leave LOG-4798 for the next planning conversation.' : 'We’ll hold the release and add compatibility checks for both consumers to LOG-4798.'}</p>
      <small>Practice complete. No ticket or code changed.</small>
      <button data-again class="primary">Start a new morning</button>
      <button data-people class="secondary">Review specialist feedback</button>`,
      { again: open, people },
    )
  }
  page(
    `<h3>Good morning.</h3><p>I’d start with Inventory. Three checks failed overnight, and I think one ticket could explain all three.</p>
    ${citation(1)}
    <button class="primary" data-why>What happened overnight?</button>
    <button class="secondary" data-plan>Who would you bring in?</button>
    <small>Interactive example · Scripted sources and replies</small>`,
    { why, plan },
    true,
  )
}
