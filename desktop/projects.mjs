import { randomUUID } from 'node:crypto'
import { realpath, stat } from 'node:fs/promises'
import { basename } from 'node:path'
import { digest, isOpaque } from '../observer/events.mjs'
import { regionKey } from '../public/climate.js'
import { chatMatches, normalize } from '../public/contracts-search.js'
import { conversationLook } from '../public/contracts-identity.js'
import { preferences } from '../lib/preferences.mjs'
import { conversationHistory } from '../lib/conversation-history.mjs'
import { rememberCheckouts, checkOffices } from './campus.mjs'

// Session-only addresses. No history file, directory watching or background reads.
export async function identifyFolder(path) {
  const root = await realpath(path)
  const info = await stat(root, { bigint: true })
  if (!info.isDirectory()) throw new Error('Expected a folder.')
  return { root, device: info.dev, file: info.ino }
}

export const sameFolder = (a, b) => a.root === b.root && a.device === b.device && a.file === b.file
export const folderAddress = ({ root }) => (process.platform === 'win32' ? root.toLowerCase() : root)
const commonName = (name) => name.normalize('NFC').toLowerCase()
const savedLinks = (project) => conversationHistory(project).list()
export function projectShelf() {
  let entries = [],
    next = 0
  let scope,
    revision = 0
  function visit(folder, now = Date.now(), retained = []) {
    revision++
    const previous = entries.find((e) => sameFolder(e.folder, folder))
    const current = entries[0]
    // Commit only after the new window loads. Canceled and failed switches
    // must leave the current visit intact.
    if (current) current.departure = scope && current !== previous ? { scope, at: now } : undefined
    scope = undefined
    const name =
      basename(folder.root)
        .replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/gu, '')
        .trim() || 'Project'
    entries = entries.filter((e) => e.folder.root !== folder.root)
    const others = entries.filter((e) => commonName(e.name) === commonName(name))
    let number = 1
    while (others.some((e) => e.number === number)) number++
    const entry = previous ?? { key: randomUUID(), name, number, folder, art: next++ % 3 }
    delete entry.checkouts
    entries = [entry, ...entries]
    // A hidden studio needs an address for both Return and Forget.
    if (entries.length > 6) {
      const last = entries.findLastIndex((e, i) => i > 0 && !retained.some((f) => sameFolder(e.folder, f)))
      if (last > 0) entries.splice(last, 1)
    }
  }
  // A departure belongs to one studio visit and one set of linked checkouts.
  // Consume it once, even if the user switches to Example or the scope changed.
  function view(ids, loaded) {
    const current = entries[0]
    if (!current) return
    const priorScope = scope
    const departure = current.departure
    delete current.departure
    scope =
      Array.isArray(ids) && ids.length <= 50 && ids.every(isOpaque)
        ? digest(...ids.slice().sort())
        : undefined
    if (scope !== priorScope) {
      revision++
      current.checkouts = scope && ids.length > 1 ? rememberCheckouts(current.folder, ids, loaded) : undefined
    }
    if (scope && departure?.scope === scope) return departure.at
  }
  function list() {
    return entries.map(({ key, name, number, art }, i) => ({
      key,
      name,
      number,
      art,
      active: i === 0,
      duplicate: entries.some((e) => e.key !== key && commonName(e.name) === commonName(name)),
    }))
  }
  function design({ region, floors } = {}) {
    const current = entries[0]
    const key = regionKey(region)
    if (!current || !key || !Number.isInteger(floors) || floors < 1 || floors > 50) return false
    current.design = { region: key, floors }
    return true
  }
  function campus() {
    return list().map((row, i) => ({ ...row, ...entries[i].design }))
  }
  // Search the six shortcuts on demand. A match is a hint about the office,
  // never a path, a thread address or permission to resume a conversation.
  let searchId = 0
  async function search(query, live, recent = savedLinks) {
    const request = ++searchId
    const start = revision
    const current = () => request === searchId && revision === start
    if (typeof query !== 'string' || query.length > 160 || /[\p{Cc}\p{Cf}\p{Cs}]/u.test(query)) return []
    const term = normalize(query.trim())
    if (!term) return []
    const hits = await Promise.all(
      entries.map(async ({ key, folder, name }) => {
        if (chatMatches(name, term)) return { key, match: 'project' }
        if (term.length < 2) return
        const valid = async () => sameFolder(folder, await identifyFolder(folder.root)) && current()
        try {
          if (!(await valid())) return
          const project = digest(folder.root)
          const cast = (await preferences(project).load()).studio?.cast
          if (!(await valid())) return
          // Match all terms at one desk. A saved costume alone never creates a hit.
          const matches = (person, topic = '', character, previous) => {
            const key = conversationLook(
              isOpaque(character) ? 'chat:' + character : undefined,
              previous,
              cast,
            )
            return chatMatches([name, person, topic, key && cast?.[key]?.name].join(' '), term)
          }
          if (live(folder, matches)) return { key, match: 'live' }
          const cards = await recent(project)
          if (
            cards.some((card) => matches(card.name, card.topic, card.id, card.previousCharacter)) &&
            (await valid())
          )
            return { key, match: 'recent' }
        } catch {
          // A moved folder or unreadable local history cannot yield a desk.
        }
      }),
    )
    return current() ? hits.filter(Boolean) : []
  }
  // Never let a caller supply a path. Discard a late reading if a directory
  // changed identity or the user forgot or switched the project in between.
  function glance(read, desks) {
    const start = revision
    return checkOffices(
      entries.slice(),
      read,
      () => revision === start,
      async (folder) => sameFolder(folder, await identifyFolder(folder.root)),
      desks,
    )
  }
  function forget(key) {
    const index = entries.findIndex((e) => e.key === key)
    if (index <= 0) return false
    revision++
    entries.splice(index, 1)
    return true
  }
  async function reopen(key, confirm) {
    const entry = entries.find((e) => e.key === key)
    if (!entry || entry === entries[0]) return
    if (
      entries.some((e) => e !== entry && commonName(e.name) === commonName(entry.name)) &&
      !(await confirm(entry.folder.root))
    )
      return
    const folder = await identifyFolder(entry.folder.root)
    if (!entries.includes(entry) || entry === entries[0]) return
    if (!sameFolder(folder, entry.folder)) throw new Error('This folder changed. Choose it again.')
    return folder
  }
  const folderFor = (key) => entries.find((e) => e.key === key)?.folder
  return { visit, view, list, search, forget, reopen, design, campus, glance, folderFor }
}
