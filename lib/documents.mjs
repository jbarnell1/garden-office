import { randomBytes } from 'node:crypto'
import { extname } from 'node:path'
import { isOpaque } from '../observer/events.mjs'
import { documentLimits } from '../public/contracts-documents.js'
import { findDocuments, readDocument, readInside } from './document-files.mjs'

const media = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
}
const address = /^\/([a-f0-9]{48})\/([^?#]{1,1200})$/
const open = 8
// Hints for the reader. The headers below are what actually hold.
const running = /<script[\s>]|\son[a-z]+\s*=|javascript:/i
const outside =
  /<(?:script|link|img|iframe|source|video|audio)\b[^>]{0,2000}?\s(?:src|href)\s*=\s*["']?\s*(?:https?:)?\/\/|@import\s+(?:url\()?\s*["']?https?:|url\(\s*["']?https?:|\bfrom\s*["']https?:/i

// A page gets an address of its own, away from the office's private one, and
// no way to reach anything except the files beside it.
export function pagePolicy(origin, base, run) {
  return [
    run ? 'sandbox allow-scripts' : 'sandbox',
    "default-src 'none'",
    ...(run ? ["script-src 'unsafe-inline' " + base] : []),
    "style-src 'unsafe-inline' " + base,
    'img-src data: blob: ' + base,
    'font-src data:',
    'media-src data: blob:',
    "connect-src 'none'",
    "worker-src 'none'",
    "form-action 'none'",
    "base-uri 'none'",
    'frame-ancestors ' + origin,
  ].join('; ')
}

/**
 * Pages and notes in a folder the office already has.
 * @param {(body:object)=>Promise<string|undefined>} folderFor
 */
export function documents(folderFor) {
  const tickets = new Map()
  function issue(entry) {
    const ticket = randomBytes(24).toString('hex')
    while (tickets.size >= open) tickets.delete(tickets.keys().next().value)
    tickets.set(ticket, entry)
    return ticket
  }
  const failed = (error) => {
    if (!error.status) throw error
    return { status: error.status }
  }
  const allowed = {
    list: ['action', 'chat', 'tree'],
    open: ['action', 'chat', 'tree', 'path'],
    show: ['action', 'text'],
    run: ['action', 'ticket'],
    close: ['action', 'ticket'],
  }
  async function request(body, signal) {
    if (
      !body ||
      Object.getPrototypeOf(body) !== Object.prototype ||
      !Object.hasOwn(allowed, body.action) ||
      Object.keys(body).some((key) => !allowed[body.action].includes(key))
    )
      throw new RangeError('Invalid request')
    const { action, ticket, text } = body
    if (action === 'run' || action === 'close') {
      if (typeof ticket !== 'string' || !/^[a-f0-9]{48}$/.test(ticket)) throw new RangeError('Invalid request')
      const entry = tickets.get(ticket)
      if (action === 'close') tickets.delete(ticket)
      else if (entry?.kind === 'page') entry.run = true
      return { status: entry ? 'ok' : 'expired' }
    }
    // A page an agent wrote straight into its reply has no folder behind it.
    if (action === 'show') {
      if (typeof text !== 'string' || !text.trim() || text.length > documentLimits.reply)
        throw new RangeError('Invalid request')
      return {
        status: 'ok',
        kind: 'page',
        path: 'page.html',
        scripts: running.test(text),
        outside: outside.test(text),
        ticket: issue({ kind: 'page', path: 'page.html', text }),
      }
    }
    if ('chat' in body === 'tree' in body) throw new RangeError('Invalid request')
    if (!(isOpaque(body.chat) || body.tree === null || isOpaque(body.tree))) throw new RangeError('Invalid request')
    const root = await folderFor(body)
    if (!root) return { status: 'unavailable' }
    const here = async () => !signal?.aborted && (await folderFor(body)) === root
    if (action === 'list') {
      const found = await findDocuments(root, signal)
      return (await here()) ? { status: 'ok', ...found } : { status: 'unavailable' }
    }
    let file
    try {
      file = await readDocument(root, body.path)
    } catch (error) {
      return failed(error)
    }
    if (!(await here())) return { status: 'unavailable' }
    const { path, kind, at } = file
    const entry = { kind, path, root, here, text: kind === 'page' ? file.text : undefined }
    return {
      status: 'ok',
      kind,
      path,
      at: Math.round(at),
      ...(kind === 'words' && { text: file.text }),
      ...(kind === 'page' && { scripts: running.test(file.text), outside: outside.test(file.text) }),
      ticket: issue(entry),
    }
  }

  /** Whether an address belongs to an open page. The desktop asks before loading it. */
  const holds = (pathname) => tickets.has(address.exec(pathname)?.[1])

  async function serve(url, origin) {
    const match = address.exec(url)
    const entry = tickets.get(match?.[1])
    if (!entry) return
    let name
    try {
      name = decodeURIComponent(match[2])
    } catch {
      return
    }
    const headers = {
      'Content-Security-Policy': pagePolicy(origin, origin + '/' + match[1] + '/', entry.run === true),
      'Cache-Control': 'no-store',
      'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff',
      'X-DNS-Prefetch-Control': 'off',
      'Permissions-Policy':
        'camera=(), microphone=(), geolocation=(), display-capture=(), clipboard-read=(), clipboard-write=(), usb=(), serial=(), hid=(), midi=(), payment=(), fullscreen=()',
      // The page has no origin, so the files beside it count as foreign to it.
      'Cross-Origin-Resource-Policy': 'cross-origin',
    }
    if (entry.kind === 'page' && name === entry.path)
      return { type: 'text/html; charset=utf-8', headers, data: entry.text }
    const type = media[extname(name).toLowerCase()]
    if (!type || !entry.root || (type.startsWith('text/javascript') && !entry.run)) return
    if (!(await entry.here())) return
    try {
      const { bytes } = await readInside(entry.root, name, documentLimits.picture)
      return tickets.has(match[1]) ? { type, headers, data: bytes } : undefined
    } catch (error) {
      if (!error.status) throw error
    }
  }
  return { request, serve, holds, clear: () => tickets.clear() }
}
