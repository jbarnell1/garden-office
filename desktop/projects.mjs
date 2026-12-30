import { randomUUID } from 'node:crypto'
import { realpath, stat } from 'node:fs/promises'
import { basename } from 'node:path'
import { digest, isOpaque } from '../observer/events.mjs'
import { regionKey } from '../public/climate.js'
import { chatMatches, normalize } from '../public/contracts-search.js'
import { officeLook, openRegion } from '../public/look.js'
import { conversationLook } from '../public/contracts-identity.js'
import { preferences } from '../lib/preferences.mjs'
import { conversationHistory } from '../lib/conversation-history.mjs'
import { selectedWorktrees } from '../lib/worktrees.mjs'
import { rememberCheckouts, checkOffices, intakeTrees } from './campus.mjs'

// Visited folders are session-only addresses. Only an office the person named
// outlives the app. No directory watching or background reads.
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
const noRegister = {
  list: () => [],
  find() {},
  name: async () => 'unavailable',
  async resolve() {},
  design() {},
  left() {},
  forget: () => false,
}
export function projectShelf(register = noRegister) {
  let entries = [],
    next = 0
  // Addresses for named offices nobody has opened since the app started.
  const doors = new Map()
  let scope,
    revision = 0
  function visit(folder, now = Date.now(), retained = []) {
    revision++
    const previous = entries.find((e) => sameFolder(e.folder, folder))
    const current = entries[0]
    // Commit only after the new window loads. Canceled and failed switches
    // must leave the current visit intact.
    if (current) {
      current.departure = scope && current !== previous ? { scope, at: now } : undefined
      register.left(current.folder.root, current.departure)
    }
    scope = undefined
    const name =
      basename(folder.root)
        .replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/gu, '')
        .trim() || 'Project'
    entries = entries.filter((e) => e.folder.root !== folder.root)
    const others = entries.filter((e) => commonName(e.name) === commonName(name))
    let number = 1
    while (others.some((e) => e.number === number)) number++
    const door = doors.get(folder.root)
    doors.delete(folder.root)
    const entry = previous ?? { key: door?.key ?? randomUUID(), name, number, folder, art: door?.art ?? next++ % 3 }
    delete entry.checkouts
    // A named office remembers when it was left, even across a restart.
    if (!previous) entry.departure = register.find(folder.root)?.left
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
  function unopened() {
    return register
      .list()
      .filter((row) => !entries.some((e) => e.folder.root === row.root))
      .map((row) => {
        if (!doors.has(row.root)) doors.set(row.root, { key: randomUUID(), art: next++ % 3 })
        return { ...doors.get(row.root), root: row.root, title: row.name, design: row }
      })
  }
  const folderName = (root) => basename(root).replace(/[\p{Cc}\p{Cf}]/gu, '').trim()
  // An office's own name replaces its folder on the shelf. The folder stays
  // beside it, so two contexts are never confused by a friendly label.
  function rows() {
    const visited = entries.map(({ key, name, number, art, folder, design }, i) => {
      const title = register.find(folder.root)?.name
      const plain = !title && entries.some(
        (e) => e.key !== key && !register.find(e.folder.root) && commonName(e.name) === commonName(name),
      )
      return {
        row: {
          key,
          name: title ?? name,
          number,
          art,
          active: i === 0,
          duplicate: plain,
          ...(title && { named: true, folder: name }),
        },
        design: design ?? register.find(folder.root),
      }
    })
    const saved = unopened().map(({ key, art, title, root, design }) => ({
      row: { key, name: title, number: 1, art, active: false, duplicate: false, named: true, folder: folderName(root) },
      design,
    }))
    return [...visited, ...saved]
  }
  const list = () => rows().map(({ row }) => row)
  function leaving(now = Date.now()) {
    if (entries[0] && scope) register.left(entries[0].folder.root, { scope, at: now })
  }
  function design({ region, floors } = {}) {
    const current = entries[0]
    const key = regionKey(region)
    if (!current || !key || !Number.isInteger(floors) || floors < 1 || floors > 50) return false
    current.design = { region: key, floors }
    register.design(current.folder.root, current.design)
    return true
  }
  // Every office has a building. Offices visited today come first.
  function campus() {
    return rows().map(({ row, design }) => ({
      ...row,
      ...(design && { region: design.region, floors: design.floors }),
    }))
  }
  // The open ground beside them, already in the landscape a new office gets.
  const plot = () => ({ plot: true, region: openRegion(rows().map(({ design }) => design?.region)) })
  // How the other offices look. Shape, light and furnishings only. An office
  // whose settings can't be read is left out.
  async function looks() {
    const others = [
      ...entries.slice(1).map((e) => ({ key: e.key, root: e.folder.root, name: register.find(e.folder.root)?.name ?? e.name })),
      ...unopened().map(({ key, root, title }) => ({ key, root, name: title })),
    ]
    const found = await Promise.all(
      others.map(async ({ key, root, name }) => {
        const saved = await preferences(digest(root))
          .load(true)
          .catch(() => undefined)
        return saved && { key, name, look: officeLook(saved) }
      }),
    )
    return found.filter(Boolean)
  }
  async function name(value, current = () => true) {
    const entry = entries[0]
    if (!entry) return 'invalid'
    const result = await register.name(entry.folder, value, () => entries[0] === entry && current())
    if (result === 'ok') {
      revision++
      if (value && entry.design) register.design(entry.folder.root, entry.design)
    }
    return result
  }
  // Search the shelf on demand. A match is a hint about the office,
  // never a path, a thread address or permission to resume a conversation.
  let searchId = 0
  async function search(query, live, recent = savedLinks) {
    const request = ++searchId
    const start = revision
    const current = () => request === searchId && revision === start
    if (typeof query !== 'string' || query.length > 160 || /[\p{Cc}\p{Cf}\p{Cs}]/u.test(query)) return []
    const term = normalize(query.trim())
    if (!term) return []
    const shelf = [
      ...entries.map(({ key, folder, name }) => ({
        key,
        folder,
        name: [register.find(folder.root)?.name, name].filter(Boolean).join(' '),
      })),
      ...unopened().map(({ key, root, title }) => ({ key, root, name: title + ' ' + folderName(root) })),
    ]
    const hits = await Promise.all(
      shelf.map(async ({ key, folder, root, name }) => {
        if (chatMatches(name, term)) return { key, match: 'project' }
        if (term.length < 2) return
        if (!folder) folder = await register.resolve(root).catch(() => undefined)
        if (!folder) return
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
  async function glance(read, desks) {
    const start = revision
    const saved = await Promise.all(
      unopened().map(async ({ key, root }) => {
        const folder = await register.resolve(root).catch(() => undefined)
        if (!folder) return
        // Linked worktrees need this office open to be verified again.
        const linked = (await selectedWorktrees(digest(root)).catch(() => [''])).length
        return { key, folder, ...(linked && { checkouts: Promise.resolve({}) }) }
      }),
    )
    return checkOffices(
      [...entries, ...saved.filter(Boolean)],
      read,
      () => revision === start,
      async (folder) => sameFolder(folder, await identifyFolder(folder.root)),
      desks,
    )
  }
  function forget(key) {
    const door = unopened().find((e) => e.key === key)
    if (door) {
      revision++
      doors.delete(door.root)
      return register.forget(door.root)
    }
    const index = entries.findIndex((e) => e.key === key)
    if (index <= 0) return false
    revision++
    const [entry] = entries.splice(index, 1)
    register.forget(entry.folder.root)
    return true
  }
  async function reopen(key, confirm) {
    const door = unopened().find((e) => e.key === key)
    if (door) {
      const folder = await register.resolve(door.root).catch(() => undefined)
      if (!folder) throw Object.assign(Error('This folder changed. Choose it again.'), { office: door.title })
      return folder
    }
    const entry = entries.find((e) => e.key === key)
    if (!entry || entry === entries[0]) return
    if (
      !register.find(entry.folder.root) &&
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
  // A shelf key is only a hint. Both the launch folder and the saved
  // worktree selection have to still belong to this office.
  async function intakeSource(key) {
    const start = revision
    const entry = entries.find((e) => e.key === key)
    const root = entry?.folder.root ?? unopened().find((row) => row.key === key)?.root
    if (!root) return
    const folder = await (entry ? identifyFolder(root) : register.resolve(root))
    if (!folder || (entry && !sameFolder(folder, entry.folder))) return
    const scope = entry?.checkouts
      ? await intakeTrees(entry)
      : { trees: [], incomplete: (await selectedWorktrees(digest(root))).length > 0 }
    if (start === revision) return { folder, ...scope }
  }
  return { visit, view, leaving, list, name, search, forget, reopen, design, campus, plot, looks, glance, folderFor, intakeSource }
}
