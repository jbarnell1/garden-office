import { parseArgs } from 'node:util'
import { realpath } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { digest } from '../observer/events.mjs'
import { projectInbox } from '../lib/project-inbox.mjs'
import { readSource, deliverReceipt, endpoint } from './office-sources.mjs'

// One operator invocation, one explicit project, at most one external item.
// Secrets are read only in this process. Never log responses, paths or headers.
export async function runConnector(args, env = process.env, fetcher = fetch) {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      project: { type: 'string' },
      pair: { type: 'string' },
      source: { type: 'string' },
      ref: { type: 'string' },
    },
  })
  const { project, pair, source, ref } = values
  const [command] = positionals
  if (
    !project ||
    positionals.length !== 1 ||
    !['pull', 'deliver'].includes(command) ||
    (command === 'pull' ? !ref : ref !== undefined)
  )
    throw Error('Invalid operation')
  const root = await realpath(project)
  const box = projectInbox(root, digest(root), { home: env.GARDEN_OFFICE_HOME })
  const send = (operation) => box.bridge(source, pair, operation)
  if ((await send()).status !== 'ok') return 'changed'
  const destination = env.GARDEN_RECEIPT_URL ? endpoint(env.GARDEN_RECEIPT_URL) : undefined
  if (command === 'pull') {
    const event = await readSource(source, ref, env, fetcher)
    return (await send({ action: 'import', event, destination })).status
  }
  if (!destination || !env.GARDEN_RECEIPT_TOKEN || /\s/.test(env.GARDEN_RECEIPT_TOKEN)) throw Error()
  const result = await send({ action: 'claim', destination })
  if (result.status !== 'ok') return result.status
  try {
    await deliverReceipt(destination, env.GARDEN_RECEIPT_TOKEN, result.receipt, fetcher)
    const saved = await send({ action: 'confirmed', destination, id: result.receipt.id })
    return saved.status === 'ok' ? 'delivered' : 'delivered-without-local-update'
  } catch {
    return 'unconfirmed'
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const result = await runConnector(process.argv.slice(2))
    console.log(result === 'unconfirmed' ? 'Delivery unconfirmed. Check the relay. No retry.' : result)
    if (!['ok', 'duplicate', 'delivered', 'empty'].includes(result)) process.exitCode = 1
  } catch {
    console.error('Connector stopped. Check the approved source, environment, reference and pairing.')
    process.exitCode = 1
  }
}
