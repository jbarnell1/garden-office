import { digest, isOpaque } from '../observer/events.mjs'
import { sourceAllowed, validMailId, validMailText, validReceipt } from '../public/contracts-inbox.js'
import { token } from './conversation-state.mjs'
import { conversationLocation } from './conversations.mjs'
import { residentFields as only, residentRecord, residentTime } from './resident-store.mjs'

const capacity = 12
const history = 512
const changed = { status: 'changed' }
const invalid = { status: 'invalid' }
function validEntry(row) {
  return (
    only(row, ['source', 'id', 'title', 'detail', 'at', 'receipt', 'destination', 'delivery']) &&
    validMailId(row.id) &&
    validMailText(row.title, 140) &&
    validMailText(row.detail, 1200) &&
    residentTime(row.at) &&
    (row.destination === undefined || validDestination(row.destination)) &&
    (row.delivery === undefined || (!!row.receipt && ['unconfirmed', 'delivered'].includes(row.delivery))) &&
    (row.receipt === undefined || (!!row.destination && validReceipt(row.receipt)))
  )
}
function validDestination(value) {
  if (typeof value !== 'string' || value.length > 320) return false
  try {
    const u = new URL(value)
    return (
      u.protocol === 'https:' &&
      !u.username &&
      !u.password &&
      !u.search &&
      !u.hash &&
      u.href === value &&
      !/[?#]/.test(value)
    )
  } catch {
    return false
  }
}
const letterKey = (row) => digest(row.source, row.id)
function stored(state, project) {
  if (
    !only(state, ['project', 'folder', 'version', 'links', 'entries']) ||
    state.project !== project ||
    !isOpaque(state.folder) ||
    !isOpaque(state.version) ||
    !Array.isArray(state.links) ||
    !Array.isArray(state.entries) ||
    state.entries.length > capacity
  )
    return false
  const sources = new Map()
  for (const link of state.links) {
    if (
      !only(link, ['source', 'pair', 'seen']) ||
      !sourceAllowed(link.source) ||
      sources.has(link.source) ||
      !isOpaque(link.pair) ||
      !Array.isArray(link.seen) ||
      link.seen.length > history ||
      !link.seen.every(isOpaque)
    )
      return false
    sources.set(link.source, link.seen)
  }
  return (
    state.entries.every((e) => validEntry(e) && sources.get(e.source)?.includes(letterKey(e))) &&
    new Set(state.entries.map(letterKey)).size === state.entries.length
  )
}

// The user's local UI may consent, inspect, release a status or revoke.
// Only the separate operator process can ingest or claim a released receipt.
export function projectInbox(root, project, { home, now = Date.now } = {}) {
  const { transaction } = residentRecord(project, home, 'inbox.json', stored)
  const identity = async () => (await conversationLocation({ path: root }))?.folder
  const original = identity().catch(() => undefined)
  const empty = (folder) => ({
    project,
    folder,
    version: digest('empty inbox', folder),
    links: [],
    entries: [],
  })
  const summary = ({ version, links, entries }) => ({
    status: 'ok',
    version,
    count: entries.length,
    links: links.map(({ source, pair, seen }) => ({ source, pair, full: seen.length >= history })),
    entries: entries.map((row) => ({
      key: letterKey(row),
      source: row.source,
      title: row.title,
      at: row.at,
      receipt: row.receipt,
      delivery: row.delivery,
    })),
  })
  async function access(signal, work) {
    try {
      return await transaction(async (previous, save) => {
        const folder = await original
        if (!folder || (previous && previous.folder !== folder) || folder !== (await identity()))
          return changed
        signal?.throwIfAborted()
        const state = previous ?? empty(folder)
        return work(state, async () => {
          if (folder !== (await identity())) throw Error()
          signal?.throwIfAborted()
          state.version = token()
          await save(state)
          return summary(state)
        })
      })
    } catch {
      return changed
    }
  }

  function request(body, signal) {
    return access(signal, (state, commit) => {
      if (body?.action === 'status' && only(body, ['action'])) return summary(state)
      if (!isOpaque(body?.version) || state.version !== body.version) return changed
      const header = ['action', 'version']
      if (body.action === 'enable' && only(body, [...header, 'source']) && sourceAllowed(body.source)) {
        if (state.links.some((link) => link.source === body.source)) return changed
        state.links.push({ source: body.source, pair: token(), seen: [] })
        return commit()
      }
      if (body.action === 'revoke' && only(body, [...header, 'source']) && sourceAllowed(body.source)) {
        if (!state.links.some((link) => link.source === body.source)) return changed
        state.links = state.links.filter((link) => link.source !== body.source)
        state.entries = state.entries.filter((row) => row.source !== body.source)
        return commit()
      }
      const fields = [...header, 'key']
      if (!isOpaque(body.key)) return invalid
      const row = state.entries.find((item) => letterKey(item) === body.key)
      if (!row) return changed
      if (body.action === 'read' && only(body, fields)) return { status: 'ok', entry: row }
      if (body.action === 'release' && only(body, [...fields, 'receipt']) && validReceipt(body.receipt)) {
        if (row.receipt || !row.destination) return changed
        row.receipt = body.receipt
      } else if (body.action === 'dismiss' && only(body, fields)) {
        state.entries = state.entries.filter((item) => item !== row)
      } else return invalid
      return commit()
    })
  }

  // Pairing changes on every activation. Keep tombstones until revocation.
  function bridge(source, pair, operation) {
    if (!isOpaque(pair) || !sourceAllowed(source)) return changed
    return access(undefined, async (state, commit) => {
      const link = state.links.find((l) => l.source === source && l.pair === pair)
      if (!link) return changed
      if (!operation) return { status: 'ok' }
      if (operation.action === 'claim') {
        const entry = state.entries.find(
          (e) => e.source === source && e.receipt && !e.delivery && e.destination === operation.destination,
        )
        if (!entry) return { status: 'empty' }
        // Mark before I/O. Keep the reference even after a crash or lost response.
        entry.delivery = 'unconfirmed'
        await commit()
        return { status: 'ok', receipt: { source, id: entry.id, status: entry.receipt } }
      }
      if (operation.action === 'confirmed') {
        const row = state.entries.find((e) => e.source === source && e.id === operation.id)
        if (!row || row.delivery !== 'unconfirmed' || row.destination !== operation.destination)
          return changed
        row.delivery = 'delivered'
        await commit()
        return { status: 'ok' }
      }
      if (operation.action !== 'import' || !only(operation.event, ['id', 'title', 'detail'])) return invalid
      const entry = { ...operation.event, source, at: now(), destination: operation.destination }
      if (!validEntry(entry)) return invalid
      const key = letterKey(entry)
      if (link.seen.includes(key)) return { status: 'duplicate' }
      if (state.entries.length >= capacity || link.seen.length >= history) return { status: 'full' }
      link.seen.push(key)
      state.entries.push(entry)
      await commit()
      return { status: 'ok' }
    })
  }
  return { request, bridge }
}
