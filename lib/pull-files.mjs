import { randomBytes } from 'node:crypto'
import { pullLink } from '../public/contracts-pull.js'

// A renderer may present a receipt. It can never supply the destination.
// Keep receipts local to the owning server, and bound their lifetime to the
// same minute as a PR status result. A recheck reads Git only, not GitHub.
export function pullFiles(read, now = Date.now) {
  const tickets = new Map()
  const fresh = (at) => Number.isFinite(at) && at <= now() && now() - at < 60000
  function offer(body, result, origin) {
    if (!origin || origin.status !== 'ready' || origin.scope !== body.scope || !fresh(result.at))
      return result
    const target = { demo: false, repo: origin.repo, number: body.number }
    if (!pullLink(target, result)) return result
    const ticket = randomBytes(12).toString('hex')
    if (tickets.size >= 12) tickets.delete(tickets.keys().next().value)
    tickets.set(ticket, { target, tree: body.tree, scope: body.scope, at: result.at })
    return { ...result, ticket }
  }
  async function resolve(ticket, confirm, current) {
    const match = tickets.get(ticket)
    if (!match || !fresh(match.at) || !current()) return
    const { target, tree, scope, at } = match
    if (!(await confirm(target.repo, target.number))) return
    if (!fresh(at) || !current() || tickets.get(ticket) !== match) return
    const checkout = await read({ tree }).catch(() => null)
    if (
      checkout?.status !== 'ready' ||
      checkout.scope !== scope ||
      checkout.repo !== target.repo ||
      !fresh(at) ||
      !current() ||
      tickets.get(ticket) !== match
    )
      return
    tickets.delete(ticket)
    return pullLink(target, { status: 'matched', number: target.number }) + '/files'
  }
  return { offer, resolve, clear: () => tickets.clear() }
}
