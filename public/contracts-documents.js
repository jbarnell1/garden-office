// Files an agent leaves in the project that are nicer to read than to edit.
// The path is only a request. The server decides whether it is in the folder.
export const documentLimits = Object.freeze({
  words: 512 * 1024,
  page: 4 * 1024 * 1024,
  picture: 8 * 1024 * 1024,
  path: 400,
  rows: 40,
  // A page written into a reply travels in an ordinary request.
  reply: 90000,
})
/** @type {Record<string, 'words'|'page'|'picture'>} */
const kinds = {
  md: 'words',
  markdown: 'words',
  html: 'page',
  htm: 'page',
  svg: 'picture',
  png: 'picture',
  jpg: 'picture',
  jpeg: 'picture',
  gif: 'picture',
  webp: 'picture',
}
const unsafe = /[\p{Cc}\p{Cf}\p{Cs}<>"|?*]/u

/** @param {string} path */
export function documentKind(path) {
  const ending = /[^\\/.]\.([a-z]{2,8})$/i.exec(path)?.[1].toLowerCase() ?? ''
  return Object.hasOwn(kinds, ending) ? kinds[ending] : undefined
}

// A path as an agent writes it: docs/plan.md, plan.md:12, C:\work\plan.md or
// plan%20b.md#goals. Addresses and other protocols are not files here.
/** @param {unknown} value */
export function documentPath(value) {
  if (typeof value !== 'string' || value.length > documentLimits.path) return
  let path = value.trim().replace(/(?:#[^#\\/]*)$/, '').replace(/:\d+(?:[:-]\d+)?$/, '')
  if (/%[0-9a-f]{2}/i.test(path)) {
    try {
      path = decodeURIComponent(path)
    } catch {
      return
    }
  }
  const drive = /^[a-z]:[\\/]/i.test(path)
  if (!path || unsafe.test(path) || /^[\\/]{2}/.test(path) || path.slice(drive ? 2 : 0).includes(':')) return
  return documentKind(path) ? path : undefined
}

/** @param {string} path */
export const documentName = (path) => path.split(/[\\/]/).at(-1) ?? path

// Resolve a link inside a document against the folder that document is in.
/** @param {string} from @param {string} href */
export function besideDocument(from, href) {
  const path = documentPath(href)
  if (!path || /^(?:[a-z]:)?[\\/]/i.test(path)) return
  const parts = from.split('/').slice(0, -1)
  for (const part of path.split(/[\\/]/)) {
    if (part === '..') {
      if (!parts.length) return
      parts.pop()
    } else if (part && part !== '.') parts.push(part)
  }
  return parts.join('/')
}
