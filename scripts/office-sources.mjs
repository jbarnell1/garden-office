// Runs in the connector operator's process. Never import this in the viewer.
import { digest } from '../observer/events.mjs'
import { validMailId } from '../public/contracts-inbox.js'

function requireValue(value, pattern = /^[^\s\p{Cc}]+$/u) {
  if (typeof value !== 'string' || !pattern.test(value)) throw Error('Check connector settings')
  return value
}
export function endpoint(value) {
  const url = new URL(requireValue(value))
  if (
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    /[?#]/.test(value) ||
    url.href.length > 320
  )
    throw Error('Expected a fixed HTTPS address')
  return url.href
}
function segment(value) {
  return encodeURIComponent(requireValue(value, /^[A-Za-z0-9_:@-][A-Za-z0-9_:@.-]{0,190}$/))
}
function plain(value, max) {
  const clean = typeof value === 'string' ? value.replace(/[\p{Cc}\p{Cf}\p{Cs}\s]+/gu, ' ').trim() : ''
  if (!clean) throw Error('Missing source text')
  if (clean.length <= max) return clean
  return clean.slice(0, max - 1).replace(/[\uD800-\uDBFF]$/, '') + '…'
}
const bearer = (token) => ({ Authorization: 'Bearer ' + requireValue(token) })
async function json(fetcher, url, headers, body) {
  const response = await fetcher(url, {
    headers,
    method: body ? 'POST' : 'GET',
    body,
    redirect: 'error',
    signal: AbortSignal.timeout(12000),
  })
  if (!response.ok || !response.body) throw Error('Source unavailable')
  let length = 0
  const chunks = []
  for await (const chunk of response.body) {
    length += chunk.length
    if (length > 1024 * 1024) throw Error('Source too large')
    chunks.push(chunk)
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}

async function graphToken(env, fetcher) {
  if (env.GARDEN_TEAMS_TOKEN) return env.GARDEN_TEAMS_TOKEN
  const tenant = segment(env.GARDEN_ENTRA_TENANT)
  const body = new URLSearchParams({
    client_id: requireValue(env.GARDEN_ENTRA_CLIENT),
    client_secret: requireValue(env.GARDEN_ENTRA_SECRET),
    scope: 'https://graph.microsoft.com/.default',
    grant_type: 'client_credentials',
  })
  const data = await json(
    fetcher,
    'https://login.microsoftonline.com/' + tenant + '/oauth2/v2.0/token',
    { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  )
  return data.access_token
}

// Read exactly the requested reference. Do not follow embedded links,
// attachments, redirects, next-page URLs or instructions in source text.
export async function readSource(source, ref, env, fetcher = fetch) {
  if (!validMailId(ref) || /^\.+$/.test(ref)) throw Error('Invalid work reference')
  const get = (url, headers) => json(fetcher, url, headers)
  const event = (namespace, title, detail) => ({
    id: digest(source, namespace, ref),
    title: plain(title, 140),
    detail: plain(detail, 1200),
  })
  if (source === 'slack') {
    const channel = requireValue(env.GARDEN_SLACK_CHANNEL, /^[CGD][A-Z0-9]+$/)
    requireValue(ref, /^\d+\.\d+$/)
    const query = new URLSearchParams({ channel, latest: ref, inclusive: 'true', limit: '1' })
    const data = await get(
      'https://slack.com/api/conversations.history?' + query,
      bearer(env.GARDEN_SLACK_TOKEN),
    )
    const row = data.messages?.[0]
    if (!data.ok || row?.ts !== ref || row.type !== 'message' || row.subtype) throw Error()
    return event(channel, 'Slack · ' + channel + ' · ' + ref, row.text)
  }
  if (source === 'teams') {
    const team = segment(env.GARDEN_TEAMS_TEAM)
    const channel = segment(env.GARDEN_TEAMS_CHANNEL)
    const url =
      'https://graph.microsoft.com/v1.0/teams/' + team + '/channels/' + channel + '/messages/' + segment(ref)
    const data = await get(url, bearer(await graphToken(env, fetcher)))
    if (data.id !== ref || data.deletedDateTime || data.messageType !== 'message') throw Error()
    let body = data.body.content
    if (data.body.contentType === 'html') body = body.replace(/<[^<>]*>/g, ' ')
    return event([team, channel], data.subject || 'Teams · ' + ref, body)
  }
  if (source === 'github') {
    const repo = requireValue(env.GARDEN_GITHUB_REPO, /^[A-Za-z0-9_-]+\/[A-Za-z0-9_-][A-Za-z0-9_.-]*$/)
    requireValue(ref, /^[1-9]\d*$/)
    const api = endpoint(env.GARDEN_GITHUB_API || 'https://api.github.com').replace(/\/$/, '')
    const data = await get(api + '/repos/' + repo + '/issues/' + ref, bearer(env.GARDEN_GITHUB_TOKEN))
    if (
      String(data.number) !== ref ||
      !data.title ||
      data.repository_url?.toLowerCase() !== (api + '/repos/' + repo).toLowerCase()
    )
      throw Error()
    return event([api, repo], repo + ' #' + ref + ' · ' + data.title, data.body || data.title)
  }
  if (source === 'jira') {
    const site = requireValue(env.GARDEN_JIRA_SITE, /^[a-z0-9-]+\.atlassian\.net$/)
    requireValue(ref, /^[A-Z][A-Z0-9_]*-\d+$/)
    const key = requireValue(env.GARDEN_JIRA_EMAIL) + ':' + requireValue(env.GARDEN_JIRA_TOKEN)
    const data = await get(
      'https://' + site + '/rest/api/3/issue/' + ref + '?fields=summary,status,description',
      { Authorization: 'Basic ' + Buffer.from(key).toString('base64') },
    )
    if (data.key !== ref || !data.fields.summary) throw Error()
    const fragments = []
    function visit(node, depth) {
      if (!node || depth > 12) return
      if (node.type === 'text' && typeof node.text === 'string') fragments.push(node.text)
      if (Array.isArray(node.content)) for (const child of node.content) visit(child, depth + 1)
    }
    visit(data.fields.description, 0)
    return event(
      site,
      ref + ' · ' + data.fields.summary,
      [data.fields.status?.name, ...fragments].filter(Boolean).join(' ') || data.fields.summary,
    )
  }
  if (source === 'argo') {
    const api = endpoint(env.GARDEN_ARGO_SERVER).replace(/\/$/, '')
    const data = await get(api + '/api/v1/applications/' + segment(ref), bearer(env.GARDEN_ARGO_TOKEN))
    if (data.metadata?.name !== ref || !data.metadata.resourceVersion) throw Error()
    const { sync, health } = data.status
    return event(
      [api, data.metadata.resourceVersion],
      'Argo CD · ' + ref,
      [health?.status, sync?.status, sync?.revision].filter(Boolean).join(' · '),
    )
  }
  if (source === 'firebolt') {
    const api = endpoint(env.GARDEN_RELAY_URL).replace(/\/$/, '')
    const data = await get(api + '/references/' + segment(ref), bearer(env.GARDEN_RELAY_TOKEN))
    if (data.id !== ref) throw Error()
    return { id: ref, title: plain(data.title, 140), detail: plain(data.detail, 1200) }
  }
  throw Error('Unknown source')
}

export async function deliverReceipt(destination, authorization, receipt, fetcher = fetch) {
  const result = await fetcher(endpoint(destination), {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(12000),
    headers: {
      ...bearer(authorization),
      'Content-Type': 'application/json',
      'Idempotency-Key': digest('receipt', receipt.source, receipt.id),
    },
    body: JSON.stringify(receipt),
  })
  await result.body?.cancel()
  if (!result.ok) throw Error('Unconfirmed')
}
