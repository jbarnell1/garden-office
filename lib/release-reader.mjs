import { releaseInfo, releaseRepos } from '../public/release-info.js'
import { matchTopics } from '../public/contracts-finding.js'

const limit = 512 * 1024

// Never follow links from a release or pass project data to the network.
export async function readRelease(source, signal, get = fetch, topics = false) {
  if (typeof source !== 'string' || !Object.hasOwn(releaseRepos, source)) throw RangeError()
  if (typeof topics !== 'boolean') throw RangeError()
  const response = await get(`https://api.github.com/repos/${releaseRepos[source]}/releases/latest`, {
    method: 'GET',
    headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'Garden-Office' },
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
  const tag = data?.tag_name
  const published = typeof data?.published_at === 'string' && Date.parse(data.published_at)
  if (data?.draft !== false || data.prerelease !== false || !releaseInfo(source, { tag, published }))
    throw RangeError()
  // Matching uses this response only. Neither notes nor supplied URLs leave the reader.
  return topics ? { tag, published, topics: matchTopics(data.body) } : { tag, published }
}
