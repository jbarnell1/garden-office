import { releaseInfo, releaseRepos } from '../public/release-info.js'
import { matchTopics } from '../public/contracts-finding.js'

const papersUrl = 'https://huggingface.co/api/daily_papers?p=0&limit=20&sort=publishedAt'

// The feed is untrusted. Discard every title, abstract, link, author and
// media asset before the result can reach a desk, a draft or the store.
function research(data, topics) {
  if (!Array.isArray(data) || data.length > 20) throw RangeError()
  const candidates = []
  let valid = 0
  for (const { paper } of data) {
    const tag = paper?.id
    const published = typeof paper?.publishedAt === 'string' && Date.parse(paper.publishedAt)
    if (!releaseInfo('papers', { tag, published }) || typeof paper.title !== 'string') continue
    valid++
    const text =
      paper.title.slice(0, 512) +
      ' ' +
      (typeof paper.summary === 'string' ? paper.summary.slice(0, 8192) : '')
    if (!/\b(?:agentic|agents?|multiagent|tool[- ]use)\b/i.test(text)) continue
    const matches = topics && matchTopics(text)
    candidates.push({ tag, published, ...(topics && { topics: matches.length ? matches : ['evaluation'] }) })
  }
  if (data.length && !valid) throw RangeError()
  return (
    candidates.sort((a, b) => b.published - a.published || b.tag.localeCompare(a.tag))[0] ?? { empty: true }
  )
}

// Never follow links from a release or pass project data to the network.
export async function readRelease(source, signal, get = fetch, topics = false) {
  const papers = source === 'papers'
  if (!papers && (typeof source !== 'string' || !Object.hasOwn(releaseRepos, source))) throw RangeError()
  if (typeof topics !== 'boolean') throw RangeError()
  const limit = (papers ? 1024 : 512) * 1024
  const url = papers ? papersUrl : `https://api.github.com/repos/${releaseRepos[source]}/releases/latest`
  const response = await get(url, {
    method: 'GET',
    headers: {
      Accept: papers ? 'application/json' : 'application/vnd.github+json',
      'User-Agent': 'Garden-Office',
    },
    credentials: 'omit',
    redirect: 'error',
    signal: AbortSignal.any([signal, AbortSignal.timeout(10000)]),
  })
  if (response.status !== 200 || Number(response.headers.get('content-length')) > limit) {
    await response.body?.cancel()
    throw Error('Release unavailable')
  }
  const chunks = []
  let size = 0
  for await (const chunk of response.body) {
    size += chunk.length
    if (size > limit) throw RangeError()
    chunks.push(chunk)
  }
  const data = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)))
  if (papers) return research(data, topics)
  const tag = data?.tag_name
  const published = typeof data?.published_at === 'string' && Date.parse(data.published_at)
  if (data?.draft !== false || data.prerelease !== false || !releaseInfo(source, { tag, published }))
    throw RangeError()
  // Matching uses this response only. Neither notes nor supplied URLs leave the reader.
  return topics ? { tag, published, topics: matchTopics(data.body) } : { tag, published }
}
