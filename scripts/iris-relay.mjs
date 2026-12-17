import { parseArgs } from 'node:util'
import { trial } from './quality/iris-trial.mjs'

const { values } = parseArgs({
  options: {
    out: { type: 'string' },
    until: { type: 'string' },
    turns: { type: 'string' },
    claude: { type: 'string' },
  },
})
if (
  !values.out ||
  !values.claude ||
  !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(values.until) ||
  !/^[1-8]$/.test(values.turns)
) {
  console.error(
    'Expected --out <new absolute directory> --until <UTC ISO timestamp> --turns <1-8> --claude <absolute native executable>. See docs/CONTINUITY.md.',
  )
  process.exitCode = 1
} else {
  const stop = new AbortController()
  for (const event of ['SIGINT', 'SIGTERM']) process.once(event, () => stop.abort())
  try {
    const outcome = await trial({
      dir: values.out,
      until: Date.parse(values.until),
      turns: Number(values.turns),
      binary: values.claude,
      signal: stop.signal,
    })
    console.log(JSON.stringify(outcome))
    if (!['complete', 'stopped'].includes(outcome.state)) process.exitCode = 1
  } catch {
    console.error(
      'No continuation confirmed. Check the time window, native executable and new output location. Inspect existing claims before considering another assignment.',
    )
    process.exitCode = 1
  }
}
