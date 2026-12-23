import { serviceNames } from './contracts-sites.js'

// Reserved example origins only. Sample pages never create native sessions,
// network requests, iframes, or provider messages.
const examples = [
  [
    'jira',
    'https://issues.canopy.invalid/browse/SEAT-42',
    'SEAT-42',
    'Keep the window seat free',
    'In review',
    'Two bookings overlap when their start times differ. Keep the seat open at 10 when Marmalade finishes her nap.',
    'Acceptance check',
    'A 9:15 booking is declined. A 10:00 booking is accepted.',
    '',
  ],
  [
    'github',
    'https://code.canopy.invalid/canopy/bookings/pull/18',
    'PR #18',
    'Catch overlapping bookings',
    '3 checks passed',
    'The calendar now compares both ends of each booking. Adjacent visits still fit.',
    'reservations.js',
    '−  a.start === b.start\n+  a.start < b.end && b.start < a.end',
    '',
  ],
  [
    'argo',
    'https://deploy.canopy.invalid/applications/bookings',
    'Staging',
    'Calendar service',
    'Healthy',
    'The staging rollout completed at 10:06. The production calendar still runs the previous version.',
    'Deployment',
    'Revision 18   →   3 of 3 replicas ready',
    'staging',
  ],
  [
    'grafana',
    'https://metrics.canopy.invalid/d/booking/window-seat?from=now-6h&to=now',
    'Production · 6h',
    'Booking conflicts',
    '2 conflicts',
    'Two overlapping reservations reached the live calendar this morning. Staging checks alone cannot confirm a production fix.',
    'Overlapping bookings · 6 hours',
    'Production still needs a release decision.',
    'production',
  ],
]
export const releaseReply =
  'The change is ready on staging. Production still shows two booking conflicts. Check the rollout before deciding whether to release.\n\n' +
  examples
    .map(([service, url, label]) => '[' + serviceNames[service] + ' · ' + label + '](' + url + ')')
    .join('\n\n')
export function samplePage(url) {
  const example = examples.find((item) => item[1] === url)
  if (!example) return
  const [service, , subject, title, state, summary, caption, detail, environment] = example
  return {
    service,
    subject,
    environment,
    render(page) {
      const article = document.createElement('article')
      article.className = 'ws-example'
      article.innerHTML =
        '<small>Practice chat · Fictional release</small><h2></h2><strong></strong><p></p><section><b></b><div></div></section><details><summary>What to check next</summary>Compare the revision in staging with the one serving live bookings. Nothing in this example deploys a change.</details>'
      for (const [query, text] of Object.entries({
        h2: title,
        strong: state,
        p: summary,
        b: caption,
        div: detail,
      }))
        article.querySelector(query).textContent = text
      if (service === 'grafana')
        article
          .querySelector('div')
          .insertAdjacentHTML(
            'beforebegin',
            '<svg viewBox="0 0 360 72" role="img" aria-label="Two conflicts, one in each of two separate hours"><path d="M0 64H360M0 10H360" stroke="#e1dfcf"/><path d="M0 64H34Q42 64 54 23T74 24Q84 64 100 64H185Q198 64 212 23T236 24Q246 64 265 64H360" fill="none" stroke="currentColor" stroke-width="3"/></svg>',
          )
      page.replaceChildren(article)
    },
  }
}
