// A made-up project's papers for Practice chat and the public demo. They are
// part of the office, so nothing is read from a folder or fetched.
const hour = 3600000
const files = {
  'docs/booking-fix.md': {
    kind: 'words',
    age: 0.2 * hour,
    text: `# The window seat, sorted

Two people could book the seat at once when their start times differed. The calendar now compares **both ends** of each visit.

| Visit | Before | Now |
| :-- | :-- | :-- |
| 9:15–9:45, during the nap | Accepted | **Declined** |
| 10:00–10:30, right after | Accepted | Accepted |

## How a booking is decided

~~~mermaid
flowchart TD
A[New booking] --> B{Overlaps a visit?}
B -->|Yes| C[Offer the next gap]
B -->|No| D[Keep the seat]
~~~

## Still to do

- [x] Compare both ends
- [x] Check every pair of sample bookings
- [ ] Decide on the release

The same results are drawn in [the booking report](../booking-report.html). Back to [the decision](#how-a-booking-is-decided).
`,
  },
  'booking-report.html': {
    kind: 'page',
    age: 0.3 * hour,
    text: `<!doctype html><meta charset="utf-8"><title>Window seat bookings</title>
<style>
html{min-height:100%;background:#fff8ea}body{margin:0;min-height:100vh;box-sizing:border-box;padding:clamp(20px,5vw,52px);font:16px/1.55 Georgia,serif;color:#263c31;background:linear-gradient(160deg,#eaf3e4,#fff8ea 60%,#fbe6d2)}
h1{font-weight:500;font-size:clamp(28px,5vw,46px);line-height:1.1;margin:0 0 8px}p{max-width:56ch}
.day{display:grid;gap:12px;margin:30px 0}.row{display:grid;grid-template-columns:90px 1fr;align-items:center;font-size:14px}
.bar{height:34px;border-radius:17px;background:#fffc;position:relative}.bar i{position:absolute;top:0;bottom:0;border-radius:17px;display:grid;place-items:center;font-style:normal;color:#fff;font-size:12px}
.nap{left:14%;width:32%;background:#b5764f}.no{left:22%;width:16%;background:#c9563f}.yes{left:46%;width:17%;background:#3f7a5d}
strong{font-size:40px;font-weight:500;display:block}.sum{display:flex;gap:40px;flex-wrap:wrap}
</style>
<h1>A quiet window seat</h1><p>Marmalade naps from nine to ten. The report shows what the calendar does with a visit during the nap and one right after it.</p>
<div class="day"><div class="row">Nap<div class="bar"><i class="nap">9:00–10:00</i></div></div>
<div class="row">Visit at 9:15<div class="bar"><i class="no">Declined</i></div></div>
<div class="row">Visit at 10:00<div class="bar"><i class="yes">Booked</i></div></div></div>
<div class="sum"><div><strong>441</strong>pairs compared</div><div><strong>0</strong>double bookings</div></div>`,
  },
  'docs/welcome.md': {
    kind: 'words',
    age: 26 * hour,
    text: `# Welcome to Canopy

A small booking calendar for one very good window seat.

> The seat belongs to Marmalade until ten.

Start with [the fix](booking-fix.md), then ask the desk what to do next.
`,
  },
}
export const sampleReport =
  'I wrote it up in docs/booking-fix.md and drew the results in booking-report.html. Both open here.'

/** Answers like the project's own reader, from these three files only. */
export function sampleDocuments(body) {
  if (body.action === 'list')
    return {
      status: 'ok',
      partial: false,
      rows: Object.entries(files).map(([path, { kind, age }]) => ({ path, kind, at: Date.now() - age })),
    }
  if (body.action !== 'open') return { status: 'ok' }
  const file = Object.hasOwn(files, body.path) && files[body.path]
  if (!file) return { status: 'missing' }
  return { status: 'ok', path: body.path, kind: file.kind, text: file.text, at: Date.now() - file.age }
}
